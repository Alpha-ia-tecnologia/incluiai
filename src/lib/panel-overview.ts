import { brDay, daysBetween } from "./dates.ts";
import { plural } from "./format.ts";
import type { Trend } from "./scale.ts";
import { RECORD_GAP_DAYS, type AlertKind } from "./student-alerts.ts";
import type { TrendReason } from "./support-trend.ts";

/** As vistas do Painel, na ordem das abas. A Visão geral é o endereço sem `?vista=`. */
export const PANEL_VIEWS = [
  { key: "geral", label: "Visão geral" },
  { key: "objetivos", label: "Objetivos" },
  { key: "aulas", label: "Aulas" },
  { key: "atividades", label: "Atividades" },
  { key: "perfil", label: "Perfil" },
  { key: "familia", label: "Família" },
  { key: "demandas", label: "Demandas" },
  { key: "acesso", label: "Acesso" },
  { key: "equipe", label: "Equipe" },
] as const;
export type PanelView = (typeof PANEL_VIEWS)[number]["key"];

type Viewer = { network: boolean; management: boolean };
const MANAGEMENT_VIEWS: readonly string[] = ["demandas", "acesso"];

/** Demandas e acesso são de quem gere a escola ou a rede; Equipe (pessoas com acesso e acessos registrados), só da rede. */
export const panelViews = ({ network, management }: Viewer) =>
  PANEL_VIEWS.filter((view) => (view.key === "equipe" ? network : management || !MANAGEMENT_VIEWS.includes(view.key)));

export function parseView(value: unknown, viewer: Viewer): PanelView {
  return panelViews(viewer).find((view) => view.key === value)?.key ?? "geral";
}

/** As seções do Painel de uma página só, para os endereços guardados (`/painel#aulas`) abrirem a vista certa. */
export const LEGACY_ANCHORS: Readonly<Record<string, Exclude<PanelView, "geral">>> = {
  objetivos: "objetivos",
  aulas: "aulas",
  atividades: "atividades",
  dua: "atividades",
  ia: "atividades",
  recursos: "atividades",
  perfil: "perfil",
  familia: "familia",
  equipe: "equipe",
};

/** Registro recente: o contrário do aviso "sem registro" (menos de 14 dias, contados em dias de Brasília). */
export const recentRecord = (lastRecord: Date | null, now: Date) => lastRecord !== null && daysBetween(brDay(lastRecord), brDay(now)) < RECORD_GAP_DAYS;
/** O que o placar do Painel precisa saber de cada estudante, com as datas. */
export type ScoreFacts = {
  /** Só o estudo concluído hoje, com a data da conclusão; `countsForCensus` segue a resposta do público da educação especial. */
  study: { concludedAt: Date; countsForCensus: boolean } | null;
  plans: ReadonlyArray<{ status: string; createdAt: Date; closedAt: Date | null }>;
  records: ReadonlyArray<Date>;
};
export type Score = { censo: number; estudo: number; plano: number; registro: number };
/** Os quatro números do placar, na ordem da tela e da planilha. */
export const SCORE_CELLS: ReadonlyArray<{ key: keyof Score; label: string }> = [
  { key: "censo", label: "Prontos para o Censo" },
  { key: "estudo", label: "Com estudo de caso" },
  { key: "plano", label: "Com plano ativo" },
  { key: "registro", label: `Registro nos últimos ${RECORD_GAP_DAYS} dias` },
];

/**
 * O placar num dia: só o que já era verdade naquele dia. Estudo concluído até ali;
 * plano criado até ali e ainda não encerrado; registro nos 14 dias antes (dia de
 * Brasília). O Censo conta estudo que vale para ele ou plano ativo, como hoje.
 */
export function scoreOn(students: ReadonlyArray<ScoreFacts>, day: Date): Score {
  const score: Score = { censo: 0, estudo: 0, plano: 0, registro: 0 };
  for (const student of students) {
    const studied = Boolean(student.study && student.study.concludedAt <= day);
    const planned = student.plans.some((plan) => plan.createdAt <= day && (plan.status === "ativo" || (plan.closedAt !== null && plan.closedAt > day)));
    const recorded = student.records.some((date) => {
      const age = daysBetween(brDay(date), brDay(day));
      return age >= 0 && age < RECORD_GAP_DAYS;
    });
    if (studied) score.estudo += 1;
    if (planned) score.plano += 1;
    if (recorded) score.registro += 1;
    if (planned || (studied && student.study?.countsForCensus)) score.censo += 1;
  }
  return score;
}

/** Quanto cada número mudou desde o início do período; sem início (todo o histórico), não há comparação. */
export function scoreChange(now: Score, before: Score | null): Score | null {
  if (!before) return null;
  return { censo: now.censo - before.censo, estudo: now.estudo - before.estudo, plano: now.plano - before.plano, registro: now.registro - before.registro };
}

/** Uma escola precisa de ajuda quando 1 em cada 5 estudantes, ou mais, tem aviso (cada aviso já é um limite cruzado). */
export const SCHOOL_HELP_SHARE = 0.2;

export type SchoolAlerts = { id: string; name: string; students: number; withAlerts: number; byKind: ReadonlyArray<{ kind: AlertKind; value: number }> };

export const needsHelp = (school: Pick<SchoolAlerts, "students" | "withAlerts">) => school.students > 0 && school.withAlerts > 0 && school.withAlerts / school.students >= SCHOOL_HELP_SHARE;

