// Local workshop only. The sample imports the file into a running dev server.
import fs from "node:fs/promises";
import { readWorkbook } from "../srv/export.js";
import { importTasks } from "./batch.mjs";
const rows = await readWorkbook(await fs.readFile(process.argv[2]));
await importTasks(rows);
console.log("Imported",rows.length,"tasks");
