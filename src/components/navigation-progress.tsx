"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { LoaderCircle } from "lucide-react";
import { LOADING_TEXT, type LoadingState } from "@/lib/loading-watch";
import { loadingWatch } from "@/components/loading-store";

const QUIET: LoadingState = { phase: "quieto" };

// Fica de fora do Suspense: um loading.tsx acima de páginas com formulário de ação (que revalida o layout)
// às vezes deixava a atualização presa em "Preparando…", então os esqueletos ficam só nas telas de leitura.
/** Barra azul no topo enquanto a tela não chega ou o envio não volta; aos 3 s, diz que a conexão está lenta. */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = search ? `${pathname}?${search}` : pathname;
  const state = useSyncExternalStore(loadingWatch.subscribe, loadingWatch.getSnapshot, () => QUIET);

  useEffect(() => {
    loadingWatch.located(here);
  }, [here]);

  const late = state.phase === "lento" || state.phase === "parado";
  return (
    <>
      <div aria-hidden="true" className="nav-progress print:hidden" data-active={state.phase !== "quieto" ? "true" : undefined} />
      <div data-carregando role="status" aria-live="polite" className="loading-note print:hidden" data-visivel={late ? "true" : undefined}>
        {state.phase === "lento" ? (
          <><LoaderCircle size={16} aria-hidden className="shrink-0 motion-safe:animate-spin" /> {LOADING_TEXT[state.kind]}</>
        ) : state.phase === "parado" && state.retry ? (
          // Endereço por inteiro (sem o roteador do Next), para abrir mesmo que a troca de rota tenha travado.
          <>{LOADING_TEXT.parado} <a href={state.retry} className="-my-1.5 inline-flex min-h-11 items-center font-medium text-brand-strong underline underline-offset-2">{LOADING_TEXT.retry}</a></>
        ) : null}
      </div>
    </>
  );
}
