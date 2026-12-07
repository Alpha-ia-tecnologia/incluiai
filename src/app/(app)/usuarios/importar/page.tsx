import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MailOpen, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { assignableRoles, isAccountManager, isLinkedRole, roleLabel } from "@/lib/roles";
import { importAccounts } from "@/actions/users";
import { BackLink } from "@/components/back-link";
import { Assurances } from "@/components/explain";
import { SheetImport } from "@/components/sheet-import";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Importar contas" };

export default async function ImportAccountsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const roles = assignableRoles(user.role);
  const families = roles.some(isLinkedRole);
  const columns = [
    ["nome", "nome completo da pessoa"],
    ["email", "o e-mail de acesso, um por pessoa"],
    ["perfil", roles.map((role) => roleLabel(role)).join(", ")],
    ...(user.schoolId ? [] : [["escola", "nome como está em Escolas e turmas, ou código INEP"]]),
    ...(families ? [["estudantes", "só para família e terapeuta; com mais de um, separe com barra (/)"]] : []),
  ];
  return (
    <>
      <BackLink href="/usuarios">Pessoas e acessos</BackLink>
      <PageHeader title="Importar contas" />
      <div className="grid max-w-3xl gap-6">
        <Assurances label="Garantias da importação" items={[{ icon: ShieldCheck, text: "Nada é gravado antes de conferir" }, { icon: MailOpen, text: "Cada pessoa cria a senha pela carta" }]} />
        <Card>
          <SectionTitle>1. Prepare a planilha</SectionTitle>
          <p className="mb-3 text-sm text-ink-soft">Uma linha por pessoa. Na primeira, o nome das colunas, em qualquer ordem.</p>
          <dl className="grid gap-2 text-sm">
            {columns.map(([name, hint]) => <div key={name}><dt className="inline"><code className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-xs text-ink">{name}</code></dt> <dd className="inline text-ink-soft">{hint}</dd></div>)}
          </dl>
        </Card>
        <Card>
          <SectionTitle>2. Envie e confira</SectionTitle>
          <SheetImport
            action={importAccounts}
            words={{ one: "conta", many: "contas", doneOne: "conta criada", doneMany: "contas criadas", existing: "Já têm conta com este e-mail" }}
            template="/usuarios/importar/modelo"
            hint="No Excel ou no LibreOffice: Arquivo › Salvar como › CSV. Até 300 contas por vez."
            next={{ href: "/usuarios/convites", label: "Gerar as cartas de acesso" }}
          />
        </Card>
      </div>
    </>
  );
}
