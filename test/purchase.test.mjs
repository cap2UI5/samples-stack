import assert from "node:assert/strict";
import { test } from "node:test";
import { serve, post, messageBox, actions } from "./server.mjs";
const s=serve();
const app="Z2UI5_CL_CAPS_APP_004";
test("order detail, editing, search, workflow, decision, report and audit",async()=>{
  let r=await post(s.url,{app});
  async function act(event,model,args) {
    r=await post(s.url,{app,event,model,args,id:r.id});
    assert.equal(r.status,200,r.text.slice(0,300));
    assert.equal(messageBox(r),undefined,JSON.stringify(messageBox(r)));
    return r.json.MODEL;
  }
  assert.equal((await act("NEXT")).ROWS.length,1);
  assert.equal((await act("SEARCH",{MINIMUM:"10000",OPENONLY:true})).TOTAL,3);
  await act("NEW");
  const scratch=await act("SAVE",{ITEM:"Temporary",SUPPLIER:"1000000",AMOUNT:"22000"});
  const removed=await act("DELETE");
  assert.equal(removed.TOTAL,scratch.TOTAL-1);
  await act("NEW");
  const order=await act("SAVE",{ITEM:"New order",SUPPLIER:"1000000",AMOUNT:"22000"});
  assert.equal(order.ROWS[0].ITEM,"New order");
  await act("DETAIL",{},[order.ROWS[0].ID]);
  assert.match((await act("LOOKUP")).PARTNER,/Inlandskunde/);
  assert.equal((await act("SAVE",{ITEM:"Updated"})).ITEM,"Updated");
  assert.equal((await act("REQUEST")).STATUS,"Pending");
  assert.equal((await act("APPROVE")).STATUS,"Approved");
  const refused=await post(s.url,{app,id:r.id,event:"DELETE"});
  assert.ok(messageBox(refused));
  r=refused;
  const again=await post(s.url,{app,id:r.id,event:"APPROVE"});
  assert.ok(messageBox(again));
  r=again;
  for (const event of ["PDF","EXCEL"]) {
    await act(event);
    assert.ok(JSON.stringify(actions(r)).includes("orders."));
  }
  const audit="Z2UI5_CL_CAPS_APP_005";
  const logs=await post(s.url,{app:audit});
  assert.ok(logs.json.MODEL.ROWS.some(row=>row.OUTCOME==="Approved"));
  const denied=await post(s.url,{app:audit,user:"bob"});
  assert.ok(!denied.json?.MODEL?.ROWS?.length);
  const read=await post(s.url,{app,user:"bob"});
  const edit=await post(s.url,{app,id:read.id,user:"bob",event:"SAVE",model:{ITEM:"Rejected",SUPPLIER:"1000000",AMOUNT:"10"}});
  assert.ok(messageBox(edit)||edit.status===403);
});
