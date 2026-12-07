import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { acceptInvite } from "@/actions/account";
import { readInvite } from "@/lib/account-invites";
import type { InviteProblem } from "@/lib/invite";
import { firstName } from "@/lib/format";
import { BUTTON_CLS } from "@/components/form-styles";
import { LoginStepFrame } from "@/components/login-step-frame";
import { PasswordForm } from "@/components/password-form";

// O endereço é o segredo: não vai no cabeçalho Referer nem entra em buscador.
export const metadata: Metadata = { title: "Crie a sua senha", referrer: "no-referrer", robots: { index: false, follow: false } };

const PROBLEM: Record<InviteProblem, { title: string; text: string }> = {
  invalido: { title: "Esta carta não vale mais", text: "Confira o endereço ou peça outra carta a quem criou a sua conta: a escola ou a Secretaria de Educação." },
  vencido: { title: "Esta carta venceu", text: "Peça outra a quem criou a sua conta: a escola ou a Secretaria de Educação." },
  usado: { title: "Esta carta já foi usada", text: "Você já tem senha. Entre com o seu e-mail. Se esqueceu a senha, peça ajuda a quem criou a sua conta." },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await readInvite(token);
  if (invite.problem) {
    const { title, text } = PROBLEM[invite.problem];
    return (
      <LoginStepFrame badge="Carta de acesso" icon={<KeyRound size={14} strokeWidth={1.7} aria-hidden="true" />} title={title} lede={text} back={null}>
        <Link href="/login" className={BUTTON_CLS.primary}>Ir para a entrada</Link>
      </LoginStepFrame>
    );
  }
  return (
    <LoginStepFrame badge="Primeiro acesso" icon={<KeyRound size={14} strokeWidth={1.7} aria-hidden="true" />} title={`Olá, ${firstName(invite.name)}`} lede={`Crie a sua senha. Depois, entre com o e-mail ${invite.email}.`} back={null}>
      <PasswordForm action={acceptInvite.bind(null, token)} button="Salvar a senha" pendingLabel="Salvando…" />
    </LoginStepFrame>
  );
}
