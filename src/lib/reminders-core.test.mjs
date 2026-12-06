import { test } from "node:test";
import assert from "node:assert/strict";
import { REMINDER_GAP_DAYS, chooseReminder, nextDailyRun, nextWeeklyRun, reminderCandidates, weeklySummaryEmail } from "./reminders-core.ts";

const NOW = new Date("2026-11-18T09:00:00-03:00");
const day = (offset) => new Date(NOW.getTime() + offset * 86_400_000);
const facts = (fields = {}) => ({ id: "s1", name: "Ravi Almeida", plan: { id: "p1", reviewDate: day(60) }, alerts: [], reassessDue: null, profileReviewedAt: day(-10), ...fields });
const topics = (fields) => reminderCandidates(facts(fields), NOW).map((item) => item.topic);
const only = (fields) => {
  const items = reminderCandidates(facts(fields), NOW);
  assert.equal(items.length, 1, JSON.stringify(items));
  return items[0];
};

test("revisão do plano: 14 dias antes (até faltarem 4), 3 dias antes e no dia", () => {
  assert.deepEqual(topics({ plan: { id: "p1", reviewDate: day(15) } }), []);
  const far = only({ plan: { id: "p1", reviewDate: day(14) } });
  assert.equal(far.topic, "revisao-14");
  assert.equal(far.title, "A revisão do plano de Ravi é em 14 dias, em 02/12.");
  assert.equal(far.href, "/estudantes/s1/ppi#revisao");
  assert.equal(only({ plan: { id: "p1", reviewDate: day(4) } }).topic, "revisao-14");
  assert.equal(only({ plan: { id: "p1", reviewDate: day(3) } }).title, "A revisão do plano de Ravi é em 3 dias, em 21/11.");
  assert.equal(only({ plan: { id: "p1", reviewDate: day(1) } }).title, "A revisão do plano de Ravi é amanhã, em 19/11.");
  const today = only({ plan: { id: "p1", reviewDate: day(0) } });
  assert.equal(today.topic, "revisao-0");
  assert.equal(today.title, "A revisão do plano de Ravi é hoje.");
  // Vencida já está nas pendências e no Resumo: não vira lembrete.
  assert.deepEqual(topics({ plan: { id: "p1", reviewDate: day(-1) } }), []);
  assert.deepEqual(topics({ plan: null }), []);
});

test("cada lembrete tem uma chave própria: a mesma situação não se repete; outra data, outro lembrete", () => {
  const first = only({ plan: { id: "p1", reviewDate: day(10) } });
  assert.equal(reminderCandidates(facts({ plan: { id: "p1", reviewDate: day(10) } }), day(1))[0].key, first.key);
  assert.notEqual(only({ plan: { id: "p1", reviewDate: day(12) } }).key, first.key);
  assert.notEqual(only({ plan: { id: "p2", reviewDate: day(10) } }).key, first.key);
  assert.notEqual(only({ plan: { id: "p1", reviewDate: day(3) } }).key, first.key);
});

test("AEE: faltas seguidas e dias sem atendimento, com o nome do estudante", () => {
  const absences = only({ alerts: [{ kind: "faltas_seguidas", message: "Faltou às 3 últimas aulas do AEE.", since: day(0) }] });
  assert.equal(absences.topic, "faltas");
  assert.equal(absences.title, "Ravi faltou às 3 últimas aulas do AEE.");
  assert.equal(absences.href, "/estudantes/s1/atendimentos-aee");
  const gap = only({ alerts: [{ kind: "sem_atendimento", message: "Sem atendimento no AEE há 15 dias.", since: day(-15) }] });
  assert.equal(gap.topic, "sem-atendimento");
  assert.equal(gap.title, "Ravi está sem atendimento no AEE há 15 dias.");
  // Outros avisos do Resumo não viram lembrete.
  assert.deepEqual(topics({ alerts: [{ kind: "sem_registro", message: "Sem registro há 20 dias.", since: day(-20) }] }), []);
});

test("sondagem vencida e perfil sem revisão há 90 dias", () => {
  assert.deepEqual(topics({ reassessDue: day(1) }), []);
  assert.equal(only({ reassessDue: day(0) }).title, "A sondagem de Ravi vence hoje.");
  const late = only({ reassessDue: day(-6) });
  assert.equal(late.topic, "sondagem");
  assert.equal(late.title, "A sondagem de Ravi venceu em 12/11.");
  assert.equal(late.href, "/estudantes/s1/sondagem");
  assert.deepEqual(topics({ profileReviewedAt: day(-89) }), []);
  const profile = only({ profileReviewedAt: day(-90) });
  assert.equal(profile.topic, "perfil");
  assert.equal(profile.title, "O perfil de Ravi não é revisto desde 20/08.");
  assert.equal(profile.href, "/estudantes/s1/perfil");
});

