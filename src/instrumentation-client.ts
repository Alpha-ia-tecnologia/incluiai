import { watchConnection } from "@/components/connection-store";
import { beginNavigation, watchSubmissions } from "@/components/loading-store";

// A cada troca de rota do App Router (link, router.push/replace dos filtros, redirecionamento depois de
// salvar), a barra de carregamento acende. Voltar e avançar do navegador ficam de fora: o endereço já
// mudou quando ela começa, e a barra não saberia quando a tela chegou.
export function onRouterTransitionStart(url: string, navigationType: "push" | "replace" | "traverse") {
  if (navigationType !== "traverse") beginNavigation(url);
}

watchConnection();
watchSubmissions();
