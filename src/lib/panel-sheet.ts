// Planilha do Painel (Exportar → Planilha): só números agregados do recorte,
// os mesmos da Visão geral, sem nome de estudante. CSV com ";" e BOM, que o
// Excel e o LibreOffice abrem em português sem perguntar nada.

export type PanelSheetInput = {
  scope: string;
  updated: string;
  students: number;
  censusBacked: number;
  coverage: ReadonlyArray<{ label: string; done: number }>;
  /** O placar com a comparação da tela; sem início de período (todo o histórico), fica de fora. */
  score: { since: string; rows: ReadonlyArray<{ label: string; now: number; before: number }> } | null;
  alerts: ReadonlyArray<{ label: string; value: number }>;
  schools: ReadonlyArray<{ name: string; students: number; withAlerts: number; withoutReference: number }>;
};

type Cell = string | number;

const cell = (value: Cell) => {
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const percent = (value: number, total: number) => (total ? `${Math.round((value / total) * 100)}%` : "—");

export function panelSheet(input: PanelSheetInput): string {
  const share = (label: string, value: number): Cell[] => [label, value, input.students, percent(value, input.students)];
  const rows: Cell[][] = [
    ["Painel de indicadores", input.scope],
    ["Atualizado em", input.updated],
    [],
    ["Indicador", "Estudantes", "Total", "Percentual"],
    share("Com registro de referência para o Censo", input.censusBacked),
    ...input.coverage.map((step) => share(step.label, step.done)),
    [],
    ["Aviso", "Estudantes"],
    ...input.alerts.map((alert): Cell[] => [alert.label, alert.value]),
  ];
  if (input.score) {
    // A diferença vai como número: "+2" a planilha lê como fórmula e mostra só 2.
    rows.push([], ["Placar", "Agora", `Em ${input.score.since}`, "Diferença"], ...input.score.rows.map((row): Cell[] => [row.label, row.now, row.before, row.now - row.before]));
  }
  if (input.schools.length) {
    rows.push([], ["Escola", "Estudantes", "Com aviso", "Sem registro de referência"], ...input.schools.map((school): Cell[] => [school.name, school.students, school.withAlerts, school.withoutReference]));
  }
  return `﻿${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;
}
