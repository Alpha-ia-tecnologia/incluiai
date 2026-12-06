import type { ActionResult } from "./action-result.ts";
import type { DraftFields } from "./form-draft.ts";

export type AutosaveStatus =
  | { kind: "quieto" }
  | { kind: "guardando" }
  | { kind: "guardado"; at: string }
  | { kind: "sem-conexao" }
  | { kind: "erro"; message: string };

type Wiring = {
  /** O que o formulário enviaria agora. */
  read: () => DraftFields;
  save: (fields: DraftFields) => Promise<ActionResult<{ savedAt: string }>>;
};

/**
 * Rascunho automático de um formulário (components/draft-autosave.tsx). Só vai ao servidor o que
 * difere do último estado conhecido: o que a página trouxe, o último rascunho guardado ou o que
 * acabou de ser enviado de verdade. Assim, o "change" que o navegador dispara quando o foco sai do
 * campo depois de salvar não recria o rascunho que o salvamento apagou.
 */
export function createAutosave({ schedule, initial }: {
  /** Agenda a gravação para depois da pausa na digitação; devolve como cancelar. */
  schedule: (run: () => Promise<void>) => () => void;
  initial: AutosaveStatus;
}) {
  let wiring: Wiring = { read: () => ({}), save: async () => ({ ok: false, message: "" }) };
  const read = () => wiring.read();
  const save = (fields: DraftFields) => wiring.save(fields);
  let status = initial;
  let settled: AutosaveStatus = initial.kind === "guardado" ? initial : { kind: "quieto" };
  let known = "";
  let cancel: (() => void) | null = null;
  let running: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const snapshot = () => JSON.stringify(read());
  const set = (next: AutosaveStatus) => {
    status = next;
    for (const listener of listeners) listener();
  };
  const unschedule = () => {
    cancel?.();
    cancel = null;
  };

  async function run(): Promise<void> {
    cancel = null;
    if (running) await running;
    const fields = read();
    const current = JSON.stringify(fields);
    if (current === known) {
      // Voltou a ser o que já estava guardado: nada a fazer, e nenhum aviso de problema fica para trás.
      if (status.kind !== "guardado" && status.kind !== "quieto") set(settled);
      return;
    }
    set({ kind: "guardando" });
    running = (async () => {
      try {
        const result = await save(fields);
        if (result.ok) {
          known = current;
          settled = { kind: "guardado", at: result.value.savedAt };
          set(snapshot() === known ? settled : { kind: "guardando" });
        } else {
          set({ kind: "erro", message: result.message });
        }
      } catch {
        // A resposta não chegou: continua por guardar e tenta de novo quando a internet voltar.
        set({ kind: "sem-conexao" });
      }
    })();
    try {
      await running;
    } finally {
      running = null;
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => status,
    /** Liga ao formulário; ele, como a página o trouxe, é o ponto de partida. */
    start(connect: Wiring) {
      wiring = connect;
      known = snapshot();
    },
    stop: unschedule,
    changed() {
      unschedule();
      cancel = schedule(run);
    },
    /** Enviado de verdade: o salvamento apaga o rascunho; o que foi enviado passa a ser o conhecido. */
    submitted() {
      unschedule();
      known = snapshot();
    },
    /** O formulário recomeçou do que está salvo (salvou sem sair da página): nada por guardar. */
    reset() {
      unschedule();
      known = snapshot();
      settled = { kind: "quieto" };
      set(settled);
    },
    async online() {
      if (snapshot() === known) return;
      unschedule();
      await run();
    },
    /** Há algo escrito que ainda não foi guardado? (o navegador pergunta antes de sair) */
    leaving: () => snapshot() !== known,
  };
}

export type Autosave = ReturnType<typeof createAutosave>;
