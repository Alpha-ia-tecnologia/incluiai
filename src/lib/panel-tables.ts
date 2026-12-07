import { ADOPTION_RECENT_DAYS, type AdoptionRow } from "./adoption.ts";
import { smallNumber } from "./assessment.ts";
import type { Dashboard } from "./dashboard.ts";
import { formatDateNumeric } from "./dates.ts";
import { maskedCounts, type DemandRow } from "./demands.ts";
import { decimal } from "./format.ts";
import { SCORE_CELLS, type ActionRow, type PanelView, type Score } from "./panel-overview.ts";
import { RECORD_GAP_DAYS } from "./student-alerts.ts";

// Os números do Painel em tabelas: as mesmas na planilha de cada vista e no relatório da rede.

/** `texts`: quantas das primeiras colunas são texto (uma, se não disser). */
export type PanelTable = { title: string; columns: string[]; rows: (string | number)[][]; texts?: number };

/** `exact`: a escola vê o número; a rede, "menos de 5" nos pequenos. */
type Options = { exact: boolean; bySchool: boolean };
const NONE = "—";
const shown = ({ exact }: Options) => (value: number) => (exact ? String(value) : smallNumber(value));
const labeled = (title: string, columns: string[], rows: ReadonlyArray<{ label: string; value: number }>): PanelTable => ({ title, columns, rows: rows.map((row) => [row.label, row.value]) });

export function scoreTable({ now, before, since }: { now: Score; before: Score | null; since: Date | null }, students: number): PanelTable {
  const compare = before && since;
  return {
    title: "Placar",
    columns: ["Indicador", "Estudantes", "Total", ...(compare ? [`Em ${formatDateNumeric(since)}`, "Diferença"] : [])],
    rows: SCORE_CELLS.map(({ key, label }) => [label, now[key], students, ...(compare ? [before[key], now[key] - before[key]] : [])]),
  };
}

export const whereTable = (rows: ReadonlyArray<ActionRow>, by: "escola" | "turma"): PanelTable => ({
  title: "Onde agir",
  columns: [by === "escola" ? "Escola" : "Turma", "Estudantes", "Estudo de caso", "Plano ativo", `Registro em ${RECORD_GAP_DAYS} dias`, "Com aviso"],
  rows: rows.map((row) => [by === "turma" && row.detail ? `${row.label} (${row.detail})` : row.label, row.students, row.study, row.plan, row.recent, row.withAlerts]),
});

export function demandTables(rows: ReadonlyArray<DemandRow>, options: Options): PanelTable[] {
  const show = shown(options);
  const count = (list: unknown[] | null) => (list ? show(list.length) : NONE);
  const needed = rows.filter((row) => row.needs.length);
  const total: PanelTable = {
    title: "Demandas", columns: ["Demanda", "No estudo de caso", "No plano", "Falta no plano"],
    rows: needed.map((row) => [row.label, count(row.indicated), count(row.planned), count(row.missing)]),
  };
  if (!options.bySchool) return [total];
  const schools = [...new Map(needed.flatMap((row) => row.bySchool).map((item) => [item.schoolId, item])).values()]
    .sort((a, b) => a.region.localeCompare(b.region, "pt-BR") || a.school.localeCompare(b.school, "pt-BR"));
  const columns = needed.map((row) => {
    const values = schools.map((school) => row.bySchool.find((item) => item.schoolId === school.schoolId)?.value ?? 0);
    return options.exact ? values.map(String) : maskedCounts(values);
  });
  return [total, {
    title: "Demandas por território e escola", texts: 2, columns: ["Território", "Escola", ...needed.map((row) => row.label)],
    rows: schools.map((school, index) => [school.region, school.school, ...columns.map((column) => column[index])]),
  }];
}

const days = (value: number | null) => (value === null ? NONE : `${decimal(value)} ${value === 1 ? "dia" : "dias"}`);

export function accessTables({ attendance, first, reviews, movements }: Dashboard["permanence"], options: Options): PanelTable[] {
  const show = shown(options);
  const held = attendance.reduce((sum, row) => sum + row.held, 0);
  const expected = attendance.reduce((sum, row) => sum + row.held + row.absences, 0);
  return [
    {
      title: "Acesso e permanência", columns: ["Indicador", "Valor"],
      rows: [
        ["Frequência no AEE", expected ? `${Math.round((held / expected) * 100)}%` : NONE],
        ["Do cadastro ao 1º atendimento (mediana)", days(first.session.median)],
        ["Do cadastro ao plano (mediana)", days(first.plan.median)],
        ["Revisões do plano no prazo", reviews.total ? `${reviews.onTime} de ${reviews.total}` : NONE],
        ["Planos com a revisão vencida hoje", show(reviews.overdue)],
      ],
    },
    ...(options.bySchool ? [{
      title: "Frequência no AEE por escola", columns: ["Escola", "Frequência", "Realizados", "Faltas", "Cancelados"],
      rows: attendance.map((row) => [row.school, row.rate === null ? NONE : `${row.rate}%`, row.held, row.absences, row.cancelled]),
    }] : []),
    {
      title: "Chegadas e saídas", columns: ["Movimento", "Estudantes"],
      rows: [
        ["Cadastros novos", show(first.entered)], ["Transferências na rede", show(movements.transfers)], ["Saídas", show(movements.exits)], ["Retornos", show(movements.returns)],
        ...movements.byReason.map((row) => [`Saída: ${row.label.charAt(0).toLowerCase()}${row.label.slice(1)}`, show(row.value)]),
      ],
    },
  ];
}

