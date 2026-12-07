import test from "node:test";
import assert from "node:assert/strict";
import { defaultPrice, estimateCost, lastMonths, monthLabel, moneyText, priceOf, readAiSettingsForm, readPrices, sumUsage, usageMonth } from "./ai-usage-core.ts";

const use = (model, extra = {}) => ({ model, calls: 1, inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, ...extra });

test("uso da IA: o mês é o de Brasília", () => {
  assert.equal(usageMonth(new Date("2026-12-01T01:30:00Z")), "2026-11");
  assert.equal(usageMonth(new Date("2026-12-01T03:00:00Z")), "2026-12");
  assert.deepEqual(lastMonths(new Date("2027-02-10T12:00:00Z"), 4), ["2027-02", "2027-01", "2026-12", "2026-11"]);
  assert.equal(monthLabel("2026-03"), "março de 2026");
});

test("preço: o modelo da resposta pode trazer a data no fim; vale o nome mais específico", () => {
  assert.equal(defaultPrice("claude-opus-5-5").input, 4);
  assert.equal(defaultPrice("claude-opus-5-5-20261015").output, 20);
  assert.equal(defaultPrice("claude-opus-5").input, 5);
  assert.equal(defaultPrice("claude-opus-5-20260601").input, 5);
  assert.equal(defaultPrice("gpt-image-2.5-flare"), null);
});

test("preço: o cadastrado no painel vale mais que o de fábrica", () => {
  const custom = { "claude-opus-5-5": { input: 10, output: 50 }, "gpt-image-2.5-flare": { input: 1, output: 30 } };
  assert.deepEqual(priceOf("claude-opus-5-5-20261015", custom), { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 });
  assert.equal(priceOf("gpt-image-2.5-flare", custom).output, 30);
  assert.equal(priceOf("deepseek-flash", custom), null);
  // O preço de um modelo não vale para outro de nome parecido.
  assert.equal(priceOf("claude-opus-5-5", { "claude-opus-5": { input: 99, output: 99 } }).input, 4);
});

test("custo: entrada, cache e saída, cada um com o seu preço por milhão", () => {
  const rows = [use("claude-opus-5-5", { inputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000, outputTokens: 100_000 })];
  const cost = estimateCost(rows, {});
  assert.ok(Math.abs(cost.usd - (4 + 0.2 + 5 + 2)) < 1e-9, String(cost.usd));
  assert.deepEqual(cost.unpriced, []);
});

test("custo: modelo sem preço não vira zero calado", () => {
  const cost = estimateCost([use("deepseek-flash", { inputTokens: 500 }), use("claude-haiku-4-5", { outputTokens: 1_000_000 }), use("deepseek-flash")], {});
  assert.equal(cost.usd, 5);
  assert.deepEqual(cost.unpriced, ["deepseek-flash"]);
});

test("uso: soma chamadas e tokens (o cache conta como entrada)", () => {
  assert.deepEqual(
    sumUsage([use("a", { calls: 3, inputTokens: 10, cacheReadTokens: 5, cacheWriteTokens: 1, outputTokens: 7 }), use("b", { calls: 2, outputTokens: 1 })]),
    { calls: 5, inputTokens: 16, outputTokens: 8 },
  );
  assert.deepEqual(sumUsage([]), { calls: 0, inputTokens: 0, outputTokens: 0 });
});

test("preços guardados: só números válidos; texto estragado vira lista vazia", () => {
  assert.deepEqual(readPrices('{"x":{"input":1.5,"output":2},"y":{"input":-1,"output":2},"z":{"input":"3","output":4},"w":null}'), { x: { input: 1.5, output: 2 } });
  assert.deepEqual(readPrices("estragado"), {});
  assert.deepEqual(readPrices(null), {});
});

test("dinheiro: em dólar; com o câmbio cadastrado, em real", () => {
  assert.equal(moneyText(1.234, null), "US$ 1,23");
  assert.equal(moneyText(2, 5.5), "R$ 11,00");
  assert.equal(moneyText(0, null), "US$ 0,00");
  assert.equal(moneyText(0.004, null), "menos de US$ 0,01");
  assert.equal(moneyText(0.0001, 5), "menos de R$ 0,01");
  assert.equal(moneyText(1234.5, 1), "R$ 1.234,50");
});

function pricesForm(rate, rows) {
  const form = new FormData();
  form.set("rate", rate);
  for (const [model, input, output] of rows) {
    form.append("model", model);
    form.set(`input:${model}`, input);
    form.set(`output:${model}`, output);
  }
  return form;
}

test("preços do painel: vírgula ou ponto; em branco volta ao preço de fábrica", () => {
  assert.deepEqual(readAiSettingsForm(pricesForm("5,42", [["deepseek-flash", "0,28", "0.42"], ["claude-opus-5-5", "", ""]])), {
    rate: 5.42,
    prices: { "deepseek-flash": { input: 0.28, output: 0.42 } },
  });
  assert.equal(readAiSettingsForm(pricesForm("", [])).rate, null);
});

test("preços do painel: um lado só, texto ou negativo avisam em vez de guardar errado", () => {
  assert.throws(() => readAiSettingsForm(pricesForm("", [["deepseek-flash", "1", ""]])), /deepseek-flash/);
  assert.throws(() => readAiSettingsForm(pricesForm("", [["deepseek-flash", "um", "2"]])), /deepseek-flash/);
  assert.throws(() => readAiSettingsForm(pricesForm("", [["deepseek-flash", "-1", "2"]])), /deepseek-flash/);
  assert.throws(() => readAiSettingsForm(pricesForm("cinco", [])), /dólar/);
  assert.throws(() => readAiSettingsForm(pricesForm("0", [])), /dólar/);
});
