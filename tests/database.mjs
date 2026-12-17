import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
test("transactional insurance lifecycle and database protections", async (t) => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const q = (s, args) => db.query(s, args);
  const key = randomUUID();
  try {
    await q("BEGIN");
    const id = async (s, args) =>
      (await q(s + " returning id", args)).rows[0].id;
    const actor = await id(
      "insert into parties(display_name) values ('Demo holder')",
    );
    const policy = await id(
      "insert into policies(number,holder,product,starts,ends,status) values($1,$2,'AUTO','2026-01-01','2026-12-31','issued')",
      [key, actor],
    );
    await q("insert into insured values($1,$2)", [policy, actor]);
    await q("insert into premiums values($1,1,100.50,'demo')", [policy]);
    const claim = await id(
      "insert into claims(policy,party,product,coverage_code,amount,loss_date,request_key) values($1,$2,'AUTO','STANDARD',10000,'2026-02-01',$3)",
      [policy, actor, key],
    );
    await q(
      "insert into documents(claim,object_key,sha256) values($1,$2,repeat('a',64))",
      [claim, key],
    );
    await q(
      "insert into decisions(claim,actor,approved,reason) values($1,$2,true,'Test fixture')",
      [claim, actor],
    );
    await q("update claims set state='approved' where id=$1", [claim]);
    const pay =
      "insert into payments(claim,request_key,amount,state) values($1,$2,5000,'pending')";
    await q(pay, [claim, key]);
    assert.equal(
      (
        await q(
          "select id from audit where entity='claims' and record_key->>'id'=$1",
          [claim],
        )
      ).rowCount,
      2,
    );
    async function reject(name, sql, args, code) {
      await t.test(name, async () => {
        await q("savepoint before_check");
        try {
          await assert.rejects(q(sql, args), { code });
        } finally {
          await q("rollback to before_check");
        }
      });
    }
    const quote = await id(
      `INSERT INTO quotes(holder,agent,underwriter,product,coverage_code,starts,ends,limit_amount,deductible,premium,rule_version,requester,request_key,rating_details)
       SELECT h.id,a.id,u.id,'AUTO','STANDARD','2026-01-01','2026-12-31',500000,5000,12375,'sandbox-rate-v2',h.id,$1,'{"annual_rate":"0.025"}'::jsonb
       FROM accounts h CROSS JOIN accounts a CROSS JOIN accounts u
       WHERE h.email='holder@insurecore.example' AND a.email='agent@insurecore.example' AND u.email='underwriter@insurecore.example'`,
      [key],
    );
    await reject(
      "immutable quote premium",
      "UPDATE quotes SET premium=1 WHERE id=$1",
      [quote],
      "P0001",
    );
    await reject(
      "immutable rating breakdown",
      "UPDATE quotes SET rating_details='{}'::jsonb WHERE id=$1",
      [quote],
      "P0001",
    );
    const managedPolicy = await id(
      `INSERT INTO policies(number,holder,product,starts,ends,status)
       SELECT $1,id,'AUTO','2026-01-01','2026-12-31','issued' FROM accounts WHERE email='holder@insurecore.example'`,
      [randomUUID()],
    );
    await q(
      "INSERT INTO insured(policy,party) SELECT id,holder FROM policies WHERE id=$1",
      [managedPolicy],
    );
    const terms = await id(
      "INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible) VALUES($1,'AUTO','STANDARD','2026-01-01',500000,5000)",
      [managedPolicy],
    );
    const managedClaim = await id(
      "INSERT INTO claims(policy,party,product,coverage_code,loss_date,amount,request_key) SELECT id,holder,product,'STANDARD','2026-02-01',10000,$2 FROM policies WHERE id=$1",
      [managedPolicy, randomUUID()],
    );
    await q(
      `INSERT INTO claim_workflows(claim,incident_key,description,reviewer,appeal_reviewer,estimate,rule_version,terms)
      SELECT $1,$2,'Synthetic test',a.id,u.id,5000,'sandbox-claim-v1',$3 FROM accounts a CROSS JOIN accounts u WHERE a.email='claims@insurecore.example' AND u.email='underwriter@insurecore.example'`,
      [managedClaim, randomUUID(), terms],
    );
    await reject(
      "managed claim transition",
      "UPDATE claims SET state='settled' WHERE id=$1",
      [managedClaim],
      "P0001",
    );
    await reject(
      "managed claim amount immutable",
      "UPDATE claims SET amount=100 WHERE id=$1",
      [managedClaim],
      "P0001",
    );
    await reject(
      "claim estimate immutable",
      "UPDATE claim_workflows SET estimate=9999 WHERE claim=$1",
      [managedClaim],
      "P0001",
    );
    const managedPayment = await id(
      "INSERT INTO payments(claim,request_key,amount,state) VALUES($1,$2,5000,'pending')",
      [managedClaim, randomUUID()],
    );
    await reject(
      "settlement amount immutable",
      "UPDATE payments SET amount=1 WHERE id=$1",
      [managedPayment],
      "P0001",
    );
    await reject(
      "invalid settlement attempt",
      "UPDATE payments SET attempt=99 WHERE id=$1",
      [managedPayment],
      "P0001",
    );
    await reject("duplicate payout", pay, [claim, randomUUID()], "23505");
    await reject(
      "invalid dates",
      "update policies set ends='2025-01-01' where id=$1",
      [policy],
      "23514",
    );
    await reject(
      "negative premium",
      "update premiums set amount=-1 where policy=$1",
      [policy],
      "23514",
    );
    await reject(
      "wrong coverage",
      "update claims set coverage_code='INVALID' where id=$1",
      [claim],
      "23503",
    );
    await reject(
      "audit update",
      "update audit set actor='other' where false",
      [],
      "P0001",
    );
    await reject(
      "audit deletion",
      "delete from audit where false",
      [],
      "P0001",
    );
  } finally {
    await q("rollback");
    await db.end();
  }
});
