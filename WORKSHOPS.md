# Tasks on CAP

Workshops 003–015 use one [UI5 app](srv/apps/z2ui5_cl_caps_app_003.js)
and one [service](srv/tasks.cds). Work through them independently.
Run `npm install` and `npm start`, then open
[Tasks](http://localhost:4004/sap/bc/z2ui5?app_start=Z2UI5_CL_CAPS_APP_003).
Use alice with a blank password in development. The default database lasts
until you stop the process. Leave credentials unset for offline use.

## 003 · CRUD

Enter a title, create a task, complete it and refresh. Delete removes it immediately.
The app reads the latest 100 rows through TaskService and sends the selected UUID
on each row action. The service validates titles and serves the same rows at
`/odata/v4/task/Tasks`. The table belongs to the tenant and is shared by its users.
See [wire tests](test/samples.test.mjs) and [OData tests](test/tasks.test.mjs).

## 004 · HANA

Run `npm run build:hana`. Inspect `gen/db/src/gen/stack.Tasks.hdbtable`,
`TaskService.Tasks.hdbview` and `cap2ui5.Drafts.hdbtable`. The production
profile uses the HDI container bound to the application. Workshop 008 includes
the database deployer. This build only generates artifacts locally.

## 005 · BTP destinations

Bind Destination service to stack-api. Configure the following names in your
subaccount. Use the OAuth settings supplied by each service for its API.
Keep credentials in the destination. For a local REST simulator supply
`cds_requires_Workflow_credentials={"url":"http://127.0.0.1:5000"}` in
an ignored .env file. Repeat with AIChat and the simulator's deployment URL.
The screen identifies configured endpoints. Calls with credentials can send real data.

| Destination | Base URL or connection | Used by |
|---|---|---|
| S4HANA | S/4HANA host, without the API path | 001 |
| SAP_RFC | RFC destination with connector as described in the README | 002 |
| WORKFLOW | Workflow REST root ending immediately before /v1 | 010 |
| AI_CHAT | OpenAI-compatible deployment URL ending before /chat/completions | 011 |

## 006 · XSUAA roles

Run `node --test test/samples.test.mjs test/tasks.test.mjs` to compare alice
(admin) with bob (reader). In production assign the TaskAdmin role from
[xs-security.json](deployment/xs-security.json) through a role collection.
An authenticated reader can list and export tasks. Only admins may write,
submit a workflow or request a suggestion. The service enforces this for
both UI and OData requests.

## 007 · Fiori launchpad

In SAP Build Work Zone create a URL application pointing at the router
from 008, using the following URL with your host. Choose a new tab.
Create a tile named Tasks, use semantic object StackTask and action manage,
add the app to a page and assign the page and app to your site users.
Verify the tile opens the task list and signs in via XSUAA. Assign the
TaskAdmin role separately to editors.

```text
https://<prefix>.<domain>/sap/bc/z2ui5?app_start=Z2UI5_CL_CAPS_APP_003
```

## 008 · Cloud Foundry template

Use a dedicated sandbox space with Node 24 support, HANA Cloud and service
entitlements. These commands create billable resources. Copy deployment/example.yml
to deployment/space.local.yml and fill in the unique route prefix, CF domain
and deployed task and order workflow IDs. Check the target space and available service plans.
Run from the root, waiting for each service to become ready before pushing.

```sh
cf target
npm run build:hana
cf create-service hana hdi-shared stack-hdi
cf create-service xsuaa application stack-auth -c deployment/xs-security.json
cf create-service destination lite stack-dest
cf services
cf push stack-db --vars-file deployment/space.local.yml --task
cf run-task stack-db --command "npm start" --name deploy-schema
cf tasks stack-db
# Continue after deploy-schema has succeeded
cf push stack-api --vars-file deployment/space.local.yml
cf push stack-router --vars-file deployment/space.local.yml
```

The [manifest](manifest.yml) shares the XSUAA binding and
forwards the user token through the [router](deployment/router/xs-app.json).
Smoke-test the router as a reader and an admin. This single-tenant template
requires validation in your landscape. No cloud deployment runs in CI.

## 009 · Tenant isolation

Run `node --test test/tenant.test.mjs`. The mtx profile subscribes two local
tenants through the deployment service. Alice creates a task in t1. Erin in
t2 sees no tasks. The test removes the temporary databases afterwards.
A productive SaaS deployment also needs tenant provisioning and routing.

## 010 · SAP Build Process Automation

Click Request approval once. The mock returns mock- followed by the UUID.
For a real instance set WORKFLOW_DEFINITION to your deployed process definition ID
and configure WORKFLOW. [TaskService](srv/tasks.js) posts taskId and title
as the process context. Match those fields to your process input before trying
the [workflow start API](https://help.sap.com/docs/workflow-capability/workflow-cloud-foundry/implement-workflow-instance-start).
Each click starts an independent instance. Reconcile uncertain outcomes before retrying.

## 011 · SAP AI Core

Type invoices and click Suggest title. The mock returns Review invoices.
Edit the suggestion before creating the task. Configure AI_CHAT for a compatible
deployment and set AI_RESOURCE_GROUP and AI_API_VERSION to the deployed values.
Only use titles approved for that service. The [REST tests](test/remote.test.mjs)
check both outbound request bodies and the resource group against a local HTTP server.

## 012 · MCP with human approval

Use `npm run start:assistant` instead of npm start. Connect a local MCP client
using Streamable HTTP at http://localhost:4004/rest/root/z2ui5/mcp with alice's
development credentials. Call app_start with app Z2UI5_CL_CAPS_APP_003,
then app_act with that session and event CREATE. Open the returned link as
the same user and enter the title yourself. The agent cannot create, complete,
submit or send text to AI. Delete and downloads are forbidden to the agent.
Run `node --test test/assistant.test.mjs` to verify that no row was created.

## 013 · PostgreSQL and scaling

Use a disposable empty PostgreSQL database for the workshop. Configure
CDS_REQUIRES_DB_CREDENTIALS_HOST, PORT, USER, PASSWORD and DATABASE (each
with the same CDS_REQUIRES_DB_CREDENTIALS_ prefix) in the environment.
The deployment includes mock tables for 001. Tests write to the database.

```sh
npx cds deploy --profile pg --with-mocks
npm run test:pg
npx cds serve --profile pg --with-mocks
```

For two processes, run the last command again with PORT=4005 and the same
database. Create in one, refresh in the other. The CF manifest already uses
two API instances sharing HANA. Inspect them with `cf app stack-api` and
adjust with `cf scale stack-api -i 3` if appropriate for the space quota.

## 014 · Excel

Click Excel to export. For a trusted local workbook use
`npm run import:tasks -- /path/to/tasks.xlsx` against the default dev server.
Keep a Tasks sheet with Title (text) and Done (boolean), at most 100 records.
The importer creates new records in one OData change set. Re-importing duplicates them.

## 015 · PDF

Click PDF. The report lists each visible task and its open or completed status.
[The generator](srv/export.js) uses the built-in PDF font. Embed a font with the
required glyphs before using other scripts.

## Purchase approvals

Use Node 22+, install dependencies and run `npm run start:assistant` with
development mocks. Open [Orders](http://localhost:4004/rest/root/z2ui5?app_start=Z2UI5_CL_CAPS_APP_004)
as alice. Filter open orders above EUR 10,000, open a row and look up its
supplier. Try Suggest title before saving. Excel and PDF cover the current page.
Request approval and approve the pending order. Refresh the
[audit viewer](http://localhost:4004/rest/root/z2ui5?app_start=Z2UI5_CL_CAPS_APP_005)
to see the last 50 agent outcomes and order decisions combined.

![Audit viewer showing the order history](docs/audit.png)

| Operation | Signed-in reader | Admin | Agent on behalf of an admin |
| --- | --- | --- | --- |
| Search, page, select | Yes | Yes | Yes |
| Save, submit, approve, reject | No | Yes | Hand over to browser |
| Export current page | Yes | Yes | Denied |
| Read audit history | No | Yes | Use the admin UI |

The assistant test calls MCP, resumes the returned draft in the same user's
UI session and checks that only a human request changes the order. The
sample permits one admin to request and decide. Enforce separation of duties
and reconcile external workflow results before using this design in production.
The demo records the decision in CAP and does not complete an external inbox task.

### Deployment rehearsal

Use workshops 005–008. Set `orders` in your local variables file to a workflow
accepting orderID, supplier, item, amount and currency. Check the generated HDI
tables for Orders and Decisions after `npm run build:hana`. Demo rows live
under test/data and are excluded from the production build. Use a fresh database
for each PostgreSQL test run. For Work Zone use the router URL from 007 with
the app names above. Assign TaskAdmin only to reviewers. Confirm reader access,
denied writes and audit access with separate test users. Verify the destination
and instance ID against a sandbox process before allowing real orders.

### Local deployment rehearsal

Run `npm run test:deployment` for the production HANA build, binding graph,
router and authentication profiles. Run `npm test` for local subscriptions
and the purchasing workflow, including deletion of open orders by an admin.
Use `mbt build` from the repository root to assemble the archive.

The MTA targets a dedicated space with XSUAA. Configure the destinations
listed in package.json, workflow definition IDs and a unique xsappname
before deployment. Assign TaskAdmin through a role collection. In Build
Work Zone create a URL tile for the router route followed by
`/rest/root/z2ui5?app_start=Z2UI5_CL_CAPS_APP_004`. Verify ordinary and
admin accounts separately. The optional ias profile checks CAP configuration
only. A switch to IAS needs an identity service binding, router configuration
and explicit role mapping. The dedicated MTA does not provision SaaS tenants.
