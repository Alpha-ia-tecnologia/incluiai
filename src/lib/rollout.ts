import { formatDateShort } from "./dates.ts";

// Roteiro de implantação: o que falta para cada escola usar a plataforma de verdade, na ordem em que se faz.

/** A partir deste tanto por cento das famílias (com acesso ou com a decisão tomada), o passo está feito. */
export const ROLLOUT_TARGET = 80;

export type RolloutFacts = {
  id: string; name: string;
  managers: number; teachers: number; aeeTeachers: number; classes: number;
  censusAt: Date | null;
  students: number;
  /** Estudantes com a família com conta ativa. */
  families: number;
  /** Estudantes com as autorizações decididas (sim ou não). */
  decided: number;
};

export type RolloutStep = { key: string; label: string; kind: "done" | "doing" | "todo"; detail: string; href: string | null; action: string };
export type SchoolRollout = { id: string; name: string; steps: RolloutStep[]; done: number; next: RolloutStep | null };

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

function share(part: number, whole: number): Pick<RolloutStep, "kind" | "detail"> {
  if (!whole) return { kind: "todo", detail: "Depende dos estudantes" };
  const percent = Math.round((part / whole) * 100);
  return { kind: percent >= ROLLOUT_TARGET ? "done" : part ? "doing" : "todo", detail: `${part} de ${whole} (${percent}%)` };
}

function teachers({ teachers: common, aeeTeachers: aee }: RolloutFacts): Pick<RolloutStep, "kind" | "detail"> {
  if (common && aee) return { kind: "done", detail: `${common} da sala comum e ${aee} do AEE` };
  if (common) return { kind: "doing", detail: `${common} da sala comum; falta o AEE` };
  if (aee) return { kind: "doing", detail: `${aee} do AEE; falta a sala comum` };
  return { kind: "todo", detail: "Nenhuma conta" };
}

const some = (value: number, text: string): Pick<RolloutStep, "kind" | "detail"> => (value ? { kind: "done", detail: text } : { kind: "todo", detail: "Nenhuma ainda" });

export function rolloutOf(facts: RolloutFacts, viewer: "rede" | "escola"): SchoolRollout {
  const school = viewer === "escola";
  const steps: RolloutStep[] = [
    { key: "gestao", label: "Conta da gestão ou da coordenação", ...some(facts.managers, count(facts.managers, "conta", "contas")), href: "/usuarios/nova", action: "Criar a conta" },
    { key: "censo", label: "Arquivo do Censo", ...(facts.censusAt ? { kind: "done" as const, detail: `Aplicado em ${formatDateShort(facts.censusAt)}` } : { kind: "todo" as const, detail: "Nenhum arquivo aplicado" }), href: school ? `/censo/escolas/${facts.id}` : null, action: "Enviar o arquivo" },
    { key: "turmas", label: "Turmas", ...some(facts.classes, count(facts.classes, "turma", "turmas")), href: "/cadastros#nova-turma", action: "Cadastrar as turmas" },
    { key: "estudantes", label: "Estudantes", ...(facts.students ? { kind: "done" as const, detail: count(facts.students, "estudante", "estudantes") } : { kind: "todo" as const, detail: "Nenhum ainda" }), href: "/estudantes/importar", action: "Importar os estudantes" },
    { key: "professores", label: "Contas dos professores", ...teachers(facts), href: "/usuarios/importar", action: "Criar as contas" },
    { key: "familias", label: "Famílias com acesso", ...share(facts.families, facts.students), href: school ? "/usuarios/importar" : null, action: "Dar acesso às famílias" },
    { key: "autorizacoes", label: "Autorizações decididas", ...share(facts.decided, facts.students), href: school ? "/autorizacoes" : null, action: "Ver as autorizações" },
  ];
  return { id: facts.id, name: facts.name, steps, done: steps.filter((step) => step.kind === "done").length, next: steps.find((step) => step.kind !== "done") ?? null };
}
