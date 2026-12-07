import { readSheet, type SheetRow } from "./csv.ts";
import { normalizeName } from "./student-identity.ts";
import { UPLOAD_LIMIT_BYTES } from "./uploads.ts";

export type SchoolSheetValues = { name: string; region: string; inepCode: string | null };

export const SCHOOL_UPLOAD = {
  maxBytes: UPLOAD_LIMIT_BYTES.studentSheet,
  missing: "Escolha o arquivo da planilha (.csv).",
  tooLarge: "Arquivo grande demais. Divida a planilha em partes de até 300 escolas.",
};

const EXAMPLE = "EMEF Exemplo Um";

// Ponto e vírgula e BOM, como o Excel em português abre.
export const SCHOOL_TEMPLATE = `﻿nome;regiao;inep\r\n${EXAMPLE};Sede;21000000\r\n`;

export function readSchoolSheet(text: string): { rows: SheetRow<SchoolSheetValues>[]; problem: string | null } {
  const sheet = readSheet(text, {
    aliases: { name: ["nome", "escola", "nome_da_escola"], region: ["regiao", "territorio", "bairro", "zona", "localizacao"], inep: ["inep", "codigo_inep", "codigo", "cod_inep"] },
    required: ["name", "region"], maxRows: 300, maxBytes: SCHOOL_UPLOAD.maxBytes, noun: "escolas",
  });
  if (sheet.problem !== null) return { rows: [], problem: sheet.problem };
  const seen = new Map<string, number>();
  const rows = sheet.lines.map(({ line, cell }): SheetRow<SchoolSheetValues> => {
    const name = cell("name").slice(0, 160);
    const region = cell("region").slice(0, 80);
    const inepCode = cell("inep").replace(/\D/g, "");
    const errors: string[] = [];
    if (name.length < 3) errors.push("nome em branco ou curto demais");
    if (!region) errors.push("região em branco");
    if (inepCode && inepCode.length !== 8) errors.push("o código INEP da escola tem 8 números");
    if (name === EXAMPLE) errors.push("linha de exemplo do modelo: apague antes de importar");
    const first = seen.get(normalizeName(name)) ?? (inepCode ? seen.get(inepCode) : undefined);
    if (first) errors.push(`repetida na planilha (linha ${first})`);
    else for (const item of [normalizeName(name), inepCode]) if (item) seen.set(item, line);
    return { line, name, values: errors.length ? null : { name, region, inepCode: inepCode || null }, errors };
  });
  return { rows, problem: null };
}
