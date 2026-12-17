import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Pool } from "pg";
import { authConfig, readSigningKey, sessionClaims, tokenShape, serviceOrigin } from "../apps/backend/src/config.js";
import { createApp } from "../apps/backend/src/app.js";
import { access } from "../apps/backend/src/access.js";
import { hashPassword, matches } from "../apps/backend/src/password.js";

afterEach(()=>vi.unstubAllEnvs());
describe("Phase 7 security boundaries",()=>{
 it("only allows known loopback origins without secure cookies",()=>{
  const config=authConfig({});
  expect(config.origins.has("http://127.0.0.1:3085")).toBe(true);
  expect(config.secure).toBe(false);
  expect(()=>authConfig({INSURECORE_WEB_ORIGINS:"http://outside.test"})).toThrow();
  expect(()=>authConfig({INSURECORE_SECURE_COOKIES:"yes"})).toThrow();
 });
 it("requires exact HTTPS origins for secure cookies",()=>{
  const config=authConfig({INSURECORE_WEB_ORIGINS:"https://demo.example",INSURECORE_SECURE_COOKIES:"true"});
  expect(config.secure).toBe(true);
  expect(config.origins.has("https://demo.example.evil.test")).toBe(false);
  for(const origin of ["https://demo.example/", "https://demo.example/path", "http://demo.example", "*", "https://demo.example?x=1"])
   expect(()=>authConfig({INSURECORE_WEB_ORIGINS:origin,INSURECORE_SECURE_COOKIES:"true"})).toThrow();
 });
 it("validates token shapes and signing key",()=>{
  expect(tokenShape.safeParse("a".repeat(64)).success).toBe(true);
  expect(tokenShape.safeParse("x").success).toBe(false);
  expect(sessionClaims.safeParse({sub:"wrong",sid:"wrong"}).success).toBe(false);
  expect(readSigningKey().length).toBe(32);
  expect(()=>readSigningKey({INSURECORE_SIGNING_KEY_FILE:"not-present.key"})).toThrow();
 });
 it("rejects invalid internal service URLs",()=>{
  vi.stubEnv("ENGINE_URL","http://engine:8181/path");
  expect(()=>serviceOrigin("engine")).toThrow();
 });
 it("rejects malformed password records",async()=>{
  expect(await matches("test","invalid")).toBe(false);
 });
 it("sets privacy and anti-framing headers on all API responses",async()=>{
  const res=await request(createApp({},async()=>[])).get("/not-found").expect(404);
  expect(res.headers["cache-control"]).toBe("no-store");
  expect(res.headers["x-content-type-options"]).toBe("nosniff");
  expect(res.headers["x-frame-options"]).toBe("DENY");
  expect(res.headers["referrer-policy"]).toBe("no-referrer");
  expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
 });
 it("uses Secure, HttpOnly, SameSite cookies with HTTPS origin and rejects origin spoofing",async()=>{
  vi.stubEnv("INSURECORE_WEB_ORIGINS","https://demo.example");
  vi.stubEnv("INSURECORE_SECURE_COOKIES","true");
  const id="0f86532f-8d80-4bf5-92de-7df0a80348d1";
  const password="Synthetic-Test-Password";
  const hash=await hashPassword(password);
  const query=vi.fn(async(sql:string)=>({rows:sql.includes("FROM accounts WHERE")?[{id,password_hash:hash,enabled:true}]:[{id}]}));
  const app=createApp({},async()=>[],access({query} as unknown as Pool,async()=>1));
  await request(app).post("/api/v1/auth/login").set("Origin","https://demo.example.evil.test").set("X-InsureCore","1").send({email:"test@example.test",password}).expect(403);
  await request(app).put("/api/v1/auth/login").send({}).expect(403);
  const r=await request(app).post("/api/v1/auth/login").set("Origin","https://demo.example").set("X-InsureCore","1").send({email:"test@example.test",password}).expect(200);
  const cookies=r.headers["set-cookie"] as unknown as string[];
  expect(cookies.length).toBe(2);
  for(const c of cookies) expect(c).toMatch(/HttpOnly; Secure; SameSite=Strict/);
 },15000);
});
