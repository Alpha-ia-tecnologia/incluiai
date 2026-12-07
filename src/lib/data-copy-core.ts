import { CASE_STUDY_SECTIONS, parseCaseStudy } from "./case-study.ts";
import { calendarDay, formatDateNumeric as day, formatDateTime, isoToBr } from "./dates.ts";
import { exitReason } from "./enrollment.ts";
import { readList, splitItems, writeList } from "./format.ts";
import { TRIAL_LABEL, type TrialOutcome } from "./guidance-core.ts";
import { roleLabel } from "./roles.ts";
import { ACTIVITY_STATUS, AEE_SESSION_STATUS, BARRIERS, CHANNELS, CRITERION_MET, DIMENSIONS, OBJECTIVE_STATUS, PARTICIPATION, SHIFTS, STAGES, labelOf, supportInfo } from "./scale.ts";

// A cópia dos dados do estudante (LGPD, art. 18, II): tudo o que está na ficha, em palavras, para ler ou imprimir.

export type CopyLine = [label: string, value: string];
export type CopyEntry = { title: string | null; lines: CopyLine[] };
export type CopySection = { title: string; entries: CopyEntry[] };

type Text = string | null;
type Profile = {
  expressiveChannel: string; receptiveChannel: string; commandSteps: number; readingSupport: number; writingSupport: number; mathSupport: number; attentionMinutes: number;
  peerInteraction: number; adultInteraction: number; groupWork: number; feeding: number; hygiene: number; mobility: number; organization: number; fineMotor: number; grossMotor: number;
  triggers: string; earlySigns: string; calmingStrategies: string; taskToleranceMinutes: number; interests: string; barriers: string; strengths: Text; updatedAt: Date;
};

export type CopyStudent = {
  name: string; birthDate: Date; stage: string; gradeYear: string; className: string; shift: string; status: string; hasAEE: boolean; aeeFrequency: Text; supportProfessional: boolean;
  guardianName: string; guardianPhone: Text; accessibilityNotes: Text; inepId: Text; cpf: Text; createdAt: Date; school: { name: string };
  profile: Profile | null;
  caseStudy: { status: string; content: string; updatedAt: Date } | null;
  plans: { createdAt: Date; status: string; initialSituation: string; commonRoomStrategies: Text; aeeStrategies: Text; reviewDate: Date; objectives: { description: string; dimension: string; currentSupport: number; targetSupport: number; status: string }[]; reviews: { reviewedAt: Date; summary: string; reviewerName: string }[] }[];
  diaryEntries: { date: Date; participation: string; supportLevel: number; criterionMet: string; note: Text; whatWorked: Text; recommendation: Text; authorName: Text }[];
  aeeSessions: { date: Date; status: string; reason: Text; note: Text; authorName: string }[];
  assessments: { kind: string; notes: Text; appliedAt: Date; appliedByName: string }[];
  reports: { periodStart: Date; periodEnd: Date; opinion: string; status: string }[];
  intersectorReports: { createdAt: Date; authorName: string; communication: string; accessResources: string; positioning: Text; facilitators: string; schoolGuidance: string; strategiesToTry: string; sharedGoals: string; trials: { item: string; outcome: string; byName: string; at: Date }[] }[];
  meetings: { date: Date; participants: string; agreed: string; nextStep: Text; nextOwner: Text; nextDue: Date | null; doneAt: Date | null }[];
  guidanceRequests: { createdAt: Date; authorName: string; text: string; answeredAt: Date | null }[];
  healthReports: { fileName: string; createdAt: Date; uploadedBy: string }[];
  paperConsents: { fileName: string; signedAt: Date; guardianName: string }[];
  materials: { title: string; status: string; createdAt: Date }[];
  activities: { title: string; status: string; createdAt: Date }[];
  adaptedTasks: { title: string; createdAt: Date }[];
  familyNotes: { date: Date; author: string; note: string; reply: Text }[];
  checkIns: { createdAt: Date; authorName: string; answers: string; note: Text; reply: Text }[];
  schoolMessages: { createdAt: Date; authorName: string; text: string; meetingAt: Date | null; place: Text }[];
  enrollment: { date: Date; kind: string; reason: Text; detail: Text }[];
  timeline: { date: Date; title: string; description: Text }[];
  consent: { aiUse: boolean; therapistLink: boolean; therapistGoals: boolean; card: boolean; updatedAt: Date; updatedBy: Text } | null;
  privacyRequests: { createdAt: Date; kind: string; text: Text; answer: Text }[];
  accessLogs: { actor: string; role: string; action: string; detail: Text; createdAt: Date }[];
};

