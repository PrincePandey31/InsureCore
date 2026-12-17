import express, { type Response, type Request } from "express";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import { estimateClaim } from "./python-services.js";
import {
  paymentEvent,
  type PaymentEvent,
  fingerprint,
  signSandbox,
  validSignature,
  eventFresh,
  evidenceType,
} from "./sandbox.js";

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
const uuid = z.uuid();
const key = z.object({ request_key: uuid });
const money = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/)
  .refine((v) => Number(v) > 0);
const submit = key
  .extend({
    policy: uuid,
    coverage_code: z.string().min(1).max(32),
    loss_date: z.iso.date(),
    amount: money,
    description: z.string().trim().min(3).max(1000),
  })
  .strict();
const reason = key
  .extend({ reason: z.string().trim().min(3).max(500) })
  .strict();
const decision = reason.extend({ approve: z.boolean() }).strict();
const identity = key
  .extend({ scenario: z.enum(["match", "mismatch"]) })
  .strict();
const simulation = key.extend({ outcome: z.enum(["paid", "failed"]) }).strict();
const notification = key
  .extend({ outcome: z.enum(["sent", "failed"]) })
  .strict();
const scope =
  "(p.holder=$1 AND $2='holder' OR $2 IN ('claims','finance','underwriter') AND EXISTS(SELECT 1 FROM assignments a WHERE a.policy=p.id AND a.staff=$1))";
