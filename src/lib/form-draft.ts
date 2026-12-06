/**
 * Rascunho automático dos formulários longos (estudo de caso, sondagem, PAEE/PEI): o que a pessoa
 * escreve é guardado no servidor, só para ela, enquanto digita; ao salvar de verdade, o rascunho some.
 * Fica no servidor, e não no aparelho, porque o computador da escola é dividido.
 */

export const DRAFT_KINDS = ["estudo-de-caso", "sondagem", "plano", "plano-documentos"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];
export const isDraftKind = (value: unknown): value is DraftKind => typeof value === "string" && (DRAFT_KINDS as readonly string[]).includes(value);

/** Campo → valores, como o formulário enviaria (um campo pode ter vários, como as caixas de marcar). */
export type DraftFields = Record<string, string[]>;

export const DRAFT_LIMITS = { value: 3000, fields: 400, values: 50 } as const;
export const DRAFT_MAX_AGE_DAYS = 30;

// Campos que não são resposta: o botão apertado e os internos da ação do servidor.
const SKIP = /^(?:intent$|\$ACTION)/;

export function draftFields(entries: Iterable<[string, unknown]>): DraftFields {
  const fields: DraftFields = {};
  let count = 0;
  for (const [name, value] of entries) {
    if (typeof value !== "string" || SKIP.test(name) || name.length > 120) continue;
    if (!fields[name]) {
      if (count >= DRAFT_LIMITS.fields) continue;
      fields[name] = [];
      count++;
    }
    if (fields[name].length < DRAFT_LIMITS.values) fields[name].push(value.slice(0, DRAFT_LIMITS.value));
  }
  return fields;
}

export function parseDraftFields(json: string): DraftFields {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return draftFields(Object.entries(raw as Record<string, unknown>).flatMap(([name, values]) =>
    Array.isArray(values) && values.every((value) => typeof value === "string") ? values.map((value): [string, string] => [name, value]) : []));
}

/** Lê o rascunho como se lê o formulário enviado. */
export function draftReader(fields: DraftFields) {
  return {
    get: (name: string): string | null => fields[name]?.[0] ?? null,
    getAll: (name: string): string[] => fields[name] ?? [],
  };
}

/** Rascunho velho: esquecido há mais de 30 dias, ou de antes do registro atual (`since`: o plano que começou depois dele). */
export const draftIsStale = (updatedAt: Date, now: Date = new Date(), since: Date | null = null) =>
  now.getTime() - updatedAt.getTime() > DRAFT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000 || (since !== null && updatedAt < since);

export const DRAFT_TEXT = {
  saved: (time: string) => `Guardado automaticamente às ${time}.`,
  saving: "Guardando…",
  offline: "Sem conexão: o que você escreveu continua aqui e será guardado quando a internet voltar.",
  restored: (when: string) => `Você continua de onde parou: o que escreveu em ${when} ainda não foi salvo.`,
  newer: (who: string, when: string) => `Depois disso, ${who} salvou em ${when}. Confira antes de salvar.`,
  discard: "Descartar o rascunho",
} as const;
