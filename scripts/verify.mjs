import assert from "node:assert/strict";
async function get(port, path) {
  const r = await fetch("http://127.0.0.1:" + port + path, {
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok)
    throw Error(
      port + path + " " + r.status + " " + (await r.text()).slice(0, 200),
    );
  return r;
}
if (!process.argv.includes("--container")) for (const port of [8181, 8182, 5085]) {
  assert.equal((await (await get(port, "/health")).json()).status, "ok");
  assert.equal((await (await get(port, "/ready")).json()).status, "ready");
  console.log("PASS health and readiness", port);
}
assert.match(await (await get(3085, "/")).text(), /InsureCore/);
const ready = await (await get(3085, "/ready")).json();
assert.equal(ready.status, "ready");
assert.equal(Object.keys(ready.checks).length,4);
assert.ok(Object.values(ready.checks).every(Boolean));
console.log("PASS all four dependencies through the web proxy");
const { data } = await (await get(3085, "/api/v1/products")).json();
for (const code of ["AUTO", "HOME", "TRIP"])
  assert.ok(data.some((p) => p.code === code && p.coverage.length));
console.log("PASS dashboard, proxy and three seeded products");
