export type SearchParams = Record<string, string | string[] | undefined>;

export const param = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? "";

const flag = (query: SearchParams, key: string) => param(query[key]) === "1";
const withQuery = (path: string, values: Record<string, string>, hash = "") => {
  const query = new URLSearchParams(values).toString();
  return `${path}${query ? `?${query}` : ""}${hash}`;
};

export type MaterialCreated = { source: "ia" | "regras"; images: number | null; failed: boolean };
export const materialCreatedHref = (path: string, { source, images, failed }: MaterialCreated) =>
  withQuery(path, { criado: source, ...(images === null ? {} : { imagens: String(images), ...(failed ? { falhas: "1" } : {}) }) });
export function readMaterialCreated(query: SearchParams): MaterialCreated | null {
  const source = param(query.criado);
  if (source !== "ia" && source !== "regras") return null;
  const images = Number.parseInt(param(query.imagens), 10);
  return { source, images: Number.isFinite(images) && images >= 0 ? images : null, failed: flag(query, "falhas") };
}

export const activitiesBatchHref = (students: number) => withQuery("/estudantes", { lote: String(students) });
export const readActivitiesBatch = (query: SearchParams): number | null => (/^\d+$/.test(param(query.lote)) ? Number(param(query.lote)) : null);

export const closingHref = ({ period = "", classKey = "", state = "", created = "" }, path = "/estudantes/fechamento") =>
  withQuery(path, Object.fromEntries(Object.entries({ periodo: period, turma: classKey, situacao: state, criados: created }).filter(([, value]) => value)));
/** Rascunhos criados de uma vez no fechamento do período, e quantos ficaram para a próxima. */
export function readDraftsCreated(query: SearchParams): { created: number; left: number } | null {
  const match = param(query.criados).match(/^(\d+)-(\d+)$/);
  return match ? { created: Number(match[1]), left: Number(match[2]) } : null;
}

export const levelsHref = (planningId: string, batchId?: string | null) => withQuery(`/planejamento/${planningId}/niveis`, batchId ? { lote: batchId } : {});
export const readLevelsBatch = (query: SearchParams) => param(query.lote);

export const censusAppliedHref = (schoolId: string, created: number, updated: number) => withQuery(`/censo/escolas/${schoolId}`, { aplicado: `${created}-${updated}` });
export function readCensusApplied(query: SearchParams): { created: number; updated: number } | null {
  const match = param(query.aplicado).match(/^(\d+)-(\d+)$/);
  return match ? { created: Number(match[1]), updated: Number(match[2]) } : null;
}

export const profileSavedHref = (studentId: string) => withQuery(`/estudantes/${studentId}/perfil`, { salvo: String(Date.now()) });
export const readProfileSaved = (query: SearchParams) => (/^\d+$/.test(param(query.salvo)) ? param(query.salvo) : null);

// Aviso do plano depois de salvar; o de um objetivo leva a página até ele.
const PLAN_NOTICES = ["salvo", "objetivo", "alcancado", "revisao", "encerrado", "descartada", "ajustado", "reativado", "degrau-subiu", "degrau-desceu", "degrau-mantido"] as const;
export type PlanNotice = (typeof PLAN_NOTICES)[number];
export const planHref = (studentId: string, notice: PlanNotice, objectiveId?: string) =>
  withQuery(`/estudantes/${studentId}/ppi`, { aviso: notice, ...(objectiveId ? { objetivo: objectiveId } : {}) }, objectiveId ? `#objetivo-${objectiveId}` : "");
/** Ajustar um objetivo; em revisão, `reactivate` faz o ajuste já voltar o objetivo ao trabalho. */
export const objectiveAdjustHref = (studentId: string, objectiveId: string, { reactivate = false }: { reactivate?: boolean } = {}) =>
  withQuery(`/estudantes/${studentId}/ppi/objetivo/${objectiveId}`, reactivate ? { voltar: "1" } : {});
export function readPlanNotice(query: SearchParams): { notice: PlanNotice; objective: string | null } | null {
  const notice = PLAN_NOTICES.find((item) => item === param(query.aviso));
  return notice ? { notice, objective: param(query.objetivo) || null } : null;
}

// Registro de aula corrigido (volta até ele) ou excluído (volta ao histórico).
export type DiaryNotice = "corrigido" | "excluido";
export const diaryEditHref = (studentId: string, entryId: string) => `/estudantes/${studentId}/diario/${entryId}`;
export const diaryNoticeHref = (studentId: string, notice: DiaryNotice, entryId?: string) =>
  withQuery(`/estudantes/${studentId}/diario`, { aviso: notice, ...(entryId ? { registro: entryId } : {}) }, entryId ? `#registro-${entryId}` : "#historico-registros");
export function readDiaryNotice(query: SearchParams): { notice: DiaryNotice; entry: string | null } | null {
  const notice = param(query.aviso);
  return notice === "corrigido" || notice === "excluido" ? { notice, entry: param(query.registro) || null } : null;
}

// Atividade ajustada, trocada por outra sugestão ou usada de novo: volta à lista, na atividade.
const ACTIVITY_NOTICES = ["ajustada", "trocada", "de-novo"] as const;
export type ActivityNotice = (typeof ACTIVITY_NOTICES)[number];
export const activityAdjustHref = (studentId: string, activityId: string) => `/estudantes/${studentId}/atividades/ajustar/${activityId}`;
export const activityNoticeHref = (studentId: string, notice: ActivityNotice, activityId: string) =>
  withQuery(`/estudantes/${studentId}/atividades`, { aviso: notice, atividade: activityId }, `#atividade-${activityId}`);
export function readActivityNotice(query: SearchParams): { notice: ActivityNotice; activity: string } | null {
  const notice = ACTIVITY_NOTICES.find((item) => item === param(query.aviso));
  const activity = param(query.atividade);
  return notice && activity ? { notice, activity } : null;
}

// A sugestão da sondagem abre o formulário de objetivo do plano já preenchido.
export const assessmentObjectiveHref = (studentId: string, itemId: string) => withQuery(`/estudantes/${studentId}/ppi`, { sugestao: itemId }, "#novo-objetivo");
export const readAssessmentSuggestion = (query: SearchParams) => (/^[a-z]+-\d{2}$/.test(param(query.sugestao)) ? param(query.sugestao) : null);

export type CaseStudyNotice = "salvo" | "concluido" | "faltaAee";
export const caseStudyHref = (studentId: string, { notice, editing = false, hash = "" }: { notice?: CaseStudyNotice; editing?: boolean; hash?: string } = {}) =>
  withQuery(`/estudantes/${studentId}/estudo-de-caso`, { ...(editing ? { editar: "1" } : {}), ...(notice ? { [notice]: "1" } : {}) }, hash);
export const readCaseStudy = (query: SearchParams) => ({ editing: flag(query, "editar"), saved: flag(query, "salvo"), concluded: flag(query, "concluido"), missingAee: flag(query, "faltaAee") });

export type HealthReportNotice = "revisado" | "excluido";
export const healthReportsHref = (studentId: string, reportId?: string, notice?: HealthReportNotice) =>
  withQuery(`/estudantes/${studentId}/estudo-de-caso/laudos${reportId ? `/${reportId}` : ""}`, notice ? { [notice]: "1" } : {});
export const readHealthReportNotice = (query: SearchParams, notice: HealthReportNotice) => flag(query, notice);

export const recoveryCodeUsedHref = (platform: boolean) => withQuery(platform ? "/plataforma/conta" : "/conta/seguranca", { aviso: "recuperacao" });
export const readRecoveryCodeUsed = (query: SearchParams) => param(query.aviso) === "recuperacao";
