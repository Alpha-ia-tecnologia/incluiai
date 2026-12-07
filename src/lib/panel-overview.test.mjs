import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGACY_ANCHORS, SCHOOL_HELP_SHARE, advancingCount, groupByTrend, needsHelp, panelViews, parseView, recentRecord, schoolsNeedingHelp, squareUnit, squaresOf, scoreChange, scoreOn, trendGroupOf, trendGroupsSentence, whereToAct } from "./panel-overview.ts";

const NOW = new Date("2026-11-18T15:00:00-03:00");
const day = (offset) => new Date(NOW.getTime() + offset * 86_400_000);

const TEACHER = { network: false, management: false };
const SCHOOL = { network: false, management: true };
const NETWORK = { network: true, management: true };

test("vistas: a Visão geral é o padrão; demandas e acesso para quem gere; Equipe só para a rede; endereço desconhecido cai na Visão geral", () => {
  assert.deepEqual(panelViews(TEACHER).map((view) => view.key), ["geral", "objetivos", "aulas", "atividades", "perfil", "familia"]);
  assert.deepEqual(panelViews(SCHOOL).map((view) => view.key).slice(-2), ["demandas", "acesso"]);
  assert.equal(panelViews(NETWORK).at(-1).key, "equipe");
  assert.equal(parseView(undefined, NETWORK), "geral");
  assert.equal(parseView("aulas", TEACHER), "aulas");
  assert.equal(parseView("demandas", TEACHER), "geral");
  assert.equal(parseView("demandas", SCHOOL), "demandas");
  assert.equal(parseView("equipe", SCHOOL), "geral");
  assert.equal(parseView("equipe", NETWORK), "equipe");
  assert.equal(parseView("ia", NETWORK), "geral");
});

test("âncoras antigas levam a uma vista que existe", () => {
  const keys = new Set(panelViews(NETWORK).map((view) => view.key));
  for (const view of Object.values(LEGACY_ANCHORS)) assert.ok(keys.has(view), view);
  assert.equal(LEGACY_ANCHORS.dua, "atividades");
  assert.equal(LEGACY_ANCHORS.atencao, undefined, "#atencao continua na Visão geral");
});

test("registro recente: o mesmo limite do aviso de registro (14 dias)", () => {
  assert.equal(recentRecord(null, NOW), false);
  assert.equal(recentRecord(day(-13), NOW), true);
  assert.equal(recentRecord(day(-14), NOW), false);
});

const school = (name, students, withAlerts) => ({ id: name, name, students, withAlerts, byKind: [] });

test("escola precisa de ajuda a partir de 1 em cada 5 estudantes com aviso", () => {
  assert.equal(SCHOOL_HELP_SHARE, 0.2);
  assert.equal(needsHelp(school("A", 10, 2)), true);
  assert.equal(needsHelp(school("B", 10, 1)), false);
  assert.equal(needsHelp(school("C", 1, 1)), true);
  assert.equal(needsHelp(school("D", 0, 0)), false);
  assert.equal(needsHelp(school("E", 5, 0)), false);
});

test("escolas acima do limite primeiro, da maior parte com aviso para a menor; as outras por nome", () => {
  const { flagged, others } = schoolsNeedingHelp([school("Zé", 10, 1), school("Beta", 10, 3), school("Alfa", 4, 2), school("Caju", 8, 0)]);
  assert.deepEqual(flagged.map((item) => item.name), ["Alfa", "Beta"]);
  assert.deepEqual(others.map((item) => item.name), ["Caju", "Zé"]);
});

const reading = (trend, reason) => ({ trend, reason });

test("tendência: meta alcançada tem grupo próprio; os grupos seguem a ordem de leitura e somem vazios", () => {
  assert.equal(trendGroupOf(reading("avancando", "meta")), "meta");
  assert.equal(trendGroupOf(reading("avancando", "menos_apoio")), "avancando");
  assert.equal(trendGroupOf(reading("estavel", "sem_avanco")), "estavel");
  assert.equal(trendGroupOf(reading("atencao", "recusas")), "atencao");
  const items = [reading("sem_dados", "poucos"), reading("avancando", "meta"), reading("estavel", "estavel"), reading("avancando", "menos_apoio"), reading("sem_dados", "poucos")];
  const groups = groupByTrend(items, (item) => item);
  assert.deepEqual(groups.map((group) => [group.key, group.items.length]), [["meta", 1], ["avancando", 1], ["estavel", 1], ["sem_dados", 2]]);
  assert.equal(advancingCount(groups), 2);
});

test("frase dos degraus agregados, para o leitor de tela", () => {
  const groups = groupByTrend([reading("avancando", "meta"), reading("estavel", "estavel"), reading("estavel", "sem_avanco"), reading("atencao", "mais_apoio")], (item) => item);
  assert.equal(trendGroupsSentence(groups), "4 objetivos em acompanhamento: 1 com a meta alcançada, 2 estáveis, 1 pede atenção.");
  assert.equal(trendGroupsSentence([]), "Nenhum objetivo em acompanhamento.");
});

