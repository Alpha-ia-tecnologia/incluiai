import type { ReactNode } from "react";

type Report = { communication: string; accessResources: string; positioning: string | null; facilitators: string; strategiesToTry: string; schoolGuidance: string; sharedGoals: string };

/** A orientação inteira; `without` tira o que a tela já mostra de outro jeito. */
export function GuidanceDetails({ report: r, without = [] }: { report: Report; without?: ReadonlyArray<keyof Report> }) {
  const rows: [keyof Report, string][] = [
    ["communication", "Comunicação eficaz"], ["accessResources", "Recursos de acessibilidade"], ["positioning", "Posicionamento"], ["facilitators", "O que facilita"],
    ["strategiesToTry", "Estratégias para testar"], ["schoolGuidance", "Orientações à escola"], ["sharedGoals", "Objetivos em comum"],
  ];
  return (
    <dl className="mt-2 grid gap-2.5 text-sm sm:grid-cols-2">
      {rows.filter(([key]) => r[key] && !without.includes(key)).map(([key, label]): ReactNode => <div key={key} className="min-w-0"><dt className="text-ink-soft">{label}</dt><dd className="break-words text-ink">{r[key]}</dd></div>)}
    </dl>
  );
}
