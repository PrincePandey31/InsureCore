import express from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { estimateClaim, claimsReport } from "./python-services.js";

const preview = z.strictObject({
  amount: z
    .string()
    .regex(/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/)
    .refine((x) => Number(x) > 0),
  loss_date: z.iso.date(),
  coverage_code: z.string().min(1).max(32),
});
const reportFilter = z.strictObject({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
const utcDay = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
export function insights(db: Pool) {
  const r = express.Router();
  r.post("/policies/:id/claim-preview", async (req, res) => {
    const u = res.locals.user;
    if (!["holder", "claims"].includes(u.role)) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    const b = preview.safeParse(req.body);
    if (!b.success || !z.uuid().safeParse(req.params.id).success) {
      res.status(400).json({ error: "Invalid claim preview" });
      return;
    }
    const { amount, loss_date, coverage_code } = b.data;
    const p = (
      await db.query(
        `SELECT p.starts::text AS policy_start,p.ends::text AS policy_end,p.status AS policy_status,
    t.effective::text AS terms_effective,t.limit_amount AS limit,t.deductible,(t.coverage_code=$4) AS coverage_matches,current_date::text AS as_of
    FROM policies p LEFT JOIN LATERAL (
     SELECT * FROM policy_terms WHERE policy=p.id
     ORDER BY (effective<=$3::date) DESC, CASE WHEN effective<=$3::date THEN effective END DESC, effective ASC LIMIT 1
    ) t ON true WHERE p.id=$2 AND ((p.holder=$1 AND $5='holder') OR ($5='claims' AND EXISTS(SELECT 1 FROM assignments a WHERE a.policy=p.id AND a.staff=$1)))`,
        [u.id, req.params.id, loss_date, coverage_code, u.role],
      )
    ).rows[0];
    if (!p) {
      res.status(404).json({ error: "Policy unavailable" });
      return;
    }
    if (p.limit === null) {
      res.status(409).json({ error: "Policy has no coverage snapshot" });
      return;
    }
    res.json(await estimateClaim({ ...p, amount, loss_date }));
  });
  r.get("/analytics/claims", async (req, res) => {
    const u = res.locals.user;
    if (!["claims", "admin"].includes(u.role)) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    const parsed = reportFilter.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid date range" });
      return;
    }
    const from = parsed.data.from ?? utcDay(-89),
      to = parsed.data.to ?? utcDay(0);
    if (
      from > to ||
      to > utcDay(0) ||
      Date.parse(to) - Date.parse(from) > 365 * 86400000
    ) {
      res
        .status(400)
        .json({
          error: "Use a date range of at most 366 days ending today or earlier",
        });
      return;
    }
    const now = new Date().toISOString();
    const rows = (
      await db.query(
        `SELECT c.id AS reference,c.state,c.product,c.amount,t.limit_amount AS limit,c.created_at,
     (SELECT min(d.decided_at) FROM decisions d WHERE d.claim=c.id AND d.decided_at>=c.created_at AND d.decided_at<=$5::timestamptz) AS first_decision_at,
     (SELECT count(*)::int FROM documents d WHERE d.claim=c.id) AS evidence_count,
     (SELECT count(*)::int FROM claims x WHERE x.policy=c.policy AND x.loss_date=c.loss_date AND x.coverage_code=c.coverage_code AND x.created_at<=$5::timestamptz) AS same_loss_count
     FROM claims c LEFT JOIN LATERAL (SELECT limit_amount FROM policy_terms WHERE policy=c.policy AND coverage_code=c.coverage_code AND effective<=c.loss_date ORDER BY effective DESC LIMIT 1) t ON true
     WHERE ($2='admin' OR EXISTS(SELECT 1 FROM assignments a WHERE a.policy=c.policy AND a.staff=$1))
       AND c.created_at>=($3::date::timestamp AT TIME ZONE 'UTC') AND c.created_at<(($4::date+1)::timestamp AT TIME ZONE 'UTC') AND c.created_at<=$5::timestamptz
     ORDER BY c.created_at,c.id LIMIT 1001`,
        [u.id, u.role, from, to, now],
      )
    ).rows;
    if (rows.length > 1000) {
      res
        .status(400)
        .json({ error: "Narrow date range to at most 1000 claims" });
      return;
    }
    // Only pseudonymous claim IDs and operational values cross the local service boundary.
    const report = await claimsReport({ as_of: now, claims: rows });
    const { flagged, ...summary } = report;
    res.json({
      ...summary,
      from,
      to,
      scope: u.role === "admin" ? "all" : "assigned",
      ...(u.role === "claims" ? { flagged } : {}),
    });
  });
  return r;
}
