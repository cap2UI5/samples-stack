// @keywords audit log agent purchase orders
// @summary Administrators review MCP outcomes and purchasing decisions across this tenant.
import cds from "@sap/cds";
import { defineApp, t } from "@cap2ui5/cds-plugin";

defineApp("Z2UI5_CL_CAPS_APP_005", class {
  source = "";
  rows = t.table({ when:"", actor:"", action:"", outcome:"" });
  async main(client) {
    this.rows = [];
    if (!cds.context.user.is("admin")) {
      client.message_box_display({type:"error",text:"Administrator role required"});
      return;
    }
    const { SELECT }=cds.ql;
    const logs = await cds.run(SELECT.from("cap2ui5.AgentLog")
      .columns("createdAt","owner","tool","app","event","outcome").orderBy("createdAt desc").limit(50));
    const decisions = await cds.services.PurchasingService.read("Decisions").orderBy("createdAt desc").limit(50);
    this.rows = [
      ...logs.map(r=>({when:String(r.createdAt),actor:r.owner,action:[r.tool,r.app,r.event].filter(Boolean).join(" "),outcome:r.outcome})),
      ...decisions.map(r=>({when:String(r.createdAt),actor:r.createdBy,action:"Order "+r.orderID,outcome:r.outcome}))
    ].sort((a,b)=>b.when.localeCompare(a.when)).slice(0,50);
    this.source = "Tenant audit · latest 50 entries";
    client.view_display(`<mvc:View xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
      <Page title="cap2UI5 - Activity log" showNavButton="${client.check_app_prev_stack()}" navButtonPress="${client._event_nav_app_leave()}">
        <Button text="Refresh" press="${client._event("REFRESH")}"/>
        <List headerText="${client._bind("source")}" items="${client._bind("rows")}">
          <StandardListItem title="{ACTION}" description="{WHEN} · {ACTOR}" info="{OUTCOME}"/>
        </List>
      </Page></mvc:View>`);
  }
}, {agent:false});
