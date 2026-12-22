import cds from "@sap/cds";

export default class PurchasingService extends cds.ApplicationService {
  init() {
    const { SELECT, UPDATE, INSERT } = cds.ql;
    this.on("saveOrder", async req => {
      const { id, item, supplier, amount } = req.data;
      if (!item?.trim() || item.length > 100 || !/^[A-Za-z0-9]{1,10}$/.test(supplier || "") ||
          !/^\d{1,11}(\.\d{1,2})?$/.test(String(amount)) || Number(amount)<=0)
        return req.reject(400, "Enter an item, a supplier ID and a positive EUR amount");
      const row = { item:item.trim(), supplier, amount };
      if (id) {
        const updated = await cds.run(UPDATE("stack.Orders").set(row).where({ ID:id, status:"Open" }));
        if (!updated) return req.reject(409,"Choose an open order");
        return id;
      }
      const ID = cds.utils.uuid();
      await cds.run(INSERT.into("stack.Orders").entries({ID,...row,status:"Open"}));
      return ID;
    });
    this.on("deleteOrder", async req => {
      const removed = await cds.run(cds.ql.DELETE.from("stack.Orders").where({ID:req.data.id,status:"Open"}));
      if (!removed) return req.reject(409,"Choose an open order");
      return true;
    });
    this.on("requestApproval", async req => {
      const ID = req.data.id;
      const changed = await cds.run(UPDATE("stack.Orders").set({status:"Pending"}).where({ID,status:"Open"}));
      if (!changed) return req.reject(409,"Choose an open order");
      const row = await cds.run(SELECT.one.from("stack.Orders").where({ID}));
      const api = await cds.connect.to("Workflow");
      const result = await api.post("/v1/workflow-instances", {
        definitionId:process.env.ORDER_WORKFLOW_DEFINITION || "sample.purchase",
        context:{orderID:ID, supplier:row.supplier, item:row.item, amount:String(row.amount), currency:"EUR"}
      });
      if (!result?.id) return req.reject(502,"Missing workflow instance");
      await cds.run(UPDATE("stack.Orders").set({workflow:result.id}).where({ID}));
      await cds.run(INSERT.into("stack.Decisions").entries({orderID:ID,outcome:"Requested",workflow:result.id}));
      return result.id;
    });
    this.on("decide", async req => {
      const {id,approve}=req.data;
      if (typeof approve !== "boolean") return req.reject(400,"Select a decision");
      const outcome=approve?"Approved":"Rejected";
      const changed=await cds.run(UPDATE("stack.Orders").set({status:outcome}).where({ID:id,status:"Pending"}));
      if (!changed) return req.reject(409,"Choose a pending order");
      const row=await cds.run(SELECT.one.from("stack.Orders").where({ID:id}));
      await cds.run(INSERT.into("stack.Decisions").entries({orderID:id,outcome,workflow:row.workflow}));
      return outcome;
    });
    return super.init();
  }
}
