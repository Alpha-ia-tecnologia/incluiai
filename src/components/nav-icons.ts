import type { LucideIcon } from "lucide-react";
import type { NavigationItem } from "@/lib/navigation";
import { AREA_ICONS as A } from "./icons";

export const NAV_ICONS: Record<NavigationItem["icon"], LucideIcon> = {
  home: A.inicio, students: A.estudantes, planning: A.planejamento, journey: A.jornada, assistant: A.assistente, resources: A.recursos,
  calendar: A.calendario, network: A.painel, schools: A.escolas, accounts: A.pessoas, family: A.familia, care: A.orientacoes,
  help: A.ajuda, evidence: A.dossie, census: A.censo, games: A.jogos, ai: A.ia, settings: A.configuracoes, privacy: A.privacidade,
};
