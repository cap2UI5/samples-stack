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
