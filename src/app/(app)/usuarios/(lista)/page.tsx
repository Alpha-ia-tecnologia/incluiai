import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileUp, MailOpen, X } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { manageableAccounts, type AccountRow } from "@/lib/accounts";
import { accountSchool, assignableRoles, isAccountManager, isLinkedRole, roleLabel } from "@/lib/roles";
import { formatDateNumeric } from "@/lib/dates";
import { Avatar, ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { MoreMenu } from "@/components/more-menu";
import { buttonCls, inputBoxCls, linkCls, menuDangerCls, menuItemCls } from "@/components/form-styles";
import { ACTION_ICONS, AREA_ICONS, STATUS_ICONS } from "@/components/icons";
import { param, type SearchParams } from "@/lib/search-params";
import { firstName, plural } from "@/lib/format";
import { redirectToLogin } from "@/lib/login-redirect";

const STATUS_FILTERS = [
  { value: "ativas", label: "Ativas" },
  { value: "primeiro-acesso", label: "Primeiro acesso pendente" },
  { value: "desativadas", label: "Desativadas" },
] as const;

function accountStatus(account: AccountRow) {
  if (account.deactivatedAt) return { kind: "off", label: "Desativada" } as const;
  if (account.mustChangePassword) return { kind: "soon", label: "Primeiro acesso pendente" } as const;
  return { kind: "done", label: "Ativa" } as const;
}

function accountLink(account: AccountRow) {
  if (account.links.length) return account.links.map((link) => firstName(link.name)).join(", ");
  if (account.schoolName) return account.schoolName;
  return accountSchool(account.role) === "opcional" ? "Toda a rede" : "—";
}

export const metadata: Metadata = { title: "Pessoas e acessos" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const accounts = await manageableAccounts(user);
  const roles = assignableRoles(user.role);
  const typed = param(query.q).trim();
  const q = typed.toLowerCase();
  const role = roles.find((value) => value === param(query.perfil)) ?? "";
  const status = STATUS_FILTERS.find((item) => item.value === param(query.situacao))?.value ?? "";
  const shown = accounts.filter((account) =>
    (!q || account.name.toLowerCase().includes(q) || account.email.includes(q))
    && (!role || account.role === role)
    && (!status || (status === "ativas" ? !account.deactivatedAt : status === "desativadas" ? Boolean(account.deactivatedAt) : account.mustChangePassword && !account.deactivatedAt)));
  const active = accounts.filter((account) => !account.deactivatedAt);
  const firstAccess = active.filter((account) => account.mustChangePassword).length;
  const twoFactor = active.filter((account) => account.totpEnabledAt).length;
  const filtering = Boolean(q || role || status);

  const current = { q: typed, perfil: role, situacao: status };
  const hrefWith = (changes: Partial<typeof current>) => {
    const next = new URLSearchParams(Object.entries({ ...current, ...changes }).filter(([, value]) => value));
    return next.size ? `/usuarios?${next}` : "/usuarios";
  };
  const chips = [
    typed ? { key: "q", label: `Busca: ${typed}`, href: hrefWith({ q: "" }) } : null,
    role ? { key: "perfil", label: `Perfil: ${roleLabel(role)}`, href: hrefWith({ perfil: "" }) } : null,
    status ? { key: "situacao", label: `Situação: ${STATUS_FILTERS.find((item) => item.value === status)?.label}`, href: hrefWith({ situacao: "" }) } : null,
  ].filter((chip) => chip !== null);

  const rowMenu = (account: AccountRow, size: "sm" | "md" = "sm") => (
    <MoreMenu label={`Ações: ${account.name}`} variant="ghost" size={size}>
      <Link href={`/usuarios/${account.id}`} className={menuItemCls}><ACTION_ICONS.editar size={16} aria-hidden /> Editar conta</Link>
      {account.deactivatedAt ? null : (
        <>
          {account.mustChangePassword ? <Link href={`/usuarios/convites?conta=${account.id}`} className={menuItemCls}><MailOpen size={16} aria-hidden /> Carta de acesso</Link> : null}
          <Link href={`/usuarios/${account.id}#acesso`} className={menuItemCls}><ACTION_ICONS.senha size={16} aria-hidden /> Gerar senha temporária</Link>
          <hr />
          <Link href={`/usuarios/${account.id}#acesso`} className={menuDangerCls}><ACTION_ICONS.desativar size={16} aria-hidden /> Desativar conta</Link>
        </>
      )}
    </MoreMenu>
  );
  const lastAccess = (account: AccountRow) => (account.lastLoginAt ? formatDateNumeric(account.lastLoginAt) : "Ainda não entrou");
  const UsersIcon = AREA_ICONS.estudantes;
  const PendingIcon = STATUS_ICONS.soon;
  const ShieldIcon = AREA_ICONS.seguranca;

  return (
    <>
      <PageHeader
        title="Pessoas e acessos"
        lede={roles.some(isLinkedRole) ? "Contas da equipe e das famílias, e o que cada pessoa pode ver." : "Contas da rede. Famílias e terapeutas são cadastrados pela escola."}
        actions={
          <>
            <ButtonLink href="/usuarios/importar" variant="quiet" icon={FileUp}>Importar contas</ButtonLink>
            <ButtonLink href="/usuarios/nova" icon={ACTION_ICONS.novaPessoa}>Nova conta</ButtonLink>
          </>
        }
      />

      <section aria-label="Resumo das contas" className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-surface-muted px-5 py-3.5 text-sm text-ink-soft">
        <p className="inline-flex items-center gap-2"><UsersIcon size={18} aria-hidden /><span><b className="font-semibold text-ink tabular-nums">{active.length}</b> {active.length === 1 ? "conta ativa" : "contas ativas"}{accounts.length > active.length ? ` · ${accounts.length - active.length} desativada(s), com o histórico guardado` : ""}</span></p>
        <p className="inline-flex items-center gap-2"><PendingIcon size={18} aria-hidden /><span><b className="font-semibold text-ink tabular-nums">{firstAccess}</b> com primeiro acesso pendente{firstAccess ? <> · <Link href="/usuarios/convites" className={linkCls}>Cartas de acesso</Link></> : null}</span></p>
        <p className="inline-flex items-center gap-2"><ShieldIcon size={18} aria-hidden /><span><b className="font-semibold text-ink tabular-nums">{twoFactor} de {active.length}</b> com verificação em duas etapas</span></p>
      </section>

      <AutoFilterForm label="Buscar contas" className="mb-3 flex min-w-0 flex-wrap items-end gap-2">
        <div className="relative min-w-0 grow basis-full sm:basis-56 sm:max-w-80">
          <label htmlFor="busca-conta" className="sr-only">Nome ou e-mail</label>
          <ACTION_ICONS.buscar size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input id="busca-conta" name="q" type="search" defaultValue={typed} placeholder="Nome ou e-mail" autoComplete="off" className={`${inputBoxCls} w-full pl-10`} />
        </div>
        <div className="min-w-0 grow basis-36 sm:w-52 sm:grow-0 sm:basis-auto">
          <label htmlFor="filtro-perfil" className="sr-only">Perfil</label>
          <select id="filtro-perfil" name="perfil" defaultValue={role} className={`${inputBoxCls} w-full`}>
            <option value="">Todos os perfis</option>
            {roles.map((value) => <option key={value} value={value}>{roleLabel(value)}</option>)}
          </select>
        </div>
        <div className="min-w-0 grow basis-36 sm:w-56 sm:grow-0 sm:basis-auto">
          <label htmlFor="filtro-situacao" className="sr-only">Situação</label>
          <select id="filtro-situacao" name="situacao" defaultValue={status} className={`${inputBoxCls} w-full`}>
            <option value="">Todas as situações</option>
            {STATUS_FILTERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>
        <button type="submit" className="sr-only">Buscar</button>
      </AutoFilterForm>

      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <p role="status" className="mr-1 text-sm text-ink-soft">{filtering ? `${shown.length} de ${plural(accounts.length, "conta", "contas")}` : plural(accounts.length, "conta", "contas")}</p>
        {chips.map((chip) => (
          <Link key={chip.key} href={chip.href} scroll={false} className="filter-chip">{chip.label}<X size={14} aria-hidden /><span className="sr-only">: tirar este filtro</span></Link>
        ))}
        {chips.length ? <Link href="/usuarios" scroll={false} className={buttonCls("ghost", "sm")}><X size={14} aria-hidden /> Limpar filtros</Link> : null}
      </div>

      {shown.length ? (
        <>
          <table className="data-table max-xl:hidden">
            <caption className="sr-only">Contas</caption>
            <colgroup><col className="w-[29%]" /><col className="w-[18%]" /><col className="w-[19%]" /><col className="w-[16%]" /><col className="w-[12%]" /><col /></colgroup>
            <thead>
              <tr><th scope="col">Pessoa</th><th scope="col">Perfil</th><th scope="col">Vínculo</th><th scope="col">Situação</th><th scope="col">Último acesso</th><th scope="col"><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody>
              {shown.map((account) => {
                const state = accountStatus(account);
                return (
                  <tr key={account.id}>
                    <td>
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar name={account.name} />
                        <span className="min-w-0">
                          <Link href={`/usuarios/${account.id}`} className="block truncate font-medium text-ink hover:text-action-ink hover:underline">{account.name}</Link>
                          <span className="block truncate text-xs text-ink-soft">{account.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className="text-ink">{roleLabel(account.role)}</td>
                    <td className="text-ink-soft"><span className="line-clamp-2">{accountLink(account)}</span></td>
                    <td>
                      <span className="flex flex-col items-start gap-1">
                        <StatusBadge kind={state.kind} wrap>{state.label}</StatusBadge>
                        {account.totpEnabledAt && !account.deactivatedAt ? <span className="inline-flex items-center gap-1 text-xs text-ink-soft"><ShieldIcon size={12} aria-hidden /> Duas etapas</span> : null}
                      </span>
                    </td>
                    <td className="text-ink-soft tabular-nums">{lastAccess(account)}</td>
                    <td><span className="flex justify-end">{rowMenu(account)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="grid gap-3 sm:grid-cols-2 xl:hidden">
            {shown.map((account) => {
              const state = accountStatus(account);
              return (
                <li key={account.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-paper-raised p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={account.name} />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-medium leading-snug"><Link href={`/usuarios/${account.id}`} className="text-ink hover:text-action-ink hover:underline">{account.name}</Link></h2>
                      <p className="break-all text-xs text-ink-soft">{account.email}</p>
                    </div>
                    {rowMenu(account, "md")}
                  </div>
                  <p className="text-sm text-ink">{roleLabel(account.role)}<span className="text-ink-soft"> · {accountLink(account)}</span></p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge kind={state.kind}>{state.label}</StatusBadge>
                    {account.totpEnabledAt && !account.deactivatedAt ? <StatusBadge kind="done">Duas etapas</StatusBadge> : null}
                    <span className="text-xs text-ink-soft">{account.lastLoginAt ? `Último acesso em ${lastAccess(account)}` : "Ainda não entrou"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyState icon={AREA_ICONS.pessoas} title={filtering ? "Nenhuma conta com este filtro" : "Nenhuma conta para gerenciar ainda"} hint={filtering ? "Mude a busca ou tire algum filtro." : "Use o botão Nova conta."} />
      )}
    </>
  );
}
