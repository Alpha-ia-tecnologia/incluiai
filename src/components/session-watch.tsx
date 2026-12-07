"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Clock, LogIn } from "lucide-react";
import { BUTTON_CLS } from "@/components/form-styles";
import { formatTime } from "@/lib/dates";
import { loginHref } from "@/lib/login-return";
import { SESSION_CONTACT_EVENT, SESSION_TEXT, createSessionWatch, type SessionClock, type SessionReply } from "@/lib/session-watch";

const TICK_MS = 15 * 1000;

/** Salvamento ou envio de formulário que o servidor respondeu: conta como uso. */
export function noteSessionContact() {
  window.dispatchEvent(new Event(SESSION_CONTACT_EVENT));
}

async function askServer(method: "GET" | "POST"): Promise<SessionReply | null> {
  try {
    const response = await fetch("/api/sessao", { method, cache: "no-store" });
    return response.ok ? ((await response.json()) as SessionReply) : null;
  } catch {
    return null;
  }
}

const noSubscription = () => () => {};
const herePath = () => loginHref(`${window.location.pathname}${window.location.search}`);

/** "Entrar de novo em outra aba": o que está nesta tela fica aqui, para salvar depois de entrar. */
export function SessionEndedLink({ className = BUTTON_CLS.primary }: { className?: string }) {
  const href = useSyncExternalStore(noSubscription, herePath, () => "/login");
  return (
    <a href={href} target="_blank" rel="noopener" className={className}>
      <LogIn size={16} aria-hidden /> {SESSION_TEXT.entrar}
    </a>
  );
}

/**
 * Aviso antes do fim da sessão (lib/session-watch.ts): digitar renova; 5 minutos antes de terminar
 * por falta de uso, "Continuar conectado"; antes do limite de 8 horas, a hora dele; terminada,
 * entrar de novo em outra aba sem perder o que está na tela.
 */
export function SessionWatch({ initial }: { initial: SessionClock & { now: number } }) {
  const pathname = usePathname();
  const [watch] = useState(() => createSessionWatch({ ask: askServer, now: () => Date.now() }));
  const notice = useSyncExternalStore(watch.subscribe, watch.getSnapshot, () => null);
  const firstPath = useRef(true);

  useEffect(() => {
    watch.start(initial);
    const timer = window.setInterval(() => void watch.tick(), TICK_MS);
    return () => window.clearInterval(timer);
  }, [watch, initial]);

  useEffect(() => {
    const contact = () => watch.contact();
    const typing = () => void watch.typing();
    const back = () => {
      if (document.visibilityState === "visible") void watch.back();
    };
    window.addEventListener(SESSION_CONTACT_EVENT, contact);
    document.addEventListener("input", typing, true);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      window.removeEventListener(SESSION_CONTACT_EVENT, contact);
      document.removeEventListener("input", typing, true);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [watch]);

  // Abrir outra página renova no servidor.
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    watch.contact();
  }, [watch, pathname]);

  if (!notice) return null;
  const over = notice.kind === "encerrada";
  return (
    <div role="alert" data-sessao={notice.kind} className={`fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-xl flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border px-4 py-3 shadow-e2 print:hidden ${over ? "border-coral/30 bg-coral-soft" : "border-amber/30 bg-amber-soft"}`}>
      <p className="flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm leading-relaxed text-ink">
        {over ? <LogIn size={17} aria-hidden className="mt-0.5 shrink-0 text-coral" /> : <Clock size={17} aria-hidden className="mt-0.5 shrink-0 text-amber" />}
        <span>
          {notice.kind === "ociosa" ? SESSION_TEXT.ociosa(notice.minutes) : notice.kind === "limite" ? SESSION_TEXT.limite(formatTime(new Date(notice.at))) : notice.kind === "lembrada" ? SESSION_TEXT.lembrada(formatTime(new Date(notice.at))) : `${SESSION_TEXT.encerrada} ${SESSION_TEXT.depois}`}
        </span>
      </p>
      {notice.kind === "ociosa" ? (
        <button type="button" onClick={() => void watch.keepAlive()} className={BUTTON_CLS.primary}>{SESSION_TEXT.continuar}</button>
      ) : notice.kind === "limite" || notice.kind === "lembrada" ? (
        <button type="button" onClick={() => watch.dismiss()} className={BUTTON_CLS.secondary}>{SESSION_TEXT.entendi}</button>
      ) : (
        <SessionEndedLink />
      )}
    </div>
  );
}
