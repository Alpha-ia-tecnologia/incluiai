import type { Metadata } from "next";
import { ChevronDown, FileQuestion, IdCard, RefreshCw, ShieldCheck } from "lucide-react";
import { AUDIT_ACTION } from "@/lib/audit";
import { studentConsent } from "@/lib/consent";
import { lastPaperConsent } from "@/lib/paper-consents";
import { accessDays, type AccessDay } from "@/lib/access-days";
import { dayStart, formatDate } from "@/lib/dates";
import { firstName as firstNameOf } from "@/lib/format";
import { requireFamilyPortal } from "@/lib/page-context";
import { isFamilyOf } from "@/lib/policy";
import { privacySettings, studentPrivacyRequests } from "@/lib/privacy";
import { db } from "@/lib/prisma";
import { roleLabel } from "@/lib/roles";
import { canViewCard, loadCardView } from "@/lib/student-card";
import { rotateStudentCard, saveCardPreferences } from "@/actions/student-card";
import { ActionForm } from "@/components/action-form";
import { ConsentCard } from "@/components/consent-card";
import { BUTTON_CLS, linkCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { PrivacyRequestForm, PrivacyRequestList } from "@/components/privacy-requests";
import { CardPreferencesForm } from "@/components/student-card-forms";
import { StudentCardView } from "@/components/student-card-view";
import { Avatar, Card, PageHeader, SectionTitle } from "@/components/ui";
import { BackLink } from "@/components/back-link";

const DAYS_SHOWN = 3;

export const metadata: Metadata = { title: "Privacidade e acessos" };

export default async function FamilyPrivacyPage({ params }: { params: Promise<{ id: string }> }) {
  const prisma = await db();
  const { id } = await params;
  const { user, student } = await requireFamilyPortal(id, "Privacidade (portal da família)");
  const [recent, justified, consent, requests, settings] = await Promise.all([
    prisma.accessLog.findMany({ where: { studentId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.accessLog.findMany({ where: { studentId: id, action: AUDIT_ACTION.justifiedAccess }, orderBy: { createdAt: "desc" }, take: 50 }),
    studentConsent(id),
    studentPrivacyRequests(id),
    privacySettings(),
  ]);
  const accessLogs = [...new Map([...recent, ...justified].map((log) => [log.id, log])).values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const days = accessDays(accessLogs);
  const term = consent.decidedVia === "papel" ? await lastPaperConsent(id) : null;
  const isFamily = isFamilyOf(user, id);
  const firstName = firstNameOf(student.name);
  const cardView = consent.card && canViewCard(user, student) ? await loadCardView(id) : null;

  return (
    <>
      <BackLink href={`/familia/${id}`}>{`Acompanhamento de ${firstName}`}</BackLink>
      <PageHeader title="Privacidade e acessos" />
      <div className="grid max-w-3xl gap-5">
        <ConsentCard studentId={id} firstName={firstName} consent={consent} canDecide={isFamily && user.studentIds.includes(id)} term={term} />

        {cardView ? (
          <Card className="scroll-mt-24" id="carteirinha">
            <SectionTitle><span className="flex items-center gap-1.5"><IdCard size={14} aria-hidden /> Carteirinha de {firstName}</span></SectionTitle>
            <StudentCardView view={cardView} />
            {isFamily ? (
              <div className="mt-5 border-t border-line pt-5">
                <CardPreferencesForm action={saveCardPreferences.bind(null, id)} firstName={firstName} settings={cardView.settings} guardian={cardView.guardian} hasProfile={cardView.settings.hasProfile} />
                <ActionForm action={rotateStudentCard.bind(null, id)} className="mt-4 border-t border-line pt-4">
                  <p className="mb-2 text-sm text-ink-soft">Perderam a carteirinha? Troquem o código: a antiga deixa de abrir.</p>
                  <PendingButton className={BUTTON_CLS.quiet} pendingText="Trocando o código…"><RefreshCw size={16} aria-hidden /> Trocar o código</PendingButton>
                </ActionForm>
              </div>
            ) : null}
          </Card>
        ) : null}

        {isFamily || requests.length ? (
          <Card className="scroll-mt-24" id="pedidos">
            <SectionTitle><span className="flex items-center gap-1.5"><FileQuestion size={14} aria-hidden /> Pedidos sobre os dados</span></SectionTitle>
            {isFamily ? (
              <>
                <p className="-mt-2 mb-4 text-sm leading-relaxed text-ink-soft">Os dados são de {firstName} e de vocês. A escola responde em até {settings.requestDays} dias.</p>
                <PrivacyRequestForm studentId={id} days={settings.requestDays} />
              </>
            ) : null}
            {requests.length ? <div className={isFamily ? "mt-5 border-t border-line" : "-mt-4"}><PrivacyRequestList requests={requests} copyHref={isFamily ? `/familia/${id}/copia` : null} /></div> : null}
            <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed text-ink-soft">
              {settings.dpoName ? <>Encarregado de dados do município: {[settings.dpoName, settings.dpoEmail, settings.dpoPhone].filter(Boolean).join(", ")}. </> : null}
              <a href="/aviso-de-privacidade" target="_blank" rel="noreferrer" className={linkCls}>Ler o aviso de privacidade<span className="sr-only"> (abre em outra aba)</span></a>
            </p>
          </Card>
        ) : null}

        <Card className="scroll-mt-24" id="acessos">
          <SectionTitle><span className="flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden /> Quem acessou os dados</span></SectionTitle>
          {accessLogs.length === 0 ? (
            <p className="text-sm text-ink-soft">Nenhum acesso registrado.</p>
          ) : (
            <>
              <AccessDays days={days.slice(0, DAYS_SHOWN)} />
              {days.length > DAYS_SHOWN ? (
                <details className="group mt-3">
                  <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 py-2 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden">
                    Ver os dias anteriores ({days.length - DAYS_SHOWN}) <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <AccessDays days={days.slice(DAYS_SHOWN)} />
                </details>
              ) : null}
            </>
          )}
        </Card>
      </div>
    </>
  );
}

function AccessDays({ days }: { days: AccessDay[] }) {
  return (
    <ol className="divide-y divide-line">
      {days.map(({ day, people }) => (
        <li key={day} className="py-4 first:pt-0 last:pb-0">
          <h3 className="text-sm font-medium text-ink">{formatDate(dayStart(day))}</h3>
          <ul className="mt-2 grid gap-3">
            {people.map((person) => (
              <li key={`${person.role} ${person.actor}`} className="flex min-w-0 gap-3">
                <Avatar name={person.actor} size="sm" />
                <div className="min-w-0 text-sm leading-snug">
                  <p className="text-ink"><span className="font-medium">{person.actor}</span> <span className="text-ink-soft">({roleLabel(person.role)})</span></p>
                  {person.actions.map(({ action, details }) => <p key={action} className="mt-0.5 break-words text-ink-soft">{action}{details.length ? ` · ${details.join(", ")}` : ""}</p>)}
                </div>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
