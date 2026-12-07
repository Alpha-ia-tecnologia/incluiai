import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileCheck2 } from "lucide-react";
import { requireStudentPage } from "@/lib/page-context";
import { canManageEnrollment } from "@/lib/policy";
import { studentConsent } from "@/lib/consent";
import { lastPaperConsent, paperConsentEnabled } from "@/lib/paper-consents";
import { privacySettings, studentPrivacyRequests } from "@/lib/privacy";
import { TERM_ITEMS, paperRefusal, viaText } from "@/lib/paper-consent";
import { isToFill } from "@/lib/enrollment";
import { recordPaperConsentAction } from "@/actions/consent";
import { brDay, formatDate } from "@/lib/dates";
import { param, type SearchParams } from "@/lib/search-params";
import { ActionForm } from "@/components/action-form";
import { BackLink } from "@/components/back-link";
import { CreatedNotice } from "@/components/created-notice";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, choiceCls, inputCls, linkCls } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { PendingButton } from "@/components/pending-button";
import { PrivacyRequestForm, PrivacyRequestList } from "@/components/privacy-requests";
import { ButtonLink, Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Autorizações da família" };

export default async function StudentConsentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const { user, student } = await requireStudentPage(id, "Autorizações da família", { need: "edit", otherwise: `/estudantes/${id}` });
  if (!canManageEnrollment(user, student)) redirect(`/estudantes/${id}`);
  const [consent, enabled, term, requests, settings] = await Promise.all([studentConsent(id), paperConsentEnabled(), lastPaperConsent(id), studentPrivacyRequests(id), privacySettings()]);
  const decided = consent.updatedAt !== null;
  const refusal = paperRefusal({ enabled, consent: decided ? consent : null });
  const recorded = param((await searchParams).aviso) === "registrado";
  const byPaper = decided && consent.decidedVia === "papel" ? term : null;

  return (
    <>
      <BackLink href="/autorizacoes">Autorizações das famílias</BackLink>
      <PageHeader level={2} title="Autorizações da família" />
      {recorded ? <CreatedNotice>Termo registrado. A família vê o registro no portal e pode mudar quando quiser.</CreatedNotice> : null}
      <div className="grid max-w-5xl gap-5 lg:grid-cols-2">
        <Card className="self-start">
          <SectionTitle>Como está hoje</SectionTitle>
          <ul className="grid gap-3">
            {TERM_ITEMS.map((item) => (
              <li key={item.field} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
                {item.title}
                {consent[item.field] ? <StatusBadge kind="done">Autorizado</StatusBadge> : <StatusBadge kind={decided ? "off" : "todo"}>{decided ? "Não autorizado" : "Sem decisão"}</StatusBadge>}
              </li>
            ))}
          </ul>
          {consent.updatedAt ? (
            <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed text-ink-soft">
              Decidido {viaText(consent.decidedVia)} em {formatDate(consent.updatedAt)}.
              {byPaper ? <> Assinado por {byPaper.guardianName} em {formatDate(byPaper.signedAt)}, registrado por {byPaper.recordedBy}. <a href={`/api/autorizacoes/${byPaper.id}`} target="_blank" rel="noreferrer" className={linkCls}>Ver o termo<span className="sr-only"> (abre em outra aba)</span></a></> : null}
            </p>
          ) : null}
        </Card>

        <Card>
          <SectionTitle>Termo em papel</SectionTitle>
          {refusal ? <p className="text-sm leading-relaxed text-ink">{refusal}</p> : (
            <>
              <p className="mb-3 text-sm leading-relaxed text-ink-soft">Imprima, peça a assinatura e registre aqui o que a família marcou, com a foto do termo.</p>
              <ButtonLink href={`/autorizacoes/imprimir?estudante=${id}`} variant="quiet" icon={ACTION_ICONS.imprimir}>Imprimir o termo</ButtonLink>
              <ActionForm action={recordPaperConsentAction.bind(null, id)} className="mt-5 grid gap-4 border-t border-line pt-5">
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-ink">O que a família marcou com SIM</legend>
                  <div className="grid gap-2">
                    {TERM_ITEMS.map((item) => <label key={item.field} className={choiceCls}><input type="checkbox" name={item.field} className="size-5 shrink-0 accent-[var(--brand)]" /> {item.title}</label>)}
                  </div>
                  <p className="mt-2 text-sm text-ink-soft">O que ficar sem marca vale como não.</p>
                </fieldset>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <Field id="termo-responsavel" label="Quem assinou *">{(control) => <input {...control} name="guardianName" required minLength={3} maxLength={120} defaultValue={isToFill(student.guardianName) ? "" : student.guardianName} className={inputCls} />}</Field>
                  <Field id="termo-dia" label="Dia da assinatura *">{(control) => <input {...control} name="signedAt" type="date" required max={brDay()} defaultValue={brDay()} className={inputCls} />}</Field>
                </div>
                <Field id="termo-arquivo" label="Foto ou PDF do termo assinado *" hint="JPG, PNG ou PDF, até 10 MB.">
                  {(control) => <input {...control} name="arquivo" type="file" required accept="application/pdf,image/jpeg,image/png" className={`${inputCls} py-2 file:mr-3 file:min-h-8 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:text-sm file:font-medium file:text-brand-strong`} />}
                </Field>
                <PendingButton className={BUTTON_CLS.primary} pendingText="Registrando o termo…"><FileCheck2 size={16} aria-hidden /> Registrar o termo</PendingButton>
              </ActionForm>
            </>
          )}
        </Card>

        <Card id="pedidos" className="scroll-mt-40 lg:col-span-2">
          <SectionTitle>Pedidos sobre os dados</SectionTitle>
          <p className="-mt-2 mb-4 text-sm leading-relaxed text-ink-soft">A família pede no portal. Se pediu na escola, registre aqui: o prazo de {settings.requestDays} dias começa hoje. As respostas ficam na <Link href="/privacidade" className={linkCls}>Central de privacidade</Link>.</p>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <PrivacyRequestForm studentId={id} days={settings.requestDays} askName />
            {requests.length ? <div className="-mt-4"><PrivacyRequestList requests={requests} copyHref={null} /></div> : <p className="text-sm text-ink-soft">Nenhum pedido até agora.</p>}
          </div>
        </Card>
      </div>
    </>
  );
}
