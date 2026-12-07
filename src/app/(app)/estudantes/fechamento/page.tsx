import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { createPeriodDrafts } from "@/actions/reports";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, isoToBr } from "@/lib/dates";
import { plural } from "@/lib/format";
import { redirectToLogin } from "@/lib/login-redirect";
import { CLOSE_STATES, closePeriods, closeTotals, findPeriod } from "@/lib/period-close";
import { closingBoard } from "@/lib/period-closing";
import { can } from "@/lib/roles";
import { closingHref, param, readDraftsCreated, type SearchParams } from "@/lib/search-params";
import { ActionForm } from "@/components/action-form";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { BackLink } from "@/components/back-link";
import { CreatedNotice } from "@/components/created-notice";
import { BUTTON_CLS, inputBoxCls, linkCls } from "@/components/form-styles";
import { ACTION_ICONS, AREA_ICONS } from "@/components/icons";
import { PendingButton } from "@/components/pending-button";
import { ButtonLink, EmptyState, PageHeader, Segmented, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Fechamento do período" };

type Row = Awaited<ReturnType<typeof closingBoard>>[number];

function detailOf({ state, report, family }: Row): string {
  if (!report) return "";
  if (state === "rascunho") return `Atualizado em ${formatDate(report.updatedAt)}`;
  if (state === "aberto") return `Em ${formatDate(report.familyOpenedAt!)}`;
  return family ? "A família ainda não abriu" : "Família sem conta: entregue impresso";
}

export default async function PeriodClosingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!can(user.role, "editRecord")) redirect("/estudantes");
  const period = findPeriod(param(query.periodo));
  const all = await closingBoard(user, period);
  const classes = [...new Map(all.map((row) => [row.classKey, row])).values()].sort((a, b) => a.className.localeCompare(b.className, "pt-BR"));
  const classKey = classes.some((row) => row.classKey === param(query.turma)) ? param(query.turma) : "";
  const severalSchools = new Set(all.map((row) => row.schoolId)).size > 1;
  const inClass = all.filter((row) => !classKey || row.classKey === classKey);
  const totals = closeTotals(inClass.map((row) => row.state));
  const state = CLOSE_STATES.find((item) => item.key === param(query.situacao))?.key ?? "";
  const rows = inClass.filter((row) => !state || row.state === state);
  const done = totals.validado + totals.aberto;
  const href = (next: string) => closingHref({ period: period.key, classKey, state: next });
  const made = readDraftsCreated(query);

  return (
    <>
      <BackLink href="/estudantes">Estudantes</BackLink>
      <PageHeader
        title="Fechamento do período"
        lede={inClass.length ? `${done} de ${plural(inClass.length, "relatório validado", "relatórios validados")} · ${isoToBr(period.start)} a ${isoToBr(period.end)}` : undefined}
        actions={done ? <ButtonLink href={closingHref({ period: period.key, classKey }, "/estudantes/fechamento/imprimir")} variant="secondary" icon={ACTION_ICONS.imprimir}>Imprimir {done === 1 ? "o validado" : `os ${done} validados`}</ButtonLink> : undefined}
      />
      {made ? <CreatedNotice key={`${made.created}-${made.left}`}>{plural(made.created, "rascunho criado", "rascunhos criados")}. Revise o parecer de cada um antes de validar.{made.left ? ` Ainda ${made.left === 1 ? "falta 1" : `faltam ${made.left}`}: crie mais uma vez.` : ""}</CreatedNotice> : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <AutoFilterForm label="Período e turma" className="flex min-w-0 grow flex-wrap items-center gap-2 sm:grow-0">
          <div className="min-w-0 grow basis-48 sm:w-52 sm:grow-0 sm:basis-auto">
            <label htmlFor="fechamento-periodo" className="sr-only">Período</label>
            <select id="fechamento-periodo" name="periodo" defaultValue={period.key} className={`${inputBoxCls} w-full`}>
              {closePeriods().map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </div>
          <div className="min-w-0 grow basis-48 sm:w-52 sm:grow-0 sm:basis-auto">
            <label htmlFor="fechamento-turma" className="sr-only">Turma</label>
            <select id="fechamento-turma" name="turma" defaultValue={classKey} className={`${inputBoxCls} w-full`}>
              <option value="">Todas as turmas</option>
              {classes.map((row) => <option key={row.classKey} value={row.classKey}>{row.className}{severalSchools ? ` — ${row.school.name}` : ""}</option>)}
            </select>
          </div>
        </AutoFilterForm>
        {totals.sem_relatorio ? (
          <ActionForm action={createPeriodDrafts} className="sm:ml-auto">
            <input type="hidden" name="periodo" value={period.key} />
            <input type="hidden" name="turma" value={classKey} />
            <PendingButton className={BUTTON_CLS.primary} pendingText="Juntando os registros…"><FilePlus2 size={16} aria-hidden /> Criar {plural(totals.sem_relatorio, "rascunho", "rascunhos")}</PendingButton>
          </ActionForm>
        ) : null}
      </div>

      {inClass.length ? (
        <>
          <Segmented
            label="Situação do relatório"
            className="mb-4"
            items={[
              { key: "todos", href: href(""), label: `Todos ${inClass.length}`, current: !state },
              ...CLOSE_STATES.map((item) => ({ key: item.key, href: href(item.key), label: `${item.label} ${totals[item.key]}`, current: state === item.key })),
            ]}
          />
          {rows.length ? (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-paper-raised">
              {rows.map((row) => (
                <li key={row.id} data-fechamento={row.state} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_15rem_8rem] sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <Link href={`/estudantes/${row.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline-offset-4 hover:underline sm:min-h-0">{row.name}</Link>
                    <p className="text-sm text-ink-soft">{[row.gradeYear, row.className, severalSchools ? row.school.name : ""].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div>
                    <StatusBadge kind={CLOSE_STATES.find((item) => item.key === row.state)!.kind}>{CLOSE_STATES.find((item) => item.key === row.state)!.label}</StatusBadge>
                    {detailOf(row) ? <p className="mt-1 text-sm text-ink-soft">{detailOf(row)}</p> : null}
                  </div>
                  <div className="sm:text-right">
                    <Link href={row.report ? `/estudantes/${row.id}/relatorios/${row.report.id}` : `/estudantes/${row.id}/relatorios`} className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>{row.state === "rascunho" ? "Revisar" : row.report ? "Ver" : "Montar"}<span className="sr-only"> o relatório: {row.name}</span></Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={AREA_ICONS.estudantes} title="Nenhum relatório nesta situação" hint="Escolha outra situação ou Todos." />}
        </>
      ) : <EmptyState icon={AREA_ICONS.estudantes} title="Nenhum estudante em acompanhamento" hint="Os estudantes da escola aparecem aqui com o relatório do período." />}
    </>
  );
}
