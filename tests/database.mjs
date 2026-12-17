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
