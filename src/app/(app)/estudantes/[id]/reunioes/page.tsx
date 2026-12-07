import type { Metadata } from "next";
import { Check, ChevronDown, Eye, Undo2 } from "lucide-react";
import { deleteMeetingAction, saveMeetingAction, setAgreementDoneAction } from "@/actions/meetings";
import { brDay, formatDate } from "@/lib/dates";
import { readList } from "@/lib/format";
import { canEditMeeting, invitationToRecord, loadMeetings } from "@/lib/meetings";
import { FAMILY_OWNER, agreementStatus, meetingPeople } from "@/lib/meetings-core";
import { requireStudentPage } from "@/lib/page-context";
import { param, type SearchParams } from "@/lib/search-params";
import { ActionForm } from "@/components/action-form";
import { BUTTON_CLS, buttonCls } from "@/components/form-styles";
import { MeetingForm, type MeetingDefaults } from "@/components/meeting-form";
import { PendingButton } from "@/components/pending-button";
import { ButtonLink, Card, EmptyState, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Reuniões" };

const summaryCls = "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden";
const chevron = <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />;

type Meeting = Awaited<ReturnType<typeof loadMeetings>>["meetings"][number];

const defaultsOf = (meeting: Meeting): MeetingDefaults => ({
  date: brDay(meeting.date), participants: readList(meeting.participants), agreed: meeting.agreed, step: meeting.nextStep ?? "", owner: meeting.nextOwnerId ?? meeting.nextOwner ?? "",
  due: meeting.nextDue ? brDay(meeting.nextDue) : "", shared: meeting.shared,
});

/** Reuniões e combinados: quem participou, o que foi combinado e o próximo passo. ?convite=ID começa pelo convite à família. */
export default async function StudentMeetingsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { user, student } = await requireStudentPage(id, "Reuniões", { tab: "reunioes" });
  const asked = param(query.convite);
  const [{ meetings, team }, invitation] = await Promise.all([loadMeetings(id, student.schoolId), asked ? invitationToRecord(id, asked) : null]);
  const open = student.status === "ativo";
  const today = brDay();
  const blank: MeetingDefaults = { date: invitation?.date ?? today, participants: invitation ? [FAMILY_OWNER] : [], agreed: "", step: "", owner: "", due: "", shared: Boolean(invitation) };
  const form = (
    <Card id="registrar" className="min-w-0 scroll-mt-40">
      <SectionTitle>Registrar reunião</SectionTitle>
      <MeetingForm key={invitation?.id ?? "nova"} id="reuniao" action={saveMeetingAction.bind(null, id, null)} team={team} today={today} defaults={blank} messageId={invitation?.id} />
    </Card>
  );

  return (
    <>
      <PageHeader level={2} title="Reuniões" actions={open && meetings.length && !invitation ? <ButtonLink href="#registrar" variant="secondary" className="lg:hidden">Registrar reunião</ButtonLink> : undefined} />
      <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-2">
        {open && (invitation || !meetings.length) ? form : null}
        <Card id="reunioes" className="min-w-0 scroll-mt-40">
          <SectionTitle>Reuniões e combinados</SectionTitle>
          {meetings.length ? (
            <ul className="-mt-3 divide-y divide-line">
              {meetings.map((meeting) => {
                const status = agreementStatus(meeting);
                return (
                  <li key={meeting.id} id={`reuniao-${meeting.id}`} data-reuniao className="min-w-0 scroll-mt-40 py-4">
                    <p className="text-sm text-ink-soft">{formatDate(meeting.date)} · com {meetingPeople(meeting.participants)}</p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ink">{meeting.agreed}</p>
                    {status ? (
                      <div className="mt-3 rounded-xl bg-surface-muted px-3 py-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                          <p className="min-w-0 flex-1 basis-48 text-sm font-medium leading-snug text-ink">{meeting.nextStep}</p>
                          <StatusBadge kind={status.kind}>{status.label}</StatusBadge>
                        </div>
                        <p className="mt-1 text-sm text-ink-soft">Com {meeting.nextOwner}{meeting.doneBy ? ` · marcado por ${meeting.doneBy}` : ""}</p>
                        {open ? (
                          <ActionForm action={setAgreementDoneAction.bind(null, meeting.id, !meeting.doneAt)} className="mt-2">
                            {meeting.doneAt
                              ? <PendingButton className={buttonCls("ghost")} pendingText="Reabrindo…"><Undo2 size={16} aria-hidden /> Reabrir</PendingButton>
                              : <PendingButton className={BUTTON_CLS.quiet} pendingText="Marcando…"><Check size={16} aria-hidden /> Marcar como feito</PendingButton>}
                          </ActionForm>
                        ) : null}
                      </div>
                    ) : null}
                    <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-soft">Registrada por {meeting.authorName}{meeting.shared ? <span className="inline-flex items-center gap-1.5">· <Eye size={14} aria-hidden /> a família vê</span> : null}</p>
                    {open && canEditMeeting(user, meeting) ? (
                      <details className="group">
                        <summary className={summaryCls}>Corrigir ou apagar {chevron}</summary>
                        <div className="mt-2 grid gap-5 border-t border-line pt-4">
                          <MeetingForm id={`reuniao-${meeting.id}`} action={saveMeetingAction.bind(null, id, meeting.id)} team={team} today={today} defaults={defaultsOf(meeting)} editing />
                          <ActionForm action={deleteMeetingAction.bind(null, meeting.id)}>
                            <PendingButton className={BUTTON_CLS.dangerOutline} pendingText="Apagando…">Apagar a reunião</PendingButton>
                          </ActionForm>
                        </div>
                      </details>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="Nenhuma reunião registrada" />}
        </Card>
        {open && !invitation && meetings.length ? form : null}
      </div>
    </>
  );
}
