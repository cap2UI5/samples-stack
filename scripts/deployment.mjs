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

// Validate generated HANA artifacts and the application that will be staged.
const manifest=JSON.parse(read("package.json"));
const deployed=JSON.parse(read(api.path+"/package.json"));
assert.equal(api.properties.NODE_ENV,"production");
assert.ok(api.parameters.instances>=2);
for(const name of ["@cap-js/hana","@sap/xssec","@cap2ui5/cds-plugin","@cap2ui5/agent"]){
  assert.ok(deployed.dependencies[name],name);
  assert.equal(deployed.dependencies[name],manifest.dependencies[name],"Stale build: "+name);
}
const db=modules.find(m=>m.name==="stack-db");
assert.equal(db.type,"hdb");
assert.equal(db.requires[0].name,"stack-hdi");
for(const table of ["cap2ui5.Drafts","cap2ui5.AgentLog","stack.Orders","stack.Decisions","stack.Tasks"])
  assert.ok(read(db.path+"/src/gen/"+table+".hdbtable").includes("TABLE"),table);
for(const [name,service,plan] of [
  ["stack-auth","xsuaa","application"],["stack-hdi","hana","hdi-shared"],["stack-dest","destination","lite"]
]){
  const item=resources.find(r=>r.name===name);
  assert.equal(item.parameters.service,service);
  assert.equal(item.parameters["service-plan"],plan);
}
assert.equal(router.authenticationMethod,"route");
assert.ok(router.routes.every(r=>r.authenticationType==="xsuaa" && r.csrfProtection===true));
assert.equal(security["tenant-mode"],"dedicated");
assert.ok(security["role-templates"].some(role=>role.name==="TaskAdmin" && role["scope-references"].includes("$XSAPPNAME.admin")));
console.log("HDI tables, production dependencies, dedicated tenant and TaskAdmin role verified");
