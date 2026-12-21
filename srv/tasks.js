import cds from "@sap/cds";

function titleOf(value, req) {
  if(typeof value !== "string" || !value.trim() || value.length > 120)
    return req.reject(400, "Provide a title of 1 to 120 characters");
  return value.trim();
}

export default class TaskService extends cds.ApplicationService {
  init() {
    this.before(["CREATE","UPDATE"], "Tasks", req => {
      if (req.event === "CREATE" || "title" in req.data) req.data.title = titleOf(req.data.title, req);
    });
    this.on("submit", async req => {
      const row = await this.read("Tasks", req.data.id);
      if (!row) return req.reject(404, "Choose an existing task");
      const api = await cds.connect.to("Workflow");
      const result = await api.post("/v1/workflow-instances", {
        definitionId: process.env.WORKFLOW_DEFINITION || "sample.approval",
        context: { taskId: row.ID, title: row.title }
      });
      if (!result?.id) return req.reject(502,"Workflow returned no instance ID");
      return result.id;
    });
    this.on("suggest", async req => {
      const title = titleOf(req.data.title, req);
      const api = await cds.connect.to("AIChat");
      const version = encodeURIComponent(process.env.AI_API_VERSION || "2024-10-21");
      const result = await api.send("POST","/chat/completions?api-version="+version,
        {messages:[{ role:"system", content:"Suggest one concise task title." },{role:"user",content:title}]},
        {"AI-Resource-Group":process.env.AI_RESOURCE_GROUP || "default"});
      const answer = result?.choices?.[0]?.message?.content;
      if (typeof answer !== "string") return req.reject(502,"No suggestion returned");
      return answer.slice(0,120);
    });
    return super.init();
  }
}
