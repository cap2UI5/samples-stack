import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

export async function workbook(rows,name="Tasks") {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(name);
  sheet.addRow(["Title","Done"]);
  sheet.getColumn(1).width = 45;
  for (const row of rows) sheet.addRow([row.title, Boolean(row.done)]);
  return Buffer.from(await book.xlsx.writeBuffer());
}

export async function readWorkbook(bytes) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheet = book.getWorksheet("Tasks");
  if (!sheet || sheet.getCell("A1").value !== "Title" || sheet.getCell("B1").value !== "Done" ||
      sheet.rowCount > 101) throw new Error("Expected Tasks sheet with Title, Done and at most 100 tasks");
  const rows = [];
  sheet.eachRow((row, i) => {
    if (i===1) return;
    const [, title, done] = row.values;
    if (typeof title !== "string" || !title.trim() || title.length > 120 || typeof done !== "boolean")
      throw new Error("Invalid task at row "+i);
    rows.push({title:title.trim(), done});
  });
  return rows;
}

export function report(rows,title="Task list") {
  return new Promise((resolve,reject) => {
    const doc = new PDFDocument({size:"A4",margin:48});
    const chunks = [];
    doc.on("data", chunk=>chunks.push(chunk));
    doc.on("end",()=>resolve(Buffer.concat(chunks)));
    doc.on("error",reject);
    doc.fontSize(22).text(title).moveDown();
    for (const row of rows) doc.fontSize(12).text((row.done?"Done":"Open")+"   "+row.title).moveDown(0.5);
    doc.end();
  });
}
