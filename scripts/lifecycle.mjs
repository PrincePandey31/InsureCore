import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const origin = "http://127.0.0.1:3085";
const users = JSON.parse(fs.readFileSync(".local/demo.json", "utf8"));
let n = 0;
async function call(jar, path, status, body) {
  const r = await fetch(origin + "/api/v1/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      "x-insurecore": "1",
      "content-type": "application/json",
      cookie: Object.entries(jar)
        .map(([k, v]) => k + "=" + v)
        .join("; "),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await r.json();
  assert.ok(
    [status].flat().includes(r.status),
    path + " returned " + r.status + " " + JSON.stringify(data),
  );
  for (const val of r.headers.getSetCookie()) {
    const [k, v] = val.split(";")[0].split("=");
    jar[k] = v;
  }
  n++;
  return { data, status: r.status };
}
async function login(name) {
  const jar = {};
  await call(
    jar,
    "auth/login",
    200,
    users.find((u) => u.email === name + "@insurecore.example"),
  );
  return jar;
}
const [holder, agent, underwriter, second, claims, finance, admin] =
  await Promise.all(
    [
      "holder",
      "agent",
      "underwriter",
      "second",
      "claims",
      "finance",
      "admin",
    ].map(login),
  );
const day = (days) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const req = {
  product: "AUTO",
  coverage_code: "STANDARD",
  starts: day(1),
  request_key: randomUUID(),
};
const dec = { approve: true, reason: "Synthetic underwriting review" };
await call({}, "quotes", 401);
await call(holder, "quotes", 400, { ...req, starts: day(-2) });
await call(holder, "quotes", 400, { ...req, product: "UNKNOWN" });
await call(claims, "quotes", 403, req);
const customers = (await call(agent, "customers", 200)).data;
const customer = customers.find((c) => c.email === "holder@insurecore.example");
assert.ok(customer);
const secondId = (await call(second, "me", 200)).data.id;
await call(agent, "quotes", 404, {
  ...req,
  holder: customers.some((c) => c.id === secondId) ? randomUUID() : secondId,
});
await call(holder, "quotes", 403, { ...req, holder: secondId });
const q = (await call(agent, "quotes", 200, { ...req, holder: customer.id }))
  .data;
assert.equal(q.premium, "10000.00");
assert.equal(
  (await call(agent, "quotes", 200, { ...req, holder: customer.id })).data.id,
  q.id,
);
await call(agent, "quotes", 409, {
  ...req,
  product: "HOME",
  holder: customer.id,
});
assert.ok(!(await call(second, "quotes", 200)).data.some((x) => x.id === q.id));
await call(second, "quotes/" + q.id + "/issue", 404, {});
await call(holder, "quotes/" + q.id + "/issue", 409, {});
await call(agent, "quotes/" + q.id + "/decision", 403, dec);
await call(admin, "quotes/" + q.id + "/decision", 403, dec);
const decisions = await Promise.all([
  call(underwriter, "quotes/" + q.id + "/decision", [200, 409], dec),
  call(underwriter, "quotes/" + q.id + "/decision", [200, 409], dec),
]);
assert.deepEqual(decisions.map((x) => x.status).sort(), [200, 409]);
const issued = await Promise.all([
  call(holder, "quotes/" + q.id + "/issue", 200, {}),
  call(agent, "quotes/" + q.id + "/issue", 200, {}),
]);
const p = issued[0].data.policy;
assert.equal(p, issued[1].data.policy);
for (const jar of [holder, agent, underwriter, claims, finance])
  assert.ok((await call(jar, "policies", 200)).data.some((x) => x.id === p));
assert.ok(!(await call(second, "policies", 200)).data.some((x) => x.id === p));
console.log("PASS quote pricing, scope, approval and concurrent issuance");
const rejected = (
  await call(holder, "quotes", 200, { ...req, request_key: randomUUID() })
).data;
await call(underwriter, "quotes/" + rejected.id + "/decision", 200, {
  approve: false,
  reason: "Synthetic rejection",
});
await call(holder, "quotes/" + rejected.id + "/issue", 409, {});
const ebody = {
  effective: day(2),
  deductible: "2500",
  reason: "Synthetic deductible change",
  request_key: randomUUID(),
};
await call(second, "policies/" + p + "/endorsements", 404, ebody);
await call(holder, "policies/" + p + "/endorsements", 400, {
  ...ebody,
  effective: day(0),
});
await call(holder, "policies/" + p + "/endorsements", 400, {
  ...ebody,
  deductible: "500000",
});
const e = (await call(holder, "policies/" + p + "/endorsements", 200, ebody))
  .data;
assert.equal(
  (await call(holder, "policies/" + p + "/endorsements", 200, ebody)).data.id,
  e.id,
);
await call(holder, "policies/" + p + "/endorsements", 409, {
  ...ebody,
  request_key: randomUUID(),
});
await call(agent, "endorsements/" + e.id + "/decision", 403, dec);
await call(underwriter, "endorsements/" + e.id + "/decision", 200, dec);
await call(underwriter, "endorsements/" + e.id + "/decision", 409, dec);
const coverage = (await call(holder, "policies", 200)).data.find(
  (x) => x.id === p,
);
assert.equal(coverage.terms.length, 2);
assert.equal(coverage.deductible, "5000.00");
assert.equal(coverage.terms[1].deductible, "2500.00");
console.log("PASS endorsement scope, dates, approvals and historical terms");
await call(second, "policies/" + p + "/renew", 404, {
  request_key: randomUUID(),
});
const renew = { request_key: randomUUID() };
const renewal = (await call(holder, "policies/" + p + "/renew", 200, renew))
  .data;
assert.equal(
  (await call(holder, "policies/" + p + "/renew", 200, renew)).data.id,
  renewal.id,
);
await call(holder, "policies/" + p + "/renew", 409, {
  request_key: randomUUID(),
});
await call(underwriter, "quotes/" + renewal.id + "/decision", 200, dec);
const newPolicy = (
  await call(holder, "quotes/" + renewal.id + "/issue", 200, {})
).data.policy;
assert.notEqual(newPolicy, p);
const list = (await call(holder, "policies", 200)).data;
const prev = list.find((x) => x.id === p),
  next = list.find((x) => x.id === newPolicy);
assert.equal(Date.parse(next.start_date) - Date.parse(prev.end_date), 86400000);
assert.ok(
  (await call(admin, "audit", 200)).data.some((x) => x.entity === "quotes"),
);
console.log("PASS rejection, renewal and audited lifecycle");
for (const jar of [holder, agent, underwriter, second, claims, finance, admin])
  await call(jar, "auth/logout", 200, {});
console.log(n + " lifecycle HTTP checks passed.");
