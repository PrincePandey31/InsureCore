import { afterEach, describe, expect, it, vi } from "vitest";
import {
  rateQuote,
  estimateClaim,
  claimsReport,
} from "../apps/backend/src/python-services.js";
afterEach(() => vi.unstubAllGlobals());
describe("Python service boundary", () => {
  it("fails closed when pricing service is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("connection refused")),
    );
    await expect(rateQuote({})).rejects.toThrow("connection refused");
  });
  it("rejects a malformed successful rating response", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              eligible: true,
              premium: "0.00",
              rule_version: "sandbox-rate-v2",
              breakdown: null,
              reasons: [],
            }),
          ),
        ),
    );
    await expect(rateQuote({})).rejects.toThrow();
  });
  it("rejects HTTP error and does not invent an estimate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 500 })),
    );
    await expect(estimateClaim({})).rejects.toThrow(
      "Internal processing service unavailable",
    );
  });
  it("rejects malformed analytics", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ total: 3 }))),
    );
    await expect(claimsReport({})).rejects.toThrow();
  });
});
