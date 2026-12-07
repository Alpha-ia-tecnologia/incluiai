import { familyPortalPath } from "./policy.ts";
import { can, isAccountManager } from "./roles.ts";

export type NavigationItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: "home" | "students" | "planning" | "journey" | "assistant" | "resources" | "calendar" | "network" | "schools" | "accounts" | "family" | "care" | "help" | "evidence" | "census" | "games" | "ai" | "settings" | "privacy";
  exact?: boolean;
  section?: "routine" | "management" | "help";
  /** Grupo no menu lateral; "topo" fica na barra de cima (Assistente), não no menu. */
  group: NavGroup;
  /** Nome no menu lateral, numa linha só (o nome completo vai na dica). */
  railLabel?: string;
};

export type NavGroup = "dia" | "materiais" | "acompanhamento" | "gestao" | "rodape" | "topo";
export const NAV_GROUP_TITLES: Record<Exclude<NavGroup, "rodape" | "topo">, string> = {
  dia: "Dia a dia",
  materiais: "Materiais",
  acompanhamento: "Acompanhamento",
  gestao: "Gestão da rede",
};
export const RAIL_GROUPS = ["dia", "materiais", "acompanhamento", "gestao"] as const;

export const isActivePath = (pathname: string, href: string, exact = false): boolean =>
  pathname === href || (!exact && pathname.startsWith(`${href}/`));

export function getNavigation(role: string, studentIds: string[] = []): NavigationItem[] {
  const help: NavigationItem = { href: "/ajuda", label: "Ajuda e primeiros passos", shortLabel: "Ajuda", railLabel: "Ajuda", icon: "help", section: "help", group: "rodape" };
  const calendar: NavigationItem = { href: "/calendario", label: "Calendário inclusivo", shortLabel: "Calendário", icon: "calendar", section: "routine", group: "dia" };
  const journey: NavigationItem = { href: "/jornada", label: "Minha jornada", shortLabel: "Jornada", icon: "journey", section: "routine", group: "rodape" };
  const assistant: NavigationItem = { href: "/assistente", label: "Assistente", shortLabel: "Assistente", icon: "assistant", section: "routine", group: "topo" };
  if (can(role, "familyPortal")) {
    const one = studentIds.length === 1;
    return [
      { href: familyPortalPath(studentIds), label: one ? "Acompanhar meu filho" : "Acompanhar meus filhos", shortLabel: one ? "Meu filho" : "Meus filhos", icon: "family", section: "routine", group: "dia" },
      journey,
      assistant,
      calendar,
      help,
    ];
  }
  if (can(role, "intersectorReports")) {
    return [
      { href: "/terapeuta", label: "Orientações para a escola", shortLabel: "Orientações", railLabel: "Orientações", icon: "care", section: "routine", group: "dia" },
      journey,
      assistant,
      calendar,
      help,
    ];
  }
  if (!can(role, "pedagogical")) return [];
  const links: NavigationItem[] = [
    { href: "/", label: "Início", shortLabel: "Início", icon: "home", exact: true, section: "routine", group: "dia" },
    { href: "/estudantes", label: "Estudantes", shortLabel: "Estudantes", icon: "students", section: "routine", group: "dia" },
    journey,
    ...(can(role, "planDua") ? [{ href: "/planejamento", label: "Planejamento com DUA", shortLabel: "Planejamento", railLabel: "Planejamento DUA", icon: "planning", section: "routine", group: "dia" } satisfies NavigationItem] : []),
    assistant,
    { href: "/recursos", label: "Banco de recursos", shortLabel: "Recursos", icon: "resources", section: "routine", group: "materiais" },
    ...(can(role, "editRecord") ? [{ href: "/jogos", label: "Jogos educativos", shortLabel: "Jogos", icon: "games", section: "routine", group: "materiais" } satisfies NavigationItem] : []),
    calendar,
  ];
  const section = can(role, "management") ? "management" : "routine";
  links.push({ href: "/painel", label: "Painel de indicadores", shortLabel: "Painel", icon: "network", section, group: "acompanhamento" });
  if (can(role, "dossier")) links.push({ href: "/dossie", label: "Dossiê de evidências", shortLabel: "Dossiê", icon: "evidence", section, group: "acompanhamento" });
  if (can(role, "importCensus") || can(role, "configureCensus")) links.push({ href: "/censo", label: "Censo Escolar", shortLabel: "Censo", icon: "census", section: "management", group: "gestao" });
  if (can(role, "management")) links.push({ href: "/cadastros", label: "Escolas e turmas", shortLabel: "Cadastros", icon: "schools", section: "management", group: "gestao" });
  if (isAccountManager(role)) links.push({ href: "/usuarios", label: "Pessoas e acessos", shortLabel: "Acessos", icon: "accounts", section: "management", group: "gestao" });
  if (can(role, "management")) links.push({ href: "/privacidade", label: "Central de privacidade", shortLabel: "Privacidade", railLabel: "Privacidade", icon: "privacy", section: "management", group: "gestao" });
  if (can(role, "configureAi")) links.push({ href: "/configuracao-ia", label: "Configurações", shortLabel: "Configurações", icon: "settings", section: "management", group: "gestao" });
  return [...links, help];
}

/** Os três atalhos da barra do celular (o resto fica em "Menu"): a equipe vai às aulas e ao planejamento; quem gere acompanha pelo Painel. */
export function mobileBar(links: NavigationItem[]): NavigationItem[] {
  if (links.length <= 4) return links;
  const routine = links.filter((link) => link.section === "routine");
  if (!links.some((link) => link.href === "/estudantes")) return routine.slice(0, 3);
  const managing = links.some((link) => link.href === "/painel" && link.section === "management");
  const wanted = (managing ? ["/", "/painel", "/estudantes"] : ["/", "/estudantes", "/planejamento"]).flatMap((href) => links.filter((link) => link.href === href));
  const rest = routine.filter((link) => link.group !== "rodape" && link.group !== "topo" && !wanted.includes(link));
  return [...wanted, ...rest].slice(0, 3);
}

/** Item ativo: o de endereço mais longo que contém a página atual. */
export function activeItem(links: NavigationItem[], pathname: string): NavigationItem | null {
  return links.filter((link) => isActivePath(pathname, link.href, link.exact)).sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}
