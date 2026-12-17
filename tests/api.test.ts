import { it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../apps/backend/src/app.js";
const fail = async () => {
  throw Error("private");
};
const app = createApp({ db: async () => true }, async (take) => [{ take }]);
it("liveness includes trace ID", async () => {
  await request(app).get("/health").expect("x-request-id", /.+/).expect(200);
});
it("reports healthy dependencies", async () => {
  await request(app).get("/ready").expect(200);
});
it("limits catalogue", async () => {
  await request(app)
    .get("/api/v1/products?limit=1")
    .expect(200, { data: [{ take: 1 }] });
});
it.each(["0", "51", "1.5", "abc"])("invalid limit %s", async (n) => {
  await request(app)
    .get("/api/v1/products?limit=" + n)
    .expect(400);
});
it("handles dependency failure", async () => {
  const down = createApp({ db: fail }, fail);
  await request(down)
    .get("/ready")
    .expect(503, { status: "degraded", checks: { db: false } });
  const r = await request(down).get("/api/v1/products").expect(503);
  expect(r.text).not.toContain("private");
});
