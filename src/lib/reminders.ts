import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { currentTenant, db, forEachMunicipality } from "./prisma";
import { alertsFor } from "./student-alerts";
import { REASSESS_WEEKS } from "./assessment";
import { DAY_MS } from "./dates";
import { isLinkedRole, isPlatformRole, isRole } from "./roles";
import { linkedStudentIds } from "./policy";
import { schoolRecipients, type Recipient } from "./notices";
import { emailConfigured, sendEmail } from "./email";
import { loadWorkQueue } from "./work-queue";
import { configuredAppUrl, platformDomain, remindersOn } from "./env-config";
import { municipalityAddress } from "./tenancy-core";
import { REMINDER_GAP_DAYS, REMINDER_KIND, chooseReminder, nextDailyRun, nextWeeklyRun, reminderCandidates, weeklySummaryEmail, type ReminderFacts } from "./reminders-core";

// Sem "server-only": o agendador sobe com o servidor (src/instrumentation.ts), como o monitor do Censo.

const LOCK_MS = 10 * 60_000;
const TICK_MS = 60_000;
const BATCH = 200;
const RECENT_SESSIONS = 20;
const INSTANCE = `${process.pid}:${randomUUID().slice(0, 8)}`;

const studentFields = {
  id: true, name: true, schoolId: true, hasAEE: true,
  plans: { where: { status: "ativo" }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, reviewDate: true } },
  assessments: { orderBy: { appliedAt: "desc" }, take: 1, select: { appliedAt: true } },
  profile: { select: { updatedAt: true } },
  aeeSessions: { orderBy: { date: "desc" }, take: RECENT_SESSIONS, select: { date: true, status: true } },
} satisfies Prisma.StudentSelect;
type StudentRow = Prisma.StudentGetPayload<{ select: typeof studentFields }>;

function factsOf(student: StudentRow, now: Date): ReminderFacts {
  const assessed = student.assessments[0]?.appliedAt;
  return {
    id: student.id,
    name: student.name,
    plan: student.plans[0] ?? null,
    // Só a frequência do AEE: os outros avisos do Resumo não viram lembrete.
    alerts: alertsFor({ plans: [], entries: [], hasAee: student.hasAEE, aeeSessions: student.aeeSessions, now }),
    reassessDue: assessed ? new Date(assessed.getTime() + REASSESS_WEEKS * 7 * DAY_MS) : null,
    profileReviewedAt: student.profile?.updatedAt ?? null,
  };
}

const duplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** Para cada pessoa da equipe, o lembrete que cabe hoje sobre o estudante (reminders-core.ts). */
async function remindTeam(student: StudentRow, recipients: readonly Recipient[], now: Date, alreadyKnows: string | null = null): Promise<number> {
  const candidates = reminderCandidates(factsOf(student, now), now);
  if (!candidates.length || !recipients.length) return 0;
  const prisma = await db();
  const history = await prisma.notification.findMany({
    where: {
      userId: { in: recipients.map((recipient) => recipient.id) }, studentId: student.id, kind: REMINDER_KIND,
      OR: [{ key: { in: candidates.map((item) => item.key) } }, { createdAt: { gte: new Date(now.getTime() - (REMINDER_GAP_DAYS + 1) * DAY_MS) } }],
    },
    select: { userId: true, key: true, createdAt: true },
  });
  let written = 0;
  for (const recipient of recipients) {
    const mine = history.filter((item) => item.userId === recipient.id);
    const lastAt = mine.reduce<Date | null>((last, item) => (!last || item.createdAt > last ? item.createdAt : last), null);
    const reminder = chooseReminder(candidates, { sent: mine.flatMap((item) => (item.key ? [item.key] : [])), lastAt }, now);
    if (!reminder) continue;
    try {
      await prisma.notification.create({
        data: {
          userId: recipient.id, studentId: student.id, kind: REMINDER_KIND, key: reminder.key, title: reminder.title, href: reminder.href,
          // Quem acabou de registrar o que gerou o lembrete já sabe: fica na lista, sem acender o sino.
          readAt: recipient.id === alreadyKnows ? now : null,
        },
      });
      written += 1;
    } catch (error) {
      if (!duplicate(error)) throw error;
    }
  }
  return written;
}

/** Logo depois de registrar a frequência do AEE: a terceira falta seguida não espera a manhã seguinte. */
export async function remindAbout(studentId: string, actorId: string, now: Date = new Date()): Promise<void> {
  try {
    const prisma = await db();
    const student = await prisma.student.findFirst({ where: { id: studentId, status: "ativo" }, select: studentFields });
    if (!student) return;
    await remindTeam(student, await schoolRecipients(student.schoolId, "teamNotices"), now, actorId);
  } catch (error) {
    // O registro já foi salvo; o lembrete sai na manhã seguinte.
    console.error("[lembretes] lembrete depois do registro falhou", error);
  }
}

