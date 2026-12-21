import { test } from "node:test";
import assert from "node:assert/strict";
import { serve } from "./server.mjs";

process.env.CDS_ENV = "assistant";
const s = serve();

test("012 agent hands creation to a human without writing a task", async () => {
  const headers = {Authorization:"Basic "+Buffer.from("alice:").toString("base64"),
    "Content-Type":"application/json",Accept:"application/json, text/event-stream"};
  async function call(name,args) {
    const r = await fetch(s.url+"/mcp",{method:"POST",headers,body:JSON.stringify({
      jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}
    })});
    assert.equal(r.status,200);
    const {result} = await r.json();
    return result.content[0].text;
  }
  const app = "Z2UI5_CL_CAPS_APP_003";
  const {session} = JSON.parse(await call("app_start",{app}));
  assert.ok(session);
  const refusal = await call("app_act",{session,event:"CREATE",values:{TITLE:"Pending"}});
  assert.match(refusal,/needs a human/);
  assert.ok(refusal.includes(session));
  const rows = await fetch(new URL("/odata/v4/task/Tasks",s.url),{headers});
  assert.deepEqual((await rows.json()).value,[]);
});

test("agent filters, requests handover, human acts and admin checks both traces", async () => {
  const app="Z2UI5_CL_CAPS_APP_004";
  const headers={Authorization:"Basic "+Buffer.from("alice:").toString("base64"),
    "Content-Type":"application/json",Accept:"application/json, text/event-stream"};
  async function rpc(name,args) {
    const r=await fetch(s.url+"/mcp",{method:"POST",headers,body:JSON.stringify({
      jsonrpc:"2.0",id:2,method:"tools/call",params:{name,arguments:args}
    })});
    const result=(await r.json()).result;
    return result.content[0].text;
  }
  let {session}=JSON.parse(await rpc("app_start",{app}));
  ({session}=JSON.parse(await rpc("app_act",{session,event:"SEARCH",values:{MINIMUM:"10000"}})));
  ({session}=JSON.parse(await rpc("app_act",{session,event:"DETAIL",row:0})));
  const text=await rpc("app_act",{session,event:"REQUEST"});
  assert.match(text,/needs a human/);
  assert.ok(text.includes(session));
  const resumed=await fetch(s.url,{method:"POST",headers,body:JSON.stringify({value:{S_FRONT:{
    ORIGIN:new URL(s.url).origin,PATHNAME:"/rest/root/z2ui5",SEARCH:"",
    HASH:"#/app/"+app+"/"+session,ROUTE:{APP:app,DRAFT:session}
  }}})});
  const state=await resumed.json();
  assert.equal(state.MODEL.MINIMUM,"10000");
  const {post}=await import("./server.mjs");
  const order=state.MODEL.ROWS[0];
  const detail=await post(s.url,{app,id:state.S_FRONT.ID,event:"DETAIL",args:[order.ID]});
  assert.equal(detail.json.MODEL.STATUS,"Open");
  const pending=await post(s.url,{app,id:detail.id,event:"REQUEST"});
  assert.equal(pending.json.MODEL.STATUS,"Pending");
  const result=await post(s.url,{app,id:pending.id,event:"APPROVE"});
  assert.equal(result.json.MODEL.STATUS,"Approved");
  const audit=await post(s.url,{app:"Z2UI5_CL_CAPS_APP_005"});
  for(const outcome of ["confirm","Requested","Approved"])assert.ok(audit.json.MODEL.ROWS.some(row=>row.OUTCOME===outcome),outcome);
});
