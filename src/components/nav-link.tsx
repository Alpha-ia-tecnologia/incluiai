"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isActivePath } from "@/lib/navigation";

// Item do menu lateral. Com o menu recolhido, fica só o ícone; o nome vai para a
// dica (e para o leitor de tela, pelo texto que continua na página).
export function NavLink({ href, label, fullLabel, children, exact = false }: {
  href: string;
  label: string;
  /** Nome completo, quando o do menu é encurtado ("Planejamento DUA"). */
  fullLabel?: string;
  children: ReactNode;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href, exact);
  const hint = fullLabel && fullLabel !== label ? fullLabel : label;
  return (
    <Link href={href} aria-current={active ? "page" : undefined} title={hint !== label ? hint : undefined} className="rail-link tip-host">
      {children}
      <span className="rail-label">{label}</span>
      <span className="tip rail-tip" data-side="right" aria-hidden>{hint}</span>
    </Link>
  );
}
