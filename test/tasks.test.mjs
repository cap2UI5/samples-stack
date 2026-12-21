import { importTasks } from "../scripts/batch.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { serve } from "./server.mjs";
import { workbook, readWorkbook, report } from "../srv/export.js";
const s=serve();
async function request(path, method="GET", body, user="alice"){
  const res=await fetch(s.url.replace("/rest/root/z2ui5","/odata/v4/task/")+path,{method,headers:{
    Authorization:"Basic "+Buffer.from(user+":").toString("base64"),"Content-Type":"application/json"
  },body:JSON.stringify(body)});
  const text=await res.text();
  return {status:res.status,body:text && JSON.parse(text)};
}

test("task CRUD, roles and both remote mocks",async()=>{
  assert.equal((await request("Tasks","POST",{title:"Review"},"bob")).status,403);
  assert.equal((await request("Tasks","POST",{title:"  "})).status,400);
  const created=await request("Tasks","POST",{title:" Review "});
  assert.equal(created.status,201,JSON.stringify(created.body));
  const id=created.body.ID;
  assert.equal((await request("Tasks("+id+")")).body.title,"Review");
  assert.equal((await request("Tasks("+id+")","PATCH",{done:true})).body.done,true);
  const workflow=await request("submit","POST",{id});
  assert.equal(workflow.body.value,"mock-"+id,JSON.stringify(workflow));
  const suggestion=await request("suggest","POST",{title:"orders"});
  assert.equal(suggestion.body.value,"Review orders",JSON.stringify(suggestion));
  assert.equal((await request("Tasks("+id+")","DELETE")).status,204);
  assert.equal((await request("Tasks("+id+")")).status,404);
});

test("workbook roundtrip and printable report",async()=>{
  const rows=[{title:"Check orders",done:true},{title:"Follow up",done:false}];
  assert.deepEqual(await readWorkbook(await workbook(rows)),rows);
  await assert.rejects(readWorkbook(await workbook([{title:" ",done:true}])),/row 2/);
  assert.equal((await report(rows)).subarray(0,5).toString(),"%PDF-");
});

test("014 Excel import uses one OData change set",async()=>{
  const rows=[{title:"File item",done:true},{title:"Another item",done:false}];
  await importTasks(await readWorkbook(await workbook(rows)),new URL(s.url).origin);
  const items=(await request("Tasks")).body.value.filter(row=>rows.some(item=>item.title===row.title));
  assert.equal(items.length,2);
  for(const item of items) await request("Tasks("+item.ID+")","DELETE");
});
