import { MONTH_NAMES, brYmd, monthIndex, monthKey, monthOfIndex } from "./dates.ts";
import { parseJson } from "./format.ts";
import { UserError } from "./user-error.ts";

// Consumo de IA de um município, só em contagens: quantos pedidos e quantos tokens, por mês e modelo.
// O custo é uma estimativa: preço público por milhão de tokens, ou o que o painel da plataforma cadastrou.

export type AiUse = { model: string; calls: number; inputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; outputTokens: number };
export type ModelPrice = { input: number; output: number };
type FullPrice = ModelPrice & { cacheRead: number; cacheWrite: number };
export type PriceList = Record<string, ModelPrice>;

/** Mês em Brasília, "2026-12". */
export function usageMonth(date: Date = new Date()): string {
  const { year, month } = brYmd(date);
  return monthKey(year, month);
}

/** Os últimos meses, do atual para trás. */
export function lastMonths(now: Date, count: number): string[] {
  const current = monthIndex(now);
  return Array.from({ length: count }, (_, back) => {
    const { year, month } = monthOfIndex(current - back);
    return monthKey(year, month);
  });
}

export function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} de ${year}`;
}

// Claude, US$ por milhão de tokens (tabela pública, conferida em novembro de 2026).
// Sem preço próprio de cache: leitura a 10% e gravação a 125% da entrada.
export const DEFAULT_PRICES: Record<string, ModelPrice & { cacheRead?: number }> = {
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2 },
  "claude-fable-5-1": { input: 10, output: 50 },
  "claude-fable-5": { input: 10, output: 50 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-opus-4-7": { input: 5, output: 25 },
  "claude-opus-4-6": { input: 5, output: 25 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5": { input: 2, output: 10 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-haiku-4-5": { input: 1, output: 5 },
};

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const full = ({ input, output, cacheRead }: ModelPrice & { cacheRead?: number }): FullPrice => ({ input, output, cacheRead: cacheRead ?? round(input * 0.1), cacheWrite: round(input * 1.25) });

/** O nome do modelo sem a data no fim ("claude-opus-5-5-20261015", "gpt-image-2-2026-04-01"). */
export const modelName = (model: string) => model.replace(/-\d{4}-?\d{2}-?\d{2}$/, "");

export function defaultPrice(model: string): FullPrice | null {
  const price = DEFAULT_PRICES[modelName(model)];
  return price ? full(price) : null;
}

export function priceOf(model: string, custom: PriceList): FullPrice | null {
  const own = custom[modelName(model)];
  return own ? full(own) : defaultPrice(model);
}

const PER = 1_000_000;

/** Custo em dólar; o que não tem preço fica de fora e vem com o nome, para não parecer de graça. */
export function estimateCost(rows: readonly AiUse[], custom: PriceList): { usd: number; unpriced: string[] } {
  let usd = 0;
  const unpriced = new Set<string>();
  for (const row of rows) {
    const price = priceOf(row.model, custom);
    if (!price) {
      unpriced.add(modelName(row.model));
      continue;
    }
    usd += (row.inputTokens * price.input + row.cacheReadTokens * price.cacheRead + row.cacheWriteTokens * price.cacheWrite + row.outputTokens * price.output) / PER;
  }
  return { usd, unpriced: [...unpriced] };
}

export function sumUsage(rows: readonly AiUse[]): { calls: number; inputTokens: number; outputTokens: number } {
  return rows.reduce(
    (total, row) => ({
      calls: total.calls + row.calls,
      inputTokens: total.inputTokens + row.inputTokens + row.cacheReadTokens + row.cacheWriteTokens,
      outputTokens: total.outputTokens + row.outputTokens,
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0 },
  );
}

const validPrice = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Os preços cadastrados no painel (JSON guardado no banco da plataforma). */
export function readPrices(json: string | null | undefined): PriceList {
  const raw = parseJson<Record<string, { input?: unknown; output?: unknown } | null>>(json, {});
  const list: PriceList = {};
  for (const [model, price] of Object.entries(raw ?? {})) {
    if (price && validPrice(price.input) && validPrice(price.output)) list[model] = { input: price.input, output: price.output };
  }
  return list;
}

/** Em dólar; com o câmbio cadastrado (reais por dólar), em real. */
export function moneyText(usd: number, rate: number | null): string {
  const symbol = rate ? "R$" : "US$";
  const value = usd * (rate ?? 1);
  if (value > 0 && value < 0.01) return `menos de ${symbol} 0,01`;
  return `${symbol} ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "5,42" ou "5.42"; em branco, null; o que não é número, NaN. */
function typedNumber(value: FormDataEntryValue | null): number | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  return /^\d+([.,]\d+)?$/.test(text) ? Number(text.replace(",", ".")) : NaN;
}

/** O formulário dos preços: `model` (um por linha), `input:<modelo>`, `output:<modelo>` e o câmbio em `rate`. */
export function readAiSettingsForm(form: FormData): { rate: number | null; prices: PriceList } {
  const rate = typedNumber(form.get("rate"));
  if (rate !== null && !(rate > 0)) throw new UserError("Confira o valor do dólar: use um número, como 5,42, ou deixe em branco.");
  const prices: PriceList = {};
  for (const model of form.getAll("model").map(String)) {
    const [input, output] = [typedNumber(form.get(`input:${model}`)), typedNumber(form.get(`output:${model}`))];
    if (input === null && output === null) continue;
    if (!validPrice(input) || !validPrice(output)) throw new UserError(`Confira os preços de ${model}: preencha entrada e saída com números, ou deixe os dois em branco.`);
    prices[model] = { input, output };
  }
  return { rate, prices };
}
