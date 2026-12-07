// Planilhas em CSV, como o Excel e o LibreOffice em português salvam (vírgula, ponto e vírgula ou tabulação).
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const separator = [";", ",", "\t"].map((item) => ({ item, count: firstLine.split(item).length })).sort((a, b) => b.count - a.count)[0].item;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < clean.length; index++) {
    const char = clean[index];
    if (quoted) {
      if (char === '"' && clean[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && !field) quoted = true;
    else if (char === separator) { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[index + 1] === "\n") index++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

export type SheetRow<T> = { line: number; name: string; values: T | null; errors: string[] };

const key = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** A planilha com o cabeçalho conferido: cada linha lê a coluna pelo nome. `aliases` são os nomes aceitos; o primeiro é o do modelo. */
export function readSheet<F extends string>(
  text: string,
  { aliases, required, maxRows, maxBytes, noun }: { aliases: Record<F, string[]>; required: NoInfer<F>[]; maxRows: number; maxBytes: number; noun: string },
): { problem: string } | { problem: null; lines: { line: number; cell: (field: F) => string }[] } {
  if (text.length > maxBytes) return { problem: `Arquivo grande demais. Divida a planilha em partes de até ${maxRows} ${noun}.` };
  const [header, ...rows] = parseCsv(text);
  if (!header) return { problem: "A planilha está vazia." };
  const names = header.map(key);
  const index = Object.fromEntries(Object.entries<string[]>(aliases).map(([field, options]) => [field, names.findIndex((name) => options.includes(name))])) as Record<F, number>;
  const missing = required.filter((field) => index[field] < 0).map((field) => aliases[field][0]);
  if (missing.length) return { problem: `Faltam colunas na primeira linha: ${missing.join(", ")}. Baixe o modelo para ver os nomes.` };
  if (!rows.length) return { problem: "A planilha só tem o cabeçalho. Preencha a partir da segunda linha." };
  if (rows.length > maxRows) return { problem: `A planilha tem ${rows.length} linhas. Importe no máximo ${maxRows} por vez.` };
  return { problem: null, lines: rows.map((cells, position) => ({ line: position + 2, cell: (field) => (index[field] < 0 ? "" : (cells[index[field]] ?? "").trim().replace(/\s+/g, " ")) })) };
}

type Cell = string | number;

const cellText = (value: Cell) => {
  // Texto que começa como fórmula (nome de escola, de turma) a planilha executaria.
  const text = typeof value === "string" && /^[=+\-@\t]/.test(value) ? `'${value}` : String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Com ponto e vírgula e BOM, que o Excel e o LibreOffice abrem em português sem perguntar nada. */
export const csvText = (rows: ReadonlyArray<ReadonlyArray<Cell>>): string => `﻿${rows.map((row) => row.map(cellText).join(";")).join("\r\n")}\r\n`;
