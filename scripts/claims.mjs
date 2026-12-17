import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const origin = "http://127.0.0.1:3085";
const users = JSON.parse(fs.readFileSync(".local/demo.json", "utf8"));
let checks = 0;
async function call(jar, path, status, body, extra = {}) {
  const binary = Buffer.isBuffer(body);
  const r = await fetch(origin + "/api/v1/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      "x-insurecore": "1",
      "content-type": binary ? "application/octet-stream" : "application/json",
      cookie: Object.entries(jar)
        .map(([k, v]) => k + "=" + v)
        .join("; "),
      ...extra,
    },
    body: binary ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const result = r.headers.get("content-type")?.includes("application/json")
    ? await r.json()
    : Buffer.from(await r.arrayBuffer());
  assert.ok(
    [status].flat().includes(r.status),
    path +
      " returned " +
      r.status +
      " " +
      JSON.stringify(
        Buffer.isBuffer(result)
          ? result.toString("utf8").slice(0, 200)
          : result,
      ),
  );
  for (const c of r.headers.getSetCookie()) {
    const [key, value] = c.split(";")[0].split("=");
    jar[key] = value;
  }
  checks++;
  return { result, status: r.status, headers: r.headers };
}
const data = async (...a) => (await call(...a)).result;
const req = (x = {}) => ({ request_key: randomUUID(), ...x });
async function login(name) {
  const jar = {};
  await data(
    jar,
    "auth/login",
    200,
    users.find((u) => u.email === name + "@insurecore.example"),
  );
  return jar;
}
const [holder, second, claims, underwriter, finance, agent, admin] =
  await Promise.all(
    [
      "holder",
      "second",
      "claims",
      "underwriter",
      "finance",
      "agent",
      "admin",
    ].map(login),
  );
const today = new Date().toISOString().slice(0, 10);
const quote = await data(
  holder,
  "quotes",
  200,
  req({ product: "AUTO", coverage_code: "STANDARD", starts: today }),
);
await data(underwriter, "quotes/" + quote.id + "/decision", 200, {
  approve: true,
  reason: "Test workflow policy",
});
const policy = (await data(holder, "quotes/" + quote.id + "/issue", 200, {}))
  .policy;
