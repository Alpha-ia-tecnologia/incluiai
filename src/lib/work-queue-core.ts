import { addDays, brDay, dayStart, daysBetween, formatDateShort, isPastDay } from "./dates.ts";
import { plural } from "./format.ts";
import { RECORD_GAP_DAYS, type StudentAlert } from "./student-alerts.ts";

export const REVIEW_HORIZON_DAYS = 30;
/** "Como aprende" sem revisão há este tanto de dias entra nas pendências. */
export const PROFILE_REVIEW_DAYS = 90;
export const QUEUE_VISIBLE = 6;

export type QueueKind =
  | "aula" | "conquista" | "semana" | "orientacao" | "sugestao" | "proposta" | "novo"
  | "revisao" | "sem_registro" | "evolucao" | "estudo" | "aee" | "sondagem" | "perfil" | "cadastro" | "pedido" | "combinado";

export type QueueItem = {
  key: string;
  kind: QueueKind;
  title: string;
  subject: string | null;
  detail: string | null;
  href: string;
  date: Date | null;
  when: string | null;
  count: number | null;
  crossed: boolean;
};

export type Queue = { recent: QueueItem[]; due: QueueItem[] };

export type QueueStudent = {
  id: string;
  name: string;
  createdAt: Date;
  alerts: ReadonlyArray<StudentAlert>;
  reviewDate: Date | null;
  caseStudy: { status: string; updatedAt: Date } | null;
  hasPlan: boolean;
  hasRecord: boolean;
  /** Quando a próxima sondagem deve ser aplicada (a última mais 12 semanas); sem sondagem, nada. */
  reassessDue: Date | null;
  /** Última revisão do perfil (Como aprende); sem perfil, nada. */
  profileReviewedAt: Date | null;
};

type Dated = { studentId: string; date: Date };
export type QueueFacts = {
  students: ReadonlyArray<QueueStudent>;
  records: ReadonlyArray<Dated & { author: string | null }>;
  familyNotes: ReadonlyArray<Dated & { author: string; note: string }>;
  checkIns: ReadonlyArray<Dated & { author: string }>;
  guidance: ReadonlyArray<Dated & { author: string }>;
  suggestions: ReadonlyArray<Dated>;
  planDrafts: ReadonlyArray<Dated>;
  /** Cadastros com campos "A informar" (do Censo), para quem cuida da matrícula. */
  incompleteRegistries?: number;
  /** O prazo de cada pedido de família sobre os dados (LGPD) ainda sem resposta, para quem responde. */
  privacyRequests?: ReadonlyArray<Date>;
  /** Os próximos passos combinados em reunião que ainda não foram feitos, de quem ficou com eles. */
  agreements?: ReadonlyArray<{ id: string; studentId: string; step: string; owner: string; due: Date }>;
};

export const queueSince = (now: Date) => dayStart(addDays(brDay(now), -1));

export function whenWords(date: Date, now: Date): string {
  const days = daysBetween(brDay(now), brDay(date));
  if (days === 0) return "hoje";
  if (days === -1) return "ontem";
  if (days === 1) return "amanhã";
  const span = Math.abs(days) < 60 ? plural(Math.abs(days), "dia", "dias") : plural(Math.round(Math.abs(days) / 30), "mês", "meses");
  return days > 0 ? `em ${span}` : `há ${span}`;
}

const listNames = (names: ReadonlyArray<string>) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);
const newest = (items: ReadonlyArray<Dated>) => items.reduce((last, item) => (item.date > last ? item.date : last), items[0].date);
const oldest = (items: ReadonlyArray<Dated>) => items.reduce((first, item) => (item.date < first ? item.date : first), items[0].date);

function byStudent<T extends Dated>(items: ReadonlyArray<T>): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.studentId, [...(groups.get(item.studentId) ?? []), item]);
  return groups;
}

const isNewStudent = (student: QueueStudent, since: Date) => student.createdAt >= since && !student.hasPlan && !student.hasRecord;
const isReviewDue = (student: QueueStudent, now: Date): student is QueueStudent & { reviewDate: Date } =>
  student.reviewDate !== null && daysBetween(brDay(now), brDay(student.reviewDate)) <= REVIEW_HORIZON_DAYS;
