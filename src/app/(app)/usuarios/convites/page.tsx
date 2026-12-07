import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { invitableAccounts } from "@/lib/account-invites";
import { INVITE_DAYS } from "@/lib/invite";
import { networkName } from "@/lib/network";
import { isAccountManager, roleLabel } from "@/lib/roles";
import { formatDateNumeric } from "@/lib/dates";
import { param, type SearchParams } from "@/lib/search-params";
import { createAccessLetters } from "@/actions/users";
import { AccessLetters } from "@/components/accounts/access-letters";
import { BackLink } from "@/components/back-link";
import { AREA_ICONS } from "@/components/icons";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Cartas de acesso" };

export default async function AccessLettersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const [accounts, network] = await Promise.all([invitableAccounts(user), networkName()]);
  const only = param(query.conta);
  return (
    <>
      <div className="print:hidden">
        <BackLink href="/usuarios">Pessoas e acessos</BackLink>
        <PageHeader title="Cartas de acesso" lede={`Para quem ainda não tem senha. Cada carta leva um código que vale uma vez, por ${INVITE_DAYS} dias.`} />
      </div>
      {accounts.length ? (
        <AccessLetters
          action={createAccessLetters}
          network={network}
          accounts={accounts.map((account) => ({
            id: account.id, name: account.name, chosen: only ? account.id === only : !account.invitedAt, role: account.role, roleLabel: roleLabel(account.role),
            detail: account.links.length ? account.links.map((link) => link.name).join(", ") : account.schoolName ?? "Rede",
            note: account.invitedAt ? `Carta de ${formatDateNumeric(account.invitedAt)}${account.expiresAt! < new Date() ? ", vencida" : ""}` : account.lastLoginAt ? "Senha redefinida" : "Ainda não entrou",
          }))}
        />
      ) : (
        <EmptyState icon={AREA_ICONS.pessoas} title="Todos já têm a própria senha" hint="Quando houver contas novas, as cartas saem daqui." action={<ButtonLink href="/usuarios">Ver as contas</ButtonLink>} />
      )}
    </>
  );
}
