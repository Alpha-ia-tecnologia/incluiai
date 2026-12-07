import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirectToLogin } from "@/lib/login-redirect";
import { networkName } from "@/lib/network";
import { consentBoard, paperConsentEnabled } from "@/lib/paper-consents";
import { TERM_ITEMS, paperRefusal } from "@/lib/paper-consent";
import { isToFill } from "@/lib/enrollment";
import { param, type SearchParams } from "@/lib/search-params";
import { plural } from "@/lib/format";
import { BackLink } from "@/components/back-link";
import { PrintButton } from "@/components/print-button";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Termo de autorização" };

type Term = { key: string; student: string; school: string; className: string; guardian: string };

export default async function PrintConsentTermsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const query = await searchParams;
  // A Secretaria vê o modelo em branco, sem nomes, antes de liberar.
  const model = param(query.modelo) === "1" && can(user.role, "management");
  if (!model && (!can(user.role, "management") || !can(user.role, "editRecord"))) redirect("/");
  const only = param(query.estudante);
  const enabled = await paperConsentEnabled();
  if (!model && !enabled) redirect("/autorizacoes");
  const network = await networkName();
  const terms: Term[] = model
    ? [{ key: "modelo", student: "", school: "", className: "", guardian: "" }]
    : (await consentBoard(user))
      .filter((student) => (only ? student.id === only && !paperRefusal({ enabled, consent: student.consent }) : !student.consent))
      .map((student) => ({ key: student.id, student: student.name, school: student.school.name, className: `${student.gradeYear}, ${student.className}`, guardian: isToFill(student.guardianName) ? "" : student.guardianName }));
  const blank = (text: string, width: string) => (text ? <span className="font-medium">{text}</span> : <span className={`inline-block border-b border-ink ${width}`}><span className="sr-only">em branco, para preencher</span>&nbsp;</span>);

  return (
    <div className="max-w-3xl">
      <div className="print:hidden">
        <BackLink href={model ? "/configuracoes/autorizacoes" : only ? `/estudantes/${only}/autorizacao` : "/autorizacoes"}>{model ? "Configurações" : "Autorizações das famílias"}</BackLink>
        <PageHeader title="Termo de autorização" lede={model ? "Modelo em branco, para conferência." : `${plural(terms.length, "termo", "termos")}, um por folha.`} actions={terms.length ? <PrintButton label="Imprimir ou salvar em PDF" /> : undefined} />
      </div>
      {terms.length ? terms.map((term, index) => (
        <article key={term.key} data-termo className={`rounded-2xl border border-line bg-paper-raised p-6 text-sm leading-relaxed text-ink print:rounded-none print:border-0 print:p-0 ${index ? "mt-6 print:mt-0" : ""} print:break-after-page print:last:break-after-auto`}>
          <header className="border-b border-line pb-3">
            <p className="text-ink-soft">{[network, term.school].filter(Boolean).join(" · ") || "Rede municipal de ensino"}</p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink">Termo de autorização da família</h2>
          </header>
          <p className="mt-4">Estudante: {blank(term.student, "w-80 max-w-full")}{term.className ? <> · {term.className}</> : null}</p>
          <p className="mt-2">Responsável: {blank(term.guardian, "w-80 max-w-full")}</p>
          <p className="mt-4">A escola usa a plataforma IncluiEdu para planejar e acompanhar a aprendizagem. Marque SIM ou NÃO em cada item. Nenhum deles é obrigatório: o atendimento do estudante na escola é o mesmo se a resposta for não.</p>
          <ol className="mt-4 grid gap-4">
            {TERM_ITEMS.map((item, position) => (
              <li key={item.field} className="break-inside-avoid">
                <p><span className="font-medium">{position + 1}. {item.title}.</span> {item.text}</p>
                <p className="mt-2 flex gap-8"><span><span aria-hidden className="mr-2 inline-block size-4 border border-ink align-middle" />SIM, autorizo</span><span><span aria-hidden className="mr-2 inline-block size-4 border border-ink align-middle" />NÃO autorizo</span></p>
              </li>
            ))}
          </ol>
          <p className="mt-4">Posso mudar de ideia a qualquer momento, sem explicar o motivo: pelo portal da família ou avisando a escola por escrito. Também posso pedir à escola para ver, corrigir ou receber uma cópia dos dados do estudante (Lei nº 13.709/2018, a LGPD). Recebi uma explicação deste termo e pude tirar dúvidas.</p>
          <div className="mt-8 grid break-inside-avoid gap-8 sm:grid-cols-2 print:grid-cols-2">
            <p className="border-t border-ink pt-1">Assinatura do responsável</p>
            <p className="border-t border-ink pt-1">CPF do responsável</p>
            <p className="border-t border-ink pt-1">Local e data</p>
            <p className="border-t border-ink pt-1">Quem recebeu o termo na escola</p>
          </div>
        </article>
      )) : <EmptyState title="Nenhum termo a imprimir" hint="Todas as famílias já decidiram." />}
    </div>
  );
}