function input<T>(schema: z.ZodType<T>, body: unknown): T {
  const s = schema.safeParse(body);
  check(s.success, 400, "Invalid fields");
  return s.data;
}
function allow(u: User, ...roles: string[]) {
  check(roles.includes(u.role), 403, "Access denied");
}
async function row(c: Db, sql: string, args: unknown[] = []) {
  return (await c.query(sql, args)).rows[0];
}
async function tx(
  db: Pool,
  res: Response,
  fn: (c: Db, u: User) => Promise<unknown>,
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
      res.status(409).json({ error: "Conflicting or duplicate request" });
    else throw e;
  } finally {
    c.release();
  }
}
async function once<T extends { request_key: string }>(
  c: Db,
  u: User,
  req: Request,
  schema: z.ZodType<T>,
  fn: (body: T) => Promise<unknown>,
) {
  const b = input(schema, req.body),
    hash = fingerprint([req.path, b]);
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
    "workflow:" + u.id + ":" + b.request_key,
  ]);
  const prior = await row(
    c,
    "SELECT fingerprint,response FROM workflow_requests WHERE actor=$1 AND request_key=$2",
    [u.id, b.request_key],
  );
  if (prior) {
    check(prior.fingerprint === hash, 409, "Request key already used");
    return prior.response;
  }
  const result = await fn(b);
  await c.query("INSERT INTO workflow_requests VALUES($1,$2,$3,$4)", [
    u.id,
    b.request_key,
    hash,
    JSON.stringify(result),
  ]);
  return result;
}
async function claim(c: Db, u: User, id: string) {
  check(uuid.safeParse(id).success, 400, "Invalid claim identifier");
  const x = await row(
    c,
    `SELECT c.*,w.reviewer,w.appeal_reviewer,w.identity_verified,w.estimate,w.approved_amount,w.claim AS managed
 FROM claims c JOIN policies p ON p.id=c.policy LEFT JOIN claim_workflows w ON w.claim=c.id
 WHERE ${scope} AND c.id=$3 FOR UPDATE OF c`,
    [u.id, u.role, id],
  );
  check(x, 404, "Claim unavailable");
  check(x.managed, 409, "Historical demo claim is read-only");
  return x;
}
async function staff(c: Db, policy: string, role: string) {
  const s = await row(
    c,
    "SELECT a.id FROM assignments x JOIN accounts a ON a.id=x.staff WHERE x.policy=$1 AND a.role=$2 AND a.enabled ORDER BY a.id LIMIT 1",
    [policy, role],
  );
  check(s, 409, "Required reviewer unavailable");
  return s.id;
}
async function notify(c: Db, id: string, event: string) {
  await c.query(
    "INSERT INTO notification_outbox(claim,event,channel) VALUES($1,$2,'email'),($1,$2,'sms')",
    [id, event],
  );
}
async function completeness(c: Db, id: string) {
  return row(
    c,
    `SELECT count(*)::int AS evidence,count(r.document)::int AS reviewed FROM documents d LEFT JOIN evidence_reviews r ON r.document=d.id WHERE d.claim=$1`,
    [id],
  );
}
async function payment(c: Db, u: User, id: string) {
  allow(u, "finance");
  check(uuid.safeParse(id).success, 400, "Invalid payment identifier");
  const found = await row(c, "SELECT claim FROM payments WHERE id=$1", [id]);
  check(found, 404, "Payment unavailable");
  const cl = await claim(c, u, found.claim);
  const p = await row(c, "SELECT * FROM payments WHERE id=$1 FOR UPDATE", [id]);
  return { cl, p };
}
async function applyEvent(
  c: Db,
  u: User,
  event: PaymentEvent,
  signature: string,
) {
  allow(u, "finance");
  const { cl, p } = await payment(c, u, event.payment);
  check(
    validSignature("payment", event, signature),
    403,
    "Invalid sandbox signature",
  );
  const hash = fingerprint(event);
  const prior = await row(
    c,
    "SELECT fingerprint,outcome FROM payment_events WHERE id=$1",
    [event.id],
  );
  if (prior) {
    check(prior.fingerprint === hash, 409, "Conflicting event replay");
    return { payment: p.id, outcome: prior.outcome, duplicate: true };
  }
  check(eventFresh(event.at), 400, "Event timestamp outside window");
  check(
    p.state === "pending" &&
      cl.state === "approved" &&
      p.attempt === event.attempt,
    409,
    "Payment attempt no longer pending",
  );
  await c.query(
    "INSERT INTO payment_events(id,payment,attempt,outcome,fingerprint,event_time) VALUES($1,$2,$3,$4,$5,$6)",
    [event.id, p.id, event.attempt, event.outcome, hash, event.at],
  );
  await c.query("UPDATE payments SET state=$2 WHERE id=$1", [
    p.id,
    event.outcome,
  ]);
  if (event.outcome === "paid")
    await c.query("UPDATE claims SET state='settled' WHERE id=$1", [cl.id]);
  await notify(c, cl.id, "payment-" + event.outcome);
  return { payment: p.id, outcome: event.outcome, duplicate: false };
}
export function claimsWorkflow(db: Pool) {
  const r = express.Router();
  r.get("/claims", async (_, res) => {
    const u = res.locals.user as User;
    if (!["holder", "claims", "underwriter", "finance"].includes(u.role)) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    res.json(
      (
        await db.query(
          `SELECT c.id,c.state,c.product,c.coverage_code,c.loss_date::text AS loss_date,c.amount,p.number,c.created_at,(w.claim IS NOT NULL) AS managed,
  w.description,w.identity_verified,w.estimate,w.approved_amount,w.rule_version,
  pay.id AS payment_id,pay.state AS payment_state,pay.attempt AS payment_attempt,
  EXISTS(SELECT 1 FROM claim_appeals WHERE claim=c.id) AS appealed_before,
  (SELECT json_agg(json_build_object('id',d.id,'media_type',coalesce(o.media_type,'text/plain'),'uploaded',o.document IS NOT NULL,'reviewed',er.document IS NOT NULL) ORDER BY d.id) FROM documents d LEFT JOIN evidence_objects o ON o.document=d.id LEFT JOIN evidence_reviews er ON er.document=d.id WHERE d.claim=c.id AND ($2 IN ('holder','claims') OR ($2='underwriter' AND w.appeal_reviewer=$1 AND EXISTS(SELECT 1 FROM claim_appeals WHERE claim=c.id)))) AS evidence,
  (SELECT reason FROM decisions d WHERE d.claim=c.id ORDER BY d.decided_at DESC,d.id LIMIT 1) AS decision_reason,
  (SELECT reason FROM claim_appeals a WHERE a.claim=c.id) AS appeal_reason
  FROM claims c JOIN policies p ON p.id=c.policy LEFT JOIN claim_workflows w ON w.claim=c.id LEFT JOIN payments pay ON pay.claim=c.id
  WHERE ${scope} ORDER BY c.created_at DESC,c.id LIMIT 100`,
          [u.id, u.role],
        )
      ).rows,
    );
  });
  r.post("/claims", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, submit, async (b) => {
        allow(u, "holder");
        const p = await row(
          c,
          `SELECT p.id,p.holder,p.product,p.status AS policy_status,p.starts::text AS policy_start,p.ends::text AS policy_end,
  t.id AS terms,t.effective::text AS terms_effective,t.limit_amount AS limit,t.deductible,(t.coverage_code=$4) AS coverage_matches,current_date::text AS as_of
  FROM policies p LEFT JOIN LATERAL (SELECT * FROM policy_terms WHERE policy=p.id AND effective<=$3::date ORDER BY effective DESC LIMIT 1) t ON true
  WHERE p.holder=$1 AND p.id=$2 FOR UPDATE OF p`,
          [u.id, b.policy, b.loss_date, b.coverage_code],
        );
        check(p, 404, "Policy unavailable");
        check(p.terms, 400, "No effective coverage for loss date");
        const { id, holder, product, terms, ...snapshot } = p;
        const result = await estimateClaim({
          ...snapshot,
          amount: b.amount,
          loss_date: b.loss_date,
        });
        check(
          result.eligible,
          400,
          "Ineligible claim: " + result.reasons.join(", "),
        );
        const reviewer = await staff(c, id, "claims"),
          appeal = await staff(c, id, "underwriter");
        const created = await row(
          c,
          `INSERT INTO claims(policy,party,product,coverage_code,loss_date,amount,request_key) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,state`,
          [
            id,
            holder,
            product,
            b.coverage_code,
            b.loss_date,
            b.amount,
            u.id + ":" + b.request_key,
          ],
        );
        await c.query(
          "INSERT INTO claim_workflows(claim,incident_key,description,reviewer,appeal_reviewer,estimate,rule_version,terms) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            created.id,
            [id, b.coverage_code, b.loss_date].join(":"),
            b.description,
            reviewer,
            appeal,
            result.estimated_amount,
            result.rule_version,
            terms,
          ],
        );
        await notify(c, created.id, "submitted");
        return { ...created, estimate: result.estimated_amount };
      }),
    ),
  );
  r.post("/claims/:id/identity", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, identity, async (b) => {
        allow(u, "holder");
        const cl = await claim(c, u, req.params.id!);
        check(cl.state === "submitted", 409, "Identity check is closed");
        const matched = b.scenario === "match";
        await c.query(
          "INSERT INTO identity_checks(claim,actor,matched) VALUES($1,$2,$3)",
          [cl.id, u.id, matched],
        );
        await c.query(
          "UPDATE claim_workflows SET identity_verified=(identity_verified OR $2) WHERE claim=$1",
          [cl.id, matched],
        );
        return {
          verified: cl.identity_verified || matched,
          matched,
          provider: "synthetic-identity",
        };
      }),
    ),
  );
  r.post(
    "/claims/:id/evidence",
    express.raw({
      type: "application/octet-stream",
      limit: 1048576,
      inflate: false,
    }),
    async (req, res) =>
      tx(db, res, async (c, u) => {
        allow(u, "holder");
        const cl = await claim(c, u, req.params.id!);
        const kind = req.get("x-evidence-type") ?? "";
        check(
          evidenceType(req.body, kind),
          400,
          "Unsupported evidence or invalid file",
        );
        const hash = createHash("sha256").update(req.body).digest("hex");
        const existing = await row(
          c,
          "SELECT id FROM documents WHERE claim=$1 AND sha256=$2",
          [cl.id, hash],
        );
        if (existing) return { ...existing, duplicate: true };
        check(
          ["submitted", "review", "appealed"].includes(cl.state),
          409,
          "Evidence submission is closed",
        );
        const count = await completeness(c, cl.id);
        check(count.evidence < 5, 409, "Maximum five evidence files");
        const d = await row(
          c,
          "INSERT INTO documents(claim,object_key,sha256) VALUES($1,$2,$3) RETURNING id",
          [cl.id, "blob/" + randomUUID(), hash],
        );
        await c.query(
          "INSERT INTO evidence_objects(document,media_type,content,uploaded_by) VALUES($1,$2,$3,$4)",
          [d.id, kind, req.body, u.id],
        );
        return { ...d, duplicate: false };
      }),
  );
  r.post("/claims/:id/review", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, key.strict(), async () => {
        allow(u, "claims");
        const cl = await claim(c, u, req.params.id!);
        check(cl.reviewer === u.id, 403, "Assigned reviewer required");
        check(cl.state === "submitted", 409, "Claim is not awaiting review");
        const docs = await completeness(c, cl.id);
        check(
          cl.identity_verified && docs.evidence > 0,
          409,
          "Identity and evidence are required",
        );
        await c.query("UPDATE claims SET state='review' WHERE id=$1", [cl.id]);
        await notify(c, cl.id, "review");
        return { id: cl.id, state: "review" };
      }),
    ),
  );
  r.post("/claims/:id/decision", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, decision, async (b) => {
        allow(u, "claims", "underwriter");
        const cl = await claim(c, u, req.params.id!);
        check(
          (cl.state === "review" &&
            cl.reviewer === u.id &&
            u.role === "claims") ||
            (cl.state === "appealed" &&
              cl.appeal_reviewer === u.id &&
              u.role === "underwriter"),
          409,
          "Decision requires assigned reviewer and review state",
        );
        if (b.approve) {
          const docs = await completeness(c, cl.id);
          check(
            cl.identity_verified &&
              docs.evidence > 0 &&
              docs.evidence === docs.reviewed &&
              Number(cl.estimate) > 0,
            409,
            "Complete reviewed evidence and positive estimate required",
          );
        }
        const state = b.approve ? "approved" : "rejected";
        await c.query(
          "INSERT INTO decisions(claim,actor,approved,reason) VALUES($1,$2,$3,$4)",
          [cl.id, u.id, b.approve, b.reason],
        );
        await c.query(
          "UPDATE claim_workflows SET approved_amount=$2 WHERE claim=$1",
          [cl.id, b.approve ? cl.estimate : null],
        );
        await c.query("UPDATE claims SET state=$2 WHERE id=$1", [cl.id, state]);
        await notify(c, cl.id, state);
        return {
          id: cl.id,
          state,
          approved_amount: b.approve ? cl.estimate : null,
        };
      }),
    ),
  );
  r.post("/claims/:id/appeal", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, reason, async (b) => {
        allow(u, "holder");
        const cl = await claim(c, u, req.params.id!);
        check(
          cl.state === "rejected",
          409,
          "Only rejected claims can be appealed",
        );
        await c.query(
          "INSERT INTO claim_appeals(claim,actor,reason) VALUES($1,$2,$3)",
          [cl.id, u.id, b.reason],
        );
        await c.query("UPDATE claims SET state='appealed' WHERE id=$1", [
          cl.id,
        ]);
        await notify(c, cl.id, "appealed");
        return { id: cl.id, state: "appealed" };
      }),
    ),
  );
  r.post("/claims/:id/settlement", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, key.strict(), async (b) => {
        allow(u, "finance");
        const cl = await claim(c, u, req.params.id!);
        const p = await row(
          c,
          "SELECT * FROM payments WHERE claim=$1 FOR UPDATE",
          [cl.id],
        );
        if (p && ["pending", "paid"].includes(p.state)) return p;
        check(
          cl.state === "approved" && Number(cl.approved_amount) > 0,
          409,
          "Approved claim required",
        );
        if (p)
          return row(
            c,
            "UPDATE payments SET state='pending',attempt=attempt+1 WHERE id=$1 RETURNING *",
            [p.id],
          );
        return row(
          c,
          "INSERT INTO payments(claim,request_key,amount,state) VALUES($1,$2,$3,'pending') RETURNING *",
          [cl.id, u.id + ":" + b.request_key, cl.approved_amount],
        );
      }),
    ),
  );
  r.post("/payments/:id/simulate", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, simulation, async (b) => {
        const { p } = await payment(c, u, req.params.id!);
        check(p.state === "pending", 409, "Payment attempt no longer pending");
        const event: PaymentEvent = {
          id: randomUUID(),
          payment: p.id,
          attempt: p.attempt,
          outcome: b.outcome,
          at: new Date().toISOString(),
        };
        const signature = signSandbox("payment", event);
        return {
          ...(await applyEvent(c, u, event, signature)),
          event,
          signature,
        };
      }),
    ),
  );
  r.post("/integrations/payment/webhook", async (req, res) =>
    tx(db, res, (c, u) =>
      applyEvent(
        c,
        u,
        input(paymentEvent, req.body),
        req.get("x-sandbox-signature") ?? "",
      ),
    ),
  );
  r.get("/integrations/notifications", async (_, res) => {
    if (res.locals.user.role !== "admin") {
      res.status(403).json({ error: "Access denied" });
      return;
    }
    res.json(
      (
        await db.query(
          "SELECT id,claim,event,channel,state,attempts,created_at FROM notification_outbox ORDER BY created_at DESC,id LIMIT 100",
        )
      ).rows,
    );
  });
  r.post("/integrations/notifications/:id/deliver", async (req, res) =>
    tx(db, res, (c, u) =>
      once(c, u, req, notification, async (b) => {
        allow(u, "admin");
        check(
          uuid.safeParse(req.params.id).success,
          400,
          "Invalid notification ID",
        );
        const item = await row(
          c,
          "SELECT * FROM notification_outbox WHERE id=$1 FOR UPDATE",
          [req.params.id],
        );
        check(item, 404, "Notification unavailable");
        if (item.state === "sent")
          return { id: item.id, state: item.state, attempts: item.attempts };
        const envelope = {
          id: item.id,
          claim: item.claim,
          event: item.event,
          channel: item.channel,
          attempt: item.attempts + 1,
          outcome: b.outcome,
        };
        const signature = signSandbox("notification", envelope);
        check(
          validSignature("notification", envelope, signature),
          409,
          "Invalid sandbox signature",
        );
        return row(
          c,
          "UPDATE notification_outbox SET state=$2,attempts=attempts+1,last_signature=$3 WHERE id=$1 RETURNING id,state,attempts",
          [item.id, b.outcome, signature],
        );
      }),
    ),
  );
  return r;
}