const hasAlert = (student: QueueStudent, ...kinds: StudentAlert["kind"][]) => student.alerts.some((alert) => kinds.includes(alert.kind));
const ATTENDANCE: ReadonlyArray<StudentAlert["kind"]> = ["faltas_seguidas", "sem_atendimento"];
const isReassessDue = (student: QueueStudent, now: Date): student is QueueStudent & { reassessDue: Date } =>
  student.reassessDue !== null && daysBetween(brDay(now), brDay(student.reassessDue)) <= 0;
const isProfileOld = (student: QueueStudent, now: Date): student is QueueStudent & { profileReviewedAt: Date } =>
  student.profileReviewedAt !== null && daysBetween(brDay(student.profileReviewedAt), brDay(now)) >= PROFILE_REVIEW_DAYS;

export function buildQueue(facts: QueueFacts, options: { now: Date; nominal: boolean }): Queue {
  return options.nominal ? nominalQueue(facts, options.now) : networkQueue(facts, options.now);
}

function nominalQueue(facts: QueueFacts, now: Date): Queue {
  const since = queueSince(now);
  const students = new Map(facts.students.map((student) => [student.id, student]));
  const recent: QueueItem[] = [];
  const due: QueueItem[] = [];
  const item = (fields: Omit<QueueItem, "subject" | "when" | "count" | "crossed" | "detail"> & Partial<Pick<QueueItem, "crossed" | "detail">>, studentId: string): QueueItem | null => {
    const student = students.get(studentId);
    if (!student) return null;
    return { detail: null, crossed: false, ...fields, subject: student.name, when: fields.date ? whenWords(fields.date, now) : null, count: null };
  };
  const push = (list: QueueItem[], entry: QueueItem | null) => { if (entry) list.push(entry); };
  const fresh = <T extends Dated>(items: ReadonlyArray<T>) => items.filter((entry) => entry.date >= since);

  for (const [id, records] of byStudent(fresh(facts.records))) {
    const authors = [...new Set(records.flatMap((record) => (record.author ? [record.author] : [])))];
    push(recent, item({ key: `aula-${id}`, kind: "aula", title: records.length === 1 ? "Aula registrada" : `${records.length} aulas registradas`, detail: authors.length ? `por ${listNames(authors)}` : null, href: `/estudantes/${id}/diario#historico-registros`, date: newest(records) }, id));
  }
  for (const note of fresh(facts.familyNotes)) {
    push(recent, item({ key: `conquista-${note.studentId}-${note.date.getTime()}`, kind: "conquista", title: "Conquista contada pela família", detail: `${note.author}: “${note.note}”`, href: `/estudantes/${note.studentId}/familia#contou`, date: note.date }, note.studentId));
  }
  for (const checkIn of fresh(facts.checkIns)) {
    push(recent, item({ key: `semana-${checkIn.studentId}-${checkIn.date.getTime()}`, kind: "semana", title: "A família contou como foi a semana", detail: checkIn.author, href: `/estudantes/${checkIn.studentId}/familia#contou`, date: checkIn.date }, checkIn.studentId));
  }
  for (const report of fresh(facts.guidance)) {
    push(recent, item({ key: `orientacao-${report.studentId}-${report.date.getTime()}`, kind: "orientacao", title: "Nova orientação do terapeuta", detail: report.author, href: `/estudantes/${report.studentId}/terapeuta`, date: report.date }, report.studentId));
  }
  for (const [id, waiting] of byStudent(facts.suggestions)) {
    const isNew = waiting.some((entry) => entry.date >= since);
    const noun = waiting.length === 1 ? "Sugestão de atividade" : `${waiting.length} sugestões de atividade`;
    push(isNew ? recent : due, item({ key: `sugestao-${id}`, kind: "sugestao", title: `${noun} ${isNew ? "para avaliar" : "aguardando"}`, href: `/estudantes/${id}/atividades`, date: isNew ? newest(waiting) : oldest(waiting) }, id));
  }
  for (const draft of facts.planDrafts) {
    const isNew = draft.date >= since;
    push(isNew ? recent : due, item({ key: `proposta-${draft.studentId}`, kind: "proposta", title: isNew ? "Proposta de plano para revisar" : "Proposta de plano aguardando revisão", href: `/estudantes/${draft.studentId}/ppi`, date: draft.date }, draft.studentId));
  }

  for (const student of facts.students) {
    const id = student.id;
    if (isNewStudent(student, since)) push(recent, item({ key: `novo-${id}`, kind: "novo", title: "Estudante novo", href: `/estudantes/${id}`, date: student.createdAt }, id));
    if (isReviewDue(student, now)) {
      const overdue = hasAlert(student, "plano_vencido");
      push(due, item({ key: `revisao-${id}`, kind: "revisao", title: overdue ? "Revisão do plano vencida" : "Revisão do plano", detail: `marcada para ${formatDateShort(student.reviewDate)}`, href: `/estudantes/${id}/ppi#revisao`, date: student.reviewDate, crossed: overdue }, id));
    }
    const gap = student.alerts.find((alert) => alert.kind === "sem_registro");
    if (gap) {
      push(due, item({ key: `sem-registro-${id}`, kind: "sem_registro", title: "Sem registro de aula", detail: student.hasRecord ? `último em ${formatDateShort(gap.since)}` : "nenhum desde o início do plano", href: `/estudantes/${id}/diario`, date: gap.since, crossed: true }, id));
    }
    const evolution = student.alerts.find((alert) => alert.kind === "tendencia" || alert.kind === "queda_participacao");
    if (evolution) {
      push(due, item({ key: `evolucao-${id}`, kind: "evolucao", title: "Evolução pede atenção", detail: evolution.message, href: `/estudantes/${id}/linha-do-tempo`, date: evolution.since, crossed: true }, id));
    }
    const attendance = student.alerts.filter((alert) => ATTENDANCE.includes(alert.kind));
    if (attendance.length) {
      const since = attendance.reduce((first, alert) => (alert.since < first ? alert.since : first), attendance[0].since);
      push(due, item({ key: `aee-${id}`, kind: "aee", title: "Frequência no AEE pede atenção", detail: attendance.map((alert) => alert.message).join(" "), href: `/estudantes/${id}/atendimentos-aee`, date: since, crossed: true }, id));
    }
    if (isReassessDue(student, now)) {
      push(due, item({ key: `sondagem-${id}`, kind: "sondagem", title: "Sondagem vencida", detail: `prevista para ${formatDateShort(student.reassessDue)}`, href: `/estudantes/${id}/sondagem`, date: student.reassessDue, crossed: true }, id));
    }
    if (isProfileOld(student, now)) {
      push(due, item({ key: `perfil-${id}`, kind: "perfil", title: "Perfil sem revisão", detail: `revisto em ${formatDateShort(student.profileReviewedAt)}`, href: `/estudantes/${id}/perfil`, date: student.profileReviewedAt }, id));
    }
    if (student.caseStudy?.status === "rascunho") {
      push(due, item({ key: `estudo-${id}`, kind: "estudo", title: "Estudo de caso em rascunho", detail: `editado em ${formatDateShort(student.caseStudy.updatedAt)}`, href: `/estudantes/${id}/estudo-de-caso`, date: student.caseStudy.updatedAt }, id));
    }
  }

  for (const agreement of facts.agreements ?? []) {
    push(due, item({ key: `combinado-${agreement.id}`, kind: "combinado", title: "Combinado da reunião", detail: `${agreement.step} (${agreement.owner})`, href: `/estudantes/${agreement.studentId}/reunioes`, date: agreement.due, crossed: isPastDay(agreement.due, now) }, agreement.studentId));
  }

  const incomplete = facts.incompleteRegistries ?? 0;
  if (incomplete) {
    due.push({ key: "cadastros", kind: "cadastro", title: incomplete === 1 ? "Cadastro a completar" : "Cadastros a completar", subject: null, detail: "ano, turma, turno ou responsável", href: "/estudantes/completar", date: null, when: plural(incomplete, "estudante", "estudantes"), count: null, crossed: false });
  }

  const requests = facts.privacyRequests ?? [];
  if (requests.length) {
    const next = requests.reduce((first, date) => (date < first ? date : first));
    due.push({ key: "pedidos", kind: "pedido", title: requests.length === 1 ? "Pedido da família sobre os dados" : `${requests.length} pedidos de famílias sobre os dados`, subject: null, detail: `responder até ${formatDateShort(next)}`, href: "/privacidade", date: next, when: whenWords(next, now), count: null, crossed: isPastDay(next, now) });
  }

  const time = (entry: QueueItem) => entry.date?.getTime() ?? 0;
  const name = (a: QueueItem, b: QueueItem) => (a.subject ?? "").localeCompare(b.subject ?? "", "pt-BR");
  recent.sort((a, b) => time(b) - time(a) || name(a, b));
  due.sort((a, b) => time(a) - time(b) || Number(b.crossed) - Number(a.crossed) || name(a, b));
  return { recent, due };
}

