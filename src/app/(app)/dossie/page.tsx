import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { EyeOff, KeyRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { studentScopeWhere } from "@/lib/policy";
import { can } from "@/lib/roles";
import { loadEvidence, type StudentEvidence } from "@/lib/dossier";
import { itemTotals } from "@/lib/evidence";
import { smallNumber } from "@/lib/assessment";
import { plural } from "@/lib/format";
import { ButtonLink, EmptyState, PageHeader, Segmented, StatusBadge } from "@/components/ui";
import { MoreMenu } from "@/components/more-menu";
import { menuItemCls } from "@/components/form-styles";
import { ACTION_ICONS, AREA_ICONS, STATUS_ICONS } from "@/components/icons";
import { Assurances, HowToRead } from "@/components/explain";
import { FederalGuidance } from "@/components/federal-guidance";
import { redirectToLogin } from "@/lib/login-redirect";

function Totals({ students, network }: { students: StudentEvidence[]; network: boolean }) {
  const totals = itemTotals(students).slice(0, 6);
  const count = (value: number) => (network ? smallNumber(value) : String(value));
  if (!totals.length) return null;
  return (
    <section aria-labelledby="mais-falta" className="mb-6 rounded-2xl border border-line bg-paper-raised px-5 py-4">
      <h2 id="mais-falta" className="mb-3 text-base font-medium tracking-tight text-ink">O que mais falta</h2>
      <ul className="grid gap-x-8 gap-y-2 text-sm text-ink md:grid-cols-2">
        {totals.map((total) => (
          <li key={total.id} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-line/60 pb-2 last:border-0 md:[&:nth-last-child(2):nth-child(odd)]:border-0">
            <span className="min-w-0">{total.label}</span>
            <span className="shrink-0 text-ink-soft tabular-nums">{[total.pendente && `${count(total.pendente)} ${total.pendente === 1 ? "pendente" : "pendentes"}`, total.conferir && `${count(total.conferir)} para conferir`].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Norms({ children }: { children?: ReactNode }) {
  return (
    <HowToRead>
      <p>Para cada estudante do AEE, o que o Decreto nº 12.686/2025, a Portaria MEC nº 421/2026 e a orientação do INEP para o Censo Escolar pedem e o que ainda falta registrar.</p>
      {children}
    </HowToRead>
  );
}

function Strip({ items, children }: { items: { icon: typeof STATUS_ICONS.done; value: string | number; text: string }[]; children?: ReactNode }) {
  return (
    <section aria-label="Resumo" className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl bg-surface-muted px-5 py-2.5 text-sm text-ink-soft">
      {items.map(({ icon: Icon, value, text }) => (
        <p key={text} className="inline-flex min-h-9 items-center gap-2"><Icon size={18} aria-hidden /><span><b className="font-semibold text-ink tabular-nums">{value}</b> {text}</span></p>
      ))}
      {children ? <div className="ml-auto">{children}</div> : null}
    </section>
  );
}

export const metadata: Metadata = { title: "Dossiê de evidências" };

export default async function SchoolDossierPage({ searchParams }: { searchParams: Promise<{ filtro?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "dossier")) redirect("/");
  const network = !can(user.role, "seeNames");
  const filter = (await searchParams).filtro === "pendentes" ? "pendentes" : "";
  const students = await loadEvidence(studentScopeWhere(user));
  const clear = students.filter((student) => !student.summary.pendente).length;
  const lede = "O que as normas pedem para cada estudante do AEE e o que ainda falta registrar.";

  if (network) {
    const schools = [...Map.groupBy(students, (student) => student.schoolId).values()].sort((a, b) => a[0].school.localeCompare(b[0].school, "pt-BR"));
    return (
      <>
        <PageHeader title="Dossiê de evidências" lede={lede} />
        <FederalGuidance className="mb-4" />
        <div className="mb-4">
          <Assurances
            label="O que a rede vê"
            items={[
              { icon: EyeOff, text: "Números, sem nomes de estudantes" },
              { icon: KeyRound, text: "Abrir uma ficha pede o motivo" },
            ]}
          />
        </div>
        <Strip items={[{ icon: AREA_ICONS.estudantes, value: students.length, text: students.length === 1 ? "estudante" : "estudantes" }, { icon: STATUS_ICONS.done, value: smallNumber(clear), text: "sem pendências" }]}>
          <Norms><p className="mt-1">Números abaixo de 5 aparecem como “menos de 5”.</p></Norms>
        </Strip>
        <Totals students={students} network />
        <section aria-labelledby="dossie-escolas" className="min-w-0">
          <h2 id="dossie-escolas" className="mb-3 text-base font-medium tracking-tight text-ink">Por escola</h2>
          <table className="data-table">
            <colgroup><col className="w-[34%]" /><col className="w-[14%]" /><col className="w-[16%]" /><col /></colgroup>
            <thead><tr><th scope="col">Escola</th><th scope="col">Estudantes</th><th scope="col">Sem pendências</th><th scope="col">Mais pendentes</th></tr></thead>
            <tbody>
              {schools.map((school) => {
                const top = itemTotals(school).filter((total) => total.pendente).slice(0, 3);
                return (
                  <tr key={school[0].schoolId}>
                    <th scope="row">{school[0].school}</th>
                    <td className="tabular-nums">{school.length}</td>
                    <td className="tabular-nums">{smallNumber(school.filter((student) => !student.summary.pendente).length)}</td>
                    <td className="text-ink-soft">{top.length ? top.map((total) => `${total.short} (${smallNumber(total.pendente)})`).join("; ") : "Nada pendente"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </>
    );
  }

  const shown = students
    .filter((student) => !filter || student.summary.pendente)
    .sort((a, b) => b.summary.pendente - a.summary.pendente || b.summary.conferir - a.summary.conferir || a.name.localeCompare(b.name, "pt-BR"));
  const manySchools = students.some((other) => other.schoolId !== students[0]?.schoolId);
  const missingOf = (student: StudentEvidence) => student.groups.flatMap((group) => group.items).filter((item) => item.status === "pendente").map((item) => item.short);
  // Na tabela, os quatro primeiros e quantos mais faltam; o dossiê do estudante tem a lista toda.
  const briefly = (items: string[]) => (items.length > 4 ? `${items.slice(0, 4).join(", ")} e mais ${items.length - 4}` : items.join(", "));
  const status = (student: StudentEvidence) => (
    <span className="flex flex-col items-start gap-1">
      {student.summary.pendente
        ? <StatusBadge kind="warn">{plural(student.summary.pendente, "pendente", "pendentes")}</StatusBadge>
        : <StatusBadge kind="done">Sem pendências</StatusBadge>}
      {student.summary.conferir ? <span className="text-xs text-ink-soft">{student.summary.conferir} para conferir</span> : null}
    </span>
  );
  const menu = (student: StudentEvidence, size: "sm" | "md" = "sm") => (
    <MoreMenu label={`Mais ações: ${student.name}`} variant="ghost" size={size}>
      <Link href={`/estudantes/${student.id}/dossie/imprimir`} className={menuItemCls}><ACTION_ICONS.imprimir size={16} aria-hidden /> Imprimir o dossiê</Link>
      <Link href={`/estudantes/${student.id}`} className={menuItemCls}><AREA_ICONS.estudantes size={16} aria-hidden /> Ver acompanhamento</Link>
    </MoreMenu>
  );
  const detail = (student: StudentEvidence) => [student.className, manySchools ? student.school : ""].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader title="Dossiê de evidências" lede={lede} />
      <FederalGuidance className="mb-4" />
      <Strip items={[
        { icon: AREA_ICONS.estudantes, value: students.length, text: students.length === 1 ? "estudante" : "estudantes" },
        { icon: STATUS_ICONS.done, value: clear, text: "sem pendências" },
        { icon: STATUS_ICONS.warn, value: students.length - clear, text: "com pendências" },
      ]}>
        <Norms />
      </Strip>
      <Totals students={students} network={false} />
      <section aria-labelledby="dossie-estudantes" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="dossie-estudantes" className="text-base font-medium tracking-tight text-ink">Estudantes</h2>
          <Segmented
            label="Filtrar estudantes"
            items={[
              { href: "/dossie", label: `Todos os estudantes (${students.length})`, current: !filter },
              { href: "/dossie?filtro=pendentes", label: `Só com pendências (${students.length - clear})`, current: filter === "pendentes" },
            ]}
          />
        </div>
        {shown.length ? (
          <>
            <table className="data-table max-lg:hidden">
              <caption className="sr-only">Estudantes, os com mais pendências primeiro</caption>
              <colgroup><col className="w-[28%]" /><col className="w-[18%]" /><col /><col className="w-[190px]" /></colgroup>
              <thead><tr><th scope="col">Estudante</th><th scope="col">Situação</th><th scope="col">O que falta</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
              <tbody>
                {shown.map((student) => {
                  const missing = missingOf(student);
                  return (
                    <tr key={student.id}>
                      <td>
                        <Link href={`/estudantes/${student.id}/dossie`} className="block font-medium text-ink hover:text-action-ink hover:underline">{student.name}</Link>
                        <span className="block text-xs text-ink-soft">{detail(student)}</span>
                      </td>
                      <td>{status(student)}</td>
                      <td className="text-ink-soft">{missing.length ? briefly(missing) : "—"}</td>
                      <td>
                        <span className="flex items-center justify-end gap-1">
                          <ButtonLink href={`/estudantes/${student.id}/dossie`} variant="quiet" size="sm" icon={AREA_ICONS.dossie} className="whitespace-nowrap">Abrir dossiê</ButtonLink>
                          {menu(student)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
              {shown.map((student) => {
                const missing = missingOf(student);
                return (
                  <li key={student.id} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-paper-raised p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-medium leading-snug"><Link href={`/estudantes/${student.id}/dossie`} className="text-ink hover:text-action-ink hover:underline">{student.name}</Link></h3>
                        <p className="text-xs text-ink-soft">{detail(student)}</p>
                      </div>
                      {menu(student, "md")}
                    </div>
                    {status(student)}
                    {missing.length ? <p className="text-sm text-ink"><span className="font-medium">Falta:</span> {briefly(missing)}.</p> : null}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <EmptyState icon={AREA_ICONS.dossie} title={filter ? "Nenhum estudante com pendência" : "Nenhum estudante"} hint={filter ? "Todos os dossiês estão sem pendências." : "Os estudantes da escola aparecem aqui."} />
        )}
      </section>
    </>
  );
}
