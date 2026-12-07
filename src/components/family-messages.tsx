import { CalendarDays, CalendarX, CircleCheck, MapPin, MessageSquare } from "lucide-react";
import { answerSchoolMessage } from "@/actions/family";
import { formatDate } from "@/lib/dates";
import { ANSWER_LABEL, answersOf, familyMessages, meetingWhen, type MessageAnswer, type MessageRow } from "@/lib/school-family-core";
import { roleLabel } from "@/lib/roles";
import { ActionForm } from "@/components/action-form";
import { BUTTON_CLS } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { Card, SectionTitle } from "@/components/ui";

type Message = MessageRow & { authorName: string; authorRole: string };

/** Os recados da escola no portal: a família responde com um toque. `canAnswer`: só a própria família. */
export function FamilyMessages({ messages, canAnswer }: { messages: Message[]; canAnswer: boolean }) {
  const shown = familyMessages(messages);
  if (!shown.length) return null;
  return (
    <Card id="recados" className="scroll-mt-24">
      <SectionTitle>Recados da escola</SectionTitle>
      <ul className="-mt-2 divide-y divide-line">
        {shown.map((message) => {
          const Icon = message.canceledAt ? CalendarX : message.meetingAt ? CalendarDays : MessageSquare;
          return (
            <li key={message.id} className="flex min-w-0 gap-3 py-4 last:pb-0">
              <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong"><Icon size={16} /></span>
              <div className="min-w-0 flex-1">
                {message.meetingAt ? <p className="text-base font-medium leading-snug text-ink">{message.canceledAt ? "A escola cancelou a reunião de " : "Reunião: "}<span className={message.canceledAt ? "line-through" : ""}>{meetingWhen(message.meetingAt).replace(/^./, (letter) => letter.toLowerCase())}</span></p> : null}
                {message.place && !message.canceledAt ? <p className="mt-1 flex items-center gap-1.5 text-sm text-ink"><MapPin size={14} aria-hidden className="shrink-0 text-ink-soft" /> {message.place}</p> : null}
                {message.text ? <p className={`whitespace-pre-line leading-relaxed text-ink ${message.meetingAt ? "mt-1 text-sm" : "text-base"}`}>{message.text}</p> : null}
                <p className="mt-1 text-sm text-ink-soft">{message.authorName}, {roleLabel(message.authorRole, { short: true })} · {formatDate(message.createdAt)}</p>
                {message.canceledAt ? null : <Answer message={message} canAnswer={canAnswer} />}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const DONE: Record<MessageAnswer, string> = {
  ciente: "Vocês marcaram que leram.",
  vou: "Vocês avisaram que vão.",
  nao_posso: "Vocês avisaram que não podem ir. A escola vai combinar outro dia.",
};

function Answer({ message, canAnswer }: { message: Message; canAnswer: boolean }) {
  const answer = message.answer as MessageAnswer | null;
  // Na reunião, dá para mudar de resposta até o dia; o "Ciente" é um só.
  const options = answersOf(message).filter((option) => option !== answer);
  const change = canAnswer && (!answer || message.meetingAt !== null);
  return (
    <div className="mt-2">
      {answer ? <p className={`flex items-start gap-1.5 text-sm font-medium ${answer === "nao_posso" ? "text-ink" : "text-green"}`}><CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0" /> {DONE[answer]}</p> : null}
      {change ? (
        <div className={`flex flex-wrap gap-2 ${answer ? "mt-2" : ""}`}>
          {options.map((option) => (
            <ActionForm key={option} action={answerSchoolMessage.bind(null, message.id, option)}>
              <PendingButton className={!answer && option !== "nao_posso" ? BUTTON_CLS.primary : BUTTON_CLS.quiet} pendingText="Avisando…">
                {answer ? `Mudar para “${ANSWER_LABEL[option]}”` : ANSWER_LABEL[option]}
              </PendingButton>
            </ActionForm>
          ))}
        </div>
      ) : null}
    </div>
  );
}
