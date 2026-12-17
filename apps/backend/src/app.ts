import express from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export type Checks = Record<string, () => Promise<unknown>>;
export function createApp(
  checks: Checks,
  products: (take: number) => Promise<unknown[]>,
  security?: express.Router,
) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const id = randomUUID(),
      start = Date.now();
    res.set({
      "X-Request-ID": id,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.on("finish", () =>
      console.log(
        JSON.stringify({
          id,
          route: req.route?.path ?? "unknown",
          status: res.statusCode,
          ms: Date.now() - start,
        }),
      ),
    );
    next();
  });
  app.get("/health", (_, res) => {
    res.json({ status: "ok", service: "api" });
  });
  app.get("/ready", async (_, res) => {
    const states = await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        let timer: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            check(),
            new Promise((_, reject) => {
              timer = setTimeout(reject, 2500);
            }),
          ]);
          return [name, true] as const;
        } catch {
          return [name, false] as const;
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    const ok = states.every(([, up]) => up);
    res.status(ok ? 200 : 503).json({
      status: ok ? "ready" : "degraded",
      checks: Object.fromEntries(states),
    });
  });
  app.get("/api/v1/products", async (req, res) => {
    const input = z
      .strictObject({
        limit: z
          .string()
          .regex(/^([1-9]|[1-4][0-9]|50)$/)
          .default("20"),
      })
      .safeParse(req.query);
    if (!input.success) {
      res.status(400).json({ error: "Expected limit from 1 to 50" });
      return;
    }
    res.json({ data: await products(Number(input.data.limit)) });
  });
  if (security) app.use("/api/v1", security);
  app.use((_, res) => {
    res.status(404).json({ error: "Route not found" });
  });
  const unavailable: express.ErrorRequestHandler = (_err, _req, res, _next) => {
    if (_err.status === 400 || _err.status === 413 || _err.status === 415) {
      res.status(_err.status).json({ error: "Invalid request body" });
      return;
    }
    res.status(503).json({ error: "Service unavailable" });
  };
  app.use(unavailable);
  return app;
}
