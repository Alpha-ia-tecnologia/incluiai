/**
 * Voltar ao mesmo lugar depois de entrar de novo: o login leva o endereço em `?voltar=`,
 * e só aceita um caminho da própria plataforma (nada de outro site nem do próprio login).
 */

/** Cabeçalho que o proxy põe no pedido com o caminho da página (o layout não conhece o endereço). */
export const PATH_HEADER = "x-incluiedu-caminho";
export const RETURN_PARAM = "voltar";
/** Entre a senha e a verificação em duas etapas, o destino espera num cookie curto. */
export const RETURN_COOKIE = "incluiedu_voltar";
export const RETURN_COOKIE_MAX_AGE_S = 15 * 60;

const MAX_LENGTH = 1000;
const NOT_A_PAGE = /^\/(?:login|api|_next)(?:[/?#]|$)/;

export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null;
  if (value === "/" || NOT_A_PAGE.test(value)) return null;
  return value;
}

export function loginHref(path: string | null | undefined): string {
  const safe = safeReturnPath(path);
  return safe ? `/login?${new URLSearchParams({ [RETURN_PARAM]: safe })}` : "/login";
}

/** O destino depois de entrar: o lugar de antes, se for da mesma área (plataforma ou município). */
export function afterLoginPath(value: unknown, { platform }: { platform: boolean }): string {
  const safe = safeReturnPath(value);
  const home = platform ? "/plataforma" : "/";
  if (!safe) return home;
  const inPlatform = safe === "/plataforma" || safe.startsWith("/plataforma/") || safe.startsWith("/plataforma?");
  return inPlatform === platform ? safe : home;
}
