"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ACTION_ICONS } from "./icons";
import { MenuDetails } from "./menu-details";
import { buttonCls, iconButtonCls, type ButtonSize, type ButtonVariant } from "./form-styles";

/**
 * Menu "Mais ações" (⋯): junta as ações raras de uma tela ou de uma linha.
 * Os itens são links ou formulários com as classes menuItemCls/menuDangerCls.
 * Fecha com Esc, com clique fora e ao escolher um item (MenuDetails).
 */
export function MoreMenu({ label = "Mais ações", text, icon = "mais", variant = "quiet", size = "md", align = "end", className = "", children }: {
  label?: string;
  /** Texto visível ao lado do ícone (ex.: "Mais"); sem ele, o botão é só o ícone. */
  text?: string;
  /** Ícone do botão, pelo nome no dicionário (o menu é do cliente: não recebe o componente). */
  icon?: keyof typeof ACTION_ICONS;
  variant?: ButtonVariant;
  size?: ButtonSize;
  align?: "start" | "end";
  className?: string;
  children: ReactNode;
}) {
  const Icon = ACTION_ICONS[icon];
  return (
    <MenuDetails className={`more-menu relative print:hidden ${className}`}>
      {text ? (
        <summary className={`${buttonCls(variant, size)} list-none [&::-webkit-details-marker]:hidden`}>
          <Icon size={16} aria-hidden />{text}<ChevronDown size={14} aria-hidden /><span className="sr-only">: {label}</span>
        </summary>
      ) : (
        <summary aria-label={label} className={`${iconButtonCls(variant === "quiet" ? "ghost" : variant, size)} list-none [&::-webkit-details-marker]:hidden`}>
          <Icon size={size === "sm" ? 16 : 18} aria-hidden />
          <span className="tip" aria-hidden>{label}</span>
        </summary>
      )}
      <div className="menu-panel" data-align={align}>{children}</div>
    </MenuDetails>
  );
}
