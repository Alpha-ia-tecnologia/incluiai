"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, MailOpen } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import type { AccessLetter } from "@/lib/account-invites";
import { plural } from "@/lib/format";
import { FormResult } from "@/components/form-kit";
import { BUTTON_CLS, choiceCls, hintCls, inputCls, labelCls } from "@/components/form-styles";
import { PrintButton } from "@/components/print-button";

type Account = { id: string; name: string; role: string; roleLabel: string; detail: string; note: string; chosen: boolean };
type Action = (previous: unknown, formData: FormData) => Promise<ActionResult<AccessLetter[]>>;

export function AccessLetters({ action, accounts, network }: { action: Action; accounts: Account[]; network: string | null }) {
  const [round, setRound] = useState(0);
  const router = useRouter();
  function back() {
    setRound((value) => value + 1);
    router.refresh();
  }
  return <Letters key={round} {...{ action, accounts, network }} onBack={back} />;
}

function Letters({ action, accounts, network, onBack }: { action: Action; accounts: Account[]; network: string | null; onBack: () => void }) {
  const [result, submit, pending] = useActionState(action, null);
  const [chosen, setChosen] = useState(() => new Set(accounts.filter((account) => account.chosen).map((account) => account.id)));
  const [role, setRole] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const letters = result?.ok ? result.value : null;
  useEffect(() => { if (letters) status.current?.focus(); }, [letters]);

  if (letters) {
    return (
      <>
        <div className="mb-6 grid gap-4 print:hidden">
          <p ref={status} tabIndex={-1} role="status" className="rounded-2xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
            {plural(letters.length, "carta pronta", "cartas prontas")}. Imprima agora: os códigos não aparecem de novo. Entregue cada carta em mãos à própria pessoa.
          </p>
          <div className="flex flex-wrap gap-3"><PrintButton label="Imprimir as cartas" className={BUTTON_CLS.primary} /><button type="button" onClick={onBack} className={BUTTON_CLS.quiet}><ArrowLeft size={16} aria-hidden /> Voltar à lista</button></div>
        </div>
        <div className="grid max-w-3xl gap-6 print:gap-0">
          {letters.map((letter) => (
            <article key={letter.id} data-carta={letter.id} className="break-inside-avoid rounded-2xl border border-line bg-paper-raised p-6 text-sm leading-relaxed text-ink print:mb-[8mm] print:rounded-none print:border-dashed print:border-ink/50 print:p-[8mm]">
              <p className="text-ink-soft">{network ?? "Rede municipal de ensino"}</p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink">Seu acesso à plataforma IncluiEdu</h2>
              <div className="mt-4 flex flex-wrap items-start gap-6">
                <div className="min-w-0 flex-1 basis-72">
                  <p><span className="font-medium">{letter.name}</span>{letter.place ? <span className="block text-ink-soft">{letter.place}</span> : null}</p>
                  <ol className="mt-3 grid list-decimal gap-1.5 pl-5">
                    <li>Aponte a câmera do celular para o código ao lado.</li>
                    <li>Crie a sua senha. Ela é só sua.</li>
                    <li>Entre com o e-mail <span className="break-all font-medium">{letter.email}</span>.</li>
                  </ol>
                  <p className="mt-3">Sem celular com câmera? Digite este endereço no navegador:</p>
                  <p className="break-all font-mono text-xs">{letter.url}</p>
                  <p className="mt-3 text-ink-soft">Vale uma vez, até {letter.validUntil}. Não passe esta carta a outra pessoa.</p>
                </div>
                <div aria-hidden className="size-32 shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: letter.qrSvg }} />
              </div>
            </article>
          ))}
        </div>
      </>
    );
  }

  const roles = [...new Map(accounts.map((account) => [account.role, account.roleLabel]))];
  const shown = accounts.filter((account) => !role || account.role === role);
  const marked = shown.filter((account) => chosen.has(account.id));
  const mark = (ids: string[], on: boolean) => setChosen((current) => {
    const next = new Set(current);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    return next;
  });
  return (
    <form action={submit} className="grid max-w-3xl gap-4">
      {roles.length > 1 ? (
        <div className="max-w-xs">
          <label htmlFor="carta-perfil" className={labelCls}>Perfil</label>
          <select id="carta-perfil" value={role} onChange={(event) => setRole(event.target.value)} className={inputCls}>
            <option value="">Todos</option>
            {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      ) : null}
      <fieldset className="grid min-w-0 gap-2">
        <legend className={labelCls}>Quem recebe a carta</legend>
        <p className={hintCls}>Uma carta nova cancela a anterior da mesma pessoa.</p>
        <label className="inline-flex min-h-11 items-center gap-3 text-sm text-ink">
          <input type="checkbox" checked={marked.length === shown.length} onChange={(event) => mark(shown.map((account) => account.id), event.target.checked)} className="size-5 shrink-0 accent-[var(--brand)]" />
          {marked.length} de {shown.length} marcadas
        </label>
        <ul className="grid min-w-0 gap-2 sm:grid-cols-2">
          {shown.map((account) => (
            <li key={account.id} className="min-w-0">
              <label className={choiceCls}>
                <input type="checkbox" name="ids" value={account.id} checked={chosen.has(account.id)} onChange={(event) => mark([account.id], event.target.checked)} className="size-5 shrink-0 accent-[var(--brand)]" />
                <span className="min-w-0"><span className="block truncate font-medium">{account.name}</span><span className="block truncate text-sm text-ink-soft">{account.roleLabel} · {account.detail}</span><span className="block text-xs text-ink-soft">{account.note}</span></span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <FormResult result={result} />
      <div className="save-bar"><button type="submit" disabled={pending || !marked.length} className={BUTTON_CLS.primary}><MailOpen size={16} aria-hidden /> {pending ? "Gerando…" : `Gerar ${plural(marked.length, "carta", "cartas")}`}</button></div>
    </form>
  );
}
