"use client";

import { ACTION_ICONS } from "./icons";
import { RAIL_COOKIE } from "./rail-cookie";

// Recolhe o menu lateral (só ícones, 72 px) ou abre de novo. A escolha fica num
// cookie, para a próxima página já vir do mesmo jeito, sem piscar.
// São dois botões: "Recolher menu", ao lado do logo, e "Abrir menu", no rodapé
// do menu recolhido; o CSS mostra um ou outro, e o foco passa para o que ficou.
export function RailToggle({ to }: { to: "recolher" | "abrir" }) {
  const collapse = to === "recolher";
  const Icon = collapse ? ACTION_ICONS.recolherMenu : ACTION_ICONS.abrirMenu;
  const label = collapse ? "Recolher menu" : "Abrir menu";
  return (
    <button
      type="button"
      data-rail-toggle={to}
      onClick={() => {
        document.querySelector(".app-frame")?.toggleAttribute("data-rail-collapsed", collapse);
        document.cookie = `${RAIL_COOKIE}=${collapse ? "recolhido" : "aberto"}; path=/; max-age=31536000; samesite=lax`;
        document.querySelector<HTMLElement>(`[data-rail-toggle="${collapse ? "abrir" : "recolher"}"]`)?.focus();
      }}
      aria-label={label}
      title={collapse ? label : undefined}
      className={collapse ? "rail-collapse" : "rail-link rail-expand tip-host"}
    >
      <Icon size={collapse ? 18 : 20} className="shrink-0" aria-hidden />
      {collapse ? null : <span className="tip rail-tip" data-side="right" aria-hidden>{label}</span>}
    </button>
  );
}
