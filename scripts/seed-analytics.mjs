import pg from "pg";
import { digest } from "../apps/backend/src/password.ts";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(258232)");
  const q = async (s, args) => (await db.query(s, args)).rows[0];
  const actor = await q(
    "SELECT id FROM accounts WHERE email='claims@insurecore.example' AND role='claims'",
  );
  const holder = await q(
    "SELECT id FROM accounts WHERE email='holder@insurecore.example' AND role='holder'",
  );
  const existing = await q(
    "SELECT id FROM policies WHERE number='IC-ANALYTICS-1'",
  );
  if (!existing) {
    const p = await q(
      "INSERT INTO policies(number,holder,product,starts,ends,status) VALUES('IC-ANALYTICS-1',$1,'HOME',current_date-60,current_date+304,'issued') RETURNING id",
      [holder.id],
    );
    await q("INSERT INTO insured VALUES($1,$2)", [p.id, holder.id]);
    await q(
      "INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible) SELECT p.id,c.product,c.code,p.starts,c.limit_amount,c.deductible FROM policies p JOIN coverage c ON c.product=p.product AND c.code='STANDARD' WHERE p.id=$1",
      [p.id],
    );
    await q(
      "INSERT INTO assignments(policy,staff) SELECT $1,id FROM accounts WHERE email IN ('agent@insurecore.example','claims@insurecore.example','underwriter@insurecore.example','finance@insurecore.example')",
      [p.id],
    );
    for (const [key, state, amount, age, lossAge, decisionHours] of [
      ["A", "approved", 45000, 20, 21, 24],
      ["B", "rejected", 2500000, 15, 16, 72],
      ["C", "review", 18000, 10, 12, null],
      ["D", "submitted", 19000, 8, 12, null],
    ]) {
      const claim = await q(
        "INSERT INTO claims(policy,party,product,coverage_code,loss_date,amount,state,request_key,created_at) VALUES($1,$2,'HOME','STANDARD',current_date-$3::int,$4,$5,$6,now()-($7::int*interval '1 day')) RETURNING id,created_at",
        [p.id, holder.id, lossAge, amount, state, "ANALYTICS-" + key, age],
      );
      if (decisionHours !== null)
        await q(
          "INSERT INTO decisions(claim,actor,approved,reason,decided_at) VALUES($1,$2,$3,'Synthetic analytics fixture',$4::timestamptz+$5::int*interval '1 hour')",
          [
            claim.id,
            actor.id,
            state === "approved",
            claim.created_at,
            decisionHours,
          ],
        );
      if (key === "A")
        await q(
          "INSERT INTO documents(claim,object_key,sha256) VALUES($1,'fixture/IC-ANALYTICS-1',$2)",
          [claim.id, digest("Synthetic incident notice for IC-ANALYTICS-1")],
        );
    }
  }
  await db.query("COMMIT");
  console.log(
    "Synthetic analytics fixtures ready (existing records preserved).",
  );
} catch (e) {
  await db.query("ROLLBACK");
  throw e;
} finally {
  await db.end();
}
