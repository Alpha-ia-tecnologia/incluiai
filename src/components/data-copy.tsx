import type { CopySection } from "@/lib/data-copy-core";
import { formatDateTime } from "@/lib/dates";

/** Tudo o que está na ficha, em palavras, para ler, imprimir ou salvar em PDF. */
export function DataCopy({ sections, name, network }: { sections: CopySection[]; name: string; network: string | null }) {
  return (
    <article aria-labelledby="copia-titulo" className="grid min-w-0 gap-8">
      <header className="min-w-0">
        {network ? <p className="text-sm text-ink-soft">{network}</p> : null}
        <h2 id="copia-titulo" className="mt-1 break-words font-display text-2xl font-semibold tracking-tight text-ink">Dados de {name}</h2>
        <p className="mt-1 text-sm text-ink-soft">Gerada em {formatDateTime(new Date())}.</p>
      </header>
      {sections.map((section) => (
        <section key={section.title} data-copia={section.title} className="min-w-0">
          <h3 className="border-b border-line pb-2 text-lg font-medium tracking-tight text-ink">{section.title}</h3>
          <div className="mt-3 grid gap-4">
            {section.entries.map((entry, index) => (
              <div key={index} className="min-w-0 break-inside-avoid-page">
                {entry.title ? <h4 className="text-sm font-medium text-ink">{entry.title}</h4> : null}
                <dl className="mt-1 grid gap-x-4 gap-y-1 text-sm leading-relaxed sm:grid-cols-[12rem_minmax(0,1fr)] print:grid-cols-[12rem_minmax(0,1fr)]">
                  {entry.lines.map(([label, value], line) => (
                    <div key={line} className="contents">
                      <dt className="text-ink-soft max-sm:mt-1.5">{label}</dt>
                      <dd className="min-w-0 whitespace-pre-line break-words text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}
