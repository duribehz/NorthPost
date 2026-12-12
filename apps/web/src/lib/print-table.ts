function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export type PrintColumn = { header: string; align?: "right" };

/**
 * Imprime una tabla en una hoja limpia, sin el resto de la app. Una celda puede tener varios
 * renglones: cada elemento del arreglo va en su propia línea.
 */
export function printTable({
  title,
  subtitle,
  columns,
  rows,
}: {
  title: string;
  subtitle?: string;
  columns: PrintColumn[];
  rows: (string | string[])[][];
}) {
  const win = window.open("", "_blank", "width=900,height=900");
  if (!win) return;
  const align = (index: number) => (columns[index]?.align === "right" ? ' class="n"' : "");
  const cell = (value: string | string[]) =>
    (Array.isArray(value) ? value : [value]).map(escapeHtml).join("<br>");
  const head = columns.map(
    (column, index) => `<th${align(index)}>${escapeHtml(column.header)}</th>`,
  );
  const body = rows.map(
    (row) =>
      `<tr>${row.map((value, index) => `<td${align(index)}>${cell(value)}</td>`).join("")}</tr>`,
  );
  win.document
    .write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
body{font-family:system-ui,sans-serif;color:#09090b;margin:32px}
h1{font-size:20px;margin:0 0 4px}p{color:#71717b;font-size:13px;margin:0 0 20px}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;color:#71717b;font-weight:500;background:#f4f4f5}
th,td{padding:8px 10px;border-bottom:1px solid #e4e4e7;vertical-align:top}.n{text-align:right}
tr{break-inside:avoid}
</style></head><body><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}
<table><thead><tr>${head.join("")}</tr></thead><tbody>${body.join("")}</tbody></table></body></html>`);
  win.document.close();
  win.focus();
  win.print();
}
