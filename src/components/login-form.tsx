"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { buttonCls } from "@/components/form-styles";
import { login } from "@/actions/auth";
import { FormResult } from "@/components/form-kit";

const inputCls = "w-full rounded-control border border-line bg-paper-raised py-3.5 pl-11 pr-4 text-sm text-ink transition-colors hover:border-ink/25 focus:border-ink";
const labelCls = "mb-2 block text-sm font-medium text-ink";

/** `resetHref`: a senha por e-mail, quando o servidor tem e-mail. `remember`: lembrar neste celular (a família). */
export function LoginForm({ returnTo, resetHref, remember = false }: { returnTo?: string | null; resetHref?: string; remember?: boolean }) {
  const [result, action, pending] = useActionState(login, null);
  const [email, setEmail] = useState("");
  const [shown, setShown] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (result && !result.ok) passwordRef.current?.focus();
  }, [result]);

  return (
    <div className="w-full">
      <form action={action} className="space-y-5" aria-label="Entrar">
        {returnTo ? <input type="hidden" name="voltar" value={returnTo} /> : null}
        <div>
          <label htmlFor="email" className={labelCls}>E-mail</label>
          <div className="relative">
            <Mail size={17} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input id="email" name="email" type="email" required autoComplete="username" placeholder="Seu e-mail de acesso" value={email} onChange={(event) => setEmail(event.target.value)} className={inputCls} />
          </div>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4">
            <label htmlFor="password" className="text-sm font-medium text-ink">Senha</label>
            {resetHref ? <Link href={resetHref} className="relative text-sm font-medium text-brand-strong underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']">Esqueci a senha</Link> : null}
          </div>
          <div className="relative">
            <LockKeyhole size={17} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input ref={passwordRef} id="password" name="password" type={shown ? "text" : "password"} required autoComplete="current-password" placeholder="Sua senha" className={inputCls.replace("pr-4", "pr-14")} />
            {/* O nome diz o que o botão vai fazer; o foco fica nele, e a senha não perde o que foi digitado. */}
            <button
              type="button"
              aria-controls="password"
              aria-label={shown ? "Ocultar a senha" : "Mostrar a senha"}
              onClick={() => setShown((value) => !value)}
              className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
            >
              {shown ? <EyeOff size={18} strokeWidth={1.6} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.6} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {remember ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm text-ink">
            <input type="checkbox" name="lembrar" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
            <span>
              Lembrar neste celular
              <span className="block text-ink-soft">Para a família: 30 dias sem digitar a senha. Não marque em aparelho de uso comum.</span>
            </span>
          </label>
        ) : null}
        <FormResult result={result} />
        <button type="submit" disabled={pending} className={`${buttonCls("primary", "lg")} w-full justify-center disabled:cursor-wait`}>
          {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : null}
          <span>{pending ? "Entrando…" : "Entrar"}</span>
        </button>
      </form>
    </div>
  );
}
