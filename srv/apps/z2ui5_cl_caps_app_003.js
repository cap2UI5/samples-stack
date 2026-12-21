// @keywords CRUD HANA XSUAA destinations workflow AI Core agent Excel PDF
// @summary Manage CAP tasks, request a suggestion or approval and export the latest 100 tasks.
import cds from "@sap/cds";
import { defineApp, t, z2ui5_cl_ui5_view_builder } from "@cap2ui5/cds-plugin";
import { workbook, report } from "../export.js";

defineApp("Z2UI5_CL_CAPS_APP_003", class {
  title = "";
  source = "";
  rows = t.table({ id: "", title: "", status: "" });

  async main(client) {
    const srv = cds.services.TaskService;
    const { Tasks } = srv.entities;
    const event = name => client.check_on_event(name);
    try {
      if (event("CREATE")) {
        await srv.create(Tasks).entries({ title: this.title });
        this.title = "";
      } else if (event("SUGGEST")) {
        this.title = await srv.send("suggest", { title: this.title });
      } else if (event("COMPLETE") || event("REMOVE") || event("SUBMIT")) {
        const id = client.get_event_arg();
        if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw Error("Select a task");
        if (event("COMPLETE")) await srv.update(Tasks, id).with({ done: true });
        if (event("REMOVE")) await srv.delete(Tasks, id);
        if (event("SUBMIT")) {
          const instance = await srv.send("submit", { id });
          client.message_toast_display("Workflow " + instance);
        }
      }
      const rows = await srv.read(Tasks).columns("ID","title","done").orderBy("createdAt desc","ID").limit(100);
      this.rows = rows.map(row => ({ id: row.ID, title: row.title, status: row.done ? "Done" : "Open" }));
      if (event("EXCEL") || event("PDF")) {
        const pdf = event("PDF");
        const bytes = pdf ? await report(rows) : await workbook(rows);
        const mime = pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        client.follow_up_action({ val: client.cs_event.download_b64_file,
          t_arg: ["data:" + mime + ";base64," + bytes.toString("base64"), pdf ? "tasks.pdf" : "tasks.xlsx"] });
      }
    } catch (e) {
      client.message_box_display({ type: "error", text: e.message });
    }
    this.source = ["Workflow", "AIChat"].map(name => {
      const c = cds.env.requires[name].credentials;
      return c?.destination || (c?.url ? name + " endpoint" : "the mock of " + name);
    }).join(", ");
    const view = z2ui5_cl_ui5_view_builder.factory()
        .ele({ n: "View", ns: "mvc" })
        .a({ n: "xmlns", v: "sap.m" })
        .a({ n: "xmlns:mvc", v: "sap.ui.core.mvc" })
        .a({ n: "displayBlock", v: "true" });
    const page = view.ele("Shell")
        .ele("Page")
        .a({ n: "title", v: "cap2UI5 - Tasks" })
        .a({ n: "showNavButton", b: client.check_app_prev_stack() })
        .a({ n: "navButtonPress", v: client._event_nav_app_leave() });
    page.ele("MessageStrip")
        .a({ n: "text", v: client._bind("source") });
    page.ele("Input")
        .a({ n: "value", v: client._bind("title") })
        .a({ n: "maxLength", v: "120" })
        .a({ n: "placeholder", v: "Task title" });
    const bar = page.ele("OverflowToolbar");
    for (const [val, label] of Object.entries({ CREATE:"Create", SUGGEST:"Suggest title", REFRESH:"Refresh", EXCEL:"Excel", PDF:"PDF" })) {
      bar.ele("Button")
          .a({ n: "text", v: label })
          .a({ n: "press", v: client._event(val) });
    }
    const row = page.ele("List")
        .a({ n: "items", v: client._bind("rows") })
        .a({ n: "headerText", v: "Latest 100 tasks" })
        .ele("items")
        .ele("CustomListItem")
        .ele("VBox");
    row.ele("ObjectIdentifier")
        .a({ n: "title", v: "{TITLE}" })
        .a({ n: "text", v: "{STATUS}" });
    const buttons = row.ele("OverflowToolbar");
    for (const [val, label] of Object.entries({ COMPLETE:"Complete", SUBMIT:"Request approval", REMOVE:"Delete" })) {
      buttons.ele("Button")
          .a({ n: "text", v: label })
          .a({ n: "press", v: client._event({ val, arg: "${ID}" }) });
    }
    client.view_display(view.stringify());
  }
}, { agent: { description: "Read task status and hand changes to a human", events: {
  CREATE:"confirm", COMPLETE:"confirm", SUBMIT:"confirm", SUGGEST:"confirm",
  REMOVE:"forbidden", PDF:"forbidden", EXCEL:"forbidden"
} } });
