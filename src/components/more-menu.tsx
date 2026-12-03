"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ACTION_ICONS } from "./icons";
import { buttonCls, iconButtonCls, type ButtonSize, type ButtonVariant } from "./form-styles";

/**
 * Menu "Mais ações" (⋯): junta as ações raras de uma tela ou de uma linha.
 * Os itens são links ou formulários com as classes menuItemCls/menuDangerCls.
 * Fecha com Esc (o foco volta ao botão), com clique fora e ao escolher um item.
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
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const close = (event: Event) => {
      if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  const Icon = ACTION_ICONS[icon];
  return (
    <details
      ref={ref}
      className={`more-menu relative print:hidden ${className}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && ref.current?.open) {
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (ref.current && target.closest("a, button[type=button]") && !target.closest("summary")) ref.current.open = false;
      }}
    >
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
    </details>
  );
}
