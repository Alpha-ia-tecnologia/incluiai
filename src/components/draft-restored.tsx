import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS } from "@/components/form-styles";
import type { ActionResult } from "@/lib/action-result";
import { formatDateShort, formatTime } from "@/lib/dates";
import { DRAFT_TEXT } from "@/lib/form-draft";

const when = (date: Date) => `${formatDateShort(date)} às ${formatTime(date)}`;

/**
 * O formulário voltou com o rascunho automático da pessoa: diz desde quando, avisa se alguém
 * salvou depois e oferece voltar ao que estava salvo.
 */
export function DraftRestored({ savedAt, newer, discard }: { savedAt: Date; newer?: { by: string; at: Date } | null; discard: () => Promise<ActionResult> }) {
  const later = newer && newer.at > savedAt ? newer : null;
  return (
    <div data-rascunho-restaurado className={`mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl px-4 py-3 text-sm text-ink ${later ? "bg-amber-soft" : "bg-sky-soft/60"}`}>
      <p className="min-w-0 flex-1 basis-72 leading-relaxed">
        {DRAFT_TEXT.restored(when(savedAt))}
        {later ? ` ${DRAFT_TEXT.newer(later.by, when(later.at))}` : null}
      </p>
      <ActionForm action={discard}>
        <PendingButton className={BUTTON_CLS.secondary} pendingText="Descartando o rascunho…">{DRAFT_TEXT.discard}</PendingButton>
      </ActionForm>
    </div>
  );
}
