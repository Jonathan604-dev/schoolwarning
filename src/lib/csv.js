/** Rows of a CSV file. Excel uses ";" instead of "," in some languages. */
export const parseCsv = (text) => {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const separator = [";", "\t", ","].find((c) => firstLine.includes(c)) || ",";
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { row[row.length - 1] += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else row[row.length - 1] += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
};

export const downloadCsv = (fileName, rows) => {
  const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
};
