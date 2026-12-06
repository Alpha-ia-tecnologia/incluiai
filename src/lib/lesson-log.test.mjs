import { test } from "node:test";
import assert from "node:assert/strict";
import { LESSON_DAYS_BACK, LESSON_EDIT_DAYS, accountAuthorRole, asksAttendance, canChangeLesson, lessonDayChoice, defaultObjectiveId, lastLessonTips, lastRecordLabel, lessonDate, lessonDays, lessonLogHref, lessonOutcome, lessonProblems, missingAnswers, objectiveLabels, supportFromInput } from "./lesson-log.ts";

const objective = (id, fields = {}) => ({ id, action: "identificará seu nome entre 5 opções", condition: "com pista visual", criterion: "4 de 5 tentativas", dimension: "leitura", targetSupport: 1, ...fields });
const at = (iso) => new Date(`${iso}T12:00:00-03:00`);

test("rótulo do objetivo: área, ação e apoio da meta, em palavras", () => {
  const labels = objectiveLabels([objective("a"), objective("b", { action: "comunicará três necessidades da rotina escolar", dimension: "comunicacao", targetSupport: 0 })]);
  assert.equal(labels.get("a"), "Leitura · identificará seu nome entre 5 opções · meta Supervisão");
  assert.equal(labels.get("b"), "Comunicação · comunicará três necessidades da rotina escolar · meta Independente");
});

test("rótulo do objetivo: sem o nome do estudante no começo e com a ação longa encurtada na palavra", () => {
  const long = "lerá e escreverá palavras com sílabas simples do campo semântico do futebol durante a roda de conversa";
  const labels = objectiveLabels([objective("a", { action: "Dante identificará o próprio nome" }), objective("b", { action: long, dimension: "escrita" })], "Dante Oliveira");
  assert.equal(labels.get("a"), "Leitura · identificará o próprio nome · meta Supervisão");
  const action = labels.get("b").split(" · ")[1];
  assert.ok(action.endsWith("…") && action.length <= 71 && long.startsWith(action.slice(0, -1)), action);
});

test("rótulo do objetivo: condição e critério só entram quando separam objetivos iguais", () => {
  const labels = objectiveLabels([
    objective("a", { action: "comunicará três necessidades", dimension: "comunicacao", condition: "usando prancha de comunicação" }),
    objective("b", { action: "comunicará três necessidades", dimension: "comunicacao" }),
    objective("c", { action: "comunicará três necessidades", dimension: "comunicacao", criterion: "3 situações diferentes" }),
    objective("d"),
  ]);
  assert.equal(labels.get("a"), "Comunicação · comunicará três necessidades · usando prancha de comunicação · meta Supervisão");
  assert.equal(labels.get("b"), "Comunicação · comunicará três necessidades · com pista visual · 4 de 5 tentativas · meta Supervisão");
  assert.equal(labels.get("c"), "Comunicação · comunicará três necessidades · com pista visual · 3 situações diferentes · meta Supervisão");
  assert.equal(labels.get("d"), "Leitura · identificará seu nome entre 5 opções · meta Supervisão");
});

test("rótulo do objetivo: objetivos idênticos ganham número, e nenhum rótulo se repete", () => {
  const list = [objective("a", { condition: "usando prancha" }), objective("b"), objective("c"), objective("d")];
  const labels = objectiveLabels(list);
  assert.equal(new Set(labels.values()).size, list.length);
  assert.equal(labels.get("b"), "Leitura · identificará seu nome entre 5 opções · com pista visual · meta Supervisão");
  assert.equal(labels.get("c"), `${labels.get("b")} (2)`);
  assert.equal(labels.get("d"), `${labels.get("b")} (3)`);
  assert.equal(objectiveLabels([objective("a"), objective("b", { targetSupport: 0 })]).get("b"), "Leitura · identificará seu nome entre 5 opções · meta Independente");
});

test("objetivo em foco: o pedido do link vale se for um objetivo ativo", () => {
  const objectives = [objective("a"), objective("b")];
  assert.equal(defaultObjectiveId(objectives, [], ["b"]), "b");
  assert.equal(defaultObjectiveId(objectives, [], ["inexistente", "b"]), "b");
  assert.equal(defaultObjectiveId(objectives, [], ["inexistente", null, ""]), "a");
});

