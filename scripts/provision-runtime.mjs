import pg from "pg";
import fs from "node:fs";
import { randomBytes } from "node:crypto";

const role = "insure_runtime";
const file = ".env.phase7";
const reader = [
  "parties", "products", "coverage", "policies", "insured", "premiums",
  "claims", "documents", "decisions", "payments", "audit", "accounts",
  "sessions", "assignments", "evidence_reviews", "quotes", "policy_terms",
  "endorsements", "claim_workflows", "identity_checks", "claim_appeals",
  "evidence_objects", "workflow_requests", "payment_events", "notification_outbox"
];
const insert = [
  "policies", "insured", "premiums", "claims", "documents", "decisions",
  "payments", "audit", "sessions", "assignments", "evidence_reviews", "quotes",
  "policy_terms", "endorsements", "claim_workflows", "identity_checks",
  "claim_appeals", "evidence_objects", "workflow_requests", "payment_events",
  "notification_outbox"
];
const update = {
  policies: "status", // Required by PostgreSQL for SELECT FOR UPDATE on policies.
  claims: "state", sessions: "digest,revoked", quotes: "state,reason,policy",
  endorsements: "state,decision_reason", claim_workflows: "identity_verified,approved_amount",
  payments: "state,attempt", notification_outbox: "state,attempts,last_signature"
};
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(258232)");
  const existing = (await db.query("SELECT oid FROM pg_roles WHERE rolname=$1", [role])).rows[0];
  if (!fs.existsSync(file)) {
    if (existing) throw Error("Runtime role already exists. Restore the original .env.phase7; credentials were not rotated.");
    fs.writeFileSync(file, "RUNTIME_DB_PASSWORD=" + randomBytes(24).toString("hex") + "\n", {flag:"wx",mode:0o600});
  }
  const secret = /^RUNTIME_DB_PASSWORD=([a-f0-9]{48})\r?\n?$/.exec(fs.readFileSync(file, "utf8"))?.[1];
  if (!secret) throw Error("Expected generated .env.phase7 with a 48-character hexadecimal runtime secret.");
  if (existing) {
    const checks = (await db.query(`SELECT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=$1 OR roleid=$1) AS member,
      EXISTS(SELECT 1 FROM pg_class WHERE relowner=$1) OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspowner=$1)
      OR EXISTS(SELECT 1 FROM pg_database WHERE datdba=$1) AS owner`, [existing.oid])).rows[0];
    if (checks.member || checks.owner) throw Error("Runtime role unexpectedly owns objects or has role memberships. Review manually.");
  } else await db.query("CREATE ROLE insure_runtime");
  // The secret is produced by randomBytes, validated as hex above, and never logged.
  await db.query(`ALTER ROLE insure_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD '${secret}'`);
  await db.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
  await db.query("REVOKE ALL ON SCHEMA public FROM insure_runtime");
  await db.query("GRANT USAGE ON SCHEMA public TO insure_runtime");
  await db.query("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM insure_runtime");
  // Also clear any column-level privileges from a prior provisioning.
  const quoteIdent = value => '"' + value.replaceAll('"','""') + '"';
  const columns = (await db.query(`SELECT table_name,array_agg(column_name::text ORDER BY ordinal_position) AS cols
    FROM information_schema.columns WHERE table_schema='public' GROUP BY table_name`)).rows;
  for (const {table_name,cols} of columns)
    await db.query("REVOKE ALL PRIVILEGES ("+cols.map(quoteIdent).join(",")+") ON TABLE public."+quoteIdent(table_name)+" FROM insure_runtime");
  await db.query("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM insure_runtime");
  await db.query("GRANT SELECT ON TABLE " + reader.join(",") + " TO insure_runtime");
  await db.query("GRANT INSERT ON TABLE " + insert.join(",") + " TO insure_runtime");
  for (const [table, cols] of Object.entries(update)) await db.query("GRANT UPDATE ("+cols+") ON "+table+" TO insure_runtime");
  await db.query("GRANT USAGE, SELECT ON SEQUENCE audit_id_seq TO insure_runtime");
  // Grant the named database, not all cluster databases.
  const name = (await db.query("SELECT current_database() AS name")).rows[0].name;
  const quoted = '"' + name.replaceAll('"','""') + '"';
  await db.query("GRANT CONNECT ON DATABASE " + quoted + " TO insure_runtime");
  await db.query("ALTER ROLE insure_runtime IN DATABASE "+quoted+" SET statement_timeout='20s'");
  await db.query("ALTER ROLE insure_runtime IN DATABASE "+quoted+" SET lock_timeout='8s'");
  await db.query("ALTER ROLE insure_runtime IN DATABASE "+quoted+" SET idle_in_transaction_session_timeout='30s'");
  await db.query("COMMIT");
  console.log("Restricted API database role provisioned; owner and demo credentials preserved.");
} catch(e) {
  await db.query("ROLLBACK").catch(()=>{});
  // Do not print SQL or connection configuration (could contain secrets).
  console.error("Runtime role setup failed. Check migrations, .env.phase7 and owner connectivity.", e.code ?? "", e.code ? "" : e.message);
  process.exitCode=1;
} finally { await db.end(); }
