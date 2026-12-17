import pg from "pg";
import { access } from "./access.js";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 3000,
});
pool.on("error", () => console.warn("Database unavailable"));
import { createApp } from "./app.js";
import { PrismaClient } from "@prisma/client";
import { createClient } from "redis";
const db = new PrismaClient();
const redis = createClient({
  url: process.env.REDIS_URL,
  disableOfflineQueue: true,
  socket: { connectTimeout: 2000 },
});
redis.on("error", () => console.warn("Redis unavailable"));
void redis.connect().catch(() => console.warn("Redis connection failed"));
function probe(port: number) {
  return async () => {
    const r = await fetch("http://127.0.0.1:" + port + "/ready", {
      signal: AbortSignal.timeout(1800),
    });
    if (!r.ok || (await r.json()).status !== "ready") throw Error();
  };
}
const app = createApp(
  {
    PostgreSQL: () => db.products.count(),
    Redis: () => redis.ping(),
    "Premium engine": probe(8181),
    "Claims analytics": probe(8182),
  },
  (take) =>
    db.products.findMany({
      take,
      where: { active: true },
      orderBy: { code: "asc" },
      select: {
        name: true,
        code: true,
        coverage: {
          where: { code: "STANDARD" },
          select: { limit_amount: true, deductible: true },
        },
      },
    }),
  access(pool, async (key) =>
    Number(
      await redis.eval(
        "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
        { keys: ["ic:login:" + key] },
      ),
    ),
  ),
);
const server = app.listen(5085, "127.0.0.1", () =>
  console.log("API listening on 5085"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    server.close(async () => {
      if (redis.isOpen) redis.destroy();
      await db.$disconnect();
      await pool.end();
    });
  });
