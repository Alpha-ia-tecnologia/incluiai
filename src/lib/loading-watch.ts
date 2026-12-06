/** Aos 3 s sem a tela chegar (ou o envio voltar), avisa que a conexão está lenta. */
export const SLOW_MS = 3000;
/** Aos 20 s, a tela que não chegou ganha "Tentar de novo". */
export const STALLED_MS = 20_000;

export type LoadingKind = "pagina" | "envio";
export type LoadingState =
  | { phase: "quieto" }
  | { phase: "carregando" | "lento" | "parado"; kind: LoadingKind; retry: string | null };

export const LOADING_TEXT = {
  pagina: "Carregando… a conexão está lenta.",
  envio: "Enviando… a conexão está lenta.",
  parado: "A página está demorando para abrir.",
  retry: "Tentar de novo",
} as const;

const FILE = /\.[a-z0-9]{2,5}$/i;
const BASE = "http://plataforma.local";

/** Caminho e busca num só formato: "%20" e "+" são o mesmo espaço. */
function pathOf(url: URL): string {
  const search = url.searchParams.toString();
  return search ? `${url.pathname}?${search}` : url.pathname;
}
const samePlace = (a: string, b: string) => pathOf(new URL(a, BASE)) === pathOf(new URL(b, BASE));

/**
 * A troca de rota abre outra tela da plataforma? Devolve o caminho dela; nada quando é a mesma tela, outro
 * site ou arquivo (o endereço daqui não mudaria e a barra ficaria presa).
 */
export function navigationTarget(href: string, here: string): string | null {
  const current = new URL(here);
  const url = new URL(href, current);
  if (url.origin !== current.origin) return null;
  if (pathOf(url) === pathOf(current)) return null;
  if (url.pathname.startsWith("/api/") || FILE.test(url.pathname)) return null;
  return pathOf(url);
}

/**
 * A barra de carregamento (components/navigation-progress.tsx), fora do React: abrir outra tela vale até
 * o endereço mudar e o esqueleto (loading.tsx) sair; um envio, até a resposta voltar. `schedule` agenda e
 * devolve como cancelar.
 */
export function createLoadingWatch({ schedule }: { schedule: (run: () => void, ms: number) => () => void }) {
  let navigation: { from: string; to: string } | null = null;
  /** Para onde a pessoa foi: o "Tentar de novo" abre este endereço. */
  let target: string | null = null;
  const waiting: Record<LoadingKind, number> = { pagina: 0, envio: 0 };
  let late: "" | "lento" | "parado" = "";
  let timers: Array<() => void> = [];
  let snapshot: LoadingState = { phase: "quieto" };
  const listeners = new Set<() => void>();

  const busy = () => Boolean(navigation || waiting.pagina || waiting.envio);

  function compute(): LoadingState {
    if (!busy()) return { phase: "quieto" };
    const kind: LoadingKind = navigation || waiting.pagina ? "pagina" : "envio";
    if (late === "parado" && kind === "pagina" && target) return { phase: "parado", kind, retry: target };
    return { phase: late ? "lento" : "carregando", kind, retry: null };
  }

  function emit() {
    const next = compute();
    if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function stopClock() {
    for (const cancel of timers) cancel();
    timers = [];
    late = "";
    target = null;
  }

  function startClock() {
    for (const cancel of timers) cancel();
    late = "";
    timers = [
      schedule(() => { late = "lento"; emit(); }, SLOW_MS),
      schedule(() => { late = "parado"; emit(); }, STALLED_MS),
    ];
  }

  // A barra apaga na hora; a contagem só para depois desta volta. O endereço muda antes de o esqueleto
  // (loading.tsx) se anunciar, e ele continua a contagem de onde estava.
  function settle() {
    emit();
    if (!busy()) queueMicrotask(() => { if (!busy()) stopClock(); });
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    /** Troca de rota (link, filtro, redirecionamento): até o endereço deixar de ser `from`. */
    navigate(from: string, to: string) {
      navigation = { from, to };
      target = to;
      startClock();
      emit();
    },
    /** O endereço da tela agora (a cada troca de rota). */
    located(here: string) {
      if (!navigation || samePlace(here, navigation.from)) return;
      navigation = null;
      settle();
    },
    /** Começou a esperar (um envio, ou um esqueleto na tela); devolve como dizer que terminou. */
    send(kind: LoadingKind = "envio"): () => void {
      if (!timers.length) startClock();
      waiting[kind] += 1;
      emit();
      let done = false;
      return () => {
        if (done) return;
        done = true;
        waiting[kind] -= 1;
        settle();
      };
    },
  };
}

export type LoadingWatch = ReturnType<typeof createLoadingWatch>;