test("objetivo em foco: sem pedido, o ativo há mais tempo sem registro; nunca registrado vem antes", () => {
  const objectives = [objective("a"), objective("b"), objective("c")];
  const records = [
    { objectiveId: "a", date: at("2026-11-10") },
    { objectiveId: "b", date: at("2026-11-01") },
    { objectiveId: "b", date: at("2026-11-12") },
    { objectiveId: "c", date: at("2026-11-11") },
    { objectiveId: null, date: at("2026-10-01") },
    { objectiveId: "encerrado", date: at("2026-09-01") },
  ];
  assert.equal(defaultObjectiveId(objectives, records), "a");
  assert.equal(defaultObjectiveId([...objectives, objective("novo")], records), "novo");
  assert.equal(defaultObjectiveId(objectives, [{ objectiveId: "a", date: at("2026-11-10") }, { objectiveId: "b", date: at("2026-11-10") }, { objectiveId: "c", date: at("2026-11-10") }]), "a");
  assert.equal(defaultObjectiveId([], records, ["a"]), "");
});

test("papel no registro: vem da conta para quem dá aula; os outros papéis escolhem", () => {
  assert.equal(accountAuthorRole("professor_aee"), "professor_aee");
  assert.equal(accountAuthorRole("professor_sala"), "professor_sala");
  assert.equal(accountAuthorRole("apoio"), "apoio");
  for (const role of ["coordenacao", "gestao", "secretaria", "familia", "terapeuta", "plataforma", "outro"]) assert.equal(accountAuthorRole(role), "", role);
});

test("problemas do registro: todos de uma vez, na ordem do formulário", () => {
  const all = lessonProblems({ participation: "", supportLevel: Number.NaN, criterionMet: "talvez", authorRole: "  " });
  assert.deepEqual(all.map((problem) => problem.field), ["participation", "supportLevel", "criterionMet", "authorRole"]);
  assert.ok(all.every((problem) => problem.message.endsWith(".")));
  assert.deepEqual(lessonProblems({ participation: "total", supportLevel: 0, criterionMet: "sim", authorRole: "intérprete de Libras" }), []);
  assert.deepEqual(lessonProblems({ participation: "parcial", supportLevel: 6, criterionMet: "nao", authorRole: "familia" }).map((problem) => problem.field), ["supportLevel", "authorRole"]);
  assert.equal(missingAnswers(1), "Para salvar, falta 1 resposta:");
  assert.equal(missingAnswers(3), "Para salvar, faltam 3 respostas:");
});

test("apoio vindo do formulário: vazio não vira Independente", () => {
  assert.ok(Number.isNaN(supportFromInput("")));
  assert.ok(Number.isNaN(supportFromInput(undefined)));
  assert.ok(Number.isNaN(supportFromInput("1.5")));
  assert.equal(supportFromInput("0"), 0);
  assert.equal(supportFromInput(" 5 "), 5);
});

test("último registro em palavras, pelo dia de Brasília", () => {
  const now = at("2026-11-18");
  assert.equal(lastRecordLabel(null, now), "Ainda sem registro");
  assert.equal(lastRecordLabel(new Date("2026-11-18T02:00:00Z"), now), "Último registro ontem");
  assert.equal(lastRecordLabel(at("2026-11-18"), now), "Último registro hoje");
  assert.equal(lastRecordLabel(at("2026-11-13"), now), "Último registro há 5 dias");
});

test("link para registrar a aula de um objetivo", () => {
  assert.equal(lessonLogHref("e1"), "/estudantes/e1/diario");
  assert.equal(lessonLogHref("e1", "o 2"), "/estudantes/e1/diario?objetivo=o%202");
});

const steps = (levels, target = 1, total = levels.length) => ({ lessons: levels.map((level, index) => ({ key: String(index), date: "", dateLong: "", level, participation: "total" })), total, target });

test("depois de salvar: o nível de hoje rumo à meta, com a sequência em palavras", () => {
  assert.deepEqual(lessonOutcome(steps([3, 2, 2, 2])), { reached: false, level: "Instrução verbal", goal: "Supervisão", note: "3ª aula seguida", streak: 3 });
  assert.equal(lessonOutcome(steps([3, 2])).note, "menos apoio que na aula anterior");
  assert.equal(lessonOutcome(steps([2, 3])).note, "mais apoio que na aula anterior");
  assert.equal(lessonOutcome(steps([4])).note, "primeira aula registrada");
  assert.equal(lessonOutcome(steps([2], 1, 30)).note, "", "a mais antiga visível não é a primeira do objetivo");
});

