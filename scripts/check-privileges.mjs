import assert from "node:assert/strict";
import pg from "pg";
const url = new URL(process.env.DATABASE_URL);
url.username = "insure_runtime";
url.password = process.env.RUNTIME_DB_PASSWORD;
const db = new pg.Client({connectionString:String(url)});
await db.connect();
try {
  const {rows:[r]} = await db.query(`SELECT current_user AS role,
    (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls FROM pg_roles WHERE rolname=current_user) AS elevated,
    has_schema_privilege(current_user,'public','CREATE') AS create_schema_object,
    has_table_privilege(current_user,'accounts','UPDATE') AS account_write,
    has_table_privilege(current_user,'audit','UPDATE') AS audit_write,
    has_table_privilege(current_user,'audit','DELETE') AS audit_delete,
    has_table_privilege(current_user,'audit','TRUNCATE') AS audit_truncate,
    has_table_privilege(current_user,'_prisma_migrations','SELECT') AS migration_read,
    has_table_privilege(current_user,'products','SELECT') AS product_read,
    has_column_privilege(current_user,'claims','state','UPDATE') AS claim_update,
    has_column_privilege(current_user,'claims','amount','UPDATE') AS claim_amount_update`);
  assert.equal(r.role,"insure_runtime");
  for(const k of ["elevated","create_schema_object","account_write","audit_write","audit_delete","audit_truncate","migration_read","claim_amount_update"]) assert.equal(r[k],false,k);
  assert.equal(r.product_read,true); assert.equal(r.claim_update,true);
  for(const stmt of [
    "CREATE TABLE public.phase7_forbidden (id int)",
    "UPDATE accounts SET enabled=true WHERE false",
    "DELETE FROM audit WHERE false",
    "TRUNCATE audit",
    "UPDATE claims SET amount=1 WHERE false",
    "SELECT * FROM _prisma_migrations LIMIT 1"
  ]){
    await db.query("BEGIN");
    try { await assert.rejects(db.query(stmt), e=>e.code==="42501",stmt); }
    finally {await db.query("ROLLBACK")}
  }
  assert.ok((await db.query("SELECT count(*)::int AS n FROM products")).rows[0].n>=3);
  console.log("PASS restricted API role, permitted reads and six denied SQL operations");
} finally { await db.end() }
