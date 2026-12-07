import { createConnectionWatch } from "@/lib/connection-watch";

const PING_TIMEOUT_MS = 8000;
// O fetch de antes de watchConnection: perguntar se há conexão não conta como pedido que falhou.
const nativeFetch = typeof window === "undefined" ? fetch : window.fetch.bind(window);

/** A conexão (lib/connection-watch.ts), uma só para a aba. Qualquer resposta do servidor, até um erro, é conexão. */
export const connectionWatch = createConnectionWatch({
  ping: async () => {
    await nativeFetch(`/icone.svg?conexao=${Date.now()}`, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout?.(PING_TIMEOUT_MS) });
    return true;
  },
  schedule: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});

/** Um pedido da plataforma que não teve resposta (salvar, abrir tela, rascunho) faz conferir a conexão. */
export function watchConnection() {
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    try {
      return await send(input, init);
    } catch (error) {
      const url = new URL(input instanceof Request ? input.url : input, window.location.href);
      const cancelled = error instanceof DOMException && error.name === "AbortError";
      if (!cancelled && url.origin === window.location.origin) connectionWatch.check();
      throw error;
    }
  };
}
