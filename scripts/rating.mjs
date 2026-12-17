import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const origin = "http://127.0.0.1:3085";
const users = JSON.parse(fs.readFileSync(".local/demo.json", "utf8"));
let checks = 0;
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
  const result = await r.json();
  assert.equal(
    r.status,
    status,
    path + " " + r.status + " " + JSON.stringify(result),
  );
  for (const c of r.headers.getSetCookie()) {
    const [key, value] = c.split(";")[0].split("=");
    jar[key] = value;
  }
  checks++;
  return result;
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
const [holder, second, claims, admin, agent] = await Promise.all(
  ["holder", "second", "claims", "admin", "agent"].map(login),
);
const day = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const quote = {
  product: "AUTO",
  coverage_code: "STANDARD",
  starts: day(1),
  request_key: randomUUID(),
};
const q = await call(holder, "quotes", 200, quote);
assert.equal(q.premium, "12375.00");
assert.equal(q.rule_version, "sandbox-rate-v2");
assert.equal(q.rating_details.discount_amount, "125.00");
assert.equal((await call(holder, "quotes", 200, quote)).id, q.id);
assert.equal(
  (
    await call(holder, "quotes", 200, {
      ...quote,
      request_key: randomUUID(),
      product: "HOME",
    })
  ).premium,
  "23880.00",
);
await call(holder, "quotes", 400, {
  ...quote,
  request_key: randomUUID(),
  starts: day(-1),
});
console.log("PASS authoritative Python rates and persisted rule breakdown");
const policies = await call(holder, "policies", 200);
const p = policies.find((p) => p.number === "IC-ANALYTICS-1");
assert.ok(p);
const path = "policies/" + p.id + "/claim-preview";
const loss = {
  amount: "14500.25",
  loss_date: day(0),
  coverage_code: "STANDARD",
};
const estimate = await call(holder, path, 200, loss);
assert.equal(estimate.estimated_amount, "4500.25");
assert.equal(estimate.rule_version, "sandbox-claim-v1");
assert.equal(estimate.advisory, true);
assert.equal((await call(claims, path, 200, loss)).estimated_amount, "4500.25");
await call(second, path, 404, loss);
await call(admin, path, 403, loss);
await call(agent, path, 403, loss);
await call(holder, path, 400, { ...loss, amount: "1.001" });
assert.equal(
  (await call(holder, path, 200, { ...loss, amount: "9000" })).estimated_amount,
  "0.00",
);
assert.equal(
  (await call(holder, path, 200, { ...loss, amount: "3000000" }))
    .estimated_amount,
  "2000000.00",
);
assert.ok(
  (
    await call(holder, path, 200, { ...loss, coverage_code: "MISSING" })
  ).reasons.includes("COVERAGE_MISMATCH"),
);
assert.ok(
  (
    await call(holder, path, 200, { ...loss, loss_date: day(1) })
  ).reasons.includes("FUTURE_LOSS_DATE"),
);
const before = new Date(Date.parse(p.start_date) - 86400000)
  .toISOString()
  .slice(0, 10);
assert.ok(
  (
    await call(holder, path, 200, { ...loss, loss_date: before })
  ).reasons.includes("OUTSIDE_POLICY_TERM"),
);
console.log(
  "PASS claim preview authorization, date eligibility, deductible and capped estimate",
);
const analytic = "analytics/claims?from=" + day(-365) + "&to=" + day(0);
await call({}, analytic, 401);
await call(holder, analytic, 403);
await call(agent, analytic, 403);
await call(claims, "analytics/claims?from=" + day(1), 400);
await call(claims, "analytics/claims?from=invalid", 400);
const a = await call(admin, analytic, 200);
const c = await call(claims, analytic, 200);
assert.ok(a.total >= c.total && c.total >= 4);
assert.ok(c.decided_count >= 2);
assert.ok(c.average_first_decision_hours !== null);
assert.ok(
  c.indicator_counts.ABOVE_COVERAGE_LIMIT >= 1 &&
    c.indicator_counts.REPEATED_LOSS_DATE >= 2,
);
assert.equal(a.flagged, undefined);
assert.ok(c.flagged.every((f) => f.reference && f.indicators.length));
const empty = await call(
  admin,
  "analytics/claims?from=" + day(-365) + "&to=" + day(-365),
  200,
);
assert.equal(empty.total, 0);
assert.equal(empty.average_first_decision_hours, null);
console.log(
  "PASS claim volumes, processing time, review indicators and scoped privacy",
);
for (const jar of [holder, second, claims, admin, agent])
  await call(jar, "auth/logout", 200, {});
console.log(checks + " rating and analytics HTTP checks passed.");
