import pg from "pg";
import fs from "node:fs";
import {
  hashPassword,
  randomToken,
  matches,
  digest,
} from "../apps/backend/src/password.ts";
fs.mkdirSync(".local", { recursive: true, mode: 0o700 });
const file = ".local/demo.json";
const roles = [
  "holder",
  "agent",
  "underwriter",
  "claims",
  "finance",
  "admin",
  "second",
];
if (!fs.existsSync(".local/signing.key"))
  fs.writeFileSync(".local/signing.key", randomToken(), {
    flag: "wx",
    mode: 0o600,
  });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  const q = async (s, args) => (await db.query(s, args)).rows[0];
  await q("select pg_advisory_xact_lock(258231)");
  if (!fs.existsSync(file)) {
    if (await q("select id from accounts limit 1"))
      throw Error(
        "Restore the original .local/demo.json before seeding this database.",
      );
    fs.writeFileSync(
      file,
      JSON.stringify(
        roles.map((name) => ({
          email: name + "@insurecore.example",
          password: randomToken().slice(0, 20),
        })),
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
  }
  const accounts = JSON.parse(fs.readFileSync(file, "utf8"));
  const ids = {};
  for (const name of roles) {
    const role = name === "second" ? "holder" : name;
    const { email, password } = accounts.find(
      (a) => a.email === name + "@insurecore.example",
    );
    const found = await q("select * from accounts where email=$1", [email]);
    if (found) {
      if (
        found.role !== role ||
        !(await matches(password, found.password_hash))
      )
        throw Error("Demo records differ. Existing accounts were preserved.");
      ids[name] = found.id;
    } else {
      const { id } = await q(
        "insert into parties(display_name) values($1) returning id",
        ["Demo " + name],
      );
      await q(
        "insert into accounts(id,email,role,password_hash) values($1,$2,$3,$4)",
        [id, email, role, await hashPassword(password)],
      );
      ids[name] = id;
    }
  }
  for (const [name, num] of [
    ["holder", "IC-1001"],
    ["second", "IC-1002"],
  ]) {
    const holder = ids[name];
    if (
      await q("select id from policies where number=$1 and holder=$2", [
        num,
        holder,
      ])
    )
      continue;
    const { id } = await q(
      "insert into policies(number,holder,product,starts,ends,status) values($1,$2,'AUTO',current_date,current_date+364,'issued') returning id",
      [num, holder],
    );
    await q("insert into insured values($1,$2)", [id, holder]);
    const claim = await q(
      "insert into claims(policy,party,product,coverage_code,loss_date,amount,request_key) values($1,$2,'AUTO','STANDARD',current_date,12500,$3) returning id",
      [id, holder, num],
    );
    const body = "Synthetic incident notice for " + num;
    await q("insert into documents(claim,object_key,sha256) values($1,$2,$3)", [
      claim.id,
      "fixture/" + num,
      digest(body),
    ]);
    if (name === "holder")
      for (const role of ["agent", "underwriter", "claims", "finance"])
        await q("insert into assignments values($1,$2)", [id, ids[role]]);
  }
  await q(`INSERT INTO policy_terms(policy,product,coverage_code,effective,limit_amount,deductible)
    SELECT p.id,p.product,c.code,p.starts,c.limit_amount,c.deductible FROM policies p
      JOIN coverage c ON c.product=p.product AND c.code='STANDARD'
    WHERE p.number IN ('IC-1001','IC-1002') ON CONFLICT(policy,effective) DO NOTHING`);
  await q("COMMIT");
  console.log("Demo logins ready in .local/demo.json. Keep this file private.");
} finally {
  await db.end();
}
