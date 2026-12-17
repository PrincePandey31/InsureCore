import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";
export const paymentEvent = z.strictObject({
  id: z.uuid(),
  payment: z.uuid(),
  attempt: z.number().int().positive(),
  outcome: z.enum(["paid", "failed"]),
  at: z.iso.datetime(),
});
export type PaymentEvent = z.infer<typeof paymentEvent>;
const key = () =>
  Buffer.from(readFileSync(".local/signing.key", "utf8").trim(), "hex");
export function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function signSandbox(domain: string, message: unknown) {
  return createHmac("sha256", key())
    .update("insurecore-sandbox:" + domain + ":" + JSON.stringify(message))
    .digest("hex");
}
export function validSignature(
  domain: string,
  message: unknown,
  signature: string,
) {
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  return timingSafeEqual(
    Buffer.from(signature, "hex"),
    Buffer.from(signSandbox(domain, message), "hex"),
  );
}
export function eventFresh(at: string, now = Date.now()) {
  return Math.abs(now - Date.parse(at)) <= 5 * 60 * 1000;
}
export function evidenceType(buffer: Buffer, kind: string) {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length === 0 ||
    buffer.length > 1048576
  )
    return false;
  if (kind === "text/plain") {
    try {
      const value = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      return (
        !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) &&
        value.trim().length > 0
      );
    } catch {
      return false;
    }
  }
  if (kind === "application/pdf")
    return buffer.subarray(0, 5).toString() === "%PDF-";
  if (kind === "image/png")
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (kind === "image/jpeg")
    return (
      buffer.length >= 4 &&
      buffer[0] === 255 &&
      buffer[1] === 216 &&
      buffer[2] === 255 &&
      buffer.at(-2) === 255 &&
      buffer.at(-1) === 217
    );
  return false;
}