test("placar num dia: só conta o que já era verdade naquele dia", () => {
  const now = new Date("2026-12-03T15:00:00-03:00");
  const ago = (days) => new Date(now.getTime() - days * 86_400_000);
  const students = [
    // Estudo concluído há 40 dias (vale para o Censo) e plano ativo desde 60 dias.
    { study: { concludedAt: ago(40), countsForCensus: true }, plans: [{ status: "ativo", createdAt: ago(60), closedAt: null }], records: [ago(2), ago(20)] },
    // Estudo concluído há 5 dias que não vale para o Censo (em avaliação); sem plano.
    { study: { concludedAt: ago(5), countsForCensus: false }, plans: [], records: [ago(16)] },
    // Plano criado há 10 dias; um plano encerrado há 3 dias estava ativo antes.
    { study: null, plans: [{ status: "ativo", createdAt: ago(10), closedAt: null }], records: [] },
    { study: null, plans: [{ status: "encerrado", createdAt: ago(90), closedAt: ago(3) }], records: [ago(30)] },
  ];
  assert.deepEqual(scoreOn(students, now), { censo: 2, estudo: 2, plano: 2, registro: 1 });
  // Há 30 dias: só o primeiro estudo, o primeiro plano e o que seria encerrado depois; só entram registros até aquele dia.
  assert.deepEqual(scoreOn(students, ago(30)), { censo: 2, estudo: 1, plano: 2, registro: 1 });
  // Registro conta nos 14 dias antes do dia, pelo dia de Brasília: há 3 dias, só o de 16 dias atrás; há 7, também o de 20.
  assert.equal(scoreOn(students, ago(3)).registro, 1);
  assert.equal(scoreOn(students, ago(7)).registro, 2);
});

test("placar: a diferença desde o início do período, e nenhuma quando o período não tem início", () => {
  const now = { censo: 3, estudo: 2, plano: 4, registro: 1 };
  assert.deepEqual(scoreChange(now, { censo: 1, estudo: 2, plano: 5, registro: 1 }), { censo: 2, estudo: 0, plano: -1, registro: 0 });
  assert.equal(scoreChange(now, null), null);
});

test("onde agir: uma linha por escola ou turma, as de mais avisos primeiro", () => {
  const student = (label, facts = {}) => ({ group: { key: label, label, detail: null }, study: false, plan: false, recent: false, alerts: [], ...facts });
  const rows = whereToAct([
    student("EMEF Um", { study: true, plan: true, recent: true }),
    student("EMEF Um"),
    student("EMEF Dois", { alerts: ["sem_registro", "plano_vencido"], plan: true }),
    student("EMEF Dois", { alerts: ["sem_registro"] }),
    student("EMEF Dois"),
    student("EMEF Três", { alerts: ["sem_registro"], study: true }),
    student("EMEF Alfa", { alerts: ["plano_vencido"] }),
  ]);
  assert.deepEqual(rows.map((row) => [row.label, row.students, row.study, row.plan, row.recent, row.withAlerts]), [
    ["EMEF Dois", 3, 0, 1, 0, 2],
    ["EMEF Alfa", 1, 0, 0, 0, 1],
    ["EMEF Três", 1, 1, 0, 0, 1],
    ["EMEF Um", 2, 1, 1, 1, 0],
  ]);
  assert.deepEqual(rows[0].byKind, [{ kind: "sem_registro", value: 2 }, { kind: "plano_vencido", value: 1 }]);
  assert.deepEqual(whereToAct([]), []);
});

test("onde agir: com o mesmo número de avisos, primeiro a que tem a maior parte dos estudantes com aviso", () => {
  const group = (label, total) => Array.from({ length: total }, (_, index) => ({ group: { key: label, label, detail: null }, study: false, plan: false, recent: false, alerts: index ? [] : ["sem_registro"] }));
  assert.deepEqual(whereToAct([...group("Grande", 10), ...group("Pequena", 2)]).map((row) => row.label), ["Pequena", "Grande"]);
});

test("muitos objetivos: cada quadrado vale alguns, e o desenho continua do mesmo tamanho", () => {
  assert.equal(squareUnit(0), 1);
  assert.equal(squareUnit(120), 1);
  assert.equal(squareUnit(121), 5);
  assert.equal(squareUnit(601), 10);
  assert.equal(squareUnit(5000), 50);
  const items = Array.from({ length: 12 }, (_, index) => index);
  assert.deepEqual(squaresOf(items, 1), items);
  // De 5 em 5, o do meio de cada grupo; o que sobra também ganha um quadrado.
  assert.deepEqual(squaresOf(items, 5), [2, 7, 11]);
  assert.deepEqual(squaresOf([7], 5), [7]);
  assert.deepEqual(squaresOf([], 5), []);
});
