import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { serve } from "./server.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(),"stack-"));
process.env.CDS_REQUIRES_DB_CREDENTIALS_URL = path.join(dir,"mtx.sqlite");
process.env.CDS_ENV = "mtx";
const s = serve();
after(() => fs.rmSync(dir, { recursive:true, force:true }));

test("009 a task created by t1 is invisible in t2", async () => {
  async function send(user, body, path="/odata/v4/task/Tasks") {
    const r = await fetch(new URL(path,s.url), { method:body?"POST":"GET",
      headers:{ Authorization:"Basic "+Buffer.from(user+":").toString("base64"),"Content-Type":"application/json" },
      body:JSON.stringify(body) });
    assert.ok(r.ok,r.status+" "+(r.ok?"":await r.text()));
    if (r.status !== 204) return r.json();
  }
  for (const tenant of ["t1","t2"]) await send("yves",{tenant},"/-/cds/deployment/subscribe");
  await send("alice",{title:"Private"});
  assert.equal((await send("alice")).value.length,1);
  assert.deepEqual((await send("erin")).value,[]);
});