test("depois de salvar: meta alcançada quando o apoio de hoje chega à meta", () => {
  assert.deepEqual(lessonOutcome(steps([2, 1])), { reached: true, level: "Supervisão", goal: "Supervisão", note: "menos apoio que na aula anterior", streak: 1 });
  assert.equal(lessonOutcome(steps([2, 0, 0])).reached, true);
  assert.equal(lessonOutcome(steps([2, 0, 0])).note, "2ª aula seguida");
  assert.equal(lessonOutcome(steps([1], null)).reached, false);
  assert.equal(lessonOutcome(steps([1], null)).goal, null);
  assert.equal(lessonOutcome(steps([])), null);
});

const lesson = (objectiveId, iso, fields = {}) => ({ objectiveId, date: at(iso), recommendation: null, authorName: null, authorRole: "professor_aee", ...fields });

test("o que tentar: a dica da última aula de cada objetivo, com o dia e quem deu a aula", () => {
  const tips = lastLessonTips([
    lesson("a", "2026-11-05", { recommendation: "Manter 4 opções." }),
    lesson("a", "2026-11-12", { recommendation: "Repetir a atividade com menos ajuda", authorName: "Prof.ª Beatriz (AEE)" }),
    lesson(null, "2026-11-10", { recommendation: "Trabalhar em dupla", authorRole: "professor_sala" }),
  ]);
  assert.deepEqual(tips.get("a"), { lead: "Da última aula (12/11, Beatriz)", text: "repetir a atividade com menos ajuda" });
  // Sem objetivo do plano, a chave é vazia; sem o nome gravado, vale o papel.
  assert.deepEqual(tips.get(""), { lead: "Da última aula (10/11, Professor(a) da sala comum)", text: "trabalhar em dupla" });
});

test("o que tentar: a última aula sem dica não traz a de uma aula mais antiga", () => {
  const tips = lastLessonTips([
    lesson("a", "2026-11-12"),
    lesson("a", "2026-11-05", { recommendation: "Manter 4 opções." }),
    lesson("b", "2026-11-12", { recommendation: "  " }),
  ]);
  assert.equal(tips.has("a"), false);
  assert.equal(tips.has("b"), false);
});

test("o que tentar: sigla no começo não vira minúscula", () => {
  const tips = lastLessonTips([lesson("a", "2026-11-12", { recommendation: "PECS com duas figuras" })]);
  assert.equal(tips.get("a").text, "PECS com duas figuras");
});

test("dia da aula: hoje fica com a hora do envio; um dia até 30 para trás, ao meio-dia de Brasília", () => {
  const now = new Date("2026-12-06T21:40:00-03:00");
  assert.equal(LESSON_DAYS_BACK, 30);
  // Sem o campo (jogo, Assistente), a aula é de hoje.
  assert.equal(lessonDate(undefined, now), now);
  assert.equal(lessonDate("2026-12-06", now), now);
  assert.equal(lessonDate("2026-12-05", now).toISOString(), new Date("2026-12-05T12:00:00-03:00").toISOString());
  assert.equal(lessonDate("2026-11-06", now).toISOString(), new Date("2026-11-06T12:00:00-03:00").toISOString());
});

test("dia da aula: vazio, amanhã, mais de 30 dias atrás ou um texto qualquer não valem", () => {
  const now = new Date("2026-12-06T21:40:00-03:00");
  assert.equal(lessonDate("", now), null);
  assert.equal(lessonDate("2026-12-07", now), null);
  assert.equal(lessonDate("2026-11-05", now), null);
  assert.equal(lessonDate("06/12/2026", now), null);
  assert.equal(lessonDate("2026-02-30", now), null);
});

test("dia da aula: hoje e ontem pelo dia de Brasília, e o mais antigo que o calendário aceita", () => {
  // 01h de domingo em UTC ainda é sábado à noite em Brasília.
  assert.deepEqual(lessonDays(new Date("2026-12-07T01:00:00Z")), { today: "2026-12-06", yesterday: "2026-12-05", earliest: "2026-11-06" });
});

