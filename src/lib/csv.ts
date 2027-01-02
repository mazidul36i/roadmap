/** Builds CSV text: quotes every cell that needs it and doubles inner quotes. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    // Spreadsheets run text that starts like a formula; keep it as text.
    if (typeof v === "string" && /^[=+\-@]/.test(s) && !/^[+-]?\d/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map(r => r.map(cell).join(",")).join("\r\n");
}

/** Saves text as a file through a temporary link. */
export function downloadText(text: string, filename: string, type = "text/csv") {
  // A byte-order mark lets Excel read UTF-8 CSV correctly.
  const url = URL.createObjectURL(new Blob([type === "text/csv" ? "\uFEFF" + text : text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
