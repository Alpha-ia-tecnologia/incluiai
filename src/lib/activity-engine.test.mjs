import { test } from "node:test";
import assert from "node:assert/strict";
import { generateActivityCards, replacementCard } from "./activity-engine.ts";
import { checkActivity } from "./pedagogy-rules.ts";

const profile = {
  interests: JSON.stringify(["dinossauros", "música"]), expressiveChannel: "fala", receptiveChannel: "fala", sensoryProfile: "{}",
  commandSteps: 2, taskToleranceMinutes: 15, attentionMinutes: 15, fineMotor: 1, organization: 1, groupWork: 1, readingSupport: 1, writingSupport: 1,
};
const input = (extra = {}) => ({
  student: { name: "Ana Souza" },
  profile: { ...profile, ...extra.profile },
  objective: { action: "nomear três animais", criterion: "3 de 4 tentativas", currentSupport: 3, targetSupport: 1 },
  lessonTopic: "animais vertebrados",
  ...extra.input,
});
const byContext = (cards) => Object.fromEntries(cards.map((card) => [card.context, card]));

test("sem variante, as três sugestões de sempre: sala comum, AEE e casa", () => {
  const cards = generateActivityCards(input());
  assert.deepEqual(cards.map((card) => card.context), ["sala_comum", "aee", "casa"]);
  assert.deepEqual(generateActivityCards(input({ input: { variant: 0 } })), cards);
});

test("trocar uma sugestão das regras: a variante seguinte muda a atividade de cada lugar", () => {
  const first = byContext(generateActivityCards(input()));
  const next = byContext(generateActivityCards(input({ input: { variant: 1 } })));
  for (const context of ["sala_comum", "aee", "casa"]) {
    assert.notEqual(next[context].title, first[context].title, context);
    assert.notDeepEqual(next[context].steps, first[context].steps, context);
  }
});

test("depois dos dois formatos, gira o interesse do estudante", () => {
  const cards = (variant, extra = {}) => byContext(generateActivityCards(input({ ...extra, input: { variant } })));
  assert.match(cards(1).aee.materials.join(" "), /dinossauros/);
  assert.equal(cards(2).aee.title, cards(0).aee.title);
  assert.match(cards(2).aee.materials.join(" "), /música/);
  assert.equal(cards(3).aee.title, cards(1).aee.title);
  assert.match(cards(3).aee.materials.join(" "), /música/);
  const single = { profile: { interests: JSON.stringify(["dinossauros"]) } };
  assert.match(cards(2, single).aee.materials.join(" "), /dinossauros/);
});

test("trocar: a primeira variante com um nome ainda não sugerido para aquele lugar", () => {
  const cards = (variant) => byContext(generateActivityCards(input({ input: { variant } })));
  assert.deepEqual(replacementCard(input(), "aee", [cards(0).aee.title]), cards(1).aee);
  assert.deepEqual(replacementCard(input(), "sala_comum", [cards(0).sala_comum.title, cards(1).sala_comum.title]), cards(2).sala_comum);
  const all = [0, 1, 2, 3].map((variant) => cards(variant).casa.title);
  assert.deepEqual(replacementCard(input(), "casa", all), cards(1).casa);
});

test("as atividades da variante seguem as regras da plataforma (passos, sala comum com a turma, casa sem compras)", () => {
  for (const card of generateActivityCards(input({ input: { variant: 1 } }))) {
    assert.deepEqual(checkActivity(card, profile.taskToleranceMinutes), [], card.title);
  }
});

test("os degraus da atividade partem do degrau de trabalho e miram o próximo, não a meta final", () => {
  const [start] = generateActivityCards(input());
  assert.match(start.supportBelow, /^Mais apoio \(modelo\)/);
  assert.match(start.supportTarget, /^Alvo \(instrução verbal\)/);
  const [moved] = generateActivityCards(input({ input: { objective: { ...input().objective, stepSupport: 2 } } }));
  assert.match(moved.supportBelow, /^Mais apoio \(instrução verbal\)/);
  assert.match(moved.supportTarget, /^Alvo \(supervisão\)/);
});
