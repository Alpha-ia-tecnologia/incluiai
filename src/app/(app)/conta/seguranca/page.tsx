import type { Metadata } from "next";
import { KeyRound, LogIn, LogOut, ShieldAlert, ShieldCheck, ShieldOff, Smartphone, UserLock } from "lucide-react";
import { db } from "@/lib/prisma";
import { currentSessionId, getCurrentUser, twoFactorRequired } from "@/lib/auth";
import { recoveryCodesLeft } from "@/lib/two-factor";
import { accountEvents } from "@/lib/account-security";
import { formatDate } from "@/lib/dates";
import { cancelTwoFactorSetup, disableTwoFactor, endOtherSessions, regenerateRecoveryCodes, startTwoFactorSetup } from "@/actions/two-factor";
import { changeOwnPassword } from "@/actions/account";
import { PasswordForm } from "@/components/password-form";
import { ActionForm } from "@/components/action-form";
import { roleLabel } from "@/lib/roles";
import { Card, SectionTitle, Badge } from "@/components/ui";
import { SettingsFrame } from "@/components/settings-frame";
import { CodeForm } from "@/components/two-factor-forms";
import { TwoFactorSetup } from "@/components/two-factor-setup";
import { BUTTON_CLS } from "@/components/form-styles";
import { Assurances, Steps } from "@/components/explain";
import { readRecoveryCodeUsed, type SearchParams } from "@/lib/search-params";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Segurança da conta" };

