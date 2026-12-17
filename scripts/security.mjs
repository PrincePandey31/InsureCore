import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
const origin = "http://127.0.0.1:3085";
const base=origin+"/api/v1/";
const local=JSON.parse(fs.readFileSync(".local/demo.json","utf8"));
const synthetic=local.find(u=>u.email==="second@insurecore.example");
const headers={origin,"x-insurecore":"1","content-type":"application/json"};
const req=(path,opts={})=>fetch(base+path,{...opts,signal:AbortSignal.timeout(30000)});
const post=(path,body,extra={})=>req(path,{method:"POST",headers:{...headers,...extra},body:JSON.stringify(body)});
for(const path of ["/","/ready","/api/v1/me"]){
  const r=await fetch(origin+path);
  assert.equal(r.headers.get("x-content-type-options"),"nosniff",path);
  assert.equal(r.headers.get("x-frame-options"),"DENY",path);
  assert.equal(r.headers.get("referrer-policy"),"no-referrer",path);
  assert.match(r.headers.get("content-security-policy")??"",/frame-ancestors 'none'/,path);
  if(path==="/") assert.ok(!(r.headers.get("content-security-policy")??"").includes("unsafe-eval")||process.env.INSURECORE_ALLOW_DEV_CSP==="1");
  if(path!=="/") assert.match(r.headers.get("cache-control")??"",/no-store/);
  assert.equal(r.headers.get("x-powered-by"),null,path);
}
console.log("PASS security headers, denied framing and no-store API responses");
assert.equal((await post("auth/login",synthetic,{origin:"https://evil.example"})).status,403);
assert.equal((await post("auth/login",synthetic,{"x-insurecore":"0"})).status,403);
assert.equal((await req("auth/login",{method:"PUT",headers:{"content-type":"application/json"},body:"{}"})).status,403);
assert.equal((await post("auth/refresh",{}, {cookie:"ic_refresh=bad"})).status,401);
assert.equal((await req("me",{headers:{cookie:"ic_access=bad"}})).status,401);
// Signed but structurally invalid session identifiers must be rejected before SQL.
const secret=Buffer.from(fs.readFileSync(".local/signing.key","utf8").trim(),"hex");
const malformed=await new SignJWT({sid:"invalid"}).setProtectedHeader({alg:"HS256"}).setSubject("invalid")
  .setIssuer("insurecore").setAudience("api").setIssuedAt().setExpirationTime("1m").sign(secret);
assert.equal((await req("me",{headers:{cookie:"ic_access="+malformed}})).status,401);
console.log("PASS CSRF, missing custom header, malformed refresh and signed malformed JWT rejection");
const signed=await post("auth/login",synthetic);
assert.equal(signed.status,200);
const cookies=signed.headers.getSetCookie();
for(const c of cookies){assert.match(c,/HttpOnly/i);assert.match(c,/SameSite=Strict/i)}
const access=cookies.find(c=>c.startsWith("ic_access=")).split(";")[0];
assert.equal((await req("me",{headers:{cookie:access}})).status,200);
// Logout must revoke the session even when the refresh cookie is absent.
assert.equal((await post("auth/logout",{}, {cookie:access})).status,200);
assert.equal((await req("me",{headers:{cookie:access}})).status,401);
console.log("PASS access-only logout revokes the server-side session");
const bogus={email:"phase7-"+randomUUID()+"@insurecore.example",password:"synthetic"};
for(let i=0;i<13;i++) assert.equal((await post("auth/login",bogus)).status,i===12?429:401,"login rate limit");
console.log("PASS Redis-backed per-account login throttle");
