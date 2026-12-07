import { test } from "node:test";
import assert from "node:assert/strict";
import { accessDays } from "./access-days.ts";

const log = (when, actor, action, detail, role = "professor_aee") => ({ createdAt: new Date(`2026-12-${when}-03:00`), actor, role, action, detail });

test("acessos: por dia e por pessoa, do mais novo ao mais antigo, sem repetir a mesma página", () => {
  const days = accessDays([
    log("05T09:00:00", "Beatriz", "visualizou", "Resumo"),
    log("06T08:00:00", "Beatriz", "visualizou", "Resumo"),
    log("06T09:00:00", "Ana", "visualizou", "Plano", "coordenacao"),
    log("06T10:00:00", "Beatriz", "editou", "Registro de aula de 05/12"),
    log("06T11:00:00", "Beatriz", "visualizou", "Registro"),
    log("06T12:00:00", "Beatriz", "visualizou", "Resumo"),
  ]);
  assert.deepEqual(days.map((day) => [day.day, day.people.map((person) => [person.actor, person.role, person.actions])]), [
    ["2026-12-06", [
      ["Beatriz", "professor_aee", [{ action: "visualizou", details: ["Resumo", "Registro"] }, { action: "editou", details: ["Registro de aula de 05/12"] }]],
      ["Ana", "coordenacao", [{ action: "visualizou", details: ["Plano"] }]],
    ]],
    ["2026-12-05", [["Beatriz", "professor_aee", [{ action: "visualizou", details: ["Resumo"] }]]]],
  ]);
});

test("acessos: o dia é o de Brasília; sem detalhe, fica só a ação; o mesmo nome em perfis diferentes não se junta", () => {
  const [day, ...rest] = accessDays([
    { createdAt: new Date("2026-12-07T01:30:00Z"), actor: "Agentes de IA", role: "sistema", action: "enviou", detail: null },
    log("06T20:00:00", "Ana", "visualizou", "Plano", "coordenacao"),
    log("06T21:00:00", "Ana", "visualizou", "Plano", "gestao"),
  ]);
  assert.equal(rest.length, 0);
  assert.equal(day.day, "2026-12-06");
  assert.deepEqual(day.people.map((person) => [person.actor, person.role, person.actions]), [
    ["Agentes de IA", "sistema", [{ action: "enviou", details: [] }]],
    ["Ana", "gestao", [{ action: "visualizou", details: ["Plano"] }]],
    ["Ana", "coordenacao", [{ action: "visualizou", details: ["Plano"] }]],
  ]);
});
