import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
const compose=["compose","--env-file",".env","--env-file",".env.phase7","-f","compose.phase7.yaml"];
function docker(args){
 const r=spawnSync("docker",args,{encoding:"utf8",windowsHide:true,maxBuffer:4*1024*1024});
 if(r.error||r.status!==0)throw Error("Docker Compose validation failed; inspect Docker Desktop and setup status.");
 return r.stdout.trim();
}
const config=JSON.parse(docker([...compose,"config","--format","json"]));
const services=config.services;
assert.equal(config.name,"insurecore");
assert.equal(config.volumes.pgdata.name,"insurecore_pgdata");
assert.equal(config.networks.data.internal,true);
for(const name of ["db","redis","api","engine","analytics"]){
 assert.ok(!services[name].ports?.length,name+" must not publish ports");
}
const ports=services.web.ports;
assert.equal(ports.length,1);
assert.equal(ports[0].host_ip,"127.0.0.1");
assert.equal(Number(ports[0].published),3085);
assert.equal(Number(ports[0].target),3085);
for(const name of ["api","web","engine","analytics"]){
 const s=services[name];assert.equal(s.read_only,true,name);assert.ok(s.cap_drop.includes("ALL"));assert.ok(s.security_opt.some(v=>v.startsWith("no-new-privileges")));
}
assert.match(services.api.environment.DATABASE_URL,/^postgresql:\/\/insure_runtime:/);
assert.ok(services.api.volumes.some(v=>v.target==="/run/insurecore/signing.key"&&v.read_only));
console.log("PASS resolved Compose configuration, existing data volume, private networks and restricted runtime");
if(process.argv.includes("--running")){
 for(const name of ["db","redis","engine","analytics","api","web"]){
  const id=docker([...compose,"ps","-q",name]);assert.ok(id,name+" not running");
  const actual=JSON.parse(docker(["inspect","--format","{{json .NetworkSettings.Ports}}",id]));
  const published=Object.values(actual??{}).flatMap(v=>v??[]);
  if(name==="web"){assert.equal(published.length,1);assert.equal(published[0].HostIp,"127.0.0.1");assert.equal(Number(published[0].HostPort),3085)}
  else assert.equal(published.length,0,name+" exposed unexpectedly");
  assert.equal(docker(["inspect","--format","{{.State.Health.Status}}",id]),"healthy",name);
  if(["api","web","engine","analytics"].includes(name)){
   assert.equal(docker(["inspect","--format","{{.HostConfig.ReadonlyRootfs}}",id]),"true");
   const user=docker(["inspect","--format","{{.Config.User}}",id]);assert.ok(user&&!/^(0|root)(:|$)/.test(user),name+" must run non-root");
  }
  console.log("PASS healthy container and port isolation",name);
 }
}
