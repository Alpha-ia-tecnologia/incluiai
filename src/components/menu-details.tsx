"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Menu em <details> (o "Mais ações" e o menu da pessoa): fecha com Esc (o foco volta ao
 * botão), com clique ou foco fora dele e ao escolher um item. Os botões de alternar
 * (aria-pressed, como o tamanho do texto) deixam o menu aberto para comparar.
 * O <summary> e o painel vêm como filhos, de componentes do servidor.
 */
export function MenuDetails({ className, children }: { className?: string; children: ReactNode }) {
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
  return (
    <details
      ref={ref}
      className={className}
      onKeyDown={(event) => {
        if (event.key === "Escape" && ref.current?.open) {
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (ref.current && target.closest("a, button[type=button]:not([aria-pressed])") && !target.closest("summary")) ref.current.open = false;
      }}
    >
      {children}
    </details>
  );
}
