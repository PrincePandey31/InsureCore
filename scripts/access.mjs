import assert from "node:assert/strict";
import fs from "node:fs";
const origin = "http://127.0.0.1:3085";
const users = JSON.parse(fs.readFileSync(".local/demo.json", "utf8"));
const credentials = (name) => users.find((u) => u.email.startsWith(name + "@"));
let checks = 0;
async function call(jar, path, status, body, source = origin) {
  const headers = {
    origin: source,
    "x-insurecore": "1",
    "content-type": "application/json",
    cookie: Object.entries(jar)
      .map(([k, v]) => k + "=" + v)
      .join("; "),
  };
  const r = await fetch(origin + "/api/v1/" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(
    r.status,
    status,
    path + " expected " + status + " received " + r.status,
  );
  for (const c of r.headers.getSetCookie()) {
    assert.match(c, /HttpOnly/i);
    assert.match(c, /SameSite=Strict/i);
    const [k, v] = c.split(";")[0].split("=");
    jar[k] = v;
  }
  checks++;
  return r.headers.get("content-type")?.includes("application/json")
    ? r.json()
    : r.text();
}
await call({}, "me", 401);
await call({}, "auth/login", 400, {});
await call({}, "auth/login", 403, {}, "https://invalid.example");
await call({}, "auth/login", 401, {
  ...credentials("holder"),
  password: "wrong",
});
const sessions = {};
for (const name of [
  "holder",
  "second",
  "agent",
  "underwriter",
  "claims",
  "finance",
  "admin",
]) {
  const jar = (sessions[name] = {});
  await call(jar, "auth/login", 200, credentials(name));
  const me = await call(jar, "me", 200);
  assert.equal(me.role, name === "second" ? "holder" : name);
  assert.deepEqual(Object.keys(me).sort(), ["email", "id", "role"]);
  const rows = (await call(jar, "records", 200)).filter((r) =>
    ["IC-1001", "IC-1002"].includes(r.number),
  );
  if (name === "admin") assert.equal(rows.length, 0);
  else {
    assert.equal(rows.length, 1);
    assert.equal(rows[0].number, name === "second" ? "IC-1002" : "IC-1001");
    if (["agent", "underwriter", "finance"].includes(name))
      assert.equal(rows[0].document, null);
  }
  console.log("PASS role and record scope", name);
}
const { holder, second, agent, underwriter, claims, finance, admin } = sessions;
const path = async (jar) =>
  "documents/" +
  (await call(jar, "records", 200)).find(
    (r) => r.document && ["IC-1001", "IC-1002"].includes(r.number),
  ).document;
const a = await path(holder),
  b = await path(second);
assert.match(await call(holder, a, 200), /IC-1001/);
await call(holder, b, 404);
await call(second, a, 404);
await call(claims, b, 404);
await call(holder, a, 403, {});
await call(claims, "documents/bad", 400);
for (const jar of [agent, underwriter, finance, admin]) await call(jar, a, 403);
await call(claims, a, 200);
await call(claims, a, 200, {});
await call(claims, a, 200, {});
assert.ok(
  (await call(holder, "records", 200)).find((r) => r.number === "IC-1001")
    .reviewed,
);
await call(holder, "audit", 403);
assert.ok((await call(admin, "audit", 200)).some((e) => e.action === "READ"));
console.log("PASS evidence privacy, review and audit");
await call({ ...holder, ic_access: "invalid" }, "me", 401);
const old = { ...holder };
await call(holder, "auth/refresh", 200, {});
await call(old, "auth/refresh", 401, {});
await call(holder, "me", 200);
const saved = { ...holder };
for (const jar of Object.values(sessions))
  await call(jar, "auth/logout", 200, {});
await call(saved, "me", 401);
await call(saved, "auth/refresh", 401, {});
console.log("PASS token rotation and revocation.");
console.log(checks + " HTTP checks passed.");
