"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type Ref } from "react";
import Link from "next/link";
import { ArrowRight, CalendarX, Check, LoaderCircle, NotebookPen, Plus, Save, Sprout, TrendingUp } from "lucide-react";
import { AEE_SESSION_STATUS, AEE_SESSION_STATUSES, CRITERION_MET, PARTICIPATION, SUPPORT_LEVELS, type AeeSessionStatus } from "@/lib/scale";
import { roleLabel, rolesWith } from "@/lib/roles";
import { RECOMMENDATION_OPTIONS, WHAT_WORKED_OPTIONS } from "@/lib/form-options";
import { LESSON_DAYS_BACK, asksAttendance, lessonOutcome, lessonProblems, missedLesson, missingAnswers, supportFromInput, type LessonOutcome, type LessonTip, type SavedLesson } from "@/lib/lesson-log";
import { isoToBr } from "@/lib/dates";
import { proposalText } from "@/lib/objective-step";
import { VoiceNote } from "@/components/voice-note";
import { ChoiceField, MultiChoiceField } from "@/components/choice-field";
import { Field, FieldError, FormResult, errorIdOf } from "@/components/form-kit";
import { BUTTON_CLS, buttonCls, inputCls, labelCls, choiceCls } from "@/components/form-styles";
import { SupportSteps } from "@/components/viz/support-steps";
import type { ActionResult } from "@/lib/action-result";

type Failure = Extract<ActionResult, { ok: false }>;

const participationChoices = Object.entries(PARTICIPATION).map(([value, term]) => [value, term.answer]);
const criterionChoices = Object.entries(CRITERION_MET).map(([value, term]) => [value, term.answer]);
const roleOptions = rolesWith("editRecord").map((value) => ({ value, label: roleLabel(value) }));
const NO_ANSWER = "Não foi possível confirmar o salvamento. Suas respostas foram mantidas. Confira o histórico antes de tentar novamente.";
const FIELD_IDS: Record<string, string> = {
  lessonDay: "lessonDay",
  attendance: "atendimento-realizado",
  reason: "attendanceReason",
  participation: `participation-${participationChoices[0][0]}`,
  supportLevel: "supportLevel",
  criterionMet: `criterionMet-${criterionChoices[0][0]}`,
  authorRole: "authorRole",
};
const invalidCls = "aria-invalid:border-coral";
const DAY_CHOICES = [["hoje", "Hoje"], ["ontem", "Ontem"], ["outro", "Outro dia"]] as const;
const ATTENDANCE_CHOICES = AEE_SESSION_STATUSES.map((status) => [status, AEE_SESSION_STATUS[status].label] as const);
const chipCls = "inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand";
type DayChoice = (typeof DAY_CHOICES)[number][0];

/** Ao corrigir: as respostas salvas, para o formulário reabrir como estava. */
export type LessonDefaults = {
  lessonDay: { choice: DayChoice; day: string };
  participation: string;
  supportLevel: number;
  criterionMet: string;
  note: string;
  whatWorked: string;
  recommendation: string;
};
const fieldName = (target: EventTarget) => (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement ? target.name : "");

