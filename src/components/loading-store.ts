import { createLoadingWatch, navigationTarget } from "@/lib/loading-watch";

/**
 * A barra de carregamento da plataforma (lib/loading-watch.ts), uma só para a aba: a troca de rota começa
 * em src/instrumentation-client.ts, o envio no PendingButton, e a barra (NavigationProgress) mostra.
 */
export const loadingWatch = createLoadingWatch({
  schedule: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
});

/** Outra tela vai abrir (link, filtro, redirecionamento); a barra fica até o endereço mudar. */
export function beginNavigation(href: string) {
  const here = `${window.location.pathname}${window.location.search}`;
  const to = navigationTarget(href, window.location.href);
  if (to) loadingWatch.navigate(here, to);
}

/** Marca do botão que tem a própria espera (a cena da IA): ali a demora é do trabalho, não da conexão. */
export const OWN_WAIT_ATTRIBUTE = "data-espera-propria";

/**
 * Salvar acende a barra: a ação do servidor que sai logo depois de a pessoa enviar um formulário vale até a
 * resposta voltar. Um só lugar para todos os formulários (os com ActionForm e os com useActionState). O
 * rascunho automático e outras ações sem envio de formulário não acendem.
 */
export function watchSubmissions() {
  let armed = 0;
  document.addEventListener("submit", (event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form || form.method.toLowerCase() === "get" || form.querySelector(`[${OWN_WAIT_ATTRIBUTE}]`)) return;
    armed += 1;
    // O envio da ação sai na mesma volta do evento (ou numa tarefa logo depois, na fila do roteador).
    setTimeout(() => { armed -= 1; }, 0);
  }, true);
  const send = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (!armed || !headers.has("next-action")) return send(input, init);
    const end = loadingWatch.send();
    return send(input, init).finally(end);
  };
}
