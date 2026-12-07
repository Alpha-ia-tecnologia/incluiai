import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { History, MailOpen, RotateCcw, ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { getCurrentUser, twoFactorRequired } from "@/lib/auth";
import { linkableStudents, managedAccount, schoolsFor } from "@/lib/accounts";
import { accountEvents } from "@/lib/account-security";
import { resetAccountPassword, resetAccountTwoFactor, setAccountActive, updateAccount } from "@/actions/users";
import { assignableRoles, isAccountManager, roleLabel } from "@/lib/roles";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PageHeader, ButtonLink, Card, SectionTitle, Badge } from "@/components/ui";
import { AccountForm } from "@/components/accounts/account-form";
import { ResetPassword } from "@/components/accounts/reset-password";
import { ActionForm } from "@/components/action-form";
import { BUTTON_CLS } from "@/components/form-styles";
import { Assurances } from "@/components/explain";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Conta de acesso" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const account = await managedAccount(user, id);
  if (!account) notFound();
  const [schools, students, events] = await Promise.all([
    schoolsFor(user),
    linkableStudents(user),
    accountEvents(id, 50),
  ]);
  const active = !account.deactivatedAt;
  const otherSchoolLinks = account.links.filter((link) => user.schoolId && link.schoolId !== user.schoolId);

  return (
    <>
      <BackLink href="/usuarios">Pessoas e acessos</BackLink>
      <PageHeader title={account.name} lede={`${roleLabel(account.role)} · ${account.email}`} />
      <div className="mb-6 flex flex-wrap gap-2">
        {active ? <Badge tone="good">Ativa</Badge> : <Badge>Desativada em {formatDate(account.deactivatedAt!)}</Badge>}
        {account.mustChangePassword && active ? <Badge tone="mid">Primeiro acesso pendente</Badge> : null}
        {account.totpEnabledAt ? <Badge tone="info"><ShieldCheck size={14} aria-hidden /> Duas etapas ligadas</Badge> : null}
        <Badge>{account.lastLoginAt ? `Último acesso: ${formatDate(account.lastLoginAt)}` : "Ainda não entrou"}</Badge>
      </div>

      <div className="grid max-w-3xl gap-6">
        <Card>
          <SectionTitle>Dados da conta</SectionTitle>
          {otherSchoolLinks.length ? (
            <p className="mb-4 text-sm leading-relaxed text-ink-soft">Também vinculada a {otherSchoolLinks.length === 1 ? "1 estudante" : `${otherSchoolLinks.length} estudantes`} de outra escola. Esses vínculos ficam com a escola de cada um.</p>
          ) : null}
          <AccountForm
            mode="edit"
            action={updateAccount.bind(null, id)}
            roles={assignableRoles(user.role).map((value) => ({ value, label: roleLabel(value) }))}
            schools={schools}
            fixedSchool={Boolean(user.schoolId)}
            students={students.map((student) => ({ id: student.id, name: student.name, detail: `${student.gradeYear} · ${student.className}` }))}
            defaults={{ name: account.name, email: account.email, role: account.role, schoolId: account.schoolId, studentIds: account.links.map((link) => link.studentId) }}
          />
        </Card>

        <Card id="acesso" className="scroll-mt-24">
          <SectionTitle>Acesso</SectionTitle>
          <div className="grid gap-5">
            {active && account.mustChangePassword ? (
              <div>
                <h3 className="mb-1 text-sm font-medium text-ink">Primeiro acesso</h3>
                <p className="mb-3 text-sm text-ink-soft">A carta impressa leva um código de uso único para a pessoa criar a senha.</p>
                <ButtonLink href={`/usuarios/convites?conta=${id}`} variant="quiet" icon={MailOpen}>Gerar a carta de acesso</ButtonLink>
              </div>
            ) : null}
            {active ? (
              <div>
                <h3 className="mb-1 text-sm font-medium text-ink">Senha esquecida</h3>
                <p className="mb-3 text-sm text-ink-soft">Gera uma senha temporária e encerra as sessões abertas.</p>
                <ResetPassword action={resetAccountPassword.bind(null, id)} />
              </div>
            ) : null}
            {account.totpEnabledAt ? (
              <details className="rounded-2xl bg-surface-muted p-4">
                <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Desligar as duas etapas (celular perdido)</summary>
                <p className="my-3 text-sm leading-relaxed text-ink-soft">
                  Só se a pessoa perdeu o celular e os códigos de recuperação, depois de confirmar quem ela é.
                  {twoFactorRequired(account.role) ? " No próximo acesso, ela liga de novo (obrigatório para a equipe)." : " Ela pode ligar de novo em Segurança da conta."}
                </p>
                <ActionForm action={resetAccountTwoFactor.bind(null, id)}>
                  <button type="submit" className={BUTTON_CLS.dangerOutline}><ShieldOff size={16} aria-hidden /> Desligar as duas etapas</button>
                </ActionForm>
              </details>
            ) : null}
            {active ? (
              <details className="rounded-2xl bg-surface-muted p-4">
                <summary className="cursor-pointer py-3 text-sm font-medium text-ink">Desativar a conta</summary>
                <p className="my-3 text-sm text-ink-soft">A pessoa deixa de entrar na hora e as sessões abertas são encerradas.</p>
                <Assurances
                  label="O que fica"
                  className="mb-3"
                  items={[
                    { icon: History, text: "O histórico fica guardado" },
                    { icon: RotateCcw, text: "Pode ser reativada depois" },
                  ]}
                />
                <ActionForm action={setAccountActive.bind(null, id, false)}>
                  <button type="submit" className={BUTTON_CLS.danger}><UserX size={16} aria-hidden /> Desativar a conta</button>
                </ActionForm>
              </details>
            ) : (
              <ActionForm action={setAccountActive.bind(null, id, true)}>
                <button type="submit" className={BUTTON_CLS.secondary}><UserCheck size={16} aria-hidden /> Reativar a conta</button>
              </ActionForm>
            )}
          </div>
        </Card>

        <Card>
          <SectionTitle>Histórico da conta</SectionTitle>
          {events.length ? (
            <ol className="grid gap-3">
              {events.map((event) => (
                <li key={event.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                  <p className="text-sm text-ink"><strong className="font-medium">{event.actorName}</strong> ({roleLabel(event.actorRole)}) {event.action}</p>
                  {event.detail ? <p className="mt-0.5 text-sm text-ink-soft">{event.detail}</p> : null}
                  <p className="mt-0.5 text-sm text-ink-soft"><time dateTime={event.createdAt.toISOString()}>{formatDateTime(event.createdAt)}</time></p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-soft">Conta criada antes do histórico. As próximas mudanças aparecem aqui.</p>
          )}
        </Card>
      </div>
    </>
  );
}
