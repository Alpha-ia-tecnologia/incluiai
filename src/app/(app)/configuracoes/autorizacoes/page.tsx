import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Check, FileSignature, ShieldOff } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirectToLogin } from "@/lib/login-redirect";
import { networkSettings } from "@/lib/paper-consents";
import { setPaperConsentAction } from "@/actions/consent";
import { formatDate } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { BUTTON_CLS, choiceCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { SettingsFrame } from "@/components/settings-frame";
import { StatusPill } from "@/components/viz/charts";

export const metadata: Metadata = { title: "Autorizações em papel" };

export default async function PaperConsentSettingsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "configureAi")) redirect("/");
  const settings = await networkSettings();
  const enabled = settings?.paperConsent ?? false;

  return (
    <SettingsFrame role={user.role} current="autorizacoes">
      <section aria-labelledby="papel-titulo" className="ui-card max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="papel-titulo" className="text-xl font-medium tracking-tight">Termo de autorização em papel</h2>
          {enabled ? <StatusPill tone="good"><Check size={12} strokeWidth={3} aria-hidden /> Liberado</StatusPill> : <StatusPill tone="neutral">Não liberado</StatusPill>}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-ink">Para a família que não usa o portal: a escola imprime o termo, a família assina e a coordenação ou a gestão registra a decisão, com a foto do termo. A família vê o registro e pode mudar quando quiser.</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">A decisão tomada no portal vale mais que a do papel: depois dela, a escola não muda nada.</p>
        {settings?.paperConsentAt ? <p className="mt-3 text-sm text-ink-soft">{enabled ? "Liberado" : "Suspenso"} em {formatDate(settings.paperConsentAt)} por {settings.paperConsentBy}.</p> : null}
        {enabled ? (
          <ActionForm key="suspender" action={setPaperConsentAction.bind(null, false)} success="Registro em papel suspenso. Os termos já registrados continuam valendo." className="mt-4 border-t border-line pt-4">
            <PendingButton className={BUTTON_CLS.quiet} pendingText="Suspendendo…"><ShieldOff size={16} aria-hidden /> Suspender novos registros</PendingButton>
          </ActionForm>
        ) : (
          <ActionForm key="liberar" action={setPaperConsentAction.bind(null, true)} success="Registro em papel liberado para as escolas." className="mt-4 grid gap-4 border-t border-line pt-4">
            <label className={`${choiceCls} leading-relaxed`}>
              <input type="checkbox" name="conferido" required className="size-5 shrink-0 accent-[var(--brand)]" />
              <span>O termo foi conferido pelo jurídico ou pelo encarregado de dados (LGPD) do município.</span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <PendingButton className={BUTTON_CLS.primary} pendingText="Liberando…"><FileSignature size={16} aria-hidden /> Liberar para as escolas</PendingButton>
              <a href="/autorizacoes/imprimir?modelo=1" target="_blank" rel="noreferrer" className={BUTTON_CLS.quiet}>Ver o termo<span className="sr-only"> (abre em outra aba)</span></a>
            </div>
          </ActionForm>
        )}
      </section>
    </SettingsFrame>
  );
}
