// Local response subset of an OpenAI-compatible deployment on SAP AI Core.
import cds from "@sap/cds";
export default class AIChat extends cds.Service {
  init() {
    this.on("POST", req => ({choices:[{message:{content:"Review "+req.data.messages[1].content}}]}));
    return super.init();
  }
}
