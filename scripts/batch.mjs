export async function importTasks(rows, origin = "http://127.0.0.1:4004") {
  if (!rows.length) return;
  const response = await fetch(origin+"/odata/v4/task/$batch", {
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Basic "+Buffer.from("alice:").toString("base64")},
    body:JSON.stringify({requests:rows.map((body,i)=>({id:String(i+1),atomicityGroup:"tasks",method:"POST",
      url:"Tasks",headers:{"Content-Type":"application/json"},body}))})
  });
  if (!response.ok) throw Error(await response.text());
  const {responses}=await response.json();
  if (responses.length!==rows.length || responses.some(r=>r.status>=400)) throw Error("Batch rejected");
}
