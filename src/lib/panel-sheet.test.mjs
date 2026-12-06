import { test } from "node:test";
import assert from "node:assert/strict";
import { panelSheet } from "./panel-sheet.ts";

test("planilha do painel: números do recorte, ponto e vírgula, aspas quando preciso", () => {
  const sheet = panelSheet({
    scope: "EMEF \"Maria\"; centro",
    updated: "03/12/2026 10:00",
    students: 10,
    censusBacked: 3,
    coverage: [{ label: "Estudo de caso", done: 1 }, { label: "Registro (últimos 14 dias)", done: 0 }],
    score: { since: "01/01/2026", rows: [{ label: "Prontos para o Censo", now: 3, before: 1 }, { label: "Com plano ativo", now: 4, before: 5 }, { label: "Com estudo de caso", now: 1, before: 1 }] },
    alerts: [{ label: "Sem registro", value: 4 }],
    schools: [],
  });
  assert.ok(sheet.startsWith("﻿Painel de indicadores;\"EMEF \"\"Maria\"\"; centro\"\r\n"));
  assert.ok(sheet.includes("Com registro de referência para o Censo;3;10;30%\r\n"));
  assert.ok(sheet.includes("Registro (últimos 14 dias);0;10;0%\r\n"));
  assert.ok(sheet.includes("Sem registro;4\r\n"));
  // O placar com a mesma comparação da tela: agora, no início do período e a diferença.
  // A diferença vai como número (2, não "+2"): a planilha lê "+2" como fórmula e o sinal some.
  assert.ok(sheet.includes("Placar;Agora;Em 01/01/2026;Diferença\r\nProntos para o Censo;3;1;2\r\nCom plano ativo;4;5;-1\r\nCom estudo de caso;1;1;0\r\n"));
  assert.ok(!sheet.includes("14 e 27"));
  assert.ok(!sheet.includes("Escola;"));
  const network = panelSheet({ scope: "Toda a rede", updated: "", students: 0, censusBacked: 0, coverage: [], score: null, alerts: [], schools: [{ name: "EMEF A", students: 5, withAlerts: 1, withoutReference: 2 }] });
  assert.ok(network.includes("Com registro de referência para o Censo;0;0;—"));
  assert.ok(network.includes("Escola;Estudantes;Com aviso;Sem registro de referência\r\nEMEF A;5;1;2\r\n"));
  assert.ok(!network.includes("Placar;"), "todo o histórico: sem início, sem comparação");
});
