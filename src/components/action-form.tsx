"use client";

import { createContext, startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { NO_CONNECTION, SESSION_ENDED, type ActionResult } from "@/lib/action-result";
import { FormResult } from "@/components/form-kit";
import { noteSessionContact } from "@/components/session-watch";

type FormAction = (previous: ActionResult<unknown> | null, formData: FormData) => Promise<ActionResult<unknown>>;

/** O envio em andamento de um ActionForm, para o PendingButton: o useFormStatus só enxerga `<form action>`. */
export const ActionFormStatus = createContext<{ pending: boolean; data: FormData | null } | null>(null);

// O envio vai pelo onSubmit, e não por `<form action>`: com action, o React devolve os campos ao valor inicial
// ao fim de todo envio, e um salvamento que falhava (sessão encerrada, conexão caída) apagava o que foi escrito.
// Aqui os campos só voltam ao valor salvo quando o salvamento dá certo.
/** `fields` liga cada problema devolvido ao id do campo, para o aviso levar até ele. */
export function ActionForm({ action, success, fields, className, children }: { action: FormAction; success?: string; fields?: Record<string, string>; className?: string; children: ReactNode }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [sent, setSent] = useState<FormData | null>(null);
  const [result, formAction, pending] = useActionState(async (previous: ActionResult<unknown> | null, formData: FormData): Promise<ActionResult<unknown>> => {
    try {
      return await action(previous, formData);
    } catch (error) {
      // Redirecionamento do servidor segue para o Next; o resto é a resposta que não chegou.
      unstable_rethrow(error);
      return { ok: false, message: NO_CONNECTION };
    }
  }, null);

  useEffect(() => {
    if (result?.ok) formRef.current?.reset();
    // O servidor respondeu com a sessão em uso: conta como uso, para o aviso de fim da sessão.
    if (result && result.message !== SESSION_ENDED && result.message !== NO_CONNECTION) noteSessionContact();
  }, [result]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    setSent(formData);
    startTransition(() => formAction(formData));
  }

  return (
    <ActionFormStatus value={{ pending, data: pending ? sent : null }}>
      <form ref={formRef} onSubmit={submit} className={className}>
        {children}
        <FormResult result={result} success={success} fields={fields} />
      </form>
    </ActionFormStatus>
  );
}
