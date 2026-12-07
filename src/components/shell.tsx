import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronDown, Sprout } from "lucide-react";
import { NavLink } from "./nav-link";
import { NAV_ICONS } from "./nav-icons";
import { ACTION_ICONS, AREA_ICONS } from "./icons";
import { MobileNavigation } from "./mobile-navigation";
import { getNavigation, NAV_GROUP_TITLES, RAIL_GROUPS, type NavigationItem } from "@/lib/navigation";
import { logout } from "@/actions/auth";
import { can, roleLabel } from "@/lib/roles";
import { firstName } from "@/lib/format";
import type { SessionUser } from "@/lib/auth";
import type { MunicipalityBrand } from "@/lib/tenant";
import { isAssistantEnabled } from "@/lib/agents/capabilities";
import { suggestionsFor } from "@/lib/assistant/labels";
import { AssistantPopup } from "./assistant/assistant-popup";
import { NavigationProgress } from "./navigation-progress";
import { TextSizeControl } from "./text-size-control";
import { NoticeBell } from "./notice-bell";
import { ShellBars } from "./shell-bars";
import { FocusStart } from "./focus-start";
import { Breadcrumbs } from "./breadcrumbs";
import { MenuDetails } from "./menu-details";
import { QuickSearch, type QuickAction } from "./quick-search";
import { RailToggle } from "./rail-toggle";
import { menuDangerCls, menuItemCls } from "./form-styles";
import { ASSISTANT_SLOT_ID, CONTENT_ID } from "@/lib/landmarks";

// Ações gerais da busca rápida, conforme o que cada perfil pode fazer.
function quickActions(role: string): QuickAction[] {
  const list: QuickAction[] = [];
  if (can(role, "pedagogical") && can(role, "editRecord")) {
    list.push({ label: "Registrar aula", href: "/estudantes?acao=registrar", icon: "registro" });
    list.push({ label: "Preparar atividade", href: "/estudantes?acao=preparar", icon: "atividade" });
  }
  if (can(role, "pedagogical")) list.push({ label: "Novo estudante", href: "/estudantes/novo", icon: "criar" });
  list.push({ label: "Segurança da conta", href: "/conta/seguranca", icon: "seguranca" });
  return list;
}

function RailItem({ link }: { link: NavigationItem }) {
  const Icon = NAV_ICONS[link.icon];
  return <li><NavLink href={link.href} label={link.railLabel ?? link.label} fullLabel={link.label} exact={link.exact}><Icon size={20} className="shrink-0" aria-hidden /></NavLink></li>;
}

