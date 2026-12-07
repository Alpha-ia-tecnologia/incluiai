import { parseHost } from "./tenancy-core.ts";

// Senha esquecida: um endereço de uso único, mandado ao e-mail da conta, em que a pessoa cria outra senha.

export const RESET_MINUTES = 60;
export const RESET_LIMIT = 3;
const HOUR_MS = 60 * 60 * 1000;

type Reset = { expiresAt: Date; usedAt: Date | null; user: { deactivatedAt: Date | null } };
export type ResetProblem = "invalido" | "usado" | "vencido";

export function resetProblem(reset: Reset | null, now: Date = new Date()): ResetProblem | null {
  if (!reset || reset.user.deactivatedAt) return "invalido";
  if (reset.usedAt) return "usado";
  return reset.expiresAt <= now ? "vencido" : null;
}

/** Os pedidos da mesma conta na última hora: ninguém enche a caixa de e-mail de outra pessoa. */
export const resetAllowed = (previous: readonly Date[], now: Date = new Date()): boolean =>
  previous.filter((at) => now.getTime() - at.getTime() < HOUR_MS).length < RESET_LIMIT;

/**
 * O endereço vai num e-mail. Se viesse do cabeçalho Host, quem faz o pedido escolheria para onde ele
 * aponta: só vale o APP_URL, o domínio da plataforma ou a própria máquina.
 */
export function resetLinkSafe({ appUrl, domain, host }: { appUrl: string | null; domain: string | null; host: string | null }): boolean {
  if (domain) return parseHost(host, domain).kind === "municipio";
  return Boolean(appUrl) || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? "");
}

export const resetEmail = ({ firstName, url }: { firstName: string; url: string }) => ({
  subject: "IncluiEdu: criar uma senha nova",
  text: [
    `Olá, ${firstName}.`,
    "Alguém pediu uma senha nova para a sua conta no IncluiEdu. Para criar a senha, abra este endereço:",
    url,
    "O endereço vale por 1 hora e serve uma vez só.",
    "Se não foi você, ignore esta mensagem: a senha continua a mesma.",
  ].join("\n\n") + "\n",
});

export const passwordChangedEmail = ({ firstName }: { firstName: string }) => ({
  subject: "IncluiEdu: a sua senha foi trocada",
  text: [
    `Olá, ${firstName}.`,
    "A senha da sua conta no IncluiEdu acabou de ser trocada, pelo endereço que mandamos a este e-mail.",
    "Se não foi você, avise a escola ou a Secretaria de Educação.",
  ].join("\n\n") + "\n",
});
