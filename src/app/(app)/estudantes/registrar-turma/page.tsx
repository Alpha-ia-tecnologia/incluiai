import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can, roleLabel, rolesWith } from "@/lib/roles";
import { CRITERION_MET, PARTICIPATION, SUPPORT_LEVELS } from "@/lib/scale";
import { LESSON_DAYS_BACK, accountAuthorRole, defaultObjectiveId, lessonDays } from "@/lib/lesson-log";
import { classField, classSavedText, parseClassKey, readClassSaved } from "@/lib/class-lessons";
import { classStudents } from "@/lib/class-records";
import { saveClassLesson } from "@/actions/class-lessons";
import { param, type SearchParams } from "@/lib/search-params";
import { Card, PageHeader } from "@/components/ui";
import { BackLink } from "@/components/back-link";
import { CreatedNotice } from "@/components/created-notice";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS, choiceCls, hintCls, inputCls, labelCls } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Aula da turma" };

const radioCls = "size-4 shrink-0 accent-[var(--brand)]";
const DAY_CHOICES = [["hoje", "Hoje"], ["ontem", "Ontem"], ["outro", "Outro dia"]] as const;
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("");

// Registrar a aula da turma de uma vez: uma linha por estudante, Faltou num toque ou os 3 toques.
export default async function ClassLessonPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = await searchParams;
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const key = param(query.turma);
  const parsed = parseClassKey(key);
  const students = parsed ? await classStudents(user, key) : [];
  if (!parsed || !students.length) notFound();
  const prisma = await db();
  const ids = students.map((student) => student.id);
  const [objectives, entries] = await Promise.all([
    prisma.objective.findMany({
      where: { status: "ativo", plan: { status: "ativo", studentId: { in: ids } } },
      select: { id: true, action: true, plan: { select: { studentId: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.diaryEntry.findMany({ where: { studentId: { in: ids }, objectiveId: { not: null } }, select: { studentId: true, objectiveId: true, date: true } }),
  ]);
  const saved = readClassSaved(query);
  const accountRole = accountAuthorRole(user.role);
  // Faltou no AEE é falta do atendimento, com motivo; na sala comum, só não há aula.
  const asksReason = can(user.role, "recordAee") && (accountRole === "professor_aee" || accountRole === "");
  const days = lessonDays();
  const save = saveClassLesson.bind(null, key);
  const fields = Object.fromEntries([
    ["lessonDay", "lessonDay"],
    ["authorRole", "authorRole"],
    ...ids.flatMap((id) => [
      [classField("participation", id), `${classField("participation", id)}-total`],
      [classField("support", id), classField("support", id)],
      [classField("criterion", id), `${classField("criterion", id)}-sim`],
      [classField("reason", id), classField("reason", id)],
    ]),
  ]);

  return (
    <div className="min-w-0 max-w-3xl">
      <BackLink href={`/estudantes?${new URLSearchParams({ acao: "registrar", turma: key })}`}>Registrar aula</BackLink>
      <PageHeader
        title="Aula da turma"
        lede={`${parsed.className} · ${students[0].school.name} · ${students.length} ${students.length === 1 ? "estudante" : "estudantes"}. Para cada um, marque Faltou ou responda os 3 toques.`}
      />
      {saved ? <CreatedNotice>{classSavedText(saved)}</CreatedNotice> : null}
      <ActionForm action={save} fields={fields} className="grid min-w-0 gap-4">
        <Card>
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset className="group min-w-0">
              <legend className={labelCls}>Dia da aula</legend>
              <div className="flex flex-wrap gap-2">
                {DAY_CHOICES.map(([value, label]) => (
                  <label key={value} className={choiceCls}>
                    <input type="radio" id={`dia-${value}`} name="lessonDayChoice" value={value} defaultChecked={value === "hoje"} className={radioCls} />
                    {label}
                  </label>
                ))}
              </div>
              <div className="mt-3 hidden group-has-[#dia-outro:checked]:block">
                <label htmlFor="lessonDay" className={labelCls}>Qual dia?</label>
                <input id="lessonDay" name="lessonDayOther" type="date" min={days.earliest} max={days.today} aria-describedby="lessonDay-dica" className={inputCls} />
                <p id="lessonDay-dica" className={hintCls}>Até {LESSON_DAYS_BACK} dias atrás.</p>
              </div>
            </fieldset>
            {accountRole ? (
              <p className="self-start text-sm text-ink-soft">
                Seu papel: <span className="font-medium text-ink" data-papel={accountRole}>{roleLabel(accountRole)}</span>
                <input type="hidden" name="authorRole" value={accountRole} />
              </p>
            ) : (
              <div className="min-w-0">
                <label htmlFor="authorRole" className={labelCls}>Seu papel nestes registros</label>
                <select id="authorRole" name="authorRole" defaultValue="" className={inputCls}>
                  <option value="" disabled>Escolha o papel</option>
                  {rolesWith("editRecord").map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
                </select>
              </div>
            )}
          </div>
        </Card>

        <ul aria-label="Estudantes da turma" className="grid gap-3">
          {students.map((student) => {
            const own = objectives.filter((objective) => objective.plan.studentId === student.id);
            const chosen = defaultObjectiveId(own, entries.filter((entry) => entry.studentId === student.id));
            const field = (kind: Parameters<typeof classField>[0]) => classField(kind, student.id);
            return (
              <li key={student.id} data-linha={student.id} className="group min-w-0 rounded-2xl border border-line bg-paper-raised p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-3 text-base font-medium leading-snug text-ink">
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-medium text-ink" style={{ backgroundColor: `oklch(88% 0.07 ${student.avatarHue})` }}>{initials(student.name)}</span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{student.name}</span>
                  </p>
                  <label className={choiceCls}>
                    <input type="checkbox" id={field("absent")} name={field("absent")} value="1" data-faltou className={radioCls} />
                    Faltou<span className="sr-only">: {student.name}</span>
                  </label>
                </div>
                {/* Com Faltou marcado, os 3 toques somem: o servidor ignora o que tiver ficado neles. */}
                <div className="mt-4 grid min-w-0 gap-4 group-has-[[data-faltou]:checked]:hidden">
                  <div className="min-w-0">
                    <label htmlFor={field("objective")} className={labelCls}>Objetivo</label>
                    <select id={field("objective")} name={field("objective")} defaultValue={chosen} className={inputCls}>
                      {own.map((objective) => <option key={objective.id} value={objective.id}>{objective.action}</option>)}
                      <option value="">Sem objetivo do plano</option>
                    </select>
                  </div>
                  <fieldset className="min-w-0">
                    <legend className={labelCls}>Participação<span className="sr-only">: {student.name}</span></legend>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {Object.entries(PARTICIPATION).map(([value, term]) => (
                        <label key={value} className={choiceCls}>
                          <input type="radio" id={`${field("participation")}-${value}`} name={field("participation")} value={value} className={radioCls} />
                          {term.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="min-w-0 sm:max-w-sm">
                    <label htmlFor={field("support")} className={labelCls}>Apoio necessário<span className="sr-only">: {student.name}</span></label>
                    <select id={field("support")} name={field("support")} defaultValue="" className={inputCls}>
                      <option value="" disabled>Quanto apoio foi preciso?</option>
                      {SUPPORT_LEVELS.map((level) => <option key={level.level} value={level.level}>{level.label}</option>)}
                    </select>
                  </div>
                  <fieldset className="min-w-0">
                    <legend className={labelCls}>Resultado<span className="sr-only">: {student.name}</span></legend>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {Object.entries(CRITERION_MET).map(([value, term]) => (
                        <label key={value} className={choiceCls}>
                          <input type="radio" id={`${field("criterion")}-${value}`} name={field("criterion")} value={value} className={radioCls} />
                          {term.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
                {asksReason ? (
                  <div className="mt-4 hidden min-w-0 group-has-[[data-faltou]:checked]:block">
                    <label htmlFor={field("reason")} className={labelCls}>Motivo da falta no AEE<span className="sr-only">: {student.name}</span></label>
                    <input id={field("reason")} name={field("reason")} maxLength={300} className={inputCls} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="save-bar flex flex-wrap items-center gap-3">
          <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando a aula da turma…"><ACTION_ICONS.salvar size={16} aria-hidden /> Salvar a aula da turma</PendingButton>
        </div>
      </ActionForm>
    </div>
  );
}
