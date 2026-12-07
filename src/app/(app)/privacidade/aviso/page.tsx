import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { redirectToLogin } from "@/lib/login-redirect";
import { NOTICE_MAX } from "@/lib/privacy-core";
import { canSetPrivacy, privacySettings } from "@/lib/privacy";
import { savePrivacyNotice } from "@/actions/privacy";
import { formatDate } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { BackLink } from "@/components/back-link";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, inputCls, textareaCls } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { PendingButton } from "@/components/pending-button";
import { Card, PageHeader, SectionTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Aviso e encarregado" };

const FIELDS = { dpoName: "encarregado-nome", dpoEmail: "encarregado-email", requestDays: "prazo-dias", guardYears: "guarda-anos" };

export default async function PrivacySettingsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!canSetPrivacy(user)) redirect("/privacidade");
  const settings = await privacySettings();
  const Save = ACTION_ICONS.salvar;
  return (
    <>
      <BackLink href="/privacidade">Central de privacidade</BackLink>
      <PageHeader
        title="Aviso e encarregado"
        lede="O que as famílias leem no aviso de privacidade e as regras que valem para a rede."
        actions={<a href="/aviso-de-privacidade" target="_blank" rel="noreferrer" className={BUTTON_CLS.quiet}>Ver o aviso<span className="sr-only"> (abre em outra aba)</span></a>}
      />
      <ActionForm key={settings.at?.getTime() ?? 0} action={savePrivacyNotice} fields={FIELDS} success="Salvo. O aviso de privacidade já mostra os dados novos." className="grid max-w-3xl gap-5">
        <Card>
          <SectionTitle>Encarregado de dados</SectionTitle>
          <p className="-mt-2 mb-4 text-sm leading-relaxed text-ink-soft">A pessoa do município que responde às famílias sobre a proteção de dados (LGPD, art. 41). O nome e o contato ficam públicos.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field id="encarregado-nome" label="Nome ou setor">{(control) => <input {...control} name="dpoName" required maxLength={120} defaultValue={settings.dpoName ?? ""} className={inputCls} />}</Field></div>
            <Field id="encarregado-email" label="E-mail">{(control) => <input {...control} name="dpoEmail" type="email" maxLength={160} defaultValue={settings.dpoEmail ?? ""} className={inputCls} />}</Field>
            <Field id="encarregado-telefone" label="Telefone" note="opcional">{(control) => <input {...control} name="dpoPhone" type="tel" maxLength={40} defaultValue={settings.dpoPhone ?? ""} className={inputCls} />}</Field>
          </div>
        </Card>
        <Card>
          <SectionTitle>Regras da rede</SectionTitle>
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <Field id="prazo-dias" label="Prazo para responder às famílias, em dias" hint="De 1 a 30 dias. Vale para os pedidos novos.">
              {(control) => <input {...control} name="requestDays" type="number" inputMode="numeric" min={1} max={30} required defaultValue={settings.requestDays} className={inputCls} />}
            </Field>
            <Field id="guarda-anos" label="Guarda depois da saída, em anos" hint="Em branco: a rede ainda não definiu, e nada pode ser eliminado.">
              {(control) => <input {...control} name="guardYears" type="number" inputMode="numeric" min={1} max={100} defaultValue={settings.guardYears ?? ""} className={inputCls} />}
            </Field>
          </div>
        </Card>
        <Card>
          <SectionTitle>Informações do município</SectionTitle>
          <Field id="aviso-texto" label="Texto do aviso" note="opcional" hint="Entra no fim do aviso de privacidade. Confira com o jurídico do município.">
            {(control) => <textarea {...control} name="privacyNotice" rows={6} maxLength={NOTICE_MAX} defaultValue={settings.privacyNotice ?? ""} className={textareaCls} />}
          </Field>
        </Card>
        <div className="flex flex-wrap items-center gap-3">
          <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando…"><Save size={16} aria-hidden /> Salvar</PendingButton>
          {settings.at ? <p className="text-sm text-ink-soft">Última mudança em {formatDate(settings.at)} por {settings.by}.</p> : null}
        </div>
      </ActionForm>
    </>
  );
}
