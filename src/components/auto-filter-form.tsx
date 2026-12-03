"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, type ReactNode } from "react";

/**
 * Filtros que valem sozinhos: escolher numa lista aplica na hora; digitar aplica
 * depois de uma pausa curta. A página troca sem recarregar e o foco fica onde
 * estava. Sem JavaScript, Enter envia o formulário como antes.
 */
export function AutoFilterForm({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const apply = (form: HTMLFormElement) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return (
    <form
      method="get"
      action={pathname}
      role="search"
      aria-label={label}
      className={className}
      onChange={(event) => { if (event.target instanceof HTMLSelectElement) apply(event.currentTarget); }}
      onInput={(event) => {
        if (!(event.target instanceof HTMLInputElement) || event.target.type !== "search") return;
        const form = event.currentTarget;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => apply(form), 350);
      }}
      onSubmit={(event) => { event.preventDefault(); apply(event.currentTarget); }}
    >
      {children}
    </form>
  );
}
