import { z } from "zod";
import { serviceOrigin } from "./config.js";

const decimal = z.string().regex(/^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$/);
const rating = z
  .object({
    eligible: z.boolean(),
    reasons: z.array(z.string()),
    rule_version: z.string().regex(/^sandbox-rate-v[1-9][0-9]*$/),
    premium: decimal.nullable(),
    breakdown: z
      .object({
        annual_rate: z.string(),
        base_premium: decimal,
        discount_fraction: z.string(),
        discount_amount: decimal,
        minimum_premium: decimal,
        minimum_applied: z.boolean(),
      })
      .nullable(),
  })
  .refine((r) =>
    r.eligible
      ? r.premium !== null &&
        Number(r.premium) > 0 &&
        r.breakdown !== null &&
        r.reasons.length === 0
      : r.premium === null && r.breakdown === null && r.reasons.length > 0,
  );
const claim = z.object({
  eligible: z.boolean(),
  reasons: z.array(z.string()),
  estimated_amount: decimal,
  amount: decimal,
  limit: decimal,
  deductible: decimal,
  terms_effective: z.iso.date(),
  rule_version: z.literal("sandbox-claim-v1"),
  advisory: z.literal(true),
});
const counters = z.record(z.string(), z.number().int().nonnegative());
const report = z.object({
  total: z.number().int().nonnegative(),
  by_state: counters,
  by_product: counters,
  total_reported: decimal,
  decided_count: z.number().int().nonnegative(),
  average_first_decision_hours: decimal.nullable(),
  flagged_count: z.number().int().nonnegative(),
  indicator_counts: counters,
  flagged: z.array(
    z.object({ reference: z.string(), indicators: z.array(z.string()) }),
  ),
  rule_version: z.literal("claim-indicators-v1"),
  advisory: z.literal(true),
});

async function post<T>(
  name: "engine" | "analytics",
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const result = await fetch(serviceOrigin(name) + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  });
  if (!result.ok) throw Error("Internal processing service unavailable");
  return schema.parse(await result.json());
}
export const rateQuote = (body: unknown) =>
  post("engine", "/v1/rate", body, rating);
export const estimateClaim = (body: unknown) =>
  post("engine", "/v1/claim-preview", body, claim);
export const claimsReport = (body: unknown) =>
  post("analytics", "/v1/report", body, report);
