import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, HandHelping, ShieldCheck } from "lucide-react";
import { smallNumber } from "@/lib/assessment";
import type { Dashboard } from "@/lib/dashboard";
import { maskedCounts } from "@/lib/demands";
import { decimal, plural } from "@/lib/format";
import { Assurances } from "@/components/explain";
import { EmptyState, StatusBadge } from "@/components/ui";
import { StatTile } from "@/components/viz/cards";
import { CardHeader, View } from "./views";

type Row = { key: string; label: string; detail?: string; group?: string; cells: ReactNode[] };

/** Tabela de números: em colunas no computador; uma ficha por linha no celular. */
function NumbersTable({ caption, first, columns, rows }: { caption: string; first: string; columns: string[]; rows: Row[] }) {
  const groups = [...new Set(rows.map((row) => row.group ?? ""))];
  return (
    <>
      <div className="overflow-x-auto max-md:hidden print:block" tabIndex={columns.length > 5 ? 0 : undefined} role={columns.length > 5 ? "region" : undefined} aria-label={columns.length > 5 ? caption : undefined}>
        <table className="w-full min-w-[36rem] text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="text-sm text-ink-soft">
              <th scope="col" className="pb-2.5 text-left font-normal">{first}</th>
              {columns.map((column) => <th key={column} scope="col" className="pb-2.5 pl-2 text-right align-bottom font-normal">{column}</th>)}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group} className="divide-y divide-line border-t border-line">
              {group ? <tr><th scope="rowgroup" colSpan={columns.length + 1} className="pb-1 pt-4 text-left text-xs font-medium text-ink-soft">{group}</th></tr> : null}
              {rows.filter((row) => (row.group ?? "") === group).map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="py-3 pr-2 text-left font-normal text-ink">{row.label}{row.detail ? <span className="block text-xs text-ink-soft">{row.detail}</span> : null}</th>
                  {row.cells.map((cell, index) => <td key={columns[index]} className="whitespace-nowrap py-3 pl-2 text-right tabular-nums text-ink">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <ul aria-label={caption} className="divide-y divide-line border-t border-line md:hidden print:hidden">
        {rows.map((row) => (
          <li key={row.key} className="py-3">
            <p className="text-sm font-medium text-ink">{row.label}</p>
            {row.detail || row.group ? <p className="text-xs text-ink-soft">{[row.group, row.detail].filter(Boolean).join(" · ")}</p> : null}
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              {row.cells.map((cell, index) => <div key={columns[index]} className="min-w-0"><dt className="text-sm text-ink-soft">{columns[index]}</dt><dd className="text-sm font-medium tabular-nums text-ink">{cell}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

const None = ({ why }: { why: string }) => <span className="text-ink-soft"><span aria-hidden>—</span><span className="sr-only">{why}</span></span>;

/** F22: o que o estudo de caso indicou e o que o plano prevê. A rede vê números (os pequenos, protegidos); a escola, quem falta. */
export function DemandsView({ data, nominal }: { data: Dashboard; nominal: boolean }) {
  const { scope, demands } = data;
  const show = nominal ? String : smallNumber;
  const rows = demands.rows.filter((row) => row.needs.length);
  const schools = [...new Map(rows.flatMap((row) => row.bySchool).map((item) => [item.schoolId, item])).values()]
    .sort((a, b) => a.region.localeCompare(b.region, "pt-BR") || a.school.localeCompare(b.school, "pt-BR"));
  const bySchool = scope.network && !scope.schoolId && schools.length > 1;
  const columns = rows.map((row) => {
    const values = schools.map((school) => row.bySchool.find((item) => item.schoolId === school.schoolId)?.value ?? 0);
    return nominal ? values.map(String) : maskedCounts(values);
  });
  const toPlan = nominal ? rows.filter((row) => row.missing?.length) : [];
  return (
    <View
      id="demandas"
      title={scope.network && !scope.schoolId ? "Demandas da rede" : "Demandas da escola"}
      description={`Somado de ${plural(demands.studies, "estudo de caso concluído", "estudos de caso concluídos")} e ${plural(demands.plans, "plano ativo", "planos ativos")}, hoje.`}
      note={nominal ? undefined : <Assurances label="Privacidade" items={[{ icon: ShieldCheck, text: "Sem nomes; de 1 a 4 estudantes, “menos de 5”" }]} />}
    >
      {!rows.length ? <EmptyState icon={HandHelping} title="Nenhuma demanda registrada" hint="As demandas vêm dos recursos e encaminhamentos do estudo de caso e do PAEE." /> : (
        <div className="dash-board grid gap-3.5">
          <section aria-labelledby="demandas-total" className="dash-card min-w-0">
            <CardHeader title="Indicado e previsto" titleId="demandas-total" hint="Falta no plano: o estudo de caso indicou e o PAEE ainda não prevê." />
            <NumbersTable
              caption="Demandas: indicadas no estudo de caso, previstas no plano e as que faltam no plano"
              first="Demanda"
              columns={["No estudo de caso", "No plano", "Falta no plano"]}
              rows={rows.map((row) => ({
                key: row.key, label: row.label, detail: row.met ? `${show(row.met.length)} já com profissional de apoio` : undefined,
                cells: [
                  row.indicated ? show(row.indicated.length) : <None key="estudo" why="Não faz parte do estudo de caso" />,
                  row.planned ? show(row.planned.length) : <None key="plano" why="Não faz parte do plano" />,
                  row.missing ? row.missing.length ? <StatusBadge key="falta" kind="warn">{show(row.missing.length)}</StatusBadge> : "0" : <None key="falta" why="Não se compara" />,
                ],
              }))}
            />
          </section>
          {bySchool ? (
            <section aria-labelledby="demandas-escola" className="dash-card min-w-0">
              <CardHeader title="Por território e escola" titleId="demandas-escola" hint={`Estudantes que precisam, pelo estudo de caso ou pelo plano.${nominal ? "" : " O traço protege um número pequeno vizinho."}`} />
              <NumbersTable
                caption="Demandas por território e escola" first="Escola" columns={rows.map((row) => row.short)}
                rows={schools.map((school, index) => ({ key: school.schoolId, label: school.school, group: school.region, cells: columns.map((column) => (column[index] === "0" ? <span key={index} className="text-ink-soft">0</span> : column[index])) }))}
              />
            </section>
          ) : null}
          {toPlan.length ? (
            <section aria-labelledby="demandas-plano" className="dash-card min-w-0">
              <CardHeader title="Para pôr no plano" titleId="demandas-plano" hint="Na próxima revisão do plano, inclua o que o estudo de caso indicou." />
              <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
                {toPlan.map((row) => (
                  <div key={row.key}>
                    <h4 className="text-sm font-medium text-ink">{row.label}</h4>
                    <ul className="mt-1">
                      {row.missing!.map((student) => (
                        <li key={student.id}><Link href={`/estudantes/${student.id}/ppi`} className="-mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm text-ink hover:bg-surface-muted">{student.name}<ChevronRight size={15} aria-hidden className="ml-auto shrink-0 text-ink-soft" /></Link></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </View>
  );
}

/** F23: quem chega ao AEE, quanto espera, quanto falta e quem sai. */
export function AccessView({ data, nominal, periodText }: { data: Dashboard; nominal: boolean; periodText: string }) {
  const { scope, permanence: { attendance, first, reviews, movements } } = data;
  const show = nominal ? String : smallNumber;
  const held = attendance.reduce((sum, row) => sum + row.held, 0);
  const expected = attendance.reduce((sum, row) => sum + row.held + row.absences, 0);
  const days = (value: number | null) => (value === null ? "—" : decimal(value));
  const wait = ({ counted, waiting }: { counted: number; waiting: number }, noun: string) =>
    [counted ? `Mediana de ${plural(counted, "estudante", "estudantes")}` : "", waiting ? `${show(waiting)} ainda ${waiting === 1 && nominal ? "espera" : "esperam"} o ${noun}` : ""].filter(Boolean).join("; ") || (first.entered ? `Quem entrou já tinha ${noun}` : "Ninguém entrou no período");
  const bySchool = scope.network && !scope.schoolId;
  return (
    <View id="acesso" title="Acesso e permanência" description={`Quem chega ao AEE, quanto espera, quanto falta e quem sai · ${periodText}.`}>
      <div className="dash-board grid gap-3.5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="Frequência no AEE" value={expected ? Math.round((held / expected) * 100) : "—"} unit={expected ? "%" : undefined} hint={expected ? `${held} de ${plural(expected, "atendimento", "atendimentos")}, sem contar os cancelados` : "Nenhum atendimento registrado"} />
          <StatTile label="Do cadastro ao 1º atendimento" value={days(first.session.median)} unit={first.session.median === null ? undefined : first.session.median === 1 ? "dia" : "dias"} hint={wait(first.session, "atendimento")} />
          <StatTile label="Do cadastro ao plano" value={days(first.plan.median)} unit={first.plan.median === null ? undefined : first.plan.median === 1 ? "dia" : "dias"} hint={wait(first.plan, "plano")} />
          <StatTile label="Revisões do plano no prazo" value={reviews.total ? `${reviews.onTime} de ${reviews.total}` : "—"} hint={reviews.overdue ? `${show(reviews.overdue)} com a revisão vencida hoje` : "Nenhuma revisão vencida hoje"} />
        </div>
        {bySchool ? (
          <section aria-labelledby="acesso-frequencia" className="dash-card min-w-0">
            <CardHeader title="Frequência no AEE por escola" titleId="acesso-frequencia" hint="Da menor para a maior. Atendimento cancelado não conta como falta." />
            <NumbersTable
              caption="Frequência no AEE por escola" first="Escola" columns={["Frequência", "Realizados", "Faltas", "Cancelados"]}
              rows={attendance.map((row) => ({ key: row.schoolId, label: row.school, cells: [row.rate === null ? <None key="taxa" why="Sem atendimentos" /> : `${row.rate}%`, row.held, row.absences, row.cancelled] }))}
            />
          </section>
        ) : null}
        <section aria-labelledby="acesso-movimento" className="dash-card min-w-0">
          <CardHeader title="Chegadas e saídas" titleId="acesso-movimento" hint={periodText} />
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[["Cadastros novos", first.entered], ["Transferências na rede", movements.transfers], ["Saídas", movements.exits], ["Retornos", movements.returns]].map(([label, value]) => (
              <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-display text-2xl font-bold tabular-nums text-ink">{show(Number(value))}</dd></div>
            ))}
          </dl>
          {movements.byReason.length ? <p className="mt-4 text-sm text-ink-soft">Motivos das saídas: {movements.byReason.map((row) => `${row.label.toLowerCase()} (${show(row.value)})`).join(", ")}.</p> : null}
        </section>
      </div>
    </View>
  );
}
