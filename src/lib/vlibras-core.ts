// Conferido no código do widget desta versão: o texto vai para o tradutor do governo
// num fetch POST com o corpo {"text": "..."}, e uma amostra das aberturas vai
// para o PostHog (estatística de uso, nos Estados Unidos) com o endereço da página.
// A página só pede, por fetch, ao vlibras.gov.br e ao tradutor; o avatar baixa os
// sinais (dicionario2) de dentro do quadro dele. O servidor do governo sempre entrega
// a versão mais nova: o teste de ponta a ponta avisa quando ela muda, para conferir de novo.
export const VLIBRAS_CHECKED_VERSION = "7.12.3";

// O widget vem do endereço oficial: o avatar roda numa página HTML (unity/index.html)
// que só o servidor do governo entrega como página (o jsDelivr a entrega como texto).
export const VLIBRAS_ROOT = "https://vlibras.gov.br/app";

const TRANSLATOR_HOSTS = new Set(["traducao2.vlibras.gov.br", "traducao2-dth.vlibras.gov.br"]);
const READS = new Set(["GET", "HEAD", "OPTIONS"]);
// Leitura também é fechada por padrão: texto na URL de um GET sai do mesmo jeito.
const WIDGET_HOSTS = new Set(["vlibras.gov.br", "dicionario2.vlibras.gov.br"]);
const widgetFile = (url: URL) => WIDGET_HOSTS.has(url.hostname) || (url.hostname === "cdn.jsdelivr.net" && url.pathname.startsWith("/gh/spbgovbr-vlibras/"));

export type RequestKind = "traducao" | "bloqueado" | "analytics" | "outro";

export function requestKind(url: string, method = "GET", origin = "https://plataforma.invalid"): RequestKind {
  let parsed: URL;
  try {
    parsed = new URL(url, origin);
  } catch {
    return "outro";
  }
  if (parsed.hostname === "posthog.com" || parsed.hostname.endsWith(".posthog.com")) return "analytics";
  const verb = method.toUpperCase();
  if (TRANSLATOR_HOSTS.has(parsed.hostname)) return parsed.pathname.replace(/\/$/, "") === "/translate" && verb === "POST" ? "traducao" : "bloqueado";
  if (parsed.origin === new URL(origin).origin) return "outro";
  return READS.has(verb) && parsed.protocol === "https:" && widgetFile(parsed) ? "outro" : "bloqueado";
}

export function translationText(body: unknown): string | null {
  if (typeof body !== "string") return null;
  try {
    const data = JSON.parse(body) as { text?: unknown };
    return typeof data?.text === "string" ? data.text : null;
  } catch {
    return null;
  }
}

export const translationBody = (text: string) => JSON.stringify({ text });

export const LIBRAS_MAX_CHARS = 5000;

export const tidyForLibras = (text: string) => text.replace(/\b(na|da|pela) a escola\b/gi, (_, prep: string) => `${prep} escola`);