export default async function AccountSecurityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const [session, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!session) return redirectToLogin();
  const now = new Date();
  const [user, sessions, current, events] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: session.id }, select: { email: true, totpEnabledAt: true, totpPendingSecret: true, recoveryCodes: true, passwordChangedAt: true } }),
    prisma.session.count({ where: { userId: session.id, mfaPending: false, expiresAt: { gt: now } } }),
    currentSessionId(),
    accountEvents(session.id, 10),
  ]);
  const required = twoFactorRequired(session.role);
  const codesLeft = recoveryCodesLeft(user.recoveryCodes);
  const usedRecovery = readRecoveryCodeUsed(query);

  return (
    <SettingsFrame role={session.role} current="seguranca">

      {usedRecovery && user.totpEnabledAt ? (
        <p role="status" className="mb-6 flex max-w-3xl items-start gap-2 rounded-xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
          <ShieldAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
          Você entrou com um código de recuperação. {codesLeft === 1 ? "Resta 1 código" : `Restam ${codesLeft} códigos`}. Se estiverem acabando, gere novos abaixo.
        </p>
      ) : null}

      <div className="grid max-w-3xl gap-6">
        <Card>
          <SectionTitle>Senha</SectionTitle>
          <p className="mb-4 text-sm leading-relaxed text-ink-soft">
            {user.passwordChangedAt ? `Trocada em ${formatDate(user.passwordChangedAt)}.` : "Ainda é a senha do cadastro."} Trocar encerra as outras sessões.
          </p>
          <details className="rounded-2xl bg-surface-muted p-4">
            <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Trocar a senha</summary>
            <div className="mt-4">
              <PasswordForm action={changeOwnPassword} askCurrent button="Trocar a senha" pendingLabel="Trocando…" savedMessage="Senha trocada. As outras sessões foram encerradas." />
            </div>
          </details>
        </Card>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [&>h2]:mb-0">
            <SectionTitle>Verificação em duas etapas</SectionTitle>
            {user.totpEnabledAt ? <Badge tone="good"><ShieldCheck size={14} aria-hidden /> Ligada</Badge> : <Badge tone="mid"><ShieldOff size={14} aria-hidden /> Desligada</Badge>}
          </div>

          {user.totpEnabledAt ? (
            <div className="grid gap-5">
              <p className="text-sm text-ink-soft">
                Ligada desde {formatDate(user.totpEnabledAt)} · {codesLeft === 1 ? "Resta 1 código de recuperação" : `Restam ${codesLeft} códigos de recuperação`}
              </p>
              <details className="rounded-2xl bg-surface-muted p-4" open={usedRecovery && codesLeft <= 3}>
                <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Gerar novos códigos de recuperação</summary>
                <p className="my-3 text-sm leading-relaxed text-ink-soft">Os códigos antigos deixam de valer.</p>
                <CodeForm action={regenerateRecoveryCodes} label="Código do aplicativo (6 números)" button="Gerar novos códigos" pendingLabel="Gerando…" variant="secondary" />
              </details>
              {required ? (
                <p className="text-sm text-ink-soft">Obrigatória para a equipe na sua rede.</p>
              ) : (
                <details className="rounded-2xl bg-surface-muted p-4">
                  <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Desligar a verificação em duas etapas</summary>
                  <p className="my-3 text-sm leading-relaxed text-ink-soft">A entrada volta a pedir só a senha.</p>
                  <CodeForm action={disableTwoFactor} label="Código do aplicativo ou de recuperação" kind="recovery" button="Desligar" pendingLabel="Desligando…" variant="danger" />
                </details>
              )}
            </div>
          ) : user.totpPendingSecret ? (
            <div className="grid gap-5">
              <TwoFactorSetup secret={user.totpPendingSecret} account={user.email} finish="refresh" />
              <ActionForm action={cancelTwoFactorSetup}>
                <button type="submit" className={BUTTON_CLS.quiet}>Cancelar</button>
              </ActionForm>
            </div>
          ) : (
            <div className="grid gap-4">
              <Steps
                label="Como fica a entrada"
                items={[
                  { icon: KeyRound, label: "Sua senha" },
                  { icon: Smartphone, label: "Código do celular" },
                  { icon: LogIn, label: "Você entra" },
                ]}
              />
              <Assurances
                label="Por que ligar"
                items={[
                  { icon: ShieldCheck, text: "Protege os dados dos estudantes" },
                  { icon: UserLock, text: "Senha sozinha não abre a conta" },
                ]}
              />
              {required ? <p className="text-sm text-ink-soft">Obrigatória para a equipe na sua rede.</p> : null}
              <ActionForm action={startTwoFactorSetup}>
                <button type="submit" className={BUTTON_CLS.primary}><ShieldCheck size={16} aria-hidden /> Ligar a verificação em duas etapas</button>
              </ActionForm>
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>Onde sua conta está aberta</SectionTitle>
          <p className="mb-4 text-sm leading-relaxed text-ink-soft">
            {sessions <= 1
              ? "Só neste navegador."
              : `Aqui e em mais ${sessions - 1 === 1 ? "1 lugar" : `${sessions - 1} lugares`}. Esqueceu aberta em outro computador? Encerre as outras.`}
          </p>
          {sessions > 1 && current ? (
            <ActionForm action={endOtherSessions}>
              <button type="submit" className={BUTTON_CLS.quiet}><LogOut size={16} aria-hidden /> Encerrar as outras sessões</button>
            </ActionForm>
          ) : null}
        </Card>

        {events.length ? (
          <Card>
            <SectionTitle>Mudanças na sua conta</SectionTitle>
            <p className="mb-4 text-sm text-ink-soft">Não reconhece alguma mudança? Fale com a coordenação.</p>
            <ol className="grid gap-3">
              {events.map((event) => (
                <li key={event.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                  <p className="text-sm text-ink">{event.actorId === session.id ? "Você" : <><strong className="font-medium">{event.actorName}</strong> ({roleLabel(event.actorRole)})</>} {event.action}</p>
                  {event.detail ? <p className="mt-0.5 text-sm text-ink-soft">{event.detail}</p> : null}
                  <p className="mt-0.5 text-sm text-ink-soft">{formatDate(event.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>
        ) : null}
      </div>
    </SettingsFrame>
  );
}
