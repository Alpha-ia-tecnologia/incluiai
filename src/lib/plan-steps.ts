import { PLAN_FIELDS, type PlanDocuments, type PlanField } from "./plan-documents.ts";

/** Um passo do formulário, como o FormSteps mostra: link para o trecho e quantos campos têm resposta. */
export type PlanStep = { href: string; label: string; filled: number; total: number; optional?: boolean };

const answered = (value: string | null | undefined) => Boolean(value?.trim());
const isCensus = (field: PlanField) => "census" in field && Boolean(field.census);

// As partes do PAEE e do PEI na ordem do formulário (PlanDocumentFields), com o id de cada trecho.
const PARTS: { id: string; label: string; test: (field: PlanField) => boolean }[] = [
  { id: "censo", label: "Declarado no Censo Escolar", test: isCensus },
  { id: "paee", label: "PAEE", test: (field) => field.part === "paee" && !isCensus(field) },
  { id: "pei", label: "PEI", test: (field) => field.part === "pei" && !isCensus(field) },
  { id: "equipe", label: "Equipe", test: (field) => field.part === "equipe" },
];

export const planPartId = (idPrefix: string, part: string) => `${idPrefix}-${part}`;

export function planDocumentSteps(idPrefix: string, values: Partial<PlanDocuments>): PlanStep[] {
  return PARTS.map((part) => {
    const fields = PLAN_FIELDS.filter(part.test);
    return { href: `#${planPartId(idPrefix, part.id)}`, label: part.label, filled: fields.filter((field) => answered(values[field.key])).length, total: fields.length };
  });
}

/** O plano novo: o que o estudante já consegue, os objetivos do plano anterior (se houver), o PAEE e o PEI e a data da revisão. */
export function newPlanSteps(idPrefix: string, { initialSituation, carry, reviewDate, documents }: {
  initialSituation: string | null;
  carry: { chosen: number; total: number } | null;
  reviewDate: string | null;
  documents: Partial<PlanDocuments>;
}): PlanStep[] {
  const one = (id: string, label: string, value: string | null) => ({ href: `#${planPartId(idPrefix, id)}`, label, filled: answered(value) ? 1 : 0, total: 1 });
  return [
    one("situacao", "O que já consegue", initialSituation),
    ...(carry ? [{ href: `#${planPartId(idPrefix, "trazer")}`, label: "Trazer do plano anterior", filled: carry.chosen, total: carry.total, optional: true }] : []),
    ...planDocumentSteps(idPrefix, documents),
    one("revisao", "Revisão do plano", reviewDate),
  ];
}
