import { readFileSync } from "node:fs";
import { z } from "zod";

const localOrigins = ["http://127.0.0.1:3085", "http://localhost:3085"];
export function authConfig(env: NodeJS.ProcessEnv = process.env) {
  const secure = env.INSURECORE_SECURE_COOKIES ?? "false";
  if (secure !== "true" && secure !== "false") throw Error("Invalid cookie security setting");
  const origins = (env.INSURECORE_WEB_ORIGINS ?? localOrigins.join(",")).split(",").map(s => s.trim());
  if (!origins.length || origins.some(o => {
    try {
      const u = new URL(o);
      return u.origin !== o || (secure === "true" ? u.protocol !== "https:" : !localOrigins.includes(o));
    } catch { return true; }
  })) throw Error("Invalid web origins: use loopback HTTP or explicitly configured HTTPS with secure cookies");
  return { origins: new Set(origins), secure: secure === "true" };
}
export function readSigningKey(env: NodeJS.ProcessEnv = process.env) {
  const value = readFileSync(env.INSURECORE_SIGNING_KEY_FILE ?? ".local/signing.key", "utf8").trim();
  if (!/^[0-9a-f]{64}$/i.test(value)) throw Error("Invalid signing key");
  return Buffer.from(value, "hex");
}
export const tokenShape = z.string().regex(/^[0-9a-f]{64}$/);
export const sessionClaims = z.object({ sub: z.uuid(), sid: z.uuid() });
export function serviceOrigin(name: "engine" | "analytics") {
  const value = name === "engine" ? process.env.ENGINE_URL ?? "http://127.0.0.1:8181" : process.env.ANALYTICS_URL ?? "http://127.0.0.1:8182";
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== value)
    throw Error("Expected internal service origin");
  return value;
}
