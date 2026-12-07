import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Send } from "lucide-react";
import { askTherapist, markGuidance, withdrawTherapistRequest } from "@/actions/intersector";
import { THERAPIST_SECTION } from "@/lib/audit";
import { formatDate, formatDateShort } from "@/lib/dates";
import { firstName } from "@/lib/format";
import { loadTherapistSide } from "@/lib/guidance";
import { GUIDANCE_REQUEST_MAX, TRIAL_LABEL, TRIAL_OUTCOMES, trialText, trialsOf } from "@/lib/guidance-core";
import { requireStudentPage } from "@/lib/page-context";
import { canManageEnrollment } from "@/lib/policy";
import { assignableRoles } from "@/lib/roles";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, linkCls, textareaCls } from "@/components/form-styles";
import { GuidanceDetails } from "@/components/guidance-details";
import { PendingButton } from "@/components/pending-button";
import { Card, EmptyState, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Terapeuta" };

const summaryCls = "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden";
const chevron = <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />;

type Side = Awaited<ReturnType<typeof loadTherapistSide>>;
type Report = Side["reports"][number];

/** A orientação do terapeuta nos dois sentidos: a escola pede, testa e conta o que ajudou. */
export default async function StudentTherapistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, student } = await requireStudentPage(id, THERAPIST_SECTION, { tab: "terapeuta" });
  const { authorized, hasTherapist, requests, reports } = await loadTherapistSide(id);
  const name = firstName(student.name);
  const open = student.status === "ativo";
  const [latest, ...older] = reports;

  return (
    <>
      <PageHeader level={2} title="Terapeuta" />
      <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card id="orientacoes" className="min-w-0 scroll-mt-40">
          <SectionTitle>{latest ? `Orientação de ${formatDate(latest.createdAt)}` : "Orientações"}</SectionTitle>
          {latest ? <ReportView report={latest} canMark={open} /> : <EmptyState title="Nenhuma orientação ainda" hint={authorized ? "Quando o terapeuta enviar, ela aparece aqui." : "A família autoriza a conexão com o terapeuta no portal."} />}
          {older.length ? (
            <div className="mt-5 border-t border-line pt-2">
              {older.map((report) => (
                <details key={report.id} className="group">
                  <summary className={summaryCls}>Orientação de {formatDate(report.createdAt)} {chevron}</summary>
                  <div className="pb-4"><ReportView report={report} canMark={open} /></div>
                </details>
              ))}
            </div>
          ) : null}
        </Card>

        <Card id="pedir" className="min-w-0 scroll-mt-40">
          <SectionTitle>Pedir orientação</SectionTitle>
          {!open ? <p className="text-sm text-ink-soft">O acompanhamento está encerrado.</p>
            : !authorized ? <p className="text-sm leading-relaxed text-ink">A família de {name} ainda não autorizou a conexão com o terapeuta. {canManageEnrollment(user, student) ? <Link href={`/estudantes/${id}/autorizacao`} className={linkCls}>Ver as autorizações</Link> : null}</p>
              : (
                <>
                  {!hasTherapist ? (
                    <p className="mb-4 rounded-xl bg-sky-soft px-4 py-3 text-sm leading-relaxed text-ink">
                      Nenhum terapeuta de {name} tem acesso à plataforma: o pedido fica guardado até ele entrar.
                      {assignableRoles(user.role).includes("terapeuta") ? <> <Link href={`/usuarios/nova?perfil=terapeuta&estudante=${id}`} className={linkCls}>Dar acesso ao terapeuta</Link></> : null}
                    </p>
                  ) : null}
                  <ActionForm action={askTherapist.bind(null, id)} success="Pedido enviado. O terapeuta recebe o aviso." className="grid gap-4">
                    <Field id="pedido-orientacao" label="O que a escola precisa saber" hint="Uma situação por vez, sem diagnóstico. Ex.: como ajudar na hora do recreio.">
                      {(control) => <textarea {...control} name="text" rows={3} required maxLength={GUIDANCE_REQUEST_MAX} className={textareaCls} />}
                    </Field>
                    <div><PendingButton className={BUTTON_CLS.primary} pendingText="Enviando…"><Send size={16} aria-hidden /> Pedir ao terapeuta</PendingButton></div>
                  </ActionForm>
                </>
              )}
          {requests.length ? (
            <ul className="mt-5 divide-y divide-line border-t border-line">
              {requests.map((request) => (
                <li key={request.id} className="min-w-0 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <p className="text-sm text-ink-soft">{request.authorName}, {formatDate(request.createdAt)}</p>
                    {request.answeredAt ? <StatusBadge kind="done">Respondido em {formatDateShort(request.answeredAt)}</StatusBadge> : <StatusBadge kind="todo">Aguardando</StatusBadge>}
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{request.text}</p>
                  {open && !request.answeredAt ? (
                    <ActionForm action={withdrawTherapistRequest.bind(null, request.id)}>
                      <PendingButton className="inline-flex min-h-11 items-center text-sm font-medium text-brand-strong underline underline-offset-4" pendingText="Apagando…">Apagar o pedido</PendingButton>
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      </div>
    </>
  );
}

function ReportView({ report, canMark }: { report: Report; canMark: boolean }) {
  const rows = trialsOf(report, report.trials);
  return (
    <>
      <p className="-mt-2 text-sm text-ink-soft">{report.authorName} · {trialText(rows)}</p>
      <ul className="mt-2 divide-y divide-line">
        {rows.map(({ item, trial }) => (
          <li key={item} data-orientacao className="min-w-0 py-3">
            <p className="text-sm font-medium leading-snug text-ink">{item}</p>
            {canMark ? (
              <div role="group" aria-label={`O que aconteceu: ${item}`} className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                {TRIAL_OUTCOMES.map((outcome) => {
                  const chosen = trial?.outcome === outcome;
                  return (
                    <ActionForm key={outcome} action={markGuidance.bind(null, report.id, item, outcome)}>
                      <PendingButton
                        ariaPressed={chosen}
                        className={`inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors sm:px-4 ${chosen ? "border-brand bg-brand-soft font-medium text-brand-strong" : "border-line bg-paper-raised text-ink hover:border-brand/50"}`}
                        pendingText="Um instante…"
                      >
                        {TRIAL_LABEL[outcome]}
                      </PendingButton>
                    </ActionForm>
                  );
                })}
              </div>
            ) : trial ? <p className="mt-1 text-sm text-ink">{TRIAL_LABEL[trial.outcome as keyof typeof TRIAL_LABEL]}</p> : null}
            {trial ? <p className="mt-1.5 text-sm text-ink-soft">{trial.byName}, {formatDateShort(trial.at)}</p> : null}
          </li>
        ))}
      </ul>
      <details className="group mt-1">
        <summary className={summaryCls}>Ver a orientação completa {chevron}</summary>
        <GuidanceDetails report={report} />
      </details>
    </>
  );
}
