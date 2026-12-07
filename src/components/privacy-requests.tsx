import { Copy, FileText, PencilLine, Send, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { askAboutData } from "@/actions/privacy";
import { formatDate } from "@/lib/dates";
import { REQUEST_KINDS, REQUEST_LABEL, REQUEST_MAX, copyUntil, requestLabel, requestStatusForFamily, type RequestKind } from "@/lib/privacy-core";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, choiceCls, inputCls, textareaCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { StatusBadge } from "@/components/ui";

const KIND: Record<RequestKind, { icon: LucideIcon; hint: string }> = {
  copia: { icon: Copy, hint: "Ver tudo o que está guardado" },
  correcao: { icon: PencilLine, hint: "Algo está errado ou mudou" },
  eliminacao: { icon: Trash2, hint: "Apagar o que não precisa mais ficar" },
};

/** O pedido sobre os dados: a família faz no portal; com `askName`, a escola registra o que foi pedido nela. */
export function PrivacyRequestForm({ studentId, days, askName = false }: { studentId: string; days: number; askName?: boolean }) {
  return (
    <ActionForm action={askAboutData.bind(null, studentId)} success={`Pedido registrado. A resposta chega em até ${days} dias.`} className="group/pedido grid gap-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">{askName ? "O que a família pediu" : "O que vocês querem pedir"}</legend>
        <div className="grid gap-2">
          {REQUEST_KINDS.map((kind, index) => {
            const { icon: Icon, hint } = KIND[kind];
            return (
              <label key={kind} className={choiceCls}>
                <input type="radio" name="kind" value={kind} defaultChecked={index === 0} className="size-4 shrink-0 accent-[var(--brand)]" />
                <Icon size={16} aria-hidden className="shrink-0 text-brand-strong" />
                <span className="min-w-0"><span className="block font-medium">{REQUEST_LABEL[kind]}</span><span className="block text-ink-soft">{hint}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {askName ? <Field id="pedido-quem" label="Quem pediu">{(control) => <input {...control} name="askedBy" required minLength={3} maxLength={120} className={inputCls} />}</Field> : null}
      <div className="group-has-[[value=copia]:checked]/pedido:hidden">
        <Field id="pedido-texto" label="Explique o pedido" hint="O que está errado e como deve ficar, ou quais dados eliminar.">
          {(control) => <textarea {...control} name="text" rows={3} maxLength={REQUEST_MAX} className={textareaCls} />}
        </Field>
      </div>
      <div><PendingButton className={BUTTON_CLS.primary} pendingText="Enviando o pedido…"><Send size={16} aria-hidden /> {askName ? "Registrar o pedido" : "Enviar o pedido"}</PendingButton></div>
    </ActionForm>
  );
}

type Request = { id: string; kind: string; text: string | null; status: string; dueAt: Date; createdAt: Date; authorName: string; answer: string | null; answeredAt: Date | null; answeredBy: string | null };

export function PrivacyRequestList({ requests, copyHref }: { requests: Request[]; copyHref: string | null }) {
  // Só a última cópia liberada tem o botão: as anteriores abririam a mesma página.
  const copy = copyHref ? requests.find((request) => copyUntil(request)) : undefined;
  return (
    <ul className="divide-y divide-line">
      {requests.map((request) => {
        const status = requestStatusForFamily(request);
        const until = request === copy ? copyUntil(request) : null;
        return (
          <li key={request.id} className="min-w-0 py-4">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
              <p className="text-sm font-medium text-ink">{requestLabel(request.kind)}</p>
              <StatusBadge kind={status.kind}>{status.label}</StatusBadge>
            </div>
            {request.text ? <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{request.text}</p> : null}
            <p className="mt-1 text-sm text-ink-soft">Pedido por {request.authorName} em {formatDate(request.createdAt)}</p>
            {request.answer ? (
              <div className="mt-2 rounded-xl bg-surface-muted px-3 py-2 text-sm leading-relaxed text-ink">
                <p className="whitespace-pre-line">{request.answer}</p>
                {request.answeredAt ? <p className="mt-1 text-ink-soft">{request.answeredBy}, {formatDate(request.answeredAt)}</p> : null}
              </div>
            ) : null}
            {until && copyHref ? (
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
                <Link href={copyHref} className={BUTTON_CLS.secondary}><FileText size={16} aria-hidden /> Abrir a cópia dos dados</Link>
                Disponível até {formatDate(until)}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