function networkQueue(facts: QueueFacts, now: Date): Queue {
  const since = queueSince(now);
  const counted = (key: string, kind: QueueKind, count: number, [one, many]: [string, string], crossed = false, href = "/painel#atencao"): QueueItem[] =>
    count ? [{ key, kind, title: count === 1 ? one : many, subject: null, detail: null, href, date: null, when: null, count, crossed }] : [];
  const students = facts.students;
  const count = (test: (student: QueueStudent) => boolean) => students.filter(test).length;
  return {
    recent: [
      ...counted("aulas", "aula", facts.records.filter((record) => record.date >= since).length, ["Aula registrada", "Aulas registradas"], false, "/painel"),
      ...counted("conquistas", "conquista", facts.familyNotes.filter((note) => note.date >= since).length, ["Conquista contada pela família", "Conquistas contadas pelas famílias"], false, "/painel"),
      ...counted("novos", "novo", count((student) => isNewStudent(student, since)), ["Estudante novo", "Estudantes novos"], false, "/painel"),
    ],
    due: [
      ...counted("pedidos", "pedido", facts.privacyRequests?.length ?? 0, ["Pedido de família sobre os dados", "Pedidos de famílias sobre os dados"], (facts.privacyRequests ?? []).some((date) => isPastDay(date, now)), "/privacidade"),
      ...counted("revisoes-vencidas", "revisao", count((student) => hasAlert(student, "plano_vencido")), ["Plano com revisão vencida", "Planos com revisão vencida"], true),
      ...counted("sem-registro", "sem_registro", count((student) => hasAlert(student, "sem_registro")), [`Estudante sem registro há ${RECORD_GAP_DAYS} dias ou mais`, `Estudantes sem registro há ${RECORD_GAP_DAYS} dias ou mais`], true),
      ...counted("evolucao", "evolucao", count((student) => hasAlert(student, "tendencia", "queda_participacao")), ["Estudante com a evolução pedindo atenção", "Estudantes com a evolução pedindo atenção"], true),
      ...counted("aee", "aee", count((student) => hasAlert(student, ...ATTENDANCE)), ["Estudante com a frequência no AEE pedindo atenção", "Estudantes com a frequência no AEE pedindo atenção"], true),
      ...counted("revisoes", "revisao", count((student) => isReviewDue(student, now) && !hasAlert(student, "plano_vencido")), [`Revisão de plano nos próximos ${REVIEW_HORIZON_DAYS} dias`, `Revisões de plano nos próximos ${REVIEW_HORIZON_DAYS} dias`]),
    ],
  };
}

