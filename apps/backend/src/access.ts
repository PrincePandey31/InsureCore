import express, { type Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { parse } from "cookie";
import { authConfig, readSigningKey, sessionClaims, tokenShape } from "./config.js";
import { z } from "zod";
import type { Pool } from "pg";
import { matches, randomToken, digest } from "./password.js";
import { lifecycle } from "./policy.js";
import { insights } from "./insights.js";
import { claimsWorkflow } from "./claims.js";
import {dashboard} from "./dashboard.js";
import { createHash } from "node:crypto";

const sid = "ic_access",
  rid = "ic_refresh";
const auth = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});
const fail = (res: Response, status = 401, error = "Sign in required") => {
  res.status(status).json({ error });
};
const scope = `(p.holder=$1 AND $2::text='holder' OR $2::text IN ('agent','underwriter','finance','claims') AND EXISTS
 (SELECT FROM assignments a WHERE a.policy=p.id AND a.staff=$1))`;
export function access(db: Pool, limit: (key: string) => Promise<number>) {
  const router = express.Router();
  const { origins, secure } = authConfig();
  const key = readSigningKey();
  const cookie = { httpOnly: true, secure, sameSite: "strict" as const, path: "/api/v1" };
  async function verifiedSession(token: string | undefined) {
    if (!token || token.length > 4096) return null;
    const verified = await jwtVerify(token, key, {
      algorithms: ["HS256"], issuer: "insurecore", audience: "api",
      requiredClaims: ["sub", "sid", "iat", "exp"],
    }).catch(() => null);
    const parsed = sessionClaims.safeParse(verified?.payload);
    return parsed.success ? parsed.data : null;
  }
  async function issue(
    res: Response,
    id: string,
    account: string,
    refresh: string,
  ) {
    const jwt = await new SignJWT({ sid: id })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(account)
      .setIssuer("insurecore")
      .setAudience("api")
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(key);
    res
      .cookie(sid, jwt, { ...cookie, maxAge: 600000 })
      .cookie(rid, refresh, { ...cookie, maxAge: 28800000 })
      .json({ ok: true });
  }
  router.use((req, res, next) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (!origins.has(req.get("origin") ?? "") ||
        req.get("x-insurecore") !== "1")
    )
      return fail(res, 403, "Origin rejected");
    next();
  });
  router.use(express.json({ limit: "4kb" }));
  router.post("/auth/login", async (req, res) => {
    const input = auth.safeParse(req.body);
    if (!input.success) return fail(res, 400, "Check email and password");
    const { email, password } = input.data;
    if (
      (await limit("ip:" + req.ip)) > 100 ||
      (await limit("email:" + digest(email))) > 12
    )
      return fail(res, 429, "Try again in one minute");
    const user = (
      await db.query(
        "SELECT id,password_hash,enabled FROM accounts WHERE email=$1",
        [email],
      )
    ).rows[0];
    const valid = await matches(
      password,
      user?.password_hash ?? "0".repeat(64) + ":" + "0".repeat(64),
    );
    if (!valid || !user?.enabled) return fail(res, 401, "Invalid credentials");
    const refresh = randomToken();
    const row = await db.query(
      "INSERT INTO sessions(account,digest,expires) VALUES($1,$2,now()+interval '8 hours') RETURNING id",
      [user.id, digest(refresh)],
    );
    await issue(res, row.rows[0].id, user.id, refresh);
  });
  router.post("/auth/refresh", async (req, res) => {
    const old = parse(req.headers.cookie ?? "")[rid];
    if (!tokenShape.safeParse(old).success) return fail(res);
    if ((await limit("refresh:" + req.ip)) > 120) return fail(res, 429, "Try again in one minute");
    const refresh = randomToken();
    const row = (
      await db.query(
        `UPDATE sessions s SET digest=$2 FROM accounts a WHERE a.id=s.account AND a.enabled
    AND s.digest=$1 AND NOT s.revoked AND s.expires>now() RETURNING s.id,s.account`,
        [digest(old!), digest(refresh)],
      )
    ).rows[0];
    if (!row) return fail(res);
    await issue(res, row.id, row.account, refresh);
  });
  router.post("/auth/logout", async (req, res) => {
    const token = parse(req.headers.cookie ?? "")[rid];
    const verified = await verifiedSession(parse(req.headers.cookie ?? "")[sid]);
    if (tokenShape.safeParse(token).success || verified)
      await db.query(
        "UPDATE sessions SET revoked=true WHERE digest=$1 OR (id=$2 AND account=$3)",
        [tokenShape.safeParse(token).success ? digest(token!) : null, verified?.sid ?? null, verified?.sub ?? null],
      );
    res.clearCookie(sid, cookie).clearCookie(rid, cookie).json({ ok: true });
  });
  router.use(async (req, res, next) => {
    const verified = await verifiedSession(parse(req.headers.cookie ?? "")[sid]);
    if (!verified) return fail(res);
    const user = (
      await db.query(
        `SELECT a.id,a.email,a.role FROM accounts a JOIN sessions s ON s.account=a.id
   WHERE a.id=$1 AND s.id=$2 AND a.enabled AND NOT s.revoked AND s.expires>now()`,
        [verified.sub, verified.sid],
      )
    ).rows[0];
    if (!user) return fail(res);
    res.locals.user = user;
    next();
  });
  router.use(lifecycle(db));
  router.use(insights(db));
  router.use(claimsWorkflow(db));
  router.use(dashboard(db));
  router.get("/me", (_, res) => {
    res.json(res.locals.user);
  });
  router.get("/records", async (_, res) => {
    const { id, role } = res.locals.user;
    const result = await db.query(
      `SELECT p.number,p.product,p.status,
    CASE WHEN $2 IN ('claims','holder') THEN d.id END AS document,
    CASE WHEN $2 IN ('claims','holder') THEN r.reviewed_at END AS reviewed
    FROM policies p LEFT JOIN claims c ON c.policy=p.id LEFT JOIN documents d ON d.claim=c.id
    LEFT JOIN evidence_reviews r ON r.document=d.id LEFT JOIN claim_workflows w ON w.claim=c.id WHERE w.claim IS NULL AND ${scope} ORDER BY (p.number IN ('IC-1001','IC-1002')) DESC,p.number LIMIT 50`,
      [id, role],
    );
    res.json(result.rows);
  });
  router.get("/audit", async (_, res) => {
    if (res.locals.user.role !== "admin")
      return fail(res, 403, "Administrator only");
    res.json(
      (
        await db.query(
          "SELECT id,entity,action,actor,occurred_at FROM audit ORDER BY id DESC LIMIT 20",
        )
      ).rows,
    );
  });
  router.all("/documents/:id", async (req, res) => {
    const { id, role } = res.locals.user;
    if (!["GET", "POST"].includes(req.method))
      return fail(res, 405, "Unsupported method");
    if (
      role !== "claims" &&
      !(["holder", "underwriter"].includes(role) && req.method === "GET")
    )
      return fail(res, 403, "Access denied");
    if (!z.uuid().safeParse(req.params.id).success)
      return fail(res, 400, "Invalid identifier");
    const dbh = await db.connect();
    try {
      await dbh.query("BEGIN");
      const doc = (
        await dbh.query(
          `SELECT p.number,d.sha256,d.object_key,c.state,w.claim AS managed,w.reviewer,w.appeal_reviewer,EXISTS(SELECT 1 FROM claim_appeals WHERE claim=c.id) AS appealed_before,o.content,o.media_type FROM documents d JOIN claims c ON c.id=d.claim
    JOIN policies p ON p.id=c.policy LEFT JOIN claim_workflows w ON w.claim=c.id LEFT JOIN evidence_objects o ON o.document=d.id
    WHERE ${scope} AND d.id=$3 AND (d.object_key='fixture/'||p.number OR o.document IS NOT NULL) FOR UPDATE OF c`,
          [id, role, req.params.id],
        )
      ).rows[0];
      if (!doc) {
        await dbh.query("ROLLBACK");
        return fail(res, 404, "Document unavailable");
      }
      if (
        role === "underwriter" &&
        (!doc.managed || doc.appeal_reviewer !== id || !doc.appealed_before)
      ) {
        await dbh.query("ROLLBACK");
        return fail(res, 403, "Access denied");
      }
      const body =
        doc.content ??
        Buffer.from("Synthetic incident notice for " + doc.number);
      if (doc.sha256 !== createHash("sha256").update(body).digest("hex")) {
        await dbh.query("ROLLBACK");
        return fail(res, 409, "Integrity check failed");
      }
      await dbh.query("SELECT set_config('app.actor',$1,true)", [id]);
      if (req.method === "POST") {
        if (
          doc.managed &&
          (doc.reviewer !== id ||
            !["submitted", "review", "appealed"].includes(doc.state))
        ) {
          await dbh.query("ROLLBACK");
          return fail(res, 409, "Evidence review is closed or unassigned");
        }
        await dbh.query(
          "INSERT INTO evidence_reviews(document,reviewer) VALUES($1,$2) ON CONFLICT(document) DO NOTHING",
          [req.params.id, id],
        );
      } else {
        await dbh.query(
          "INSERT INTO audit(entity,action,record_key,actor) VALUES('documents','READ',jsonb_build_object('id',$1::uuid),$2)",
          [req.params.id, id],
        );
      }
      await dbh.query("COMMIT");
      if (req.method === "POST") res.json({ reviewed: true });
      else if (doc.content) {
        const ext: Record<string, string> = {
          "text/plain": "txt",
          "application/pdf": "pdf",
          "image/png": "png",
          "image/jpeg": "jpg",
        };
        res
          .set("X-Content-Type-Options", "nosniff")
          .attachment("claim-evidence." + ext[doc.media_type])
          .type("application/octet-stream")
          .send(body);
      } else res.type("text/plain").send(body.toString("utf8"));
    } catch (error) {
      await dbh.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      dbh.release();
    }
  });
  return router;
}
