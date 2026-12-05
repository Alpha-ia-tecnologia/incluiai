import { SUPPORT_LEVELS } from "./scale.ts";

// Códigos da escala de apoio (IND, SUP, VERB, MOD, FIS-P, FIS-T) e da BNCC
// (EF01LP04, EI03EF01, EM13LP01…). A escala sai de todas as telas (a equipe
// também lê o apoio em palavras); a BNCC fica para a equipe e sai para a família
// e o terapeuta. O texto guardado não muda; só a leitura.

const SUPPORT_CODES = SUPPORT_LEVELS.map((level) => level.code).sort((a, b) => b.length - a.length);
const CODE = `(?:${SUPPORT_CODES.join("|")})`;
const BNCC_CODE = "E[IFM]\\d{2}[A-Z]{2}\\d{2,3}";
const LABEL = Object.fromEntries(SUPPORT_LEVELS.map((level) => [level.code, level.label.toLowerCase()]));

type Rule = [RegExp, string | ((match: string, ...groups: string[]) => string)];
// "VERB · Instrução verbal", "FIS-T — Apoio físico total": fica só a palavra
const CODE_WITH_LABEL: Rule = [new RegExp(`(?<![\\p{L}\\d-])${CODE}\\s*[·—–:-]\\s*(?=\\p{L})`, "gu"), ""];
// código solto vira a palavra: "apoio VERB" → "apoio instrução verbal"
const LOOSE_CODE: Rule = [new RegExp(`(?<![\\p{L}\\d-])(${CODE})(?![\\p{L}\\d-])`, "gu"), (_match, code) => LABEL[code] ?? code];

const SUPPORT_RULES: ReadonlyArray<Rule> = [
  // "com pista visual (VERB)", "(MOD, VERB)"
  [new RegExp(`\\s*\\(\\s*${CODE}(?:\\s*[,;/]\\s*${CODE})*\\s*\\)`, "g"), ""],
  CODE_WITH_LABEL,
  LOOSE_CODE,
];

const RULES: ReadonlyArray<Rule> = [
  // "com pista visual (VERB)", "(EF01LP04)", "(BNCC EF01LP04)"
  [new RegExp(`\\s*\\(\\s*(?:BNCC\\s*:?\\s*)?(?:${CODE}|${BNCC_CODE})(?:\\s*[,;/]\\s*(?:${CODE}|${BNCC_CODE}))*\\s*\\)`, "g"), ""],
  CODE_WITH_LABEL,
  // "habilidade da BNCC: EF01LP04", "BNCC EF01LP04": fica a palavra
  [new RegExp(`\\bBNCC\\b\\s*:?\\s*${BNCC_CODE}`, "g"), "BNCC"],
  [new RegExp(`\\s*\\b${BNCC_CODE}\\b`, "g"), ""],
  LOOSE_CODE,
  [/\bBNCC\b/g, "base curricular"],
];

function applyRules(rules: ReadonlyArray<Rule>, text: string): string {
  let out = text;
  for (const [pattern, replacement] of rules) out = out.replace(pattern, replacement as string);
  return out
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?)])/g, "$1")
    .replace(/([,;:])(?=[,.;:])/g, "")
    .replace(/:\s*\./g, ".")
    .trim();
}

/** O texto sem os códigos internos da equipe, para a família e o terapeuta. */
export const withoutCodes = (text: string): string => applyRules(RULES, text);

/** Para as telas da equipe: sai só o código da escala de apoio; a BNCC fica. */
export const withoutSupportCodes = (text: string): string => applyRules(SUPPORT_RULES, text);

/** Há algum código interno no texto? (para os testes de ponta a ponta e de unidade) */
export const hasTeamCode = (text: string) => new RegExp(`(?<![\\p{L}\\d-])${CODE}(?![\\p{L}\\d-])|\\b${BNCC_CODE}\\b|\\bBNCC\\b`, "u").test(text);

/** O mesmo em todo texto de um conteúdo guardado em JSON (material, relatório): listas e objetos, recursivamente. */
export function withoutCodesDeep<T>(value: T): T {
  if (typeof value === "string") return withoutCodes(value) as T;
  if (Array.isArray(value)) return value.map(withoutCodesDeep) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutCodesDeep(item)])) as T;
  return value;
}
