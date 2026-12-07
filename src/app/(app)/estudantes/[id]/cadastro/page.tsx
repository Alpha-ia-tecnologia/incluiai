import type { Metadata } from "next";
import { ArrowRightLeft, DoorOpen, History, RotateCcw, Save } from "lucide-react";
import { db } from "@/lib/prisma";
import { requireStudentPage } from "@/lib/page-context";
import { canManageEnrollment } from "@/lib/policy";
import { closeEnrollmentAction, reopenEnrollmentAction, transferStudentAction, updateStudentAction } from "@/actions/students";
import { EXIT_REASONS, exitReason, isToFill, missingText } from "@/lib/enrollment";
import { ACCESSIBILITY_NOTE_OPTIONS, AEE_FREQUENCY_OPTIONS, GRADE_YEAR_OPTIONS } from "@/lib/form-options";
import { SHIFTS, STAGES } from "@/lib/scale";
import { brDay, calendarDay, formatDate } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { BackLink } from "@/components/back-link";
import { CreatedNotice } from "@/components/created-notice";
import { param, type SearchParams } from "@/lib/search-params";
import { ChoiceField, MultiChoiceField } from "@/components/choice-field";
import { Assurances } from "@/components/explain";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, choiceCls, inputCls, textareaCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Cadastro" };

const KIND_TITLE: Record<string, string> = { transferencia: "Mudança de escola", ano: "Novo ano letivo", saida: "Acompanhamento encerrado", retorno: "Acompanhamento retomado" };
const NOTICES: Record<string, string> = { encerrado: "Acompanhamento encerrado. O histórico fica guardado.", retomado: "Acompanhamento retomado." };
const summaryCls = "cursor-pointer py-3 text-sm font-medium text-ink";

