import { describe, it, expect } from "vitest";
import {
  evidenceType,
  eventFresh,
  signSandbox,
  validSignature,
  fingerprint,
} from "../apps/backend/src/sandbox.js";
describe("sandbox integration validation", () => {
  it("validates signed messages and rejects altered data or another domain", () => {
    const event = { id: "synthetic", amount: "100.00", outcome: "paid" };
    const sig = signSandbox("payment", event);
    expect(validSignature("payment", event, sig)).toBe(true);
    expect(
      validSignature("payment", { ...event, outcome: "failed" }, sig),
    ).toBe(false);
    expect(validSignature("notification", event, sig)).toBe(false);
    expect(validSignature("payment", event, "bad")).toBe(false);
    expect(fingerprint(event)).not.toBe(
      fingerprint({ ...event, outcome: "failed" }),
    );
  });
  it("enforces the five-minute signed callback window", () => {
    const now = Date.parse("2026-12-17T12:00:00Z");
    expect(eventFresh("2026-12-17T11:55:00Z", now)).toBe(true);
    expect(eventFresh("2026-12-17T11:54:59Z", now)).toBe(false);
    expect(eventFresh("2026-12-17T12:05:01Z", now)).toBe(false);
  });
  it("validates allowed evidence types and file size", () => {
    expect(evidenceType(Buffer.from("synthetic text"), "text/plain")).toBe(
      true,
    );
    expect(evidenceType(Buffer.from("%PDF-1.7"), "application/pdf")).toBe(true);
    expect(
      evidenceType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"),
    ).toBe(true);
    expect(
      evidenceType(Buffer.from([255, 216, 255, 0, 255, 217]), "image/jpeg"),
    ).toBe(true);
    expect(evidenceType(Buffer.from("text"), "application/pdf")).toBe(false);
    expect(evidenceType(Buffer.from([0, 1]), "text/plain")).toBe(false);
    expect(evidenceType(Buffer.from("text"), "text/html")).toBe(false);
    expect(evidenceType(Buffer.alloc(1048577, 97), "text/plain")).toBe(false);
  });
});