/** Só as linhas preenchidas. */
const lines = (...pairs: ReadonlyArray<readonly [string, string | null | undefined]>): CopyLine[] => pairs.flatMap(([label, value]): CopyLine[] => (value?.trim() ? [[label, value.trim()]] : []));
const items = (text: Text) => splitItems(text).join("; ");
const list = (json: string) => readList(json).join("; ");
const yesNo = (value: boolean) => (value ? "Sim" : "Não");
const newest = <T>(rows: readonly T[], date: (row: T) => Date): T[] => [...rows].sort((a, b) => date(b).getTime() - date(a).getTime());
const support = (level: number) => supportInfo(level).label;

const PLAN_STATUS: Record<string, string> = { rascunho: "rascunho", ativo: "ativo", encerrado: "encerrado" };
const STUDENT_STATUS: Record<string, string> = { ativo: "Em acompanhamento", transferido: "Transferido", inativo: "Acompanhamento encerrado" };
const ENROLLMENT_KIND: Record<string, string> = { transferencia: "Mudança de escola", ano: "Virada do ano", saida: "Saída", retorno: "Retorno" };
const REQUEST: Record<string, string> = { copia: "Cópia dos dados", correcao: "Correção", eliminacao: "Eliminação" };

const profileLines = (profile: Profile) => lines(
  ["Como se expressa", CHANNELS[profile.expressiveChannel] ?? profile.expressiveChannel],
  ["Como compreende", CHANNELS[profile.receptiveChannel] ?? profile.receptiveChannel],
  ["Etapas que compreende por vez", String(profile.commandSteps)],
  ["Leitura", support(profile.readingSupport)], ["Escrita", support(profile.writingSupport)], ["Matemática", support(profile.mathSupport)],
  ["Atenção", `${profile.attentionMinutes} minutos`], ["Tempo numa tarefa", `${profile.taskToleranceMinutes} minutos`],
  ["Interação com colegas", support(profile.peerInteraction)], ["Interação com adultos", support(profile.adultInteraction)], ["Trabalho em grupo", support(profile.groupWork)],
  ["Alimentação", support(profile.feeding)], ["Higiene", support(profile.hygiene)], ["Locomoção", support(profile.mobility)], ["Organização", support(profile.organization)],
  ["Coordenação fina", support(profile.fineMotor)], ["Coordenação ampla", support(profile.grossMotor)],
  ["Interesses", list(profile.interests)], ["Potencialidades", profile.strengths ? items(profile.strengths) : null],
  ["Barreiras", readList(profile.barriers).map((key) => BARRIERS[key] ?? key).join("; ")],
  ["O que incomoda", list(profile.triggers)], ["Primeiros sinais", list(profile.earlySigns)], ["O que acalma", list(profile.calmingStrategies)],
);

function caseStudyEntries(study: NonNullable<CopyStudent["caseStudy"]>): CopyEntry[] {
  const content = parseCaseStudy(study.content);
  return CASE_STUDY_SECTIONS.map((section) => ({ title: section.title, lines: lines(...section.fields.map((field) => [field.label, items(content[field.key] ?? null)] as const)) }));
}

