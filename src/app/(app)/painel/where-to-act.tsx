import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ALERTS, RECORD_GAP_DAYS } from "@/lib/student-alerts";
import { needsHelp, type ActionRow } from "@/lib/panel-overview";
import { plural } from "@/lib/format";
import { shortOf } from "@/lib/scale";
import { buttonCls } from "@/components/form-styles";
import { StatusBadge } from "@/components/ui";
import { Meter } from "@/components/viz/charts";

const COLUMNS = [["study", "Estudo de caso"], ["plan", "Plano ativo"], ["recent", `Registro em ${RECORD_GAP_DAYS} dias`]] as const;

// Âmbar só quando o limite foi cruzado (1 em cada 5 estudantes, ou mais, com aviso).
function Alerts({ row }: { row: ActionRow }) {
  const kinds = row.byKind.map(({ kind, value }) => `${shortOf(ALERTS, kind)}: ${value}`).join(" · ");
  return (
    <>
      {needsHelp(row) ? <StatusBadge kind="warn">{plural(row.withAlerts, "estudante", "estudantes")}</StatusBadge> : <span className="tabular-nums text-ink">{row.withAlerts || "Nenhum"}</span>}
      {kinds ? <span className="mt-1 block text-xs text-ink-soft">{kinds}</span> : null}
    </>
  );
}

function Share({ value, total }: { value: number; total: number }) {
  return <><span className="tabular-nums text-ink">{value} <span className="text-ink-soft">de {total}</span></span><span aria-hidden className="mt-1.5 block max-w-28"><Meter value={value} max={total} /></span></>;
}

/** A tabela que abre o Painel: por escola (rede) ou por turma (escola), com mais avisos primeiro. `hrefOf` diz para onde a linha leva. */
export function WhereToAct({ rows, by, hrefOf }: { rows: ActionRow[]; by: "escola" | "turma"; hrefOf: ((row: ActionRow) => string) | null }) {
  // Uma turma só repetiria o placar.
  if (!rows.length || (by === "turma" && rows.length === 1)) return null;
  const noun = by === "escola" ? "Escola" : "Turma";
  const name = (row: ActionRow) => <>{row.label}{row.detail ? <span className="block text-xs font-normal text-ink-soft">{row.detail}</span> : null}</>;
  const link = (row: ActionRow) => hrefOf ? <Link href={hrefOf(row)} className={`${buttonCls("quiet", "sm")} shrink-0 max-lg:min-h-11`}>Ver<span className="sr-only"> {by === "escola" ? "a escola" : "a turma"} {row.label}</span> <ArrowRight size={16} aria-hidden /></Link> : null;
  return (
    <section id="onde-agir" aria-labelledby="onde-agir-titulo" className="mb-5">
      <h2 id="onde-agir-titulo" className="mb-2 text-lg font-medium tracking-tight text-ink">Onde agir</h2>
      <table className="data-table max-lg:hidden print:table">
        <caption className="sr-only">{noun}s, das que têm mais estudantes com aviso para as que têm menos</caption>
        <colgroup><col /><col className="w-[11%]" /><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[15%]" /><col className="w-[22%]" />{hrefOf ? <col className="w-24" /> : null}</colgroup>
        <thead><tr><th scope="col">{noun}</th><th scope="col">Estudantes</th>{COLUMNS.map(([key, label]) => <th key={key} scope="col">{label}</th>)}<th scope="col">Com aviso</th>{hrefOf ? <th scope="col"><span className="sr-only">Ações</span></th> : null}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} data-linha={row.key}>
              <th scope="row">{name(row)}</th>
              <td className="tabular-nums text-ink">{row.students}</td>
              {COLUMNS.map(([key]) => <td key={key}><Share value={row[key]} total={row.students} /></td>)}
              <td><Alerts row={row} /></td>
              {hrefOf ? <td><span className="flex justify-end print:hidden">{link(row)}</span></td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid gap-2 lg:hidden print:hidden">
        {rows.map((row) => (
          <li key={row.key} className="rounded-2xl border border-line bg-paper-raised p-4 text-sm">
            <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 font-medium text-ink">{name(row)}</h3>{link(row)}</div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
              <div><dt className="text-xs text-ink-soft">Com aviso</dt><dd><Alerts row={row} /></dd></div>
              {COLUMNS.map(([key, label]) => <div key={key}><dt className="text-xs text-ink-soft">{label}</dt><dd><Share value={row[key]} total={row.students} /></dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