export function DiaryForm({
  saveAction, studentId, studentName, objectives, activities, initialActivityId, initialObjectiveId, accountRole, viewerRole, tips, days, defaults,
}: {
  saveAction: (formData: FormData) => Promise<ActionResult<SavedLesson>>;
  studentId: string;
  studentName: string;
  objectives: { id: string; label: string; criterion: string }[];
  activities: { id: string; title: string }[];
  initialActivityId: string;
  initialObjectiveId: string;
  accountRole: string;
  /** Perfil de quem está registrando: com a frequência do AEE, o registro pergunta pelo atendimento. */
  viewerRole: string;
  /** O que tentar, deixado na última aula de cada objetivo ("" para sem objetivo do plano). */
  tips: Record<string, LessonTip>;
  /** Hoje, ontem e o dia mais antigo aceito (AAAA-MM-DD, dia de Brasília), vindos do servidor. */
  days: { today: string; yesterday: string; earliest: string };
  /** Corrigir um registro: o formulário reabre com as respostas, e a ação volta ao histórico. */
  defaults?: LessonDefaults;
}) {
  const savedRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saved, setSaved] = useState<SavedLesson | null>(null);
  const problemOf = (field: string) => failure?.problems?.find((problem) => problem.field === field)?.message;
  const [objectiveId, setObjectiveId] = useState(initialObjectiveId);
  const [activityId, setActivityId] = useState(initialActivityId);
  const [authorRole, setAuthorRole] = useState(accountRole);
  const [choosingRole, setChoosingRole] = useState(!accountRole);
  // O dia fica para a próxima aula: quem registra a de ontem costuma registrar mais de uma.
  const [dayChoice, setDayChoice] = useState<DayChoice>(defaults?.lessonDay.choice ?? "hoje");
  // Frequência do AEE no mesmo envio (não ao corrigir: a frequência tem a página dela). Com falta, não houve aula.
  const [attendance, setAttendance] = useState<AeeSessionStatus>("realizado");
  const attendanceAsked = !defaults && asksAttendance(viewerRole, authorRole);
  const missed = attendanceAsked && missedLesson(attendance);
  const selectedObjective = objectives.find((objective) => objective.id === objectiveId);
  const tip = tips[objectiveId];

  // O cartão entra numa transição: o foco vai para o título quando ele já está na página.
  useEffect(() => {
    if (!saved) return;
    savedRef.current?.focus({ preventScroll: true });
    savedRef.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [saved]);

  // O resumo de erros recebe o foco quando aparece (e não quando um erro é corrigido).
  const focusSummary = useRef(false);
  useEffect(() => {
    if (!failure || !focusSummary.current) return;
    focusSummary.current = false;
    summaryRef.current?.focus({ preventScroll: true });
    summaryRef.current?.scrollIntoView({ block: "start" });
  }, [failure]);

  function answered(field: string) {
    setFailure((current) => {
      if (!current?.problems?.length) return null;
      const problems = current.problems.filter((problem) => problem.field !== field);
      if (problems.length === current.problems.length) return current;
      return problems.length ? { ...current, message: missingAnswers(problems.length), problems } : null;
    });
  }

  function anotherLesson() {
    setSaved(null);
    setAttendance("realizado");
    setObjectiveId(initialObjectiveId);
    requestAnimationFrame(() => {
      const first = document.getElementById(objectives.length ? "objectiveId" : FIELD_IDS.participation);
      first?.focus({ preventScroll: true });
      first?.closest("section")?.scrollIntoView({ block: "start" });
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const formData = new FormData(event.currentTarget);
    const problems = lessonProblems({
      participation: String(formData.get("participation") ?? ""),
      supportLevel: supportFromInput(formData.get("supportLevel")),
      criterionMet: String(formData.get("criterionMet") ?? ""),
      authorRole: String(formData.get("authorRole") ?? ""),
      lessonDay: String(formData.get("lessonDay") ?? ""),
      attendance: attendanceAsked ? attendance : null,
      reason: String(formData.get("reason") ?? ""),
    });
    if (problems.length) {
      focusSummary.current = true;
      setFailure({ ok: false, message: missingAnswers(problems.length), problems });
      return;
    }
    submitting.current = true;
    setFailure(null);
    startTransition(async () => {
      let outcome: ActionResult<SavedLesson>;
      try {
        outcome = await saveAction(formData);
      } catch {
        outcome = { ok: false, message: NO_ANSWER };
      }
      submitting.current = false;
      // Ao corrigir, a ação leva de volta ao histórico: não há resposta a mostrar aqui.
      if (!outcome) return;
      if (outcome.ok) {
        setActivityId("");
        setSaved(outcome.value);
      } else {
        focusSummary.current = true;
        setFailure(outcome);
      }
    });
  }

  if (saved) {
    const objective = objectives.find((item) => item.id === saved.objectiveId);
    return <SavedLessonCard headingRef={savedRef} saved={saved} objectiveLabel={objective?.label ?? null} studentId={studentId} studentName={studentName} onAnother={anotherLesson} />;
  }

  return (
    <form noValidate onSubmit={submit} onChange={(event) => answered(fieldName(event.target))} aria-busy={pending} className="space-y-6">
      {failure ? <FormResult ref={summaryRef} result={failure} fields={FIELD_IDS} /> : null}
      <fieldset disabled={pending} className="space-y-6 disabled:opacity-65">
        <section aria-labelledby="diary-step-1" className="space-y-4 rounded-2xl bg-surface-muted/60 p-4 sm:p-5">
          <h3 id="diary-step-1" className="flex items-center gap-3 text-base font-semibold text-ink">
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">1</span>
            O que foi trabalhado
          </h3>
          <fieldset aria-describedby={problemOf("lessonDay") ? errorIdOf("lessonDay") : undefined}>
            <legend className={labelCls}>Dia da aula</legend>
            <ChipGroup name="lessonDayChoice" idPrefix="dia" choices={DAY_CHOICES} value={dayChoice} onChange={setDayChoice} />
            {dayChoice === "outro" ? (
              <div className="mt-3">
                <label htmlFor="lessonDay" className={labelCls}>Qual dia?</label>
                <input
                  id="lessonDay" type="date" name="lessonDay" min={days.earliest} max={days.today} required
                  defaultValue={defaults?.lessonDay.choice === "outro" ? defaults.lessonDay.day : undefined}
                  aria-invalid={problemOf("lessonDay") ? true : undefined}
                  aria-describedby={`lessonDay-dica${problemOf("lessonDay") ? ` ${errorIdOf("lessonDay")}` : ""}`}
                  className={`${inputCls} ${invalidCls} sm:max-w-60`}
                />
                <p id="lessonDay-dica" className="mt-1.5 text-sm text-ink-soft">De hoje até {LESSON_DAYS_BACK} dias atrás.</p>
              </div>
            ) : (
              <input type="hidden" name="lessonDay" value={dayChoice === "ontem" ? days.yesterday : days.today} />
            )}
            {problemOf("lessonDay") ? <FieldError id={errorIdOf("lessonDay")}>{problemOf("lessonDay")}</FieldError> : null}
          </fieldset>
          {attendanceAsked ? (
            <fieldset aria-describedby={problemOf("attendance") ? errorIdOf("attendance") : undefined}>
              <legend className={labelCls}>Atendimento do AEE</legend>
              <ChipGroup name="attendance" idPrefix="atendimento" choices={ATTENDANCE_CHOICES} value={attendance} onChange={setAttendance} />
              {missed ? (
                <div className="mt-3">
                  <label htmlFor="attendanceReason" className={labelCls}>
                    {attendance === "falta" ? "Motivo da falta" : "Motivo do cancelamento"}<span className="font-normal text-ink-soft"> (obrigatório)</span>
                  </label>
                  <input
                    id="attendanceReason" name="reason" required maxLength={300}
                    placeholder={attendance === "falta" ? "Ex.: consulta médica informada pela família" : "Ex.: reunião pedagógica no horário"}
                    aria-invalid={problemOf("reason") ? true : undefined}
                    aria-describedby={problemOf("reason") ? errorIdOf("reason") : undefined}
                    className={`${inputCls} ${invalidCls}`}
                  />
                  {problemOf("reason") ? <FieldError id={errorIdOf("reason")}>{problemOf("reason")}</FieldError> : null}
                </div>
              ) : null}
              {problemOf("attendance") ? <FieldError id={errorIdOf("attendance")}>{problemOf("attendance")}</FieldError> : null}
            </fieldset>
          ) : null}
          {missed ? null : objectives.length ? (
            <Field id="objectiveId" label="Objetivo do plano" note="opcional">
              {(control) => (
                <select {...control} name="objectiveId" value={objectiveId} onChange={(event) => setObjectiveId(event.target.value)} className={inputCls}>
                  {objectives.map((objective) => <option key={objective.id} value={objective.id}>{objective.label}</option>)}
                  <option value="">Sem objetivo do plano neste registro</option>
                </select>
              )}
            </Field>
          ) : (
            <p className="text-sm leading-relaxed text-ink-soft">
              Ainda não há um objetivo ativo. Você pode registrar a aula agora e <Link href={`/estudantes/${studentId}/ppi`} className="font-medium text-brand-strong underline underline-offset-4">preparar o plano depois</Link>.
            </p>
          )}
          {/* A aula começa de onde a anterior parou: o que ficou para tentar neste objetivo. */}
          {tip && !missed ? (
            <p data-ultima-aula className="rounded-xl bg-brand-soft p-3 text-sm leading-relaxed text-ink">
              <span className="font-medium">{tip.lead}: </span>{tip.text}
            </p>
          ) : null}
          {activities.length > 0 && !missed ? (
            <Field id="activityId" label="Atividade usada" note="opcional" hint="Se escolher uma atividade, ela será marcada como realizada ao salvar.">
              {(control) => (
                <select {...control} name="activityId" value={activityId} onChange={(event) => setActivityId(event.target.value)} className={inputCls}>
                  <option value="">Outra atividade ou sem atividade selecionada</option>
                  {activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.title}</option>)}
                </select>
              )}
            </Field>
          ) : null}
        </section>

        {missed ? null : (
        <>
        <section aria-labelledby="diary-step-2" className="space-y-4 rounded-2xl border border-line p-4 sm:p-5">
          <h3 id="diary-step-2" className="flex items-center gap-3 text-base font-semibold text-ink">
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">2</span>
            Como o estudante participou
          </h3>
          <ChoiceGroup name="participation" legend="Participação" note="obrigatório" choices={participationChoices} defaultValue={defaults?.participation} error={problemOf("participation")} />
          <Field id="supportLevel" label="Quanto apoio foi necessário?" note="obrigatório" error={problemOf("supportLevel")}>
            {(control) => (
              <select {...control} name="supportLevel" defaultValue={defaults ? String(defaults.supportLevel) : ""} required className={`${inputCls} ${invalidCls}`}>
                <option value="" disabled>Escolha o apoio que o estudante precisou</option>
                {SUPPORT_LEVELS.map((level) => <option key={level.level} value={level.level}>{level.description}</option>)}
              </select>
            )}
          </Field>
        </section>

        <section aria-labelledby="diary-step-3" className="space-y-4 rounded-2xl border border-line p-4 sm:p-5">
          <h3 id="diary-step-3" className="flex items-center gap-3 text-base font-semibold text-ink">
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">3</span>
            O que aconteceu
          </h3>
          {selectedObjective?.criterion ? (
            <p className="rounded-xl bg-brand-soft p-3 text-sm leading-relaxed text-ink">
              <span className="font-medium">O que observar neste objetivo: </span>{selectedObjective.criterion}
            </p>
          ) : null}
          <ChoiceGroup name="criterionMet" legend="Conseguiu realizar o que era esperado?" note="obrigatório" choices={criterionChoices} defaultValue={defaults?.criterionMet} error={problemOf("criterionMet")} />
          <VoiceNote name="note" label="Conte o que você observou (opcional)" placeholder="Ex.: reconheceu o próprio nome entre três opções com ajuda de imagens." defaultValue={defaults?.note} />
        </section>

        <details open={Boolean(defaults?.whatWorked || defaults?.recommendation) || undefined} className="rounded-2xl border border-line p-4 sm:p-5">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-brand-strong">Adicionar mais detalhes (opcional)</summary>
          <div className="mt-4 space-y-6">
            <MultiChoiceField name="whatWorked" label="O que ajudou o estudante?" options={WHAT_WORKED_OPTIONS} defaultValue={defaults?.whatWorked} />
            <MultiChoiceField name="recommendation" label="O que tentar no próximo encontro?" options={RECOMMENDATION_OPTIONS} defaultValue={defaults?.recommendation} />
          </div>
        </details>
        </>
        )}

        {choosingRole ? (
          <ChoiceField
            id={FIELD_IDS.authorRole}
            name="authorRole"
            label="Seu papel neste registro (obrigatório)"
            options={roleOptions}
            defaultValue={authorRole}
            required
            placeholder="Escolha seu papel"
            otherPlaceholder="Ex.: intérprete de Libras"
            inputClassName={`${inputCls} ${invalidCls}`}
            error={problemOf("authorRole")}
            onValueChange={(value) => {
              setAuthorRole(value);
              if (value) answered("authorRole");
            }}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-3">
            <p className="text-sm text-ink-soft">Seu papel neste registro: <span className="font-medium text-ink" data-papel={authorRole}>{roleLabel(authorRole)}</span></p>
            <button
              type="button"
              aria-label="Alterar o papel neste registro"
              onClick={() => {
                setChoosingRole(true);
                requestAnimationFrame(() => document.getElementById(FIELD_IDS.authorRole)?.focus());
              }}
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline underline-offset-4"
            >
              Alterar
            </button>
            <input type="hidden" name="authorRole" value={authorRole} />
          </div>
        )}
      </fieldset>

      <div className="save-bar flex flex-col items-start gap-3 border-t border-line pt-5">
        <p role="status" aria-live="polite" className="text-sm leading-relaxed text-brand-strong">{pending ? (defaults ? "Salvando a correção…" : "Salvando seu registro…") : null}</p>
        <button type="submit" disabled={pending} className={`${buttonCls("primary", "lg")} w-full disabled:cursor-wait sm:w-auto`}>
          {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Save size={18} aria-hidden />}
          {pending ? "Salvando…" : missed ? (attendance === "falta" ? "Registrar a falta" : "Registrar o cancelamento") : defaults ? "Salvar correção" : "Salvar registro"}
        </button>
      </div>
    </form>
  );
}