export function copySections(student: CopyStudent): CopySection[] {
  const single = (entryLines: CopyLine[]): CopyEntry[] => [{ title: null, lines: entryLines }];
  const told = newest([
    ...student.familyNotes.map((note) => ({ date: note.date, author: note.author, lines: lines(["Conquista", note.note], ["Resposta da escola", note.reply]) })),
    ...student.checkIns.map((item) => ({ date: item.createdAt, author: item.authorName, lines: lines(["Semana", [list(item.answers || writeList([])), item.note].filter(Boolean).join(". ")], ["Resposta da escola", item.reply]) })),
  ], (item) => item.date);
  const prepared = newest([
    ...student.activities.filter((item) => item.status === "aceita" || item.status === "aplicada").map((item) => ({ date: item.createdAt, label: "Atividade", value: `${item.title} (${labelOf(ACTIVITY_STATUS, item.status).toLowerCase()})` })),
    ...student.materials.map((item) => ({ date: item.createdAt, label: "Material de apoio", value: item.title })),
    ...student.adaptedTasks.map((item) => ({ date: item.createdAt, label: "Atividade da turma adaptada", value: item.title })),
  ], (item) => item.date);
  const sections: CopySection[] = [
    { title: "Cadastro", entries: single(lines(
      ["Nome", student.name], ["Nascimento", isoToBr(calendarDay(student.birthDate))], ["CPF", student.cpf], ["Identificação no INEP", student.inepId],
      ["Escola", student.school.name], ["Etapa", STAGES[student.stage] ?? student.stage], ["Turma", [student.gradeYear, student.className, SHIFTS[student.shift] ?? student.shift].filter(Boolean).join(", ")],
      ["Situação", STUDENT_STATUS[student.status] ?? student.status], ["Responsável", student.guardianName], ["Telefone", student.guardianPhone],
      ["AEE", student.hasAEE ? student.aeeFrequency || "Sim" : "Não"], ["Profissional de apoio", yesNo(student.supportProfessional)], ["Acessibilidade", student.accessibilityNotes], ["Na plataforma desde", day(student.createdAt)],
    )) },
    { title: "Vida escolar", entries: single(newest(student.enrollment, (event) => event.date).flatMap((event) => lines([day(event.date), [ENROLLMENT_KIND[event.kind] ?? event.kind, exitReason(event.reason)?.label, event.detail].filter(Boolean).join(". ")]))) },
    { title: "Como aprende", entries: student.profile ? single([...profileLines(student.profile), ...lines(["Atualizado em", day(student.profile.updatedAt)])]) : [] },
    { title: "Estudo de caso", entries: student.caseStudy ? caseStudyEntries(student.caseStudy) : [] },
    { title: "Planos de ensino", entries: newest(student.plans, (plan) => plan.createdAt).map((plan) => ({
      title: `Plano de ${day(plan.createdAt)} (${PLAN_STATUS[plan.status] ?? plan.status})`,
      lines: lines(
        ["Situação inicial", plan.initialSituation], ["Na sala comum", plan.commonRoomStrategies], ["No AEE", plan.aeeStrategies], ["Próxima revisão", plan.status === "encerrado" ? null : day(plan.reviewDate)],
        ...plan.objectives.map((objective) => [
          `Objetivo (${DIMENSIONS[objective.dimension] ?? objective.dimension})`,
          `${objective.description} Começou com: ${support(objective.currentSupport)}. Esperado: ${support(objective.targetSupport)}.${objective.status === "ativo" ? "" : ` ${labelOf(OBJECTIVE_STATUS, objective.status)}.`}`,
        ] as const),
        ...newest(plan.reviews, (review) => review.reviewedAt).map((review) => [`Revisão de ${day(review.reviewedAt)}`, `${review.summary} (${review.reviewerName})`] as const),
      ),
    })) },
    { title: "Registros de aula", entries: newest(student.diaryEntries, (entry) => entry.date).map((entry) => ({
      title: [day(entry.date), entry.authorName ? `por ${entry.authorName}` : ""].filter(Boolean).join(", "),
      lines: lines(["Participação", labelOf(PARTICIPATION, entry.participation)], ["Apoio", support(entry.supportLevel)], ["Critério", labelOf(CRITERION_MET, entry.criterionMet)], ["Observação", entry.note], ["O que ajudou", entry.whatWorked ? items(entry.whatWorked) : null], ["Próxima aula", entry.recommendation ? items(entry.recommendation) : null]),
    })) },
    { title: "Atendimentos do AEE", entries: single(newest(student.aeeSessions, (session) => session.date).flatMap((session) => lines([day(session.date), [labelOf(AEE_SESSION_STATUS, session.status), session.reason, session.note].filter(Boolean).join(". ")]))) },
    { title: "Sondagens", entries: single(newest(student.assessments, (item) => item.appliedAt).flatMap((item) => lines([day(item.appliedAt), [item.kind === "linha_de_base" ? "Linha de base" : "Reavaliação", `aplicada por ${item.appliedByName}`, item.notes].filter(Boolean).join(", ")]))) },
    { title: "Atividades e materiais", entries: single(prepared.flatMap((item) => lines([item.label, `${item.value}, ${day(item.date)}`]))) },
    { title: "Relatórios do período", entries: single(newest(student.reports, (report) => report.periodEnd).filter((report) => report.status === "validado").flatMap((report) => lines([`${day(report.periodStart)} a ${day(report.periodEnd)}`, report.opinion]))) },
    { title: "Orientações do terapeuta", entries: newest(student.intersectorReports, (report) => report.createdAt).map((report) => ({
      title: `${day(report.createdAt)}, por ${report.authorName}`,
      lines: lines(["Comunicação", items(report.communication)], ["Recursos", items(report.accessResources)], ["Posicionamento", items(report.positioning)], ["O que facilita", items(report.facilitators)], ["Orientações à escola", items(report.schoolGuidance)], ["Estratégias para testar", items(report.strategiesToTry)], ["Objetivos em comum", items(report.sharedGoals)],
        ["O que a escola testou", report.trials.map((trial) => `${trial.item}: ${(TRIAL_LABEL[trial.outcome as TrialOutcome] ?? trial.outcome).toLowerCase()} (${trial.byName}, ${day(trial.at)})`).join("; ")]),
    })) },
    { title: "Pedidos ao terapeuta", entries: newest(student.guidanceRequests, (request) => request.createdAt).map((request) => ({ title: `${day(request.createdAt)}, por ${request.authorName}`, lines: lines(["Pedido", request.text], ["Respondido em", request.answeredAt ? day(request.answeredAt) : null]) })) },
    { title: "Reuniões e combinados", entries: newest(student.meetings, (meeting) => meeting.date).map((meeting) => ({
      title: day(meeting.date),
      lines: lines(["Quem participou", list(meeting.participants)], ["O que foi combinado", meeting.agreed],
        ["Próximo passo", meeting.nextStep && meeting.nextDue ? `${meeting.nextStep} (${meeting.nextOwner}, até ${day(meeting.nextDue)}${meeting.doneAt ? `; feito em ${day(meeting.doneAt)}` : ""})` : null]),
    })) },
    { title: "O que a família contou", entries: told.map((item) => ({ title: `${day(item.date)}, por ${item.author}`, lines: item.lines })) },
    { title: "Recados da escola", entries: newest(student.schoolMessages, (message) => message.createdAt).map((message) => ({ title: `${day(message.createdAt)}, por ${message.authorName}`, lines: lines(["Reunião", message.meetingAt ? [formatDateTime(message.meetingAt), message.place].filter(Boolean).join(", ") : null], ["Recado", message.text]) })) },
    { title: "Linha do tempo", entries: single(newest(student.timeline, (event) => event.date).flatMap((event) => lines([day(event.date), [event.title, event.description].filter(Boolean).join(": ")]))) },
    { title: "Documentos anexados", entries: single([
      ...student.healthReports.flatMap((file) => lines(["Laudo ou relatório de saúde", `${file.fileName}, anexado em ${day(file.createdAt)} por ${file.uploadedBy}`])),
      ...student.paperConsents.flatMap((file) => lines(["Termo de autorização", `${file.fileName}, assinado por ${file.guardianName} em ${day(file.signedAt)}`])),
    ]) },
    { title: "Autorizações", entries: student.consent ? single(lines(["Inteligência artificial", yesNo(student.consent.aiUse)], ["Conexão com o terapeuta", yesNo(student.consent.therapistLink)], ["Objetivos do plano para o terapeuta", yesNo(student.consent.therapistLink && student.consent.therapistGoals)], ["Carteirinha digital", yesNo(student.consent.card)], ["Última decisão", [day(student.consent.updatedAt), student.consent.updatedBy ? `por ${student.consent.updatedBy}` : ""].filter(Boolean).join(", ")])) : [] },
    { title: "Pedidos sobre os dados", entries: newest(student.privacyRequests, (request) => request.createdAt).map((request) => ({ title: `${REQUEST[request.kind] ?? request.kind}, ${day(request.createdAt)}`, lines: lines(["Pedido", request.text ?? "Sem detalhes"], ["Resposta", request.answer]) })) },
    { title: "Quem acessou os dados", entries: single(newest(student.accessLogs, (log) => log.createdAt).flatMap((log) => lines([formatDateTime(log.createdAt), `${log.actor} (${roleLabel(log.role)}): ${[log.action, log.detail].filter(Boolean).join(", ")}`]))) },
  ];
  return sections
    .map((section) => ({ ...section, entries: section.entries.filter((entry) => entry.lines.length > 0) }))
    .filter((section) => section.entries.length > 0);
}
