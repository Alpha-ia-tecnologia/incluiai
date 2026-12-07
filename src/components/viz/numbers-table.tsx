import type { ReactNode } from "react";

export type NumbersRow = { key: string; label: ReactNode; detail?: string; group?: string; cells: ReactNode[] };

/** Tabela de números: em colunas no computador; uma ficha por linha no celular. */
export function NumbersTable({ caption, first, columns, rows }: { caption: string; first: string; columns: string[]; rows: NumbersRow[] }) {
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
            <div className="text-sm font-medium text-ink">{row.label}</div>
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
