import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronDown, Eye, MapPin, MessageSquareReply, Send } from "lucide-react";
import { markToldSeen, replyToFamily, sendSchoolMessage, withdrawSchoolMessage } from "@/actions/family";
import { formatDate, formatDateShort } from "@/lib/dates";
import { firstName } from "@/lib/format";
import { recordedInvitations } from "@/lib/meetings";
import { requireStudentPage } from "@/lib/page-context";
import { assignableRoles } from "@/lib/roles";
import { loadSchoolFamily } from "@/lib/school-family";
import { MESSAGE_MAX, PLACE_MAX, REPLY_MAX, meetingWhen, messageStatus, waitsForSchool, type ToldItem } from "@/lib/school-family-core";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, buttonCls, choiceCls, inputCls, linkCls, textareaCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { Badge, Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Família" };

const summaryCls = "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden";
const chevron = <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />;

/** A conversa com a família, sem ser um bate-papo: recados com resposta de um toque e "visto" no que ela contou. */
export default async function StudentFamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, student } = await requireStudentPage(id, "Família", { tab: "familia" });
  const [{ messages, told, hasAccount }, recorded] = await Promise.all([loadSchoolFamily(id), recordedInvitations(id)]);
  const name = firstName(student.name);
  const open = student.status === "ativo";
  const unseen = told.filter((item) => waitsForSchool(item)).length;

  return (
    <>
      <PageHeader level={2} title="Família" />
      <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-2">
        <Card id="recados" className="min-w-0 scroll-mt-40">
          <SectionTitle>Recados para a família</SectionTitle>
          {!hasAccount ? (
            <p className="mb-5 rounded-xl bg-sky-soft px-4 py-3 text-sm leading-relaxed text-ink">
              A família de {name} ainda não tem acesso ao portal: o recado fica guardado até ela entrar.
              {assignableRoles(user.role).includes("familia") ? <> <Link href={`/usuarios/nova?perfil=familia&estudante=${id}`} className={linkCls}>Dar acesso à família</Link></> : null}
            </p>
          ) : null}
          {open ? (
            <ActionForm action={sendSchoolMessage.bind(null, id)} success="Enviado. A família vê no portal e recebe o aviso." className="group/recado grid gap-4">
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="sr-only">O que mandar</legend>
                <label className={choiceCls}><input type="radio" name="kind" value="recado" defaultChecked className="size-4 shrink-0 accent-[var(--brand)]" /> Recado</label>
                <label className={choiceCls}><input type="radio" name="kind" value="reuniao" className="size-4 shrink-0 accent-[var(--brand)]" /> Convite para reunião</label>
              </fieldset>
              <div className="hidden grid-cols-2 gap-4 group-has-[[value=reuniao]:checked]/recado:grid">
                <Field id="recado-dia" label="Dia">{(control) => <input {...control} type="date" name="date" className={inputCls} />}</Field>
                <Field id="recado-hora" label="Hora">{(control) => <input {...control} type="time" name="time" className={inputCls} />}</Field>
                <div className="col-span-2"><Field id="recado-lugar" label="Lugar" note="opcional">{(control) => <input {...control} name="place" maxLength={PLACE_MAX} placeholder="Ex.: sala do AEE" className={inputCls} />}</Field></div>
              </div>
              <Field id="recado-texto" label="O que dizer" hint="Curto e claro, sem diagnóstico. A família responde com um toque.">
                {(control) => <textarea {...control} name="text" rows={3} maxLength={MESSAGE_MAX} className={textareaCls} />}
              </Field>
              <div><PendingButton className={BUTTON_CLS.primary} pendingText="Enviando…"><Send size={16} aria-hidden /> Enviar à família</PendingButton></div>
            </ActionForm>
          ) : null}
          {messages.length ? (
            <ul className={`divide-y divide-line ${open ? "mt-6 border-t border-line pt-2" : ""}`}>
              {messages.map((message) => {
                const status = messageStatus(message);
                const canWithdraw = open && !message.canceledAt && (message.meetingAt ? message.meetingAt > new Date() : !message.answer);
                return (
                  <li key={message.id} className="min-w-0 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                      <p className="text-sm font-medium text-ink">{message.meetingAt ? meetingWhen(message.meetingAt) : "Recado"}</p>
                      <StatusBadge kind={status.kind}>{status.label}</StatusBadge>
                    </div>
                    {message.place ? <p className="mt-1 flex items-center gap-1.5 text-sm text-ink"><MapPin size={14} aria-hidden className="shrink-0 text-ink-soft" /> {message.place}</p> : null}
                    {message.text ? <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{message.text}</p> : null}
                    <p className="mt-1 text-sm text-ink-soft">
                      Enviado por {message.authorName} em {formatDate(message.createdAt)}
                      {message.answeredAt && message.answeredBy ? <span className="block">Resposta de {message.answeredBy} em {formatDate(message.answeredAt)}</span> : null}
                    </p>
                    {open && message.meetingAt && !message.canceledAt && message.meetingAt <= new Date() ? (
                      recorded.has(message.id)
                        ? <Link href={`/estudantes/${id}/reunioes`} className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>Ver o que foi combinado</Link>
                        : <Link href={`/estudantes/${id}/reunioes?convite=${message.id}#registrar`} className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>Registrar a reunião</Link>
                    ) : null}
                    {canWithdraw ? (
                      <details className="group mt-1">
                        <summary className={summaryCls}>{message.meetingAt ? "Cancelar a reunião" : "Apagar o recado"} {chevron}</summary>
                        <p className="mb-2 text-sm text-ink-soft">{message.meetingAt ? "A família recebe o aviso de que a reunião foi cancelada." : "A família deixa de ver o recado."}</p>
                        <ActionForm action={withdrawSchoolMessage.bind(null, message.id)}>
                          <PendingButton className={BUTTON_CLS.dangerOutline} pendingText="Um instante…">{message.meetingAt ? "Cancelar a reunião" : "Apagar o recado"}</PendingButton>
                        </ActionForm>
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Card>

        <Card id="contou" className="min-w-0 scroll-mt-40">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <SectionTitle>O que a família contou</SectionTitle>
            {unseen ? <p className="mb-4 text-sm font-medium text-amber">{unseen} por ver</p> : null}
          </div>
          {told.length ? (
            <ul className="-mt-2 divide-y divide-line">
              {told.map((item) => <ToldRow key={`${item.kind}-${item.id}`} item={item} canAnswer={open} />)}
            </ul>
          ) : <p className="text-sm text-ink-soft">A família ainda não contou nada pelo portal.</p>}
        </Card>
      </div>
    </>
  );
}

function ToldRow({ item, canAnswer }: { item: ToldItem; canAnswer: boolean }) {
  const field = `resposta-${item.kind}-${item.id}`;
  return (
    <li className="min-w-0 py-4">
      <div className="flex flex-wrap items-center gap-2">
        {item.kind === "semana" ? <Badge tone="info"><CalendarDays size={12} aria-hidden /> Pergunta da semana</Badge> : null}
        {waitsForSchool(item) ? <Badge tone="mid">Por ver</Badge> : null}
      </div>
      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">“{item.text}”</p>
      <p className="mt-0.5 text-sm text-ink-soft">
        {item.author} · {formatDate(item.date)}{item.seenAt ? ` · visto por ${item.seenBy} em ${formatDateShort(item.seenAt)}` : ""}
      </p>
      {item.reply ? <p className="mt-2 rounded-xl bg-surface-muted px-3 py-2 text-sm leading-relaxed text-ink"><span className="text-ink-soft">Resposta da escola:</span> {item.reply}</p> : null}
      {canAnswer ? (
        <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1">
          {item.seenAt ? null : (
            <ActionForm action={markToldSeen.bind(null, item.kind, item.id)}>
              <PendingButton className={buttonCls("quiet")} pendingText="Marcando…"><Eye size={16} aria-hidden /> Marcar como visto</PendingButton>
            </ActionForm>
          )}
          <details className="group min-w-0 open:basis-full">
            <summary className={summaryCls}><MessageSquareReply size={16} aria-hidden /> {item.reply ? "Mudar a resposta" : "Responder"} {chevron}</summary>
            <ActionForm action={replyToFamily.bind(null, item.kind, item.id)} className="mt-2 grid gap-3">
              <Field id={field} label="Resposta curta">
                {(control) => <textarea {...control} name="reply" rows={2} maxLength={REPLY_MAX} required defaultValue={item.reply ?? ""} className={textareaCls} />}
              </Field>
              <div><PendingButton className={BUTTON_CLS.secondary} pendingText="Enviando…"><Send size={16} aria-hidden /> Enviar a resposta</PendingButton></div>
            </ActionForm>
          </details>
        </div>
      ) : null}
    </li>
  );
}