export default async function StudentRegistryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const notice = NOTICES[param((await searchParams).aviso)];
  const { user, student } = await requireStudentPage(id, "Cadastro", { need: "edit", otherwise: `/estudantes/${id}` });
  const prisma = await db();
  const manages = canManageEnrollment(user, student);
  const [classes, schools, events] = await Promise.all([
    prisma.schoolClass.findMany({ where: { schoolId: student.schoolId }, select: { name: true }, orderBy: { name: "asc" } }),
    manages ? prisma.school.findMany({ where: { id: { not: student.schoolId } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    prisma.enrollmentEvent.findMany({ where: { studentId: id }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
  ]);
  const value = (text: string) => (isToFill(text) ? "" : text);
  const missing = missingText(student);
  const active = student.status === "ativo";

  return (
    <>
      <BackLink href={`/estudantes/${id}`}>Resumo</BackLink>
      <PageHeader level={2} title="Cadastro" lede={missing ? `${missing} para completar.` : undefined} />
      {notice ? <CreatedNotice key={notice}>{notice}</CreatedNotice> : null}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionTitle>Dados do estudante</SectionTitle>
          <ActionForm
            action={updateStudentAction.bind(null, id)}
            success="Cadastro salvo."
            fields={{ name: "cadastro-nome", birthDate: "cadastro-nascimento", stage: "cadastro-etapa", gradeYear: "cadastro-ano", className: "cadastro-turma", shift: "cadastro-turno", guardianName: "cadastro-responsavel" }}
            className="@container grid gap-5"
          >
            <div className="grid items-start gap-4 @lg:grid-cols-2">
              <Field id="cadastro-nome" label="Nome completo *">{(control) => <input {...control} name="name" required defaultValue={student.name} className={inputCls} />}</Field>
              <Field id="cadastro-nascimento" label="Data de nascimento *">{(control) => <input {...control} name="birthDate" type="date" required max={brDay()} defaultValue={calendarDay(student.birthDate)} className={inputCls} />}</Field>
              <Field id="cadastro-etapa" label="Etapa *">
                {(control) => (
                  <select {...control} name="stage" required defaultValue={student.stage} className={inputCls}>
                    {Object.entries(STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                )}
              </Field>
              <ChoiceField key={`ano-${student.gradeYear}`} id="cadastro-ano" name="gradeYear" label="Ano / série *" options={GRADE_YEAR_OPTIONS} defaultValue={value(student.gradeYear)} required={!isToFill(student.gradeYear)} otherPlaceholder="Ex.: Multisseriada" />
              <ChoiceField key={`turma-${student.className}`} id="cadastro-turma" name="className" label="Turma *" options={classes.map((item) => item.name)} defaultValue={value(student.className)} required={!isToFill(student.className)} otherPlaceholder="Ex.: Turma Girassol" />
              <ChoiceField key={`turno-${student.shift}`} id="cadastro-turno" name="shift" label="Turno *" options={Object.entries(SHIFTS).map(([key, label]) => ({ value: key, label }))} defaultValue={value(student.shift)} required={!isToFill(student.shift)} otherPlaceholder="Ex.: Noite" />
              <Field id="cadastro-responsavel" label="Responsável *">{(control) => <input {...control} name="guardianName" required={!isToFill(student.guardianName)} defaultValue={value(student.guardianName)} className={inputCls} />}</Field>
              <Field id="cadastro-telefone" label="Telefone do responsável">{(control) => <input {...control} name="guardianPhone" type="tel" defaultValue={student.guardianPhone ?? ""} placeholder="(00) 00000-0000" className={inputCls} />}</Field>
              <ChoiceField key={`aee-${student.aeeFrequency}`} name="aeeFrequency" label="Frequência do atendimento (AEE)" options={AEE_FREQUENCY_OPTIONS} defaultValue={student.aeeFrequency ?? ""} placeholder="Escolha (opcional)" otherPlaceholder="Ex.: 2 vezes por semana, à tarde" />
            </div>
            <label className={choiceCls}><input type="checkbox" name="supportProfessional" defaultChecked={student.supportProfessional} className="size-5 accent-brand" /> Conta com profissional de apoio</label>
            <MultiChoiceField key={`nota-${student.accessibilityNotes}`} name="accessibilityNotes" label="Informações de acessibilidade" options={ACCESSIBILITY_NOTE_OPTIONS} defaultValue={student.accessibilityNotes ?? ""} separator=";" />
            <div className="save-bar flex flex-wrap items-center gap-3">
              <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando o cadastro…"><Save size={16} aria-hidden /> Salvar cadastro</PendingButton>
            </div>
          </ActionForm>
        </Card>

        <div className="grid content-start gap-5">
          <Card id="matricula" className="scroll-mt-24">
            <SectionTitle>Matrícula</SectionTitle>
            <p className="text-sm text-ink">{student.school.name}</p>
            <p className="mt-2">{active ? <StatusBadge kind="done">Em acompanhamento</StatusBadge> : <StatusBadge kind="off">{student.status === "transferido" ? "Transferido" : "Encerrado"}</StatusBadge>}</p>
            {manages ? (
              <div className="mt-4 grid gap-3">
                {active ? (
                  <>
                    <details className="rounded-2xl bg-surface-muted px-4 py-1">
                      <summary className={summaryCls}>Transferir para outra escola da rede</summary>
                      <p className="mb-3 text-sm leading-relaxed text-ink-soft">A ficha vai inteira para a escola nova, que passa a acompanhar. A sua escola deixa de ver a ficha.</p>
                      {schools.length ? (
                        <ActionForm action={transferStudentAction.bind(null, id)} className="grid gap-3 pb-3">
                          <Field id="transferir-escola" label="Escola nova *">
                            {(control) => (
                              <select {...control} name="toSchoolId" required defaultValue="" className={inputCls}>
                                <option value="" disabled>Escolha a escola</option>
                                {schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
                              </select>
                            )}
                          </Field>
                          <PendingButton className={BUTTON_CLS.secondary} pendingText="Transferindo…"><ArrowRightLeft size={16} aria-hidden /> Transferir</PendingButton>
                        </ActionForm>
                      ) : <p className="pb-3 text-sm text-ink">A rede só tem esta escola cadastrada.</p>}
                    </details>
                    <details className="rounded-2xl bg-surface-muted px-4 py-1">
                      <summary className={summaryCls}>Encerrar o acompanhamento</summary>
                      <p className="mb-3 text-sm leading-relaxed text-ink-soft">O estudante sai das listas, das pendências e dos números.</p>
                      <Assurances label="O que fica" className="mb-3" items={[{ icon: History, text: "O histórico fica guardado" }, { icon: RotateCcw, text: "Dá para retomar depois" }]} />
                      <ActionForm action={closeEnrollmentAction.bind(null, id)} className="grid gap-3 pb-3">
                        <Field id="encerrar-motivo" label="Motivo *">
                          {(control) => (
                            <select {...control} name="reason" required defaultValue="" className={inputCls}>
                              <option value="" disabled>Escolha o motivo</option>
                              {EXIT_REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                            </select>
                          )}
                        </Field>
                        <Field id="encerrar-dia" label="Dia da saída *">{(control) => <input {...control} name="date" type="date" required max={brDay()} defaultValue={brDay()} className={inputCls} />}</Field>
                        <Field id="encerrar-nota" label="Observação" note="opcional">{(control) => <textarea {...control} name="note" maxLength={400} className={textareaCls} />}</Field>
                        <PendingButton className={BUTTON_CLS.danger} pendingText="Encerrando…"><DoorOpen size={16} aria-hidden /> Encerrar o acompanhamento</PendingButton>
                      </ActionForm>
                    </details>
                  </>
                ) : (
                  <ActionForm action={reopenEnrollmentAction.bind(null, id)}>
                    <PendingButton className={BUTTON_CLS.secondary} pendingText="Retomando…"><RotateCcw size={16} aria-hidden /> Voltar a acompanhar</PendingButton>
                  </ActionForm>
                )}
              </div>
            ) : <p className="mt-3 text-sm leading-relaxed text-ink-soft">A coordenação ou a gestão da escola transfere e encerra.</p>}
          </Card>

          {events.length ? (
            <Card>
              <SectionTitle>Histórico da matrícula</SectionTitle>
              <ol className="grid gap-3">
                {events.map((event) => (
                  <li key={event.id} className="border-b border-line pb-3 text-sm last:border-0 last:pb-0">
                    <p className="font-medium text-ink">{KIND_TITLE[event.kind] ?? "Matrícula"}</p>
                    <p className="mt-0.5 text-ink">{[exitReason(event.reason)?.label, event.detail].filter(Boolean).join(". ")}</p>
                    <p className="mt-0.5 text-ink-soft">{formatDate(event.date)} · {event.authorName}</p>
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
