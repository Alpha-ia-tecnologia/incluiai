import { createHash, randomBytes } from "node:crypto";

// Convite de acesso: um endereço de uso único, impresso na carta, em que a pessoa cria a própria senha.

export const INVITE_DAYS = 14;

export const newInviteToken = (): string => randomBytes(32).toString("base64url");

/** Só o resumo fica no banco: quem lê o banco não abre a conta de ninguém. */
export const inviteTokenHash = (token: string): string => createHash("sha256").update(token).digest("hex");

type Invite = { expiresAt: Date; usedAt: Date | null; user: { mustChangePassword: boolean; deactivatedAt: Date | null } };
export type InviteProblem = "invalido" | "usado" | "vencido";

/** Depois que a pessoa tem a própria senha, por qualquer caminho, a carta não serve mais para trocá-la. */
export function inviteProblem(invite: Invite | null, now: Date = new Date()): InviteProblem | null {
  if (!invite || invite.user.deactivatedAt) return "invalido";
  if (invite.usedAt || !invite.user.mustChangePassword) return "usado";
  return invite.expiresAt <= now ? "vencido" : null;
}