test("a ordem diz o que vem primeiro quando há mais de um", () => {
  assert.deepEqual(topics({
    plan: { id: "p1", reviewDate: day(10) },
    alerts: [{ kind: "sem_atendimento", message: "Sem atendimento no AEE há 15 dias.", since: day(-15) }, { kind: "faltas_seguidas", message: "Faltou às 3 últimas aulas do AEE.", since: day(-1) }],
    reassessDue: day(-3),
    profileReviewedAt: day(-100),
  }), ["faltas", "sem-atendimento", "revisao-14", "sondagem", "perfil"]);
  assert.deepEqual(topics({ plan: { id: "p1", reviewDate: day(2) }, alerts: [{ kind: "faltas_seguidas", message: "Faltou às 3 últimas aulas do AEE.", since: day(-1) }] }), ["revisao-3", "faltas"]);
});

test("no máximo um lembrete por estudante a cada 7 dias; o do dia da revisão passa sempre", () => {
  const candidates = reminderCandidates(facts({ plan: { id: "p1", reviewDate: day(10) }, reassessDue: day(-3) }), NOW);
  assert.equal(chooseReminder(candidates, { sent: [], lastAt: null }, NOW)?.topic, "revisao-14");
  // O primeiro já foi: vem o seguinte, se a semana já passou.
  assert.equal(chooseReminder(candidates, { sent: [candidates[0].key], lastAt: day(-REMINDER_GAP_DAYS) }, NOW)?.topic, "sondagem");
  assert.equal(chooseReminder(candidates, { sent: [candidates[0].key], lastAt: day(-REMINDER_GAP_DAYS + 1) }, NOW), null);
  assert.equal(chooseReminder(candidates, { sent: candidates.map((item) => item.key), lastAt: day(-30) }, NOW), null);
  const dayOf = reminderCandidates(facts({ plan: { id: "p1", reviewDate: day(0) }, reassessDue: day(-3) }), NOW);
  assert.equal(chooseReminder(dayOf, { sent: [], lastAt: day(-1) }, NOW)?.topic, "revisao-0");
  assert.equal(chooseReminder(dayOf, { sent: [dayOf[0].key], lastAt: day(0) }, NOW), null);
});

test("agenda: todo dia às 7h de Brasília; o resumo, às segundas às 7h", () => {
  assert.equal(nextDailyRun(new Date("2026-11-18T06:59:00-03:00")).toISOString(), new Date("2026-11-18T07:00:00-03:00").toISOString());
  assert.equal(nextDailyRun(new Date("2026-11-18T07:00:00-03:00")).toISOString(), new Date("2026-11-19T07:00:00-03:00").toISOString());
  assert.equal(nextDailyRun(new Date("2026-11-18T23:30:00-03:00")).toISOString(), new Date("2026-11-19T07:00:00-03:00").toISOString());
  // 18/11/2026 é quarta; 23/11, segunda.
  assert.equal(nextWeeklyRun(new Date("2026-11-18T09:00:00-03:00")).toISOString(), new Date("2026-11-23T07:00:00-03:00").toISOString());
  assert.equal(nextWeeklyRun(new Date("2026-11-23T06:00:00-03:00")).toISOString(), new Date("2026-11-23T07:00:00-03:00").toISOString());
  assert.equal(nextWeeklyRun(new Date("2026-11-23T07:00:00-03:00")).toISOString(), new Date("2026-11-30T07:00:00-03:00").toISOString());
});

test("resumo semanal por e-mail: só contagens, sem nome de estudante, e nada quando não há pendência", () => {
  const due = [
    { title: "Revisão do plano vencida", subject: "Ravi Almeida", count: null, crossed: true },
    { title: "Sondagem vencida", subject: "Dante Souza", count: null, crossed: true },
    { title: "Perfil sem revisão", subject: "Ravi Almeida", count: null, crossed: false },
    { title: "Estudantes com revisão vencida", subject: null, count: 4, crossed: true },
  ];
  const email = weeklySummaryEmail(due, "https://codo.incluiedu.com.br/");
  assert.equal(email.subject, "IncluiEdu: o resumo da sua semana");
  assert.ok(email.text.includes("Há 7 pendências na sua lista, 6 com o prazo vencido."), email.text);
  assert.ok(email.text.includes("https://codo.incluiedu.com.br/"), email.text);
  assert.ok(email.text.includes("Este e-mail não traz nomes de estudantes."), email.text);
  assert.ok(!/Ravi|Dante|Sondagem|Revisão/.test(email.text), email.text);
  assert.ok(weeklySummaryEmail([{ title: "Perfil sem revisão", subject: "Ravi", count: null, crossed: false }], "https://x/").text.includes("Há 1 pendência na sua lista, nenhuma com o prazo vencido."));
  assert.equal(weeklySummaryEmail([], "https://x/"), null);
  // Sem endereço conhecido (sem APP_URL), o e-mail sai sem link quebrado.
  const plain = weeklySummaryEmail(due, null).text;
  assert.ok(plain.includes("Para ver quais são, entre na plataforma.") && !plain.includes("null") && !plain.includes("http"), plain);
});