test("dia da aula: fora do prazo entra no resumo do que falta, com o motivo", () => {
  const now = new Date("2026-12-06T10:00:00-03:00");
  const answers = { participation: "total", supportLevel: 2, criterionMet: "sim", authorRole: "professor_aee" };
  assert.deepEqual(lessonProblems({ ...answers, lessonDay: "2026-12-04" }, now), []);
  assert.deepEqual(lessonProblems({ ...answers, lessonDay: "2026-12-09" }, now), [{ field: "lessonDay", message: "Escolha o dia da aula: de hoje até 30 dias atrás." }]);
  assert.deepEqual(lessonProblems(answers, now), []);
});

test("corrigir ou excluir: só quem registrou, até 7 dias depois do envio", () => {
  const sent = new Date("2026-12-01T10:00:00-03:00");
  const entry = { authorId: "u1", createdAt: sent };
  assert.equal(LESSON_EDIT_DAYS, 7);
  assert.equal(canChangeLesson(entry, "u1", new Date("2026-12-08T09:59:00-03:00")), true);
  assert.equal(canChangeLesson(entry, "u1", new Date("2026-12-08T10:01:00-03:00")), false);
  assert.equal(canChangeLesson(entry, "u2", new Date("2026-12-02T10:00:00-03:00")), false);
  // Registros antigos, sem autor gravado, não se corrigem.
  assert.equal(canChangeLesson({ authorId: null, createdAt: sent }, "u1", sent), false);
});

test("corrigir: o formulário reabre no dia da aula (Hoje, Ontem ou Outro dia)", () => {
  const days = { today: "2026-12-06", yesterday: "2026-12-05", earliest: "2026-11-06" };
  assert.deepEqual(lessonDayChoice(new Date("2026-12-06T08:00:00-03:00"), days), { choice: "hoje", day: "2026-12-06" });
  assert.deepEqual(lessonDayChoice(new Date("2026-12-05T12:00:00-03:00"), days), { choice: "ontem", day: "2026-12-05" });
  assert.deepEqual(lessonDayChoice(new Date("2026-12-01T12:00:00-03:00"), days), { choice: "outro", day: "2026-12-01" });
});

test("frequência do AEE: a pergunta aparece quando quem pode registrar a frequência escreve como professor(a) do AEE", () => {
  assert.equal(asksAttendance("professor_aee", "professor_aee"), true);
  assert.equal(asksAttendance("coordenacao", "professor_aee"), true);
  assert.equal(asksAttendance("professor_aee", "apoio"), false);
  assert.equal(asksAttendance("professor_sala", "professor_sala"), false);
  assert.equal(asksAttendance("professor_sala", "professor_aee"), false);
});

test("frequência do AEE: com falta ou cancelamento, só o motivo é preciso; sem a pergunta, nada muda", () => {
  const now = new Date("2026-12-06T10:00:00-03:00");
  const empty = { participation: "", supportLevel: Number.NaN, criterionMet: "", authorRole: "professor_aee" };
  assert.deepEqual(lessonProblems({ ...empty, attendance: "falta", reason: "  " }, now), [{ field: "reason", message: "Diga o motivo da falta." }]);
  assert.deepEqual(lessonProblems({ ...empty, attendance: "cancelamento", reason: "" }, now), [{ field: "reason", message: "Diga o motivo do cancelamento." }]);
  assert.deepEqual(lessonProblems({ ...empty, attendance: "falta", reason: "consulta médica" }, now), []);
  assert.deepEqual(lessonProblems({ ...empty, attendance: "falta", reason: "consulta médica", lessonDay: "2026-12-09" }, now).map((problem) => problem.field), ["lessonDay"]);
  assert.deepEqual(lessonProblems({ ...empty, attendance: "realizado" }, now).map((problem) => problem.field), ["participation", "supportLevel", "criterionMet"]);
  assert.deepEqual(lessonProblems({ ...empty, attendance: "talvez" }, now).map((problem) => problem.field), ["attendance", "participation", "supportLevel", "criterionMet"]);
  assert.deepEqual(lessonProblems(empty, now).map((problem) => problem.field), ["participation", "supportLevel", "criterionMet"]);
});