/** Todos os estudantes ativos do município, aos poucos. */
export async function runReminders(now: Date = new Date()): Promise<string> {
  const prisma = await db();
  const teams = new Map<string, Recipient[]>();
  let written = 0;
  let cursor: string | undefined;
  for (;;) {
    const batch = await prisma.student.findMany({ where: { status: "ativo" }, select: studentFields, orderBy: { id: "asc" }, take: BATCH, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
    for (const student of batch) {
      if (!teams.has(student.schoolId)) teams.set(student.schoolId, await schoolRecipients(student.schoolId, "teamNotices"));
      written += await remindTeam(student, teams.get(student.schoolId) ?? [], now);
    }
    if (batch.length < BATCH) break;
    cursor = batch.at(-1)?.id;
  }
  return written === 1 ? "1 lembrete" : `${written} lembretes`;
}

async function emailAddress(): Promise<string | null> {
  const tenant = await currentTenant();
  const domain = platformDomain();
  return tenant.kind === "municipio" && domain ? municipalityAddress(tenant.slug, domain, null, "https") : configuredAppUrl();
}

/** Segunda de manhã: a cada pessoa que pediu, quantas pendências há na lista dela, sem nomes. */
export async function sendWeeklySummaries(now: Date = new Date()): Promise<string> {
  if (!emailConfigured()) return "e-mail desligado";
  const prisma = await db();
  const people = await prisma.user.findMany({
    where: { weeklySummary: true, deactivatedAt: null },
    select: { id: true, name: true, email: true, role: true, schoolId: true, studentId: true, studentLinks: { select: { studentId: true } } },
  });
  const address = await emailAddress();
  let sent = 0;
  for (const person of people) {
    // Quem tem a lista de pendências no Início (a família e o terapeuta, não).
    if (!isRole(person.role) || isLinkedRole(person.role) || isPlatformRole(person.role)) continue;
    const user = { id: person.id, name: person.name, email: person.email, role: person.role, schoolId: person.schoolId, studentIds: linkedStudentIds(person) };
    const { queue } = await loadWorkQueue(user, now);
    const email = weeklySummaryEmail(queue.due, address);
    if (email && (await sendEmail(person.email, email.subject, email.text))) sent += 1;
  }
  return sent === 1 ? "1 resumo enviado" : `${sent} resumos enviados`;
}

type Job = { first: (now: Date) => Date; next: (now: Date) => Date; run: (now: Date) => Promise<string> };

const JOBS: Record<string, Job> = {
  // Na primeira vez (servidor novo), os lembretes de hoje saem logo; depois, todo dia às 7h.
  lembretes: { first: (now) => now, next: nextDailyRun, run: runReminders },
  "resumo-semanal": { first: nextWeeklyRun, next: nextWeeklyRun, run: sendWeeklySummaries },
};

/** Roda a tarefa se chegou a hora e nenhuma outra instância está com ela (trava no banco). */
export async function jobTick(id: string, now: Date = new Date()): Promise<boolean> {
  const job = JOBS[id];
  const prisma = await db();
  const row = await prisma.scheduledJob.upsert({ where: { id }, create: { id, nextRunAt: job.first(now) }, update: {} });
  if (!row.nextRunAt || row.nextRunAt > now) return false;
  const claimed = await prisma.scheduledJob.updateMany({
    where: { id, nextRunAt: { lte: now }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { lockedBy: INSTANCE, lockedUntil: new Date(now.getTime() + LOCK_MS) },
  });
  if (!claimed.count) return false;
  let status = "";
  try {
    status = await job.run(now);
  } catch (error) {
    status = `erro: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`;
    console.error(`[${id}] tarefa agendada falhou`, error);
  } finally {
    await prisma.scheduledJob.update({ where: { id }, data: { lockedBy: null, lockedUntil: null, lastRunAt: now, lastStatus: status, nextRunAt: job.next(now) } });
  }
  return true;
}

const timers = globalThis as unknown as { reminders?: ReturnType<typeof setInterval> };

// O recarregamento do modo dev não duplica.
export function startReminders() {
  if (!remindersOn() || timers.reminders) return;
  const tick = () => void forEachMunicipality(async () => {
    for (const id of Object.keys(JOBS)) await jobTick(id);
  }).catch((error) => console.error("[lembretes] agendador falhou", error));
  timers.reminders = setInterval(tick, TICK_MS);
  timers.reminders.unref?.();
  tick();
}