export function adoptionTables(adoption: { rows: AdoptionRow[]; total: AdoptionRow | null } | null): PanelTable[] {
  if (!adoption) return [];
  return [{
    title: "Uso e adesão por escola", columns: ["Escola", "Contas ativas", `Entraram em ${ADOPTION_RECENT_DAYS} dias`, "Ainda não entraram", "Famílias", "Famílias que já entraram"],
    rows: [...adoption.rows, ...(adoption.total ? [adoption.total] : [])].map((row) => [row.label, row.accounts, row.recent, row.neverEntered, row.families, row.familiesEntered]),
  }];
}

type Census = {
  schools: ReadonlyArray<{ name: string; platformAee: number; referenced: number; importedAt: Date | null; coverage: { confirmed: number; pending: number } | null }>;
  totals: { especial: number; aee: number; dupla: number };
  withFile: number;
  estimate: { considered: number };
};

export function censusTables(census: Census, { fnde, fndeYear }: { fnde: number | null; fndeYear: number | null }): PanelTable[] {
  return [
    {
      title: "Censo Escolar e Fundeb", columns: ["Indicador", "Valor"],
      rows: [
        ["Escolas com arquivo do Censo aplicado", `${census.withFile} de ${census.schools.length}`],
        ["Educação especial no arquivo", census.totals.especial], ["AEE no arquivo", census.totals.aee], ["Dupla matrícula no arquivo", census.totals.dupla],
        ["AEE que o FNDE deve considerar (estimativa)", census.estimate.considered],
        ...(fnde === null ? [] : [[`AEE que o FNDE considerou${fndeYear ? ` em ${fndeYear}` : ""}`, fnde]]),
      ],
    },
    {
      title: "Censo por escola", columns: ["Escola", "Com AEE na plataforma", "Com registro de referência", "Dupla matrícula a confirmar"],
      rows: census.schools.map((school) => [school.name, school.platformAee, school.referenced, school.coverage ? school.coverage.pending : "Sem arquivo"]),
    },
  ];
}

/** As tabelas de cada vista, com os números que estão na tela. A Visão geral tem a planilha própria (panel-sheet.ts). */
export function panelTables(view: PanelView, data: Dashboard, options: Options): PanelTable[] {
  const { learning, records, activities, profile, family, team, overview } = data;
  switch (view) {
    case "objetivos":
      return [
        labeled("Tendência dos objetivos", ["Tendência", "Objetivos"], learning.trends),
        { title: "Apoio médio (1 a 5)", columns: ["Momento", "Apoio"], rows: [["No início", learning.support.initial], ["Na aula mais recente", learning.support.latest], ["Meta", learning.support.target]].map(([label, value]) => [String(label), typeof value === "number" ? decimal(value) : NONE]) },
        { title: "Objetivos por dimensão", columns: ["Dimensão", "Objetivos", "Alcançados"], rows: learning.byDimension.map((row) => [row.label, row.value, row.achieved]) },
        labeled("Objetivos com habilidade da BNCC", ["Componente", "Objetivos"], learning.bncc.byComponent),
      ];
    case "aulas":
      return [
        { title: "Registros de aula", columns: ["Período", "Registros"], rows: records.series.map((bucket) => [bucket.title, bucket.value]) },
        labeled("Participação", ["Participação", "Registros"], records.participation),
        labeled("Critério do objetivo", ["Critério", "Registros"], learning.criterion),
        labeled("O que funcionou", ["Estratégia", "Registros"], records.strategies),
      ];
    case "atividades":
      return [
        labeled("Atividades por situação", ["Situação", "Atividades"], activities.byStatus),
        labeled("Atividades por lugar", ["Lugar", "Atividades"], activities.byContext),
        { title: "De onde vieram", columns: ["Origem", "Sugeridas", "Avaliadas", "Usadas"], rows: activities.sources.map((row) => [row.label, row.total, row.decided, row.used]) },
      ];
    case "perfil":
      return [
        labeled("Estudantes por etapa", ["Etapa", "Estudantes"], profile.byStage),
        labeled("Como se comunicam", ["Canal", "Estudantes"], profile.channels),
        labeled("Barreiras", ["Barreira", "Estudantes"], profile.barriers),
        labeled("Hipersensibilidade", ["Sentido", "Estudantes"], profile.hypersensitivity),
      ];
    case "familia":
      return [{
        title: "Família", columns: ["Indicador", "Valor", "Total"],
        rows: [
          ["Famílias com acesso à plataforma", family.withAccess, overview.students], ["IA autorizada pela família", family.aiAuthorized, overview.students],
          ["Registros de aula feitos em casa", family.records, overview.records], ["Conquistas registradas pela família", family.notes, ""], ["Relatórios intersetoriais", family.reports, ""],
        ],
      }];
    case "demandas": return demandTables(data.demands.rows, options);
    case "acesso": return accessTables(data.permanence, options);
    case "equipe": return adoptionTables(team.adoption);
    default: return [];
  }
}