const report = req({
  policy,
  loss_date: today,
  coverage_code: "STANDARD",
  amount: "12500.50",
  description: "Synthetic workflow incident",
});
await data({}, "claims", 401);
await data(agent, "claims", 403, report);
await data(second, "claims", 404, report);
await data(holder, "claims", 400, {
  ...report,
  request_key: randomUUID(),
  amount: "0",
});
await data(holder, "claims", 400, {
  ...report,
  request_key: randomUUID(),
  loss_date: "2000-01-01",
});
const cl = await data(holder, "claims", 200, report);
assert.equal(cl.estimate, "7500.50");
assert.equal((await data(holder, "claims", 200, report)).id, cl.id);
await data(holder, "claims", 409, { ...report, amount: "14000" });
await data(holder, "claims", 409, { ...report, request_key: randomUUID() });
assert.ok(!(await data(second, "claims", 200)).some((x) => x.id === cl.id));
assert.ok((await data(claims, "claims", 200)).some((x) => x.id === cl.id));
const path = "claims/" + cl.id;
await data(finance, path + "/settlement", 409, req());
await data(claims, path + "/review", 409, req());
const mismatch = await data(
  holder,
  path + "/identity",
  200,
  req({ scenario: "mismatch" }),
);
assert.equal(mismatch.verified, false);
await data(claims, path + "/review", 409, req());
const match = req({ scenario: "match" });
assert.equal(
  (await data(holder, path + "/identity", 200, match)).verified,
  true,
);
assert.equal(
  (await data(holder, path + "/identity", 200, match)).verified,
  true,
);
await data(claims, path + "/review", 409, req());
console.log(
  "PASS submission, eligibility, duplicate prevention, scope and identity mock",
);
const text = Buffer.from("Synthetic evidence fixture\n");
const header = { "x-evidence-type": "text/plain" };
await data(second, path + "/evidence", 404, text, header);
await data(holder, path + "/evidence", 400, text, {
  "x-evidence-type": "text/html",
});
await data(holder, path + "/evidence", 400, Buffer.from([0, 1, 2]), header);
await data(holder, path + "/evidence", 413, Buffer.alloc(1048577, 97), header);
const doc = await data(holder, path + "/evidence", 200, text, header);
assert.equal(
  (await data(holder, path + "/evidence", 200, text, header)).id,
  doc.id,
);
await data(second, "documents/" + doc.id, 404);
await data(agent, "documents/" + doc.id, 403);
await data(underwriter, "documents/" + doc.id, 403);
const file = await call(claims, "documents/" + doc.id, 200);
assert.deepEqual(file.result, text);
assert.match(file.headers.get("content-disposition"), /attachment/);
assert.equal(file.headers.get("x-content-type-options"), "nosniff");
const start = req();
assert.equal(
  (await data(claims, path + "/review", 200, start)).state,
  "review",
);
assert.equal(
  (await data(claims, path + "/review", 200, start)).state,
  "review",
);
await data(
  claims,
  path + "/decision",
  409,
  req({ approve: true, reason: "Incomplete review" }),
);
await data(claims, "documents/" + doc.id, 200, {});
const reject = req({ approve: false, reason: "Synthetic rejection" });
assert.equal(
  (await data(claims, path + "/decision", 200, reject)).state,
  "rejected",
);
assert.equal(
  (await data(claims, path + "/decision", 200, reject)).state,
  "rejected",
);
await data(finance, path + "/settlement", 409, req());
const appeal = req({
  reason: "Synthetic appeal requesting independent review",
});
assert.equal(
  (await data(holder, path + "/appeal", 200, appeal)).state,
  "appealed",
);
assert.equal(
  (await data(holder, path + "/appeal", 200, appeal)).state,
  "appealed",
);
await data(holder, path + "/appeal", 409, req({ reason: "Duplicate appeal" }));
await data(
  claims,
  path + "/decision",
  409,
  req({ approve: true, reason: "Wrong reviewer" }),
);
assert.deepEqual(await data(underwriter, "documents/" + doc.id, 200), text);
const approval = req({ approve: true, reason: "Independent review completed" });
const decisions = await Promise.all([
  call(underwriter, path + "/decision", [200, 409], approval),
  call(
    underwriter,
    path + "/decision",
    [200, 409],
    req({ approve: true, reason: "Concurrent decision" }),
  ),
]);
assert.deepEqual(
  decisions.map((x) => x.status).sort((a, b) => a - b),
  [200, 409],
);
const approved = (await data(holder, "claims", 200)).find(
  (x) => x.id === cl.id,
);
assert.equal(approved.approved_amount, "7500.50");
console.log(
  "PASS protected evidence, completeness, review, rejection and independent appeal decision",
);
await data(holder, path + "/settlement", 403, req());
const [p, p2] = await Promise.all([
  data(finance, path + "/settlement", 200, req()),
  data(finance, path + "/settlement", 200, req()),
]);
assert.equal(p.id, p2.id);
assert.equal(p.amount, "7500.50");
const sim = "payments/" + p.id + "/simulate";
const failure = await data(finance, sim, 200, req({ outcome: "failed" }));
assert.equal(failure.outcome, "failed");
const webhook = "integrations/payment/webhook";
await data(finance, webhook, 403, failure.event, {
  "x-sandbox-signature": "0".repeat(64),
});
await data(
  finance,
  webhook,
  403,
  { ...failure.event, outcome: "paid" },
  { "x-sandbox-signature": failure.signature },
);
assert.equal(
  (
    await data(finance, webhook, 200, failure.event, {
      "x-sandbox-signature": failure.signature,
    })
  ).duplicate,
  true,
);
const retry = await data(finance, path + "/settlement", 200, req());
assert.equal(retry.id, p.id);
assert.equal(retry.attempt, 2);
assert.equal(
  (
    await data(finance, webhook, 200, failure.event, {
      "x-sandbox-signature": failure.signature,
    })
  ).duplicate,
  true,
);
const successRequest = req({ outcome: "paid" });
const success = await data(finance, sim, 200, successRequest);
assert.equal(success.outcome, "paid");
assert.equal(
  (await data(finance, sim, 200, successRequest)).event.id,
  success.event.id,
);
assert.equal(
  (
    await data(finance, webhook, 200, success.event, {
      "x-sandbox-signature": success.signature,
    })
  ).duplicate,
  true,
);
await data(finance, sim, 409, req({ outcome: "paid" }));
const settled = (await data(holder, "claims", 200)).find((x) => x.id === cl.id);
assert.equal(settled.state, "settled");
assert.equal(settled.payment_state, "paid");
await data(
  holder,
  path + "/evidence",
  409,
  Buffer.from("late evidence"),
  header,
);
console.log(
  "PASS settlement concurrency, signed callbacks, failure retry and replay prevention",
);
await data(holder, "integrations/notifications", 403);
const notifications = await data(admin, "integrations/notifications", 200);
const item = notifications.find(
  (x) => x.claim === cl.id && x.channel === "sms",
);
assert.ok(item);
const delivery = "integrations/notifications/" + item.id + "/deliver";
const failed = req({ outcome: "failed" });
assert.equal((await data(admin, delivery, 200, failed)).attempts, 1);
assert.equal((await data(admin, delivery, 200, failed)).attempts, 1);
assert.equal(
  (await data(admin, delivery, 200, req({ outcome: "sent" }))).attempts,
  2,
);
assert.equal(
  (await data(admin, delivery, 200, req({ outcome: "sent" }))).attempts,
  2,
);
assert.ok(
  (await data(admin, "audit", 200)).some(
    (x) => x.entity === "notification_outbox",
  ),
);
for (const jar of [holder, second, claims, underwriter, finance, agent, admin])
  await data(jar, "auth/logout", 200, {});
console.log("PASS email/SMS sandbox retry and audit");
console.log(checks + " claims and integration HTTP checks passed.");
