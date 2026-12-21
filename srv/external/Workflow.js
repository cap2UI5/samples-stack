// Local response subset for POST /v1/workflow-instances.
import cds from "@sap/cds";
export default class Workflow extends cds.Service {
  init() {
    this.on("POST", req => ({ id:"mock-"+(req.data.context.taskId || req.data.context.orderID) }));
    return super.init();
  }
}
