import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck, School as SchoolIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { fixedSchoolId } from "@/lib/policy";
import { importSchools } from "@/actions/admin";
import { BackLink } from "@/components/back-link";
import { Assurances } from "@/components/explain";
import { SheetImport } from "@/components/sheet-import";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Importar escolas" };

const COLUMNS = [["nome", "nome da escola"], ["regiao", "bairro, zona ou território"], ["inep", "código INEP com 8 números (opcional)"]];

export default async function ImportSchoolsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "management") || fixedSchoolId(user)) redirect("/cadastros");
  return (
    <>
      <BackLink href="/cadastros">Escolas e turmas</BackLink>
      <PageHeader title="Importar escolas" />
      <div className="grid max-w-3xl gap-6">
        <Assurances label="Garantias da importação" items={[{ icon: ShieldCheck, text: "Nada é gravado antes de conferir" }, { icon: SchoolIcon, text: "Já cadastradas ficam de fora" }]} />
        <Card>
          <SectionTitle>1. Prepare a planilha</SectionTitle>
          <p className="mb-3 text-sm text-ink-soft">Uma linha por escola. Na primeira, o nome das colunas, em qualquer ordem. As turmas vêm depois, pelo arquivo do Censo de cada escola.</p>
          <dl className="grid gap-1.5 text-sm">
            {COLUMNS.map(([name, hint]) => <div key={name}><dt className="inline"><code className="rounded-full bg-surface-muted px-2.5 py-1 font-mono text-xs text-ink">{name}</code></dt> <dd className="inline text-ink-soft">{hint}</dd></div>)}
          </dl>
        </Card>
        <Card>
          <SectionTitle>2. Envie e confira</SectionTitle>
          <SheetImport
            action={importSchools}
            words={{ one: "escola", many: "escolas", doneOne: "escola importada", doneMany: "escolas importadas", existing: "Já cadastradas na rede: mesmo nome ou código INEP" }}
            template="/cadastros/importar/modelo"
            hint="No Excel ou no LibreOffice: Arquivo › Salvar como › CSV. Até 300 escolas por vez."
            next={{ href: "/cadastros", label: "Ver as escolas" }}
          />
        </Card>
      </div>
    </>
  );
}
