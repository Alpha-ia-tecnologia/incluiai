import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { acceptPasswordReset } from "@/actions/account";
import { firstName } from "@/lib/format";
import { passwordResetAvailable, readPasswordReset } from "@/lib/password-reset";
import type { ResetProblem } from "@/lib/password-reset-core";
import { BUTTON_CLS } from "@/components/form-styles";
import { LoginStepFrame } from "@/components/login-step-frame";
import { PasswordForm } from "@/components/password-form";

// O endereço é o segredo: não vai no cabeçalho Referer nem entra em buscador.
export const metadata: Metadata = { title: "Crie uma senha nova", referrer: "no-referrer", robots: { index: false, follow: false } };

const PROBLEM: Record<ResetProblem, { title: string; text: string }> = {
  invalido: { title: "Este endereço não vale mais", text: "Confira se ele veio inteiro no e-mail ou peça outro." },
  vencido: { title: "Este endereço venceu", text: "Ele vale por 1 hora. Peça outro." },
  usado: { title: "Este endereço já foi usado", text: "Entre com a senha que você criou. Se não lembra dela, peça outro endereço." },
};

const icon = <KeyRound size={14} strokeWidth={1.7} aria-hidden="true" />;

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const reset = await readPasswordReset(token);
  if (reset.problem) {
    const { title, text } = PROBLEM[reset.problem];
    return (
      <LoginStepFrame badge="Senha" icon={icon} title={title} lede={text} back={null}>
        <div className="flex flex-wrap gap-3">
          {(await passwordResetAvailable()) ? <Link href="/login/esqueci-senha" className={BUTTON_CLS.primary}>Pedir outro endereço</Link> : null}
          <Link href="/login" className={BUTTON_CLS.quiet}>Ir para a entrada</Link>
        </div>
      </LoginStepFrame>
    );
  }
  return (
    <LoginStepFrame badge="Senha" icon={icon} title={`Olá, ${firstName(reset.name)}`} lede={`Crie uma senha nova para a conta ${reset.email}. As sessões abertas em outros aparelhos serão encerradas.`} back={null}>
      <PasswordForm action={acceptPasswordReset.bind(null, token)} button="Salvar a senha" pendingLabel="Salvando…" />
    </LoginStepFrame>
  );
}
