"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CloudOff, CloudUpload } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { createAutosave } from "@/lib/autosave";
import { formatTime } from "@/lib/dates";
import { DRAFT_TEXT, draftFields, type DraftFields } from "@/lib/form-draft";
import { noteSessionContact } from "@/components/session-watch";

type SaveDraft = (fields: DraftFields) => Promise<ActionResult<{ savedAt: string }>>;

const DELAY_MS = 1200;

/**
 * Rascunho automático do formulário em que está (lib/autosave.ts): 1,2 s depois de a pessoa parar de
 * digitar, guarda no servidor o que o formulário enviaria, se mudou. Sem internet, guarda quando ela
 * voltar; ao sair com algo por guardar, o navegador pergunta. Ao enviar, para: quem salva de verdade
 * apaga o rascunho.
 */
export function DraftAutosave({ save, savedAt }: { save: SaveDraft; savedAt: string | null }) {
  const anchor = useRef<HTMLParagraphElement>(null);
  const latestSave = useRef(save);
  const [autosave] = useState(() => createAutosave({
    schedule: (run) => {
      const timer = setTimeout(() => void run(), DELAY_MS);
      return () => clearTimeout(timer);
    },
    initial: savedAt ? { kind: "guardado", at: savedAt } : { kind: "quieto" },
  }));
  const status = useSyncExternalStore(autosave.subscribe, autosave.getSnapshot, autosave.getSnapshot);

  useEffect(() => {
    latestSave.current = save;
  }, [save]);

  useEffect(() => {
    const element = anchor.current?.closest("form");
    if (!element) return;
    autosave.start({
      read: () => draftFields(new FormData(element).entries()),
      save: async (fields) => {
        const result = await latestSave.current(fields);
        if (result.ok) noteSessionContact();
        return result;
      },
    });
    const changed = () => autosave.changed();
    const submitted = () => autosave.submitted();
    const online = () => void autosave.online();
    // Salvou sem sair da página: o ActionForm recomeça o formulário do que está salvo. O evento vem antes
    // de os campos voltarem, por isso a leitura espera a vez seguinte.
    let afterReset: ReturnType<typeof setTimeout> | undefined;
    const reset = () => {
      clearTimeout(afterReset);
      afterReset = setTimeout(() => autosave.reset(), 0);
    };
    const leaving = (event: BeforeUnloadEvent) => {
      if (autosave.leaving()) event.preventDefault();
    };
    element.addEventListener("input", changed);
    element.addEventListener("change", changed);
    element.addEventListener("submit", submitted, true);
    element.addEventListener("reset", reset);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", leaving);
    return () => {
      autosave.stop();
      clearTimeout(afterReset);
      element.removeEventListener("reset", reset);
      element.removeEventListener("input", changed);
      element.removeEventListener("change", changed);
      element.removeEventListener("submit", submitted, true);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [autosave]);

  const problem = status.kind === "sem-conexao" ? DRAFT_TEXT.offline : status.kind === "erro" ? status.message : "";
  return (
    <>
      <p ref={anchor} data-rascunho={status.kind} aria-hidden={problem ? true : undefined} className={`flex min-w-0 items-center gap-1.5 text-sm ${problem ? "text-amber" : "text-ink-soft"}`}>
        {status.kind === "quieto" ? null : problem ? <CloudOff size={15} aria-hidden className="shrink-0" /> : <CloudUpload size={15} aria-hidden className="shrink-0" />}
        <span className="min-w-0">
          {status.kind === "guardando" ? DRAFT_TEXT.saving : status.kind === "guardado" ? DRAFT_TEXT.saved(formatTime(new Date(status.at))) : problem}
        </span>
      </p>
      {/* Só o que pede atenção é anunciado: "Guardando…" a cada pausa seria ruído no leitor de tela. */}
      <p role="status" className="sr-only">{problem}</p>
    </>
  );
}
