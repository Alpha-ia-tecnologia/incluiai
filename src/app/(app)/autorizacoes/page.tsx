import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirectToLogin } from "@/lib/login-redirect";
import { consentBoard, paperConsentEnabled } from "@/lib/paper-consents";
import { consentStatus, consentTotals, paperRefusal } from "@/lib/paper-consent";
import { plural } from "@/lib/format";
import { BackLink } from "@/components/back-link";
import { ACTION_ICONS } from "@/components/icons";
import { linkCls } from "@/components/form-styles";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Autorizações das famílias" };

const ORDER = { sem_decisao: 0, nao_autorizada: 1, autorizada: 2 } as const;

export default async function ConsentBoardPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "management") || !can(user.role, "editRecord")) redirect("/");
  const [students, enabled] = await Promise.all([consentBoard(user), paperConsentEnabled()]);
  const totals = consentTotals(students.map((student) => student.consent));
  const severalSchools = new Set(students.map((student) => student.school.name)).size > 1;
  const rows = students
    .map((student) => ({ student, status: consentStatus(student.consent), refusal: paperRefusal({ enabled, consent: student.consent }) }))
    .sort((a, b) => ORDER[a.status.key] - ORDER[b.status.key]);
  const portal = (links: { user: { lastLoginAt: Date | null } }[]) => (links.length === 0 ? "Sem conta" : links.some((link) => link.user.lastLoginAt) ? "Usa o portal" : "Ainda não entrou");

  return (
    <>
      <BackLink href="/painel?vista=familia">Painel de indicadores</BackLink>
      <PageHeader
        title="Autorizações das famílias"
        lede={students.length ? `IA autorizada: ${totals.authorized} de ${plural(totals.total, "estudante", "estudantes")}.${totals.undecided ? ` ${totals.undecided} sem decisão.` : ""}` : undefined}
        actions={enabled && totals.undecided ? <ButtonLink href="/autorizacoes/imprimir" variant="secondary" icon={ACTION_ICONS.imprimir}>Imprimir {totals.undecided === 1 ? "o termo que falta" : `os ${totals.undecided} termos que faltam`}</ButtonLink> : undefined}
      />
      {enabled ? null : <p role="note" className="mb-5 rounded-2xl bg-surface-muted px-4 py-3 text-sm leading-relaxed text-ink">A família decide no portal dela. O registro do termo em papel ainda não foi liberado pela Secretaria.</p>}
      {rows.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-paper-raised">
          {rows.map(({ student, status, refusal }) => (
            <li key={student.id} data-autorizacao={status.key} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto] sm:items-center sm:px-5">
              <div className="min-w-0">
                <Link href={`/estudantes/${student.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline-offset-4 hover:underline sm:min-h-0">{student.name}</Link>
                <p className="text-sm text-ink-soft">{[student.gradeYear, student.className, severalSchools ? student.school.name : "", portal(student.userLinks)].filter(Boolean).join(" · ")}</p>
              </div>
              <div>
                <StatusBadge kind={status.kind}>{status.label}</StatusBadge>
                {status.detail ? <p className="mt-1 text-sm text-ink-soft">{status.detail}</p> : null}
              </div>
              <div className="sm:w-40 sm:text-right">
                {refusal ? null : <Link href={`/estudantes/${student.id}/autorizacao`} className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>{student.consent ? "Trocar o termo" : "Registrar o termo"}<span className="sr-only">: {student.name}</span></Link>}
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="Nenhum estudante em acompanhamento" hint="Os estudantes da escola aparecem aqui com a autorização da família." />}
    </>
  );
}
