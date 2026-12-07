import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { askPasswordReset } from "@/actions/account";
import { passwordResetAvailable } from "@/lib/password-reset";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, inputCls } from "@/components/form-styles";
import { LoginStepFrame } from "@/components/login-step-frame";
import { PendingButton } from "@/components/pending-button";

export const metadata: Metadata = { title: "Esqueci a senha" };

// A mesma resposta para quem tem e para quem não tem conta: a tela não diz de quem é o e-mail.
const SENT = "Se este e-mail tem uma conta, a mensagem chega em alguns minutos, com o endereço para criar a senha nova. Olhe também no lixo eletrônico. O endereço vale por 1 hora.";

export default async function ForgotPasswordPage() {
  if (!(await passwordResetAvailable())) redirect("/login");
  return (
    <LoginStepFrame badge="Senha" icon={<Mail size={14} strokeWidth={1.7} aria-hidden="true" />} title="Esqueci a senha" lede="Digite o e-mail da sua conta. Mandamos um endereço para criar uma senha nova." back={null}>
      <ActionForm action={askPasswordReset} success={SENT} className="grid max-w-sm gap-4">
        <Field id="email" label="E-mail">
          {(control) => <input {...control} name="email" type="email" required maxLength={200} autoComplete="username" className={inputCls} />}
        </Field>
        <div><PendingButton className={BUTTON_CLS.primary} pendingText="Mandando…"><Mail size={16} aria-hidden /> Mandar o e-mail</PendingButton></div>
      </ActionForm>
      <p className="mt-6 max-w-sm text-sm leading-relaxed text-ink-soft">Não usa mais este e-mail? Peça uma senha nova a quem criou a sua conta: a escola ou a Secretaria de Educação.</p>
      <p className="mt-8 border-t border-line pt-5"><Link href="/login" className={BUTTON_CLS.quiet}><ArrowLeft size={16} aria-hidden /> Voltar à entrada</Link></p>
    </LoginStepFrame>
  );
}