/** As escolas acima do limite, da maior parte com aviso para a menor; as outras, em ordem de nome. */
export function schoolsNeedingHelp<T extends SchoolAlerts>(schools: ReadonlyArray<T>): { flagged: T[]; others: T[] } {
  const share = (school: T) => school.withAlerts / school.students;
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "pt-BR");
  return {
    flagged: schools.filter(needsHelp).sort((a, b) => share(b) - share(a) || b.withAlerts - a.withAlerts || byName(a, b)),
    others: schools.filter((school) => !needsHelp(school)).sort(byName),
  };
}

/** Os grupos de "O que funciona", na ordem de leitura; o selo de cada grupo é o mesmo `TrendChip` da ficha. */
export const TREND_GROUPS = [
  { key: "meta", reading: { trend: "avancando", reason: "meta" }, phrase: ["com a meta alcançada", "com a meta alcançada"] },
  { key: "avancando", reading: { trend: "avancando", reason: "menos_apoio" }, phrase: ["avançando", "avançando"] },
  { key: "estavel", reading: { trend: "estavel", reason: "estavel" }, phrase: ["estável", "estáveis"] },
  { key: "atencao", reading: { trend: "atencao", reason: "recusas" }, phrase: ["pede atenção", "pedem atenção"] },
  { key: "sem_dados", reading: { trend: "sem_dados", reason: "poucos" }, phrase: ["com poucos registros", "com poucos registros"] },
] as const satisfies ReadonlyArray<{ key: string; reading: { trend: Trend; reason: TrendReason }; phrase: readonly [string, string] }>;
export type TrendGroupKey = (typeof TREND_GROUPS)[number]["key"];

/** "Meta alcançada" é avançar com a última aula já na meta: ganha grupo próprio. */
export const trendGroupOf = (reading: { trend: Trend; reason: TrendReason }): TrendGroupKey => (reading.reason === "meta" ? "meta" : reading.trend);

export function groupByTrend<T>(items: ReadonlyArray<T>, readingOf: (item: T) => { trend: Trend; reason: TrendReason }) {
  return TREND_GROUPS
    .map((group) => ({ ...group, items: items.filter((item) => trendGroupOf(readingOf(item)) === group.key) }))
    .filter((group) => group.items.length > 0);
}

/** Avançando conta também quem já chegou à meta. */
export const advancingCount = (groups: ReadonlyArray<{ key: TrendGroupKey; items: ReadonlyArray<unknown> }>) =>
  groups.filter((group) => group.key === "meta" || group.key === "avancando").reduce((sum, group) => sum + group.items.length, 0);

/** A frase que o leitor de tela ouve no lugar dos degraus agregados. */
export function trendGroupsSentence(groups: ReadonlyArray<{ key: TrendGroupKey; items: ReadonlyArray<unknown> }>): string {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  if (!total) return "Nenhum objetivo em acompanhamento.";
  const parts = groups.map((group) => {
    const [one, many] = TREND_GROUPS.find((item) => item.key === group.key)!.phrase;
    return `${group.items.length} ${group.items.length === 1 ? one : many}`;
  });
  return `${plural(total, "objetivo em acompanhamento", "objetivos em acompanhamento")}: ${parts.join(", ")}.`;
}

const MAX_SQUARES = 120;
const SQUARE_UNITS = [1, 5, 10, 25, 50, 100, 250];

/** Quantos objetivos cada quadrado vale, para o desenho caber numa rede inteira. */
export const squareUnit = (total: number): number => SQUARE_UNITS.find((unit) => total <= unit * MAX_SQUARES) ?? SQUARE_UNITS[SQUARE_UNITS.length - 1];

/** Da lista em ordem, um de cada `unit` (o do meio do grupo); o que sobra também ganha um quadrado. */
export const squaresOf = <T>(ordered: ReadonlyArray<T>, unit: number): T[] =>
  Array.from({ length: Math.ceil(ordered.length / unit) }, (_, index) => {
    const start = index * unit;
    return ordered[start + Math.floor(Math.min(unit, ordered.length - start) / 2)];
  });

/** O que a tabela "Onde agir" precisa saber de cada estudante; o grupo é a escola (na rede) ou a turma (na escola). */
export type ActionFacts = {
  group: { key: string; label: string; detail: string | null };
  study: boolean; plan: boolean; recent: boolean;
  alerts: ReadonlyArray<AlertKind>;
};
export type ActionRow = ActionFacts["group"] & { students: number; study: number; plan: number; recent: number; withAlerts: number; byKind: { kind: AlertKind; value: number }[] };

/** Uma linha por grupo, as de mais estudantes com aviso primeiro; no empate, a maior parte dos estudantes. */
export function whereToAct(students: ReadonlyArray<ActionFacts>): ActionRow[] {
  const groups = new Map<string, ActionFacts[]>();
  for (const student of students) groups.set(student.group.key, [...(groups.get(student.group.key) ?? []), student]);
  const count = (list: ActionFacts[], test: (student: ActionFacts) => boolean) => list.filter(test).length;
  return [...groups.values()]
    .map((list) => {
      const kinds = [...new Set(list.flatMap((student) => student.alerts))];
      return {
        ...list[0].group,
        students: list.length,
        study: count(list, (student) => student.study),
        plan: count(list, (student) => student.plan),
        recent: count(list, (student) => student.recent),
        withAlerts: count(list, (student) => student.alerts.length > 0),
        byKind: kinds.map((kind) => ({ kind, value: count(list, (student) => student.alerts.includes(kind)) })).sort((a, b) => b.value - a.value),
      };
    })
    .sort((a, b) => b.withAlerts - a.withAlerts || b.withAlerts / b.students - a.withAlerts / a.students || a.label.localeCompare(b.label, "pt-BR"));
}