// Início: "Pendências" junta o que vence e o que espera uma decisão (sugestão
// de atividade, proposta de plano); "Desde ontem" fica com as novidades. Cada
// pendência leva a situação (ícone, texto e cor) e um filtro por assunto.
const DECISIONS: ReadonlyArray<QueueKind> = ["sugestao", "proposta"];

export const QUEUE_FILTERS = [
  { key: "registro", label: "Registro", kinds: ["sem_registro", "aee"] },
  { key: "plano", label: "Plano", kinds: ["revisao", "proposta", "estudo", "evolucao", "sondagem", "perfil"] },
  { key: "atividade", label: "Atividade", kinds: ["sugestao"] },
  { key: "cadastro", label: "Cadastro", kinds: ["cadastro"] },
  { key: "familia", label: "Família", kinds: ["pedido"] },
  { key: "combinados", label: "Combinados", kinds: ["combinado"] },
] as const satisfies ReadonlyArray<{ key: string; label: string; kinds: ReadonlyArray<QueueKind> }>;
export type QueueFilter = (typeof QUEUE_FILTERS)[number]["key"];

export const parseQueueFilter = (value: string): QueueFilter | "" => QUEUE_FILTERS.find((filter) => filter.key === value)?.key ?? "";

export type QueueBadge = { kind: "late" | "warn" | "soon" | "doing" | "todo" | "info"; label: string };
export type QueueRow = QueueItem & { badge: QueueBadge | null };

