/** Sem conexão, o servidor é consultado de novo a cada 10 s. */
export const RETRY_MS = 10_000;
/** "A conexão voltou" fica 6 s na tela. */
export const BACK_MS = 6_000;

/** `tried`: a pessoa tocou num link ou enviou um formulário com a conexão caída. */
export type ConnectionState = { phase: "ligada" | "caiu" | "voltou"; tried: boolean };
export const CONNECTED: ConnectionState = { phase: "ligada", tried: false };

export const CONNECTION_TEXT = {
  caiu: "Sem conexão. O que está nesta tela continua aqui.",
  segurou: "Ainda sem conexão: nada foi enviado, e a tela continua aqui.",
  voltou: "A conexão voltou.",
  podeTentar: "A conexão voltou. Pode tentar de novo.",
  tentar: "Tentar agora",
} as const;

export function connectionText({ phase, tried }: ConnectionState): string {
  if (phase === "caiu") return tried ? CONNECTION_TEXT.segurou : CONNECTION_TEXT.caiu;
  return phase === "voltou" ? (tried ? CONNECTION_TEXT.podeTentar : CONNECTION_TEXT.voltou) : "";
}

/**
 * A conexão vista do navegador, fora do React. Quem avisa que algo falhou (evento "offline", pedido que não
 * voltou) chama `check`, e só o servidor decide: o "online" do navegador não enxerga o Wi-Fi sem internet,
 * e o "offline" erra na rede da escola. `ping` diz se o servidor respondeu; `schedule` agenda e devolve como
 * cancelar.
 */
export function createConnectionWatch({ ping, schedule }: { ping: () => Promise<boolean>; schedule: (run: () => void, ms: number) => () => void }) {
  let snapshot = CONNECTED;
  let asking = false;
  let cancel = () => {};
  const listeners = new Set<() => void>();

  function set(next: ConnectionState) {
    if (next.phase === snapshot.phase && next.tried === snapshot.tried) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function answered(up: boolean) {
    if (up && snapshot.phase !== "caiu") return;
    cancel();
    if (up) {
      set({ ...snapshot, phase: "voltou" });
      cancel = schedule(() => set(CONNECTED), BACK_MS);
    } else {
      set({ phase: "caiu", tried: snapshot.phase === "caiu" && snapshot.tried });
      cancel = schedule(check, RETRY_MS);
    }
  }

  function check() {
    if (asking) return;
    asking = true;
    ping().catch(() => false).then((up) => {
      asking = false;
      answered(up);
    });
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    check,
    /** A pessoa quer abrir outra tela ou enviar: segura (true) enquanto a conexão está caída, e confere na hora. */
    attempt(): boolean {
      if (snapshot.phase !== "caiu") return false;
      set({ phase: "caiu", tried: true });
      check();
      return true;
    },
  };
}

/** O link tira a pessoa desta tela (sem internet, trocaria o que está nela pela página de erro do navegador). */
export function leavesPage({ href, target = "", download = false }: { href: string; target?: string; download?: boolean }, here: string): boolean {
  if (download || (target && target !== "_self")) return false;
  const url = new URL(href, here);
  if (!/^https?:$/.test(url.protocol)) return false;
  return !url.hash || url.href.split("#")[0] !== here.split("#")[0];
}
