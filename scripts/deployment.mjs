import fs from "node:fs";
import assert from "node:assert/strict";
import {parse} from "yaml";
import {execFileSync} from "node:child_process";
const read=file=>fs.readFileSync(file,"utf8");
const {modules,resources}=parse(read("mta.yaml"));
const router=JSON.parse(read("deployment/router/xs-app.json"));
const bindings=new Set(resources.map(r=>r.name));
for(const m of modules) {
  JSON.parse(read(m.path+"/package.json"));
  for(const p of m.provides||[]) bindings.add(p.name);
}
for(const m of modules)for(const r of m.requires)assert.ok(bindings.has(r.name),r.name);
const api=modules.find(m=>m.name==="stack-api");
assert.deepEqual(api.requires.map(r=>r.name).sort(),["stack-auth","stack-dest","stack-hdi"]);
const dest=modules.find(m=>m.name==="stack-router").requires.find(r=>r.group==="destinations");
assert.equal(dest.properties.forwardAuthToken,true);
assert.equal(router.routes[0].destination,dest.properties.name);
assert.equal(router.routes[0].csrfProtection,true);
assert.equal(router.routes[0].authenticationType,"xsuaa");
const security=JSON.parse(read(resources.find(r=>r.name==="stack-auth").parameters.path));
assert.ok(security.scopes.some(s=>s.name==="$XSAPPNAME.admin"));
for(const [profile,expected] of [["production","xsuaa"],["ias,production","ias"]]){
  const kind=execFileSync(process.execPath,["-e","process.stdout.write(require('@sap/cds').env.requires.auth.kind)"],{
    encoding:"utf8",env:{...process.env,CDS_ENV:profile}
  }).trim();
  assert.equal(kind,expected);
}
console.log("Production build, profiles, services and router checked locally");