/** Os últimos dias do prazo (requestStatus, em privacy-core.ts, usa a mesma medida). */
const PRESSING = /^(hoje|amanhã|em [23] dias)$/;

const badgeOf = (crossed: boolean, when: string) =>
  crossed ? { kind: "late" as const, label: `Venceu ${when}` } : { kind: PRESSING.test(when) ? ("warn" as const) : ("soon" as const), label: `Vence ${when}` };

/** A situação de um prazo: vencido, nos últimos dias ou a vencer. */
export const dueBadge = (due: Date, now: Date) => badgeOf(isPastDay(due, now), whenWords(due, now));

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A situação da linha. Sem nomes (números da rede), a linha mostra o número no lugar. */
export function queueBadge(item: QueueItem, fresh: boolean): QueueBadge | null {
  if (item.count !== null) return null;
  const when = item.when ?? "";
  if (item.kind === "revisao") return item.crossed ? { kind: "late", label: `Venceu ${when}` } : { kind: "soon", label: `Vence ${when}` };
  if (item.kind === "sem_registro" || item.kind === "aee") return { kind: "late", label: capitalized(when) };
  if (item.kind === "sondagem") return { kind: "late", label: `Venceu ${when}` };
  if (item.kind === "pedido" || item.kind === "combinado") return badgeOf(item.crossed, when);
  if (item.kind === "perfil") return { kind: "todo", label: `Revisto ${when}` };
  if (item.kind === "evolucao") return { kind: "warn", label: capitalized(when) };
  if (item.kind === "cadastro") return { kind: "todo", label: when };
  if (item.kind === "estudo") return { kind: "doing", label: "Em andamento" };
  if (DECISIONS.includes(item.kind)) return fresh ? { kind: "info", label: "Nova" } : { kind: "todo", label: capitalized(when) };
  return { kind: "info", label: capitalized(when) };
}

export function homeQueue(queue: Queue, filter: QueueFilter | "" = "") {
  const row = (fresh: boolean) => (item: QueueItem): QueueRow => ({ ...item, badge: queueBadge(item, fresh) });
  const all = [...queue.due.map(row(false)), ...queue.recent.filter((item) => DECISIONS.includes(item.kind)).map(row(true))]
    .sort((a, b) => Number(b.crossed) - Number(a.crossed) || (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
  const kindsOf = (key: QueueFilter | "") => QUEUE_FILTERS.find((item) => item.key === key)?.kinds as ReadonlyArray<QueueKind> | undefined;
  const only = kindsOf(filter);
  return {
    pending: only ? all.filter((item) => only.includes(item.kind)) : all,
    total: all.length,
    // Os tipos que há para separar: o filtro só mostra estes (e só aparece com dois ou mais).
    filters: QUEUE_FILTERS.filter((item) => all.some((row) => (item.kinds as ReadonlyArray<QueueKind>).includes(row.kind))).map((item) => item.key),
    news: queue.recent.filter((item) => !DECISIONS.includes(item.kind)).map(row(true)),
  };
}
