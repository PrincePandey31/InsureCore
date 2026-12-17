import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
export const randomToken = () => randomBytes(32).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (e, b) => (e ? reject(e) : resolve(b)),
    ),
  );
}
export async function hashPassword(password: string) {
  const salt = randomToken();
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
export async function matches(password: string, stored: string) {
  if (!/^[0-9a-f]{64}:[0-9a-f]{64}$/.test(stored)) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(
    await derive(password, salt),
    Buffer.from(hash, "hex"),
  );
}