function SavedLessonCard({ headingRef, saved, objectiveLabel, studentId, studentName, onAnother }: {
  headingRef: Ref<HTMLHeadingElement>;
  saved: SavedLesson;
  objectiveLabel: string | null;
  studentId: string;
  studentName: string;
  onAnother: () => void;
}) {
  const outcome = saved.steps ? lessonOutcome(saved.steps) : null;
  const missed = missedLesson(saved.attendance);
  const day = saved.day ? isoToBr(saved.day) : "";
  return (
    <section aria-labelledby="registro-salvo" data-resultado-registro className="space-y-5">
      <div className="flex items-start gap-3">
        {missed ? (
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink-soft"><CalendarX size={20} /></span>
        ) : (
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-soft text-green"><Sprout size={20} className="sprout-mark" /></span>
        )}
        <div className="min-w-0">
          <h3 ref={headingRef} id="registro-salvo" tabIndex={-1} className="text-base font-semibold text-ink">
            {missed ? (saved.attendance === "falta" ? "Falta registrada" : "Cancelamento registrado") : "Registro salvo"}
          </h3>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-soft [overflow-wrap:anywhere]">
            {missed ? `Atendimento do AEE de ${day}.` : objectiveLabel ?? "Sem objetivo do plano"}
          </p>
          {saved.attendance === "realizado" ? <p data-frequencia className="mt-1 text-sm text-ink">Atendimento do AEE de {day} marcado como realizado.</p> : null}
        </div>
      </div>
      {saved.steps ? (
        <div className="min-w-0 rounded-2xl border border-line p-4 sm:p-5">
          <SupportSteps data={saved.steps} size="regular" highlightLast name={objectiveLabel ?? undefined} />
          {outcome ? <OutcomeLine outcome={outcome} /> : null}
          {/* Subir ou descer o degrau: os registros propõem, a equipe decide no Plano. */}
          {saved.proposal && saved.proposal.direction !== "manter" && saved.objectiveId ? (
            <p data-proposta-degrau className="mt-3 text-sm leading-relaxed text-ink">
              {proposalText(saved.proposal)}{" "}
              <Link href={`/estudantes/${studentId}/ppi#objetivo-${saved.objectiveId}`} className="inline-flex min-h-11 items-center font-medium text-brand-strong underline underline-offset-4">Decidir no Plano</Link>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href="/estudantes?acao=registrar" className={BUTTON_CLS.primary}><NotebookPen size={16} aria-hidden /> Registrar outro estudante</Link>
        <button type="button" onClick={onAnother} className={BUTTON_CLS.secondary}><Plus size={16} aria-hidden /> Outra aula de {studentName}</button>
        {missed ? (
          <Link href={`/estudantes/${studentId}/atendimentos-aee`} className={BUTTON_CLS.quiet}><CalendarX size={16} aria-hidden /> Ver a frequência</Link>
        ) : (
          <Link href={`/estudantes/${studentId}/linha-do-tempo`} className={BUTTON_CLS.quiet}><TrendingUp size={16} aria-hidden /> Ver evolução</Link>
        )}
      </div>
    </section>
  );
}

// Fichas de escolha única (dia da aula, atendimento): as opções cabem numa linha também no celular.
function ChipGroup<T extends string>({ name, idPrefix, choices, value, onChange }: {
  name: string;
  idPrefix: string;
  choices: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {choices.map(([option, label]) => (
        <label key={option} className={`${chipCls} ${value === option ? "border-brand bg-brand-soft font-medium text-brand-strong" : "border-line bg-paper-raised text-ink hover:border-brand/50 hover:bg-brand-soft/40"}`}>
          <input id={`${idPrefix}-${option}`} type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
          {value === option ? <Check size={14} aria-hidden /> : null}
          {label}
        </label>
      ))}
    </div>
  );
}

function OutcomeLine({ outcome }: { outcome: LessonOutcome }) {
  if (outcome.reached) {
    return (
      <p data-resultado-frase className="mt-4 flex items-start gap-2 text-base font-medium text-green">
        <Check size={18} aria-hidden className="mt-0.5 shrink-0" />
        <span>Meta alcançada!{outcome.streak > 1 ? <span className="font-normal text-ink"> {outcome.level}, {outcome.note}.</span> : null}</span>
      </p>
    );
  }
  return (
    <p data-resultado-frase className="mt-4 text-base text-ink">
      <span className="font-medium">{outcome.level}</span>
      {outcome.goal ? <> <ArrowRight size={16} aria-hidden className="inline-block align-[-3px] text-ink-soft" /><span className="sr-only">rumo à</span> meta {outcome.goal}</> : null}
      {outcome.note ? `: ${outcome.note}` : ""}.
    </p>
  );
}

function ChoiceGroup({ name, legend, note, choices, defaultValue, error }: { name: string; legend: string; note: string; choices: string[][]; defaultValue?: string; error?: string }) {
  const errorId = errorIdOf(name);
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className={labelCls}>{legend}<span className="font-normal text-ink-soft"> ({note})</span></legend>
      <div className="grid gap-2">
        {choices.map(([value, label]) => (
          <label key={value} className={choiceCls}>
            <input id={`${name}-${value}`} type="radio" name={name} value={value} defaultChecked={value === defaultValue} required className="size-4 shrink-0 accent-[var(--brand)]" />
            {label}
          </label>
        ))}
      </div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </fieldset>
  );
}
