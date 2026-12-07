import { test } from "node:test";
import assert from "node:assert/strict";
import { agreementStatus, meetingSummary, readMeeting } from "./meetings-core.ts";

const TODAY = "2026-12-07";
const input = { date: "2026-12-04", participants: "Família; AEE", agreed: "Trazer a prancha de casa.", step: "", owner: "", due: "" };
const fieldsOf = (result) => result.problems?.map((problem) => problem.field);

test("reunião: dia, quem participou e o que foi combinado; o próximo passo é opcional", () => {
  assert.deepEqual(readMeeting(input, TODAY), { data: { date: "2026-12-04", participants: ["Família", "AEE"], agreed: "Trazer a prancha de casa.", step: null } });
  assert.deepEqual(fieldsOf(readMeeting({ ...input, date: "", participants: " ; ", agreed: " " }, TODAY)), ["date", "participants", "agreed"]);
});

test("reunião que ainda não aconteceu não se registra", () => {
  const result = readMeeting({ ...input, date: "2026-12-08" }, TODAY);
  assert.deepEqual(fieldsOf(result), ["date"]);
  assert.match(result.problems[0].message, /ainda não aconteceu/);
  assert.equal(readMeeting({ ...input, date: TODAY }, TODAY).problems, undefined);
});

test("próximo passo: precisa de responsável e de data, que não é antes da reunião", () => {
  const step = { ...input, step: "Comprar o velcro", owner: "Beatriz", due: "2026-12-10" };
  assert.deepEqual(readMeeting(step, TODAY).data.step, { text: "Comprar o velcro", owner: "Beatriz", due: "2026-12-10" });
  assert.deepEqual(fieldsOf(readMeeting({ ...step, owner: "", due: "" }, TODAY)), ["owner", "due"]);
  assert.deepEqual(fieldsOf(readMeeting({ ...step, due: "2026-12-03" }, TODAY)), ["due"]);
  assert.deepEqual(fieldsOf(readMeeting({ ...step, step: "" }, TODAY)), ["step"]);
});

test("próximo passo: só a data, sem passo nem responsável, é sobra do formulário", () => {
  assert.equal(readMeeting({ ...input, due: "2026-12-10" }, TODAY).data.step, null);
});

const at = (iso) => new Date(`${iso}T12:00:00-03:00`);
const now = at(TODAY);
const row = (fields) => ({ nextStep: "Comprar o velcro", nextDue: at("2026-12-20"), doneAt: null, ...fields });

test("situação do combinado: no prazo, perto, vencido e feito", () => {
  assert.equal(agreementStatus(row({ nextStep: null, nextDue: null }), now), null);
  assert.deepEqual(agreementStatus(row({}), now), { kind: "soon", label: "Até 20/12" });
  assert.deepEqual(agreementStatus(row({ nextDue: at("2026-12-08") }), now), { kind: "warn", label: "Vence amanhã" });
  assert.deepEqual(agreementStatus(row({ nextDue: at("2026-12-07") }), now), { kind: "warn", label: "Vence hoje" });
  assert.deepEqual(agreementStatus(row({ nextDue: at("2026-12-05") }), now), { kind: "late", label: "Venceu há 2 dias" });
  assert.deepEqual(agreementStatus(row({ nextDue: at("2026-12-05"), doneAt: at("2026-12-06") }), now), { kind: "done", label: "Feito em 06/12" });
});

test("resumo da reunião para a linha do tempo", () => {
  assert.equal(meetingSummary({ participants: '["Família","AEE"]', agreed: "Trazer a prancha.", nextStep: null, nextOwner: null, nextDue: null }), "Com Família e AEE. Trazer a prancha.");
  assert.equal(meetingSummary({ participants: '["Família"]', agreed: "Trazer a prancha", nextStep: "Comprar o velcro", nextOwner: "Beatriz", nextDue: at("2026-12-10") }), "Com Família. Trazer a prancha. Próximo passo: Comprar o velcro (Beatriz, até 10/12).");
});