export async function Shell({ user, notices = { unread: 0, latest: null }, brand = null, railCollapsed = false, children }: { user: SessionUser; notices?: { unread: number; latest: string | null }; brand?: MunicipalityBrand | null; railCollapsed?: boolean; children: ReactNode }) {
  const initials = user.name.replace(/\([^)]*\)/g, " ").split(/\s+/).filter((part) => /^\p{L}/u.test(part) && !part.includes(".")).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || user.name[0];
  const links = getNavigation(user.role, user.studentIds);
  const home = links[0].href;
  const groups = RAIL_GROUPS.map((group) => ({ group, items: links.filter((link) => link.group === group) })).filter((entry) => entry.items.length);
  const footer = links.filter((link) => link.group === "rodape");
  const titled = groups.length > 1;
  const brandName = brand ? brand.name : "IncluiEdu";
  const SecurityIcon = AREA_ICONS.seguranca;
  const HelpIcon = AREA_ICONS.ajuda;
  const LogoutIcon = ACTION_ICONS.sair;
  return (
    <div className="app-frame" data-rail-collapsed={railCollapsed ? "" : undefined}>
      <FocusStart />
      <a href={`#${CONTENT_ID}`} className="skip-link">Pular para o conteúdo</a>
      <Suspense fallback={null}><NavigationProgress /></Suspense>
      <aside className="nav-rail" aria-label="Menu lateral">
        <div className="rail-top">
        <Link href={home} aria-label={`${brandName} — início`} className="rail-brand">
          {brand?.logoUrl ? <Image src={brand.logoUrl} alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded-lg bg-white object-contain p-1" /> : <Sprout size={28} className="shrink-0 text-accent-sky" aria-hidden />}
          <span className="rail-label min-w-0">
            <span className={`block truncate font-semibold leading-tight tracking-tight ${brand ? "text-base" : "text-xl"}`}>{brandName}</span>
            {brand ? <span className="block text-xs text-on-navy-soft">IncluiEdu</span> : null}
          </span>
        </Link>
        <RailToggle to="recolher" />
        </div>
        <nav aria-label="Navegação principal" className="rail-nav">
          {groups.map(({ group, items }) => (
            <div key={group} className="rail-group">
              {titled ? <p className="rail-title"><span className="rail-label">{NAV_GROUP_TITLES[group]}</span></p> : null}
              <ul className="flex flex-col gap-0.5">{items.map((link) => <RailItem key={link.href} link={link} />)}</ul>
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <ul className="flex flex-col gap-0.5">
            {footer.map((link) => <RailItem key={link.href} link={link} />)}
            <li><RailToggle to="abrir" /></li>
          </ul>
        </div>
      </aside>
      <div className="app-content">
        <header className="shell-header">
          <Link href={home} className="shell-brand lg:hidden">
            {brand?.logoUrl ? <Image src={brand.logoUrl} alt="" width={28} height={28} unoptimized className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" /> : <Sprout size={22} className="shrink-0 text-brand" aria-hidden />}
            <span className="shell-brand-name truncate font-semibold">{brandName}</span>
          </Link>
          <div className="hidden min-w-0 flex-1 lg:flex">
            <Breadcrumbs links={links.map(({ href, label, railLabel, exact }) => ({ href, label, railLabel, exact }))} />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <QuickSearch
              links={links.map(({ href, label, icon }) => ({ href, label, icon }))}
              actions={quickActions(user.role)}
              students={can(user.role, "pedagogical") && can(user.role, "seeNames")}
              nominalSearch={can(user.role, "pedagogical") && !can(user.role, "seeNames")}
            />
            <div id={ASSISTANT_SLOT_ID} className="assistant-slot" />
            <NoticeBell unread={notices.unread} latest={notices.latest} />
            <MenuDetails className="user-menu relative z-30">
              <summary className="user-menu-trigger list-none [&::-webkit-details-marker]:hidden">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-on-navy">{initials}</span>
                <span className="shell-user-name min-w-0 text-left leading-tight">
                  <span className="block max-w-28 truncate text-sm font-medium">{firstName(user.name)}</span>
                  <span className="shell-user-role block max-w-28 truncate text-xs text-ink-soft">{roleLabel(user.role)}</span>
                </span>
                <ChevronDown size={14} className="shrink-0" aria-hidden />
              </summary>
              <div className="menu-panel w-64">
                <div className="px-3 pb-2 pt-1.5">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="mt-0.5 text-sm text-ink-soft">{roleLabel(user.role)}</p>
                </div>
                <hr />
                <Link href="/conta/seguranca" className={menuItemCls}><SecurityIcon size={16} aria-hidden /> Segurança da conta</Link>
                <Link href="/ajuda" className={menuItemCls}><HelpIcon size={16} aria-hidden /> Ajuda e primeiros passos</Link>
                <hr />
                <div className="px-3 py-2"><TextSizeControl /></div>
                <hr />
                <form action={logout}><button type="submit" className={menuDangerCls}><LogoutIcon size={16} aria-hidden /> Sair da plataforma</button></form>
              </div>
            </MenuDetails>
          </div>
        </header>
        <main id={CONTENT_ID} tabIndex={-1} className="min-w-0 outline-none">{children}</main>
      </div>
      <MobileNavigation links={links} />
      <ShellBars />
      <AssistantPopup enabled={await isAssistantEnabled()} suggestions={suggestionsFor(user.role)} />
    </div>
  );
}
