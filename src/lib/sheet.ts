// Browser-only file helpers: read an uploaded CSV (papaparse) or XLSX (SheetJS), and save files.
// Both libraries load on demand, so they cost nothing until someone uploads.

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export async function readSheetFile(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_FILE_BYTES) throw new Error("File is over 5 MB.");
  if (/\.(xlsx|xlsm|xls|ods)$/.test(name)) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const first = wb.SheetNames[0];
    if (!first) throw new Error("The workbook has no sheets.");
    return XLSX.utils.sheet_to_json<string[]>(wb.Sheets[first], { header: 1, raw: false, defval: "", blankrows: false });
  }
  if (/\.(csv|tsv|txt)$/.test(name) || file.type.startsWith("text/")) {
    const Papa = (await import("papaparse")).default;
    const res = Papa.parse<string[]>(await file.text(), { skipEmptyLines: "greedy" });
    const fatal = res.errors.find((e) => e.type === "Quotes");
    if (fatal) throw new Error(`CSV row ${(fatal.row ?? 0) + 1}: ${fatal.message}`);
    return res.data;
  }
  throw new Error("Upload a .csv or .xlsx file.");
}

export function saveFile(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Write rows to a one-sheet XLSX and download it. */
export async function saveXlsx(name: string, rows: string[][], sheet = "instruments") {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = rows[0]?.map((h) => ({ wch: Math.max(10, Math.min(36, h.length + 4)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet);
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  saveFile(name, out, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
