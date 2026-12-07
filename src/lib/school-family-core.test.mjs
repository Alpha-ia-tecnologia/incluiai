import { test } from "node:test";
import assert from "node:assert/strict";
import { ANSWERS, MESSAGE_MAX, REPLY_MAX, answerProblem, familyMessages, meetingWhen, messageStatus, readMessage, readReply, toldList, waitsForSchool } from "./school-family-core.ts";

const now = new Date("2026-12-07T10:00:00-03:00");
const at = (text) => new Date(`${text}-03:00`);
const base = { id: "a", text: "Amanhã tem passeio.", meetingAt: null, place: null, canceledAt: null, answer: null, answeredAt: null, answeredBy: null, createdAt: at("2026-12-06T09:00:00") };
const meeting = { ...base, id: "r", text: "", meetingAt: at("2026-12-10T14:00:00"), place: "Sala do AEE" };

test("recado: só o texto; as respostas são curtas", () => {
  assert.deepEqual(readMessage({ kind: "recado", text: "  Amanhã tem passeio.  ", date: "2026-12-10", time: "14:00", place: "Sala" }, now), { text: "Amanhã tem passeio.", meetingAt: null, place: null });
  assert.deepEqual(readMessage({ kind: "recado", text: " ", date: "", time: "", place: "" }, now), { error: "Escreva o recado." });
  assert.equal(MESSAGE_MAX, 500);
  assert.equal(readMessage({ kind: "recado", text: "x".repeat(501), date: "", time: "", place: "" }, now).error, "O recado passa de 500 letras. Deixe só o principal.");
});

test("reunião: dia e hora de Brasília, no futuro; o texto e o lugar são opcionais", () => {
  assert.deepEqual(readMessage({ kind: "reuniao", text: "", date: "2026-12-10", time: "14:00", place: " Sala do AEE " }, now), { text: "", meetingAt: at("2026-12-10T14:00:00"), place: "Sala do AEE" });
  assert.equal(readMessage({ kind: "reuniao", text: "", date: "", time: "14:00", place: "" }, now).error, "Escolha o dia e a hora da reunião.");
  assert.equal(readMessage({ kind: "reuniao", text: "", date: "2026-12-10", time: "25:90", place: "" }, now).error, "Escolha o dia e a hora da reunião.");
  assert.equal(readMessage({ kind: "reuniao", text: "", date: "2026-12-07", time: "09:00", place: "" }, now).error, "Este dia e esta hora já passaram. Escolha outros.");
});

test("a data da reunião como se fala", () => {
  assert.equal(meetingWhen(at("2026-12-10T14:00:00")), "Quinta-feira, 10 de dezembro, às 14:00");
});

test("Ciente vale para o recado; Vou e Não posso ir, para a reunião", () => {
  assert.deepEqual(ANSWERS.recado, ["ciente"]);
  assert.deepEqual(ANSWERS.reuniao, ["vou", "nao_posso"]);
  assert.equal(answerProblem(base, "ciente", now), null);
  assert.equal(answerProblem(meeting, "vou", now), null);
  assert.equal(answerProblem(base, "vou", now), "Escolha uma das respostas do recado.");
  assert.equal(answerProblem(meeting, "ciente", now), "Escolha uma das respostas do recado.");
  assert.equal(answerProblem({ ...meeting, canceledAt: now }, "vou", now), "A escola cancelou esta reunião.");
  assert.equal(answerProblem(meeting, "vou", at("2026-12-11T10:00:00")), "Esta reunião já passou.");
});

test("a escola vê a situação de cada recado", () => {
  assert.deepEqual(messageStatus(base, now), { kind: "todo", label: "Sem resposta" });
  assert.deepEqual(messageStatus({ ...base, answer: "ciente" }, now), { kind: "done", label: "Ciente" });
  assert.deepEqual(messageStatus({ ...meeting, answer: "vou" }, now), { kind: "done", label: "Vai à reunião" });
  // Quem não pode ir pede outra data: é aviso, não confirmação.
  assert.deepEqual(messageStatus({ ...meeting, answer: "nao_posso" }, now), { kind: "warn", label: "Não pode ir" });
  assert.deepEqual(messageStatus({ ...meeting, answer: "vou", canceledAt: now }, now), { kind: "off", label: "Cancelada" });
  assert.deepEqual(messageStatus(meeting, at("2026-12-11T10:00:00")), { kind: "off", label: "Passou sem resposta" });
});

test("a família vê primeiro o que espera resposta, depois a reunião marcada e os recados do mês", () => {
  const old = { ...base, id: "velho", createdAt: at("2026-10-01T09:00:00"), answer: "ciente", answeredAt: at("2026-10-02T09:00:00") };
  const seen = { ...base, id: "lido", createdAt: at("2026-12-01T09:00:00"), answer: "ciente", answeredAt: at("2026-12-02T09:00:00") };
  const going = { ...meeting, id: "vai", answer: "vou", answeredAt: at("2026-12-06T10:00:00") };
  const past = { ...meeting, id: "passou", meetingAt: at("2026-12-01T14:00:00"), createdAt: at("2026-11-20T09:00:00") };
  const canceled = { ...meeting, id: "cancelada", canceledAt: at("2026-12-06T12:00:00") };
  assert.deepEqual(familyMessages([old, seen, going, past, canceled, base], now).map((item) => [item.id, item.waiting]), [["a", true], ["vai", false], ["cancelada", false], ["lido", false]]);
});

test("resposta da escola: curta, uma frase", () => {
  assert.equal(REPLY_MAX, 280);
  assert.deepEqual(readReply("  Que bom! Vamos usar na aula. "), { reply: "Que bom! Vamos usar na aula." });
  assert.equal(readReply("").error, "Escreva a resposta.");
  assert.equal(readReply("x".repeat(281)).error, "A resposta passa de 280 letras. Deixe só o principal.");
});

test("o que a família contou: conquistas, atividades de casa e a pergunta da semana numa lista só, do mais novo", () => {
  const notes = [
    { id: "n1", date: at("2026-12-01T09:00:00"), note: "Fizemos em casa a atividade “Rótulos”.", author: "Família", seenAt: null, seenBy: null, reply: null },
    { id: "n2", date: at("2026-12-05T09:00:00"), note: "Pediu água sem gritar.", author: "Mãe", seenAt: at("2026-12-06T09:00:00"), seenBy: "Marta", reply: "Que bom!" },
  ];
  const checkIns = [{ id: "c1", createdAt: at("2026-12-03T09:00:00"), answers: ["Dormiu bem", "Comeu bem"], note: "Está animado.", authorName: "Carla", seenAt: null, seenBy: null, reply: null }];
  const list = toldList(notes, checkIns);
  assert.deepEqual(list.map((item) => [item.kind, item.id, item.text, item.author]), [
    ["conquista", "n2", "Pediu água sem gritar.", "Mãe"],
    ["semana", "c1", "Dormiu bem, Comeu bem. Está animado.", "Carla"],
    ["conquista", "n1", "Fizemos em casa a atividade “Rótulos”.", "Família"],
  ]);
  assert.equal(list[0].reply, "Que bom!");
  assert.equal(list.filter((item) => !item.seenAt).length, 2);
});

test("espera o visto da escola só o que a família contou no último mês", () => {
  const told = { date: at("2026-12-01T09:00:00"), seenAt: null };
  assert.equal(waitsForSchool(told, now), true);
  assert.equal(waitsForSchool({ ...told, seenAt: now }, now), false);
  assert.equal(waitsForSchool({ ...told, date: at("2026-10-01T09:00:00") }, now), false);
});
