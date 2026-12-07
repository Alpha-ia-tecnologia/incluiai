import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { logout } from "@/actions/auth";
import { currentBrand } from "@/lib/tenant";
import { BUTTON_CLS } from "@/components/form-styles";
import { LoginBrand } from "@/components/login-brand";

/** `back`: o rodapé; sem ele, sair e entrar com outra conta (as etapas depois da senha). */
export async function LoginStepFrame({ badge, icon, title, lede, children, back }: { badge: string; icon: ReactNode; title: string; lede: string; children: ReactNode; back?: null }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-3 sm:p-6">
      <div className="w-full max-w-xl rounded-3xl bg-paper px-5 py-8 shadow-frame sm:px-10 sm:py-10">
        <LoginBrand brand={await currentBrand()} className="mb-10" />

        <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-surface-muted px-3.5 py-2 text-xs text-ink">
          {icon}
          {badge}
        </span>
        <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-[-0.045em] text-ink">{title}</h1>
        <p className="mb-8 mt-3 text-sm leading-relaxed text-ink-soft">{lede}</p>

        {children}

        {back === null ? null : (
          <form action={logout} className="mt-8 border-t border-line pt-5">
            <button type="submit" className={BUTTON_CLS.quiet}><ArrowLeft size={16} aria-hidden /> Voltar e entrar com outra conta</button>
          </form>
        )}
      </div>
    </main>
  );
}
