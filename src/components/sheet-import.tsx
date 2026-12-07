"use client";

import { useActionState, useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, FileSpreadsheet, FileUp } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import type { SheetPreview } from "@/lib/sheet-view";
import { plural } from "@/lib/format";
import { Field, FormResult } from "@/components/form-kit";
import { inputCls, linkCls, BUTTON_CLS } from "@/components/form-styles";

const SHOWN = 50;

export type SheetWords = {
  /** "escola", "escolas" */ one: string; many: string;
  /** "escola importada", "escolas importadas" */ doneOne: string; doneMany: string;
  /** "Já cadastradas na rede" */ existing: string;
};

type Props = {
  action: (previous: unknown, formData: FormData) => Promise<ActionResult<SheetPreview>>;
  words: SheetWords;
  template: string;
  hint: string;
  next: { href: string; label: string };
};

/** Planilha em dois passos: conferir (nada é gravado) e importar. */
export function SheetImport(props: Props) {
  const [round, setRound] = useState(0);
  return <SheetSteps key={round} {...props} onRestart={() => setRound((value) => value + 1)} />;
}

function SheetSteps({ action, words, template, hint, next, onRestart }: Props & { onRestart: () => void }) {
  const [result, submit, pending] = useActionState(action, null);
  const id = useId();
  const sheet = result?.ok ? result.value : null;
  const count = (value: number) => plural(value, words.one, words.many);

  if (sheet?.imported !== undefined) {
    const left = [sheet.invalid.length ? `${plural(sheet.invalid.length, "linha", "linhas")} com problema` : "", sheet.existing.length ? `${count(sheet.existing.length)} que já estava${sheet.existing.length === 1 ? "" : "m"} na plataforma` : ""].filter(Boolean);
    return (
      <div role="status" className="grid gap-4">
        <p className="flex items-start gap-2 text-sm font-medium text-ink"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-green" /> {plural(sheet.imported, words.doneOne, words.doneMany)}.</p>
        {left.length ? <p className="text-sm leading-relaxed text-ink-soft">Ficaram de fora: {left.join(" e ")}.</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Link href={next.href} className={BUTTON_CLS.primary}><ArrowRight size={16} aria-hidden /> {next.label}</Link>
          <button type="button" onClick={onRestart} className={BUTTON_CLS.quiet}><FileUp size={16} aria-hidden /> Importar outra planilha</button>
        </div>
      </div>
    );
  }

  if (sheet) {
    return (
      <div className="grid gap-5">
        <p className="text-sm leading-relaxed text-ink" role="status">
          Conferido: {count(sheet.ready.length)} para importar, {sheet.existing.length} que já {sheet.existing.length === 1 ? "está" : "estão"} na plataforma e {sheet.invalid.length} com problema. Nada foi gravado ainda.
        </p>
        {sheet.invalid.length ? (
          <section aria-labelledby={`${id}-invalid`} className="rounded-2xl bg-coral-soft p-4">
            <h3 id={`${id}-invalid`} className="mb-2 text-sm font-medium text-coral">Linhas com problema (ficam de fora)</h3>
            <ul className="grid gap-1.5 text-sm text-ink">
              {sheet.invalid.map((row) => <li key={row.line} className="min-w-0 break-words"><strong className="font-medium">Linha {row.line}{row.name ? ` · ${row.name}` : ""}:</strong> {row.errors.join("; ")}.</li>)}
            </ul>
          </section>
        ) : null}
        {sheet.existing.length ? (
          <section aria-labelledby={`${id}-existing`} className="rounded-2xl bg-surface-muted p-4">
            <h3 id={`${id}-existing`} className="mb-2 text-sm font-medium text-ink">{words.existing} (ficam de fora)</h3>
            <ul className="grid gap-1 text-sm text-ink-soft">{sheet.existing.map((row) => <li key={row.line} className="min-w-0 break-words">Linha {row.line} · {row.name}</li>)}</ul>
          </section>
        ) : null}
        {sheet.ready.length ? (
          <section aria-labelledby={`${id}-ready`}>
            <h3 id={`${id}-ready`} className="mb-2 text-sm font-medium text-ink">Para importar</h3>
            <ul className="grid gap-1 text-sm">
              {sheet.ready.slice(0, SHOWN).map((row) => <li key={row.line} className="min-w-0 break-words"><span className="font-medium text-ink">{row.name}</span> <span className="text-ink-soft">· {row.detail}</span></li>)}
            </ul>
            {sheet.ready.length > SHOWN ? <p className="mt-2 text-sm text-ink-soft">E mais {sheet.ready.length - SHOWN}.</p> : null}
          </section>
        ) : null}
        <FormResult result={result} />
        <form action={submit} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="intent" value="importar" />
          <input type="hidden" name="csv" value={sheet.csv} />
          {sheet.ready.length ? <button type="submit" disabled={pending} className={BUTTON_CLS.primary}><FileUp size={16} aria-hidden /> {pending ? "Importando…" : `Importar ${count(sheet.ready.length)}`}</button> : null}
          <button type="button" onClick={onRestart} className={BUTTON_CLS.quiet}><FileUp size={16} aria-hidden /> Escolher outro arquivo</button>
        </form>
      </div>
    );
  }

  return (
    <form action={submit} className="grid max-w-xl gap-5">
      <input type="hidden" name="intent" value="conferir" />
      <Field id={`${id}-file`} label="Arquivo da planilha (.csv)" hint={hint}>
        {(control) => (
          <input
            {...control} name="file" type="file" required accept=".csv,text/csv"
            className={`${inputCls} py-2 file:mr-3 file:min-h-8 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:text-sm file:font-medium file:text-brand-strong`}
          />
        )}
      </Field>
      <FormResult result={result} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={BUTTON_CLS.primary}><FileSpreadsheet size={16} aria-hidden /> {pending ? "Conferindo…" : "Conferir a planilha"}</button>
        <a href={template} download className={`inline-flex min-h-11 items-center text-sm ${linkCls}`}>Baixar o modelo (.csv)</a>
      </div>
    </form>
  );
}
