import assert from "node:assert/strict";
import fs from "node:fs";
const origin="http://127.0.0.1:3085/api/v1/";
const users=JSON.parse(fs.readFileSync(".local/demo.json","utf8"));
async function get(path,jar="",status=200){
 const r=await fetch(origin+path,{headers:{cookie:jar},signal:AbortSignal.timeout(30000)});
 assert.equal(r.status,status,path);
 return r.json();
}
await get("dashboard","",401);
const roles={
 holder:["active","renewing","quote_pending","claims_open"],
 second:["active","renewing","quote_pending","claims_open"],
 agent:["customers","active","quote_pending","quote_approved"],
 underwriter:["quote_pending","endorsements_pending","appeals","active"],
 claims:["claim_submitted","claim_review","claims_open","claim_settled"],
 finance:["settlement_ready","pending_payments","failed_payments","paid_amount"],
 admin:["accounts","active","claims_open","notifications_pending"]
};
for(const [name,keys] of Object.entries(roles)){
 const r=await fetch(origin+"auth/login",{method:"POST",headers:{origin:"http://127.0.0.1:3085","x-insurecore":"1","content-type":"application/json"},body:JSON.stringify(users.find(u=>u.email===name+"@insurecore.example"))});
 assert.equal(r.status,200,name);
 const jar=r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
 const d=await get("dashboard",jar);
 assert.equal(d.role,name==="second"?"holder":name);
 assert.equal(d.scope,name==="admin"?"all":"assigned");
 assert.deepEqual(Object.keys(d.metrics).sort(),keys.sort());
 for(const v of Object.values(d.metrics))assert.ok(Number.isFinite(Number(v))&&Number(v)>=0);
 assert.ok(d.recent.length<=5);
 assert.ok(!JSON.stringify(d).includes("@insurecore.example"));
 if(name==="admin"){assert.deepEqual(d.recent,[]);assert.ok(d.metrics.accounts>=7)}
 else{
  const path=["agent","underwriter"].includes(name)?"quotes":["claims","finance"].includes(name)?"claims":"policies";
  const rows=await get(path,jar);
  // List APIs are capped at 100; compare recent rows when the complete loaded scope is present.
  if(rows.length<100)for(const item of d.recent)assert.ok(rows.some(row=>row.id===item.id),name+" recent scope");
  if(name==="second")assert.ok(!d.recent.some(x=>x.number==="IC-1001"));
  else assert.ok(!d.recent.some(x=>x.number==="IC-1002"));
  if(["agent","underwriter"].includes(name)&&rows.length<100)assert.equal(d.metrics.quote_pending,rows.filter(q=>q.state==="pending").length);
  await get("audit",jar,403);
 }
 console.log("PASS dashboard role and scope",name);
}
console.log("PASS anonymous dashboard denied; seven scoped dashboard sessions");
