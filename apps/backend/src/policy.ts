import express, { type Response } from "express";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { rateQuote } from "./python-services.js";

type User = { id: string; role: string };
type Db = PoolClient;
class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function check(value: unknown, status: number, message: string): asserts value {
  if (!value) throw new Problem(status, message);
}
async function row(db: Db, sql: string, args: unknown[] = []) {
  return (await db.query(sql, args)).rows[0];
}
const uuid = z.uuid();
const date = z.iso.date();
const request = z.object({ request_key: uuid, holder: uuid.optional() });
const quoteInput = request
  .extend({
    product: z.string().min(1).max(32),
    starts: date,
    coverage_code: z.string().min(1).max(32),
  })
  .strict();
const renewalInput = request.pick({ request_key: true }).strict();
const endorsementInput = renewalInput
  .extend({
    effective: date,
    deductible: z.string().regex(/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/),
    reason: z.string().trim().min(3).max(300),
  })
  .strict();
const decision = z.strictObject({
  approve: z.boolean(),
  reason: z.string().trim().min(3).max(300),
});
const qScope =
  "(q.holder=$1 AND $2='holder' OR q.agent=$1 AND $2='agent' OR q.underwriter=$1 AND $2='underwriter')";
const pScope =
  "(p.holder=$1 AND $2='holder' OR $2 IN ('agent','underwriter','claims','finance') AND EXISTS(SELECT 1 FROM assignments a WHERE a.policy=p.id AND a.staff=$1))";
