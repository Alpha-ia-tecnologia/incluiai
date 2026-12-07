"use client";

import { startTransition, useActionState, useId, type FormEvent } from "react";
import { Check, KeyRound, UserPlus } from "lucide-react";
import { newSecretariaAccess } from "@/actions/platform";
import type { ActionResult } from "@/lib/action-result";
import type { SecretariaAccess } from "@/lib/secretaria-access";
import { ActionFormStatus } from "@/components/action-form";
import { FormResult } from "@/components/form-kit";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS, inputCls, labelCls } from "@/components/form-styles";

/** Novo acesso da Secretaria: cria a conta ou devolve o acesso a uma que já existe. A senha aparece uma vez. */
export function SecretariaAccessForm({ slug }: { slug: string }) {
  const [result, send, pending] = useActionState<ActionResult<SecretariaAccess> | null, FormData>(newSecretariaAccess.bind(null, slug), null);
  const id = useId();

  // Pelo onSubmit, como o ActionForm: com erro, o nome e o e-mail escritos ficam na tela.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => send(data));
  }

  if (result?.ok) {
    const { email, password, created } = result.value;
    return (
      <div role="status" className="grid gap-3">
        <p className="flex items-start gap-2 text-sm font-medium text-ink"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-green" /> {created ? "Conta da Secretaria criada." : "Acesso devolvido à conta que já existia."}</p>
        <div className="rounded-2xl bg-surface-muted p-4">
          <p className="text-sm text-ink-soft">E-mail</p>
          <p className="break-all text-sm font-medium text-ink">{email}</p>
          <p className="mt-3 text-sm text-ink-soft">Senha temporária</p>
          <p id="senha-temporaria" className="font-mono text-xl tracking-wider text-ink">{password}</p>
        </div>
        <p className="flex items-start gap-2 text-sm leading-relaxed text-ink-soft"><KeyRound size={16} aria-hidden className="mt-0.5 shrink-0" /> A senha aparece só agora. Entregue por um canal seguro; no próximo acesso, a pessoa cria a própria.</p>
      </div>
    );
  }
  return (
    <ActionFormStatus value={{ pending, data: null }}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="text-sm leading-relaxed text-ink-soft">Para quem vai responder pela Secretaria, ou para quem perdeu o acesso: se o e-mail já é de uma conta da Secretaria, ela ganha uma senha temporária e configura de novo as duas etapas.</p>
        <div>
          <label htmlFor={`${id}-name`} className={labelCls}>Nome</label>
          <input id={`${id}-name`} name="name" required minLength={3} maxLength={120} autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label htmlFor={`${id}-email`} className={labelCls}>E-mail de acesso</label>
          <input id={`${id}-email`} name="email" type="email" required maxLength={160} autoComplete="off" className={inputCls} />
        </div>
        <FormResult result={result} />
        <div><PendingButton className={BUTTON_CLS.secondary} pendingText="Criando o acesso…"><UserPlus size={16} aria-hidden /> Criar o acesso</PendingButton></div>
      </form>
    </ActionFormStatus>
  );
}
