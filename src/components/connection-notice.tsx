"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { CONNECTED, CONNECTION_TEXT, connectionText, leavesPage } from "@/lib/connection-watch";
import { connectionWatch } from "@/components/connection-store";
import { buttonCls } from "@/components/form-styles";

/**
 * "Sem conexão": aparece quando o servidor não responde e some quando ele volta. Enquanto isso, tocar num
 * link ou enviar um formulário não sai da tela: o navegador a trocaria pela página de erro dele, e o que
 * foi escrito se perderia.
 */
export function ConnectionNotice() {
  const state = useSyncExternalStore(connectionWatch.subscribe, connectionWatch.getSnapshot, () => CONNECTED);

  useEffect(() => {
    const hold = (event: Event) => {
      if (!connectionWatch.attempt()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const clicked = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (link instanceof HTMLAnchorElement && leavesPage({ href: link.href, target: link.target, download: link.hasAttribute("download") }, window.location.href)) hold(event);
    };
    const back = () => {
      if (document.visibilityState === "visible" && connectionWatch.getSnapshot().phase === "caiu") connectionWatch.check();
    };
    if (!navigator.onLine) connectionWatch.check();
    window.addEventListener("offline", connectionWatch.check);
    window.addEventListener("online", connectionWatch.check);
    document.addEventListener("visibilitychange", back);
    // Na captura da janela, antes do React e do roteador do Next.
    window.addEventListener("click", clicked, true);
    window.addEventListener("submit", hold, true);
    return () => {
      window.removeEventListener("offline", connectionWatch.check);
      window.removeEventListener("online", connectionWatch.check);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("click", clicked, true);
      window.removeEventListener("submit", hold, true);
    };
  }, []);

  const down = state.phase === "caiu";
  const Icon = down ? WifiOff : Wifi;
  return (
    <div data-conexao={state.phase} className={state.phase === "ligada" ? "sr-only" : `connection-note print:hidden ${down ? "border-amber/30 bg-amber-soft" : "border-green/30 bg-green-soft"}`}>
      {/* A região existe antes do aviso, para o leitor de tela anunciar a mudança. */}
      <p role="status" aria-live="polite" className="flex min-w-0 flex-1 items-start gap-2 text-sm leading-snug text-ink">
        {state.phase === "ligada" ? null : <Icon size={17} aria-hidden className={`mt-px shrink-0 ${down ? "text-amber" : "text-green"}`} />}
        <span className="min-w-0">{connectionText(state)}</span>
      </p>
      {down ? <button type="button" onClick={() => connectionWatch.check()} className={`${buttonCls("quiet", "sm")} shrink-0`}>{CONNECTION_TEXT.tentar}</button> : null}
    </div>
  );
}