function input<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  check(result.success, 400, "Invalid fields");
  return result.data;
}
function allow(u: User, ...roles: string[]) {
  check(roles.includes(u.role), 403, "Access denied");
}
async function transaction(
  db: Pool,
  res: Response,
  fn: (client: Db, user: User) => Promise<unknown>,
) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const u = res.locals.user as User;
    await c.query("SELECT set_config('app.actor',$1,true)", [u.id]);
    const result = await fn(c, u);
    await c.query("COMMIT");
    res.json(result);
  } catch (e) {
    await c.query("ROLLBACK");
    if (e instanceof Problem) res.status(e.status).json({ error: e.message });
    else if ((e as { code?: string }).code === "23505")
      res.status(409).json({ error: "A conflicting request already exists" });
    else throw e;
  } finally {
    c.release();
  }
}
async function lockKey(c: Db, u: User, key: string) {
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    u.id + ":" + key,
  ]);
}
async function policy(c: Db, u: User, id: string) {
  check(uuid.safeParse(id).success, 400, "Invalid identifier");
  const p = await row(
    c,
    `SELECT p.*,p.starts::text AS start_date,p.ends::text AS end_date FROM policies p WHERE ${pScope} AND p.id=$3 FOR UPDATE OF p`,
    [u.id, u.role, id],
  );
  check(p, 404, "Policy unavailable");
  return p;
}
async function quote(c: Db, u: User, id: string) {
  check(uuid.safeParse(id).success, 400, "Invalid identifier");
  const q = await row(
    c,
    `SELECT q.*,q.starts::text AS start_date,q.ends::text AS end_date FROM quotes q WHERE ${qScope} AND q.id=$3 FOR UPDATE OF q`,
    [u.id, u.role, id],
  );
  check(q, 404, "Quote unavailable");
  return q;
}
async function employee(c: Db, role: string, holder: string) {
  const a = await row(
    c,
    `SELECT a.id FROM accounts a WHERE a.role=$1 AND a.enabled
 ORDER BY EXISTS(SELECT 1 FROM assignments x JOIN policies p ON p.id=x.policy WHERE p.holder=$2 AND x.staff=a.id) DESC,a.id LIMIT 1`,
    [role, holder],
  );
  check(a, 409, "No available " + role);
  return a.id;
}
async function createQuote(
  c: Db,
  u: User,
  b: {
    request_key: string;
    product: string;
    coverage_code: string;
    starts: string;
    holder?: string;
  },
  renewal: string | null,
) {
  allow(u, "holder", "agent");
  const holder = u.role === "holder" ? u.id : b.holder;
  check(
    holder && (!b.holder || b.holder === holder),
    403,
    "Customer unavailable",
  );
  if (u.role === "agent") {
    check(
      await row(
        c,
        `SELECT 1 FROM policies p JOIN assignments a ON a.policy=p.id WHERE p.holder=$1 AND a.staff=$2`,
        [holder, u.id],
      ),
      404,
      "Customer unavailable",
    );
  }
  await lockKey(c, u, b.request_key);
  const existing = await row(
    c,
    "SELECT *,starts::text AS start_date,ends::text AS end_date FROM quotes WHERE requester=$1 AND request_key=$2",
    [u.id, b.request_key],
  );
  if (existing) {
    check(
      existing.holder === holder &&
        existing.product === b.product &&
        existing.coverage_code === b.coverage_code &&
        existing.start_date === b.starts &&
        existing.renewal_of === renewal,
      409,
      "Request key already used",
    );
    return existing;
  }
  const terms = await row(
    c,
    `SELECT c.*,current_date::text AS as_of
 FROM coverage c JOIN products p ON p.code=c.product AND p.active
 WHERE c.product=$1 AND c.code=$2`,
    [b.product, b.coverage_code],
  );
  check(terms, 400, "Coverage unavailable");
  const rated = await rateQuote({
    product: b.product,
    coverage_code: b.coverage_code,
    limit: terms.limit_amount,
    deductible: terms.deductible,
    starts: b.starts,
    as_of: terms.as_of,
  });
  check(rated.eligible, 400, "Rating ineligible: " + rated.reasons.join(", "));
  const agent = u.role === "agent" ? u.id : await employee(c, "agent", holder);
  const underwriter = await employee(c, "underwriter", holder);
  return row(
    c,
    `INSERT INTO quotes(holder,agent,underwriter,product,coverage_code,starts,ends,limit_amount,deductible,premium,rule_version,renewal_of,requester,request_key,rating_details)
 VALUES($1,$2,$3,$4,$5,$6::date,($6::date+interval '1 year'-interval '1 day')::date,$7,$8,$9,$10,$11,$12,$13,$14)
 RETURNING *,starts::text AS start_date,ends::text AS end_date`,
    [
      holder,
      agent,
      underwriter,
      b.product,
      b.coverage_code,
      b.starts,
      terms.limit_amount,
      terms.deductible,
      rated.premium,
      rated.rule_version,
      renewal,
      u.id,
      b.request_key,
      JSON.stringify(rated.breakdown),
    ],
  );
}
export function lifecycle(db: Pool) {
  const r = express.Router();
  r.get("/customers", async (_, res) => {
    const u = res.locals.user as User;
    if (u.role !== "agent") {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    res.json(
      (
        await db.query(
          `SELECT DISTINCT a.id,a.email FROM policies p JOIN assignments x ON x.policy=p.id JOIN accounts a ON a.id=p.holder WHERE x.staff=$1 ORDER BY a.email LIMIT 100`,
          [u.id],
        )
      ).rows,
    );
  });
  r.get("/quotes", async (_, res) => {
    const u = res.locals.user as User;
    res.json(
      (
        await db.query(
          `SELECT q.id,q.product,q.coverage_code,q.starts::text AS start_date,q.ends::text AS end_date,q.premium,q.limit_amount,q.deductible,q.rule_version,q.rating_details,q.state,q.reason,q.policy,(q.renewal_of IS NOT NULL) AS renewal FROM quotes q WHERE ${qScope} ORDER BY q.created_at DESC LIMIT 100`,
          [u.id, u.role],
        )
      ).rows,
    );
  });
  r.post("/quotes", async (req, res) =>
    transaction(db, res, (c, u) =>
      createQuote(c, u, input(quoteInput, req.body), null),
    ),
  );
  r.post("/quotes/:id/decision", async (req, res) =>
    transaction(db, res, async (c, u) => {
      allow(u, "underwriter");
      const b = input(decision, req.body),
        q = await quote(c, u, req.params.id!);
      check(q.state === "pending", 409, "Quote already decided");
      return row(
        c,
        "UPDATE quotes SET state=$2,reason=$3 WHERE id=$1 RETURNING id,state",
        [q.id, b.approve ? "approved" : "rejected", b.reason],
      );
    }),
  );
  r.post("/quotes/:id/issue", async (req, res) =>
    transaction(db, res, async (c, u) => {
      allow(u, "holder", "agent");
      input(z.strictObject({}), req.body);
      const q = await quote(c, u, req.params.id!);
      if (q.state === "issued") return { policy: q.policy, state: q.state };
      check(q.state === "approved", 409, "Quote requires approval");
      check(
        await row(c, "SELECT 1 WHERE $1::date>=current_date", [q.start_date]),
        409,
        "Quote start has passed",
      );
      const p = await row(
        c,
        `INSERT INTO policies(number,holder,product,starts,ends,status) VALUES($1,$2,$3,$4,$5,'issued') RETURNING id,number`,
        ["IC-" + randomUUID(), q.holder, q.product, q.start_date, q.end_date],
      );
      await c.query("INSERT INTO insured(policy,party) VALUES($1,$2)", [
        p.id,
        q.holder,
      ]);
      await c.query("INSERT INTO premiums VALUES($1,1,$2,$3)", [
        p.id,
        q.premium,
        q.rule_version,
      ]);
      await c.query(
        "INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible) VALUES($1,$2,$3,$4,$5,$6)",
        [
          p.id,
          q.product,
          q.coverage_code,
          q.start_date,
          q.limit_amount,
          q.deductible,
        ],
      );
      for (const staff of [
        q.agent,
        q.underwriter,
        await employee(c, "claims", q.holder),
        await employee(c, "finance", q.holder),
      ])
        await c.query(
          "INSERT INTO assignments VALUES($1,$2) ON CONFLICT DO NOTHING",
          [p.id, staff],
        );
      await c.query("UPDATE quotes SET state='issued',policy=$2 WHERE id=$1", [
        q.id,
        p.id,
      ]);
      return { policy: p.id, number: p.number, state: "issued" };
    }),
  );
  r.get("/policies", async (_, res) => {
    const u = res.locals.user as User;
    res.json(
      (
        await db.query(
          `SELECT p.id,p.number,p.product,p.starts::text AS start_date,p.ends::text AS end_date,p.status,
  t.coverage_code,t.limit_amount,t.deductible,t.effective::text AS effective,COALESCE((SELECT json_agg(json_build_object('effective',effective::text,'deductible',deductible::text,'limit_amount',limit_amount::text) ORDER BY effective) FROM policy_terms WHERE policy=p.id),'[]') AS terms
  FROM policies p LEFT JOIN LATERAL (SELECT * FROM policy_terms WHERE policy=p.id AND effective<=greatest(p.starts,current_date) ORDER BY effective DESC LIMIT 1) t ON true
  WHERE ${pScope} ORDER BY p.starts DESC,p.number LIMIT 100`,
          [u.id, u.role],
        )
      ).rows,
    );
  });
  r.post("/policies/:id/renew", async (req, res) =>
    transaction(db, res, async (c, u) => {
      allow(u, "holder", "agent");
      const { request_key } = input(renewalInput, req.body),
        p = await policy(c, u, req.params.id!);
      check(p.status === "issued", 409, "Policy is not issued");
      const next = await row(
        c,
        "SELECT ($1::date+1)::text AS starts WHERE $1::date>=current_date",
        [p.end_date],
      );
      check(next, 409, "Policy has expired");
      const t = await row(
        c,
        "SELECT coverage_code FROM policy_terms WHERE policy=$1 ORDER BY effective DESC LIMIT 1",
        [p.id],
      );
      check(t, 409, "Coverage missing");
      return createQuote(
        c,
        u,
        {
          holder: p.holder,
          product: p.product,
          coverage_code: t.coverage_code,
          starts: next.starts,
          request_key,
        },
        p.id,
      );
    }),
  );
  r.get("/endorsements", async (_, res) => {
    const u = res.locals.user as User;
    res.json(
      (
        await db.query(
          `SELECT e.id,e.policy,p.number,e.effective::text AS effective,e.deductible,e.reason,e.state,e.decision_reason FROM endorsements e JOIN policies p ON p.id=e.policy WHERE ${pScope} ORDER BY e.created_at DESC LIMIT 100`,
          [u.id, u.role],
        )
      ).rows,
    );
  });
  r.post("/policies/:id/endorsements", async (req, res) =>
    transaction(db, res, async (c, u) => {
      allow(u, "holder", "agent");
      const b = input(endorsementInput, req.body),
        p = await policy(c, u, req.params.id!);
      await lockKey(c, u, b.request_key);
      const old = await row(
        c,
        "SELECT *,effective::text AS day FROM endorsements WHERE requester=$1 AND request_key=$2",
        [u.id, b.request_key],
      );
      if (old) {
        check(
          old.policy === p.id &&
            old.day === b.effective &&
            Number(old.deductible) === Number(b.deductible) &&
            old.reason === b.reason,
          409,
          "Request key already used",
        );
        return old;
      }
      check(p.status === "issued", 409, "Policy is not issued");
      const valid = await row(
        c,
        `SELECT 1 FROM policy_terms WHERE policy=$1 AND effective=(SELECT max(effective) FROM policy_terms WHERE policy=$1)
  AND $2::date>effective AND $2::date>current_date AND $2::date<=$3::date AND $4::numeric<limit_amount AND $4::numeric<>deductible`,
        [p.id, b.effective, p.end_date, b.deductible],
      );
      check(
        valid,
        400,
        "Use a new deductible below the limit and a future effective date within the policy",
      );
      return row(
        c,
        "INSERT INTO endorsements(policy,requester,request_key,effective,deductible,reason) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,state",
        [p.id, u.id, b.request_key, b.effective, b.deductible, b.reason],
      );
    }),
  );
  r.post("/endorsements/:id/decision", async (req, res) =>
    transaction(db, res, async (c, u) => {
      allow(u, "underwriter");
      const b = input(decision, req.body);
      check(uuid.safeParse(req.params.id).success, 400, "Invalid identifier");
      const related = await row(
        c,
        "SELECT policy FROM endorsements WHERE id=$1",
        [req.params.id],
      );
      check(related, 404, "Endorsement unavailable");
      const p = await policy(c, u, related.policy);
      const e = await row(
        c,
        "SELECT *,effective::text AS day FROM endorsements WHERE id=$1 FOR UPDATE",
        [req.params.id],
      );
      check(e.state === "pending", 409, "Endorsement already decided");
      if (b.approve) {
        check(p.status === "issued", 409, "Policy unavailable");
        const t = await row(
          c,
          "SELECT * FROM policy_terms WHERE policy=$1 AND effective<$2::date AND $2::date>current_date ORDER BY effective DESC LIMIT 1",
          [p.id, e.day],
        );
        check(t, 409, "Effective date has passed");
        await c.query(
          "INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible) VALUES($1,$2,$3,$4,$5,$6)",
          [
            p.id,
            p.product,
            t.coverage_code,
            e.day,
            t.limit_amount,
            e.deductible,
          ],
        );
      }
      return row(
        c,
        "UPDATE endorsements SET state=$2,decision_reason=$3 WHERE id=$1 RETURNING id,state",
        [e.id, b.approve ? "approved" : "rejected", b.reason],
      );
    }),
  );
  return r;
}
