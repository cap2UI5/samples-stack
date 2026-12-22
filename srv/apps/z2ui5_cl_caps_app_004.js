// @keywords purchase orders S4 supplier approval workflow AI export MCP
// @summary Search orders by amount, edit one order and request workflow approval.
import cds from "@sap/cds";
import { defineApp, t } from "@cap2ui5/cds-plugin";
import { workbook, report } from "../export.js";

const pageSize = 3;
defineApp("Z2UI5_CL_CAPS_APP_004", class {
  source = "";
  minimum = "0";
  threshold = 0;
  offset = 0;
  total = 0;
  rows = t.table({ id:"", item:"", supplier:"", amount:"", status:"" });
  selected = "";
  item = "";
  supplier = "";
  partner = "";
  amount = "";
  status = "";
  workflow = "";
  detail = false;
  openonly = false;

  async main(client) {
    const srv = cds.services.PurchasingService;
    const event = client.get_event();
    const requires = cds.env.requires;
    this.source = ["API_BUSINESS_PARTNER","Workflow","AIChat"].map(name =>
      requires[name].credentials?.destination || (requires[name].credentials?.url ? name : "the mock of "+name)).join(", ");
    const select = async id => {
      if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) throw Error("Pick an order");
      const row = await srv.read("Orders", id);
      if (!row) throw Error("Order no longer available");
      this.selected = row.ID;
      this.supplier = row.supplier;
      this.item = row.item;
      this.amount = String(row.amount);
      this.status = row.status;
      this.workflow = row.workflow || "";
      this.partner = "";
    };
    try {
      if (event === "SEARCH") {
        if (!/^\d{1,11}$/.test(this.minimum)) throw Error("Use a whole amount in EUR");
        this.threshold = Number(this.minimum);
        this.offset = 0;
      }
      if (event === "NEXT") this.offset += pageSize;
      if (event === "PREVIOUS") this.offset = Math.max(0,this.offset-pageSize);
      if (event === "DETAIL") await select(client.get_event_arg());
      if (event === "NEW") {
        this.selected = this.item = this.amount = this.supplier = this.workflow = this.partner = "";
        this.status = "New";
      }
      if (event === "DELETE") {
        if (!this.selected) throw Error("Select an order first");
        await srv.send("deleteOrder",{id:this.selected});
        this.selected = this.item = this.amount = this.supplier = this.workflow = this.partner = this.status = "";
      }
      if (event === "SAVE") {
        const id = await srv.send("saveOrder",{id:this.selected || null,item:this.item,supplier:this.supplier,amount:this.amount});
        await select(id);
      }
      if (event === "LOOKUP") {
        const s4 = await cds.connect.to("API_BUSINESS_PARTNER");
        const row = await s4.run(cds.ql.SELECT.one.from(s4.entities.A_BusinessPartner)
          .columns("BusinessPartnerFullName").where({BusinessPartner:this.supplier}));
        this.partner = row?.BusinessPartnerFullName || "No match";
      }
      if (event === "SUGGEST") this.item = (await cds.services.TaskService.send("suggest",{title:this.item})).slice(0,100);
      if (["REQUEST","APPROVE","REJECT"].includes(event)) {
        const id = this.selected;
        if (!id) throw Error("Select an order first");
        if (event==="REQUEST") await srv.send("requestApproval",{id});
        else await srv.send("decide",{id,approve:event==="APPROVE"});
        await select(id);
        client.message_toast_display(this.status);
      }
      const where = { amount:{">":this.threshold}, ...(this.openonly ? {status:"Open"} : {}) };
      this.total = Number((await srv.read("Orders").columns("count(*) as total").where(where))[0].total);
      this.offset = Math.min(this.offset,Math.max(0,Math.floor((this.total-1)/pageSize)*pageSize));
      const rows = await srv.read("Orders").where(where).orderBy("amount desc","ID").limit(pageSize,this.offset);
      this.rows = rows.map(r=>({id:r.ID,item:r.item,supplier:r.supplier,amount:Number(r.amount).toFixed(2),status:r.status}));
      if (event==="PDF" || event==="EXCEL") {
        const pdf = event==="PDF";
        const data = rows.map(r=>({title:[r.item,r.supplier,r.amount,"EUR",r.status].join(" · "),done:r.status==="Approved"}));
        const bytes = pdf ? await report(data,"Purchase orders") : await workbook(data,"Orders");
        const mime = pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        client.follow_up_action({val:client.cs_event.download_b64_file,t_arg:["data:"+mime+";base64,"+bytes.toString("base64"),pdf?"orders.pdf":"orders.xlsx"]});
      }
    } catch (e) {
      client.message_box_display({type:"error",text:e.message});
    }
    this.detail = Boolean(this.status);
    const b = key=>client._bind(key);
    const de = {
      Search:"Suchen", "New order":"Neue Bestellung", Previous:"Zurück", Next:"Weiter",
      "Page to Excel":"Excel-Export", "Page to PDF":"PDF-Export", "Look up supplier":"Lieferant suchen",
      "Suggest title":"Titel vorschlagen", Save:"Speichern", "Request approval":"Freigabe anfordern",
      Approve:"Genehmigen", Reject:"Ablehnen", "Delete open order":"Offene Bestellung löschen",
      "Purchase orders":"Bestellungen", "Order workspace":"Bestellverwaltung", "Above EUR":"Über EUR",
      "Open only":"Nur offene", Item:"Artikel", Supplier:"Lieferant", "Supplier ID":"Lieferantennummer",
      "Amount in EUR":"Betrag in EUR", "Order details":"Bestelldetails", Orders:"Bestellungen", matches:"Treffer"
    };
    const label = key => cds.context?.locale?.startsWith("de") ? de[key] || key : key;
    const button = (text,event)=>`<Button text="${label(text)}" press="${client._event(event)}"/>`;
    client.view_display(`<mvc:View xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m" displayBlock="true">
      <Shell><Page title="cap2UI5 - ${label("Purchase orders")}" showNavButton="${client.check_app_prev_stack()}" navButtonPress="${client._event_nav_app_leave()}">
      <VBox class="sapUiResponsiveContentPadding">
        <MessageStrip text="${b("source")}"/>
        <Title text="${label("Order workspace")}" class="sapUiSmallMarginTop"/>
        <FlexBox wrap="Wrap" alignItems="Center"><Label text="${label("Above EUR")}" class="sapUiTinyMarginEnd"/>
          <Input width="9rem" value="${b("minimum")}"/><CheckBox text="${label("Open only")}" selected="${b("openonly")}"/>
          ${button("Search","SEARCH")}${button("New order","NEW")}</FlexBox>
        <Table items="${b("rows")}" headerText="${label("Orders")} · ${b("total")} ${label("matches")}">
          <columns><Column><Text text="${label("Item")}"/></Column><Column><Text text="${label("Supplier")}"/></Column>
          <Column><Text text="EUR"/></Column><Column><Text text="Status"/></Column></columns>
          <items><ColumnListItem type="Navigation" press="${client._event({val:"DETAIL",arg:"${ID}"})}">
            <cells><Text text="{ITEM}"/><Text text="{SUPPLIER}"/><ObjectNumber number="{AMOUNT}"/><ObjectStatus text="{STATUS}"/></cells>
          </ColumnListItem></items></Table>
        <OverflowToolbar>${button("Previous","PREVIOUS")}${button("Next","NEXT")}<ToolbarSpacer/>
          ${button("Page to Excel","EXCEL")}${button("Page to PDF","PDF")}</OverflowToolbar>
        <Panel headerText="${label("Order details")} · ${b("status")}" visible="${b("detail")}">
          <VBox><Label text="${label("Item")}"/><Input value="${b("item")}" maxLength="100"/>
          <Label text="${label("Supplier ID")}"/><Input value="${b("supplier")}" maxLength="10"/><Text text="${b("partner")}"/>
          <Label text="${label("Amount in EUR")}"/><Input value="${b("amount")}"/><Text text="Workflow ${b("workflow")}"/>
          <FlexBox wrap="Wrap">${button("Look up supplier","LOOKUP")}${button("Suggest title","SUGGEST")}
            ${button("Save","SAVE")}${button("Delete open order","DELETE")}${button("Request approval","REQUEST")}
            ${button("Approve","APPROVE")}${button("Reject","REJECT")}</FlexBox></VBox>
        </Panel>
      </VBox></Page></Shell></mvc:View>`);
  }
}, {agent:{ description:"Find purchase orders. Hand decisions to the user.",
  events:{DELETE:"forbidden",SAVE:"confirm",REQUEST:"confirm",APPROVE:"confirm",REJECT:"confirm",SUGGEST:"confirm",LOOKUP:"confirm",EXCEL:"forbidden",PDF:"forbidden"} } });
