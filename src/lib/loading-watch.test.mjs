import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOW_MS, STALLED_MS, createLoadingWatch, navigationTarget } from "./loading-watch.ts";

// Relógio na mão: `advance` dispara o que venceu, em ordem.
function setup() {
  let clock = 0;
  let timers = [];
  const watch = createLoadingWatch({
    schedule: (run, ms) => {
      const timer = { at: clock + ms, run };
      timers.push(timer);
      return () => { timers = timers.filter((item) => item !== timer); };
    },
  });
  const advance = (ms) => {
    const until = clock + ms;
    for (;;) {
      const next = timers.filter((item) => item.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers = timers.filter((item) => item !== next);
      clock = next.at;
      next.run();
    }
    clock = until;
  };
  const phase = () => watch.getSnapshot().phase;
  return { watch, advance, phase, pending: () => timers.length };
}

const HERE = "http://escola.test/estudantes?q=ana";
const target = (url) => navigationTarget(url, HERE);

test("quais trocas de rota abrem outra tela da plataforma", () => {
  assert.equal(target("http://escola.test/dossie"), "/dossie");
  assert.equal(target("/estudantes?q=bia"), "/estudantes?q=bia");
  assert.equal(target("/estudantes"), "/estudantes");
  // A mesma tela (só a âncora muda), outro site e arquivo: o endereço não muda aqui, e a barra ficaria presa.
  assert.equal(target("/estudantes?q=ana#lista"), null);
  assert.equal(target("https://www.gov.br/inep"), null);
  assert.equal(target("/api/relatorios/1/pdf"), null);
  assert.equal(target("/modelos/planilha.csv"), null);
});

test("abrir outra tela: barra na hora, aviso de conexão lenta aos 3 s, some quando a tela chega", async () => {
  const { watch, advance, phase, pending } = setup();
  assert.equal(phase(), "quieto");
  watch.navigate("/estudantes", "/dossie");
  assert.deepEqual(watch.getSnapshot(), { phase: "carregando", kind: "pagina", retry: null });
  advance(SLOW_MS - 1);
  assert.equal(phase(), "carregando");
  advance(1);
  assert.equal(phase(), "lento");
  watch.located("/estudantes");
  assert.equal(phase(), "lento");
  watch.located("/dossie");
  assert.equal(phase(), "quieto");
  await Promise.resolve();
  assert.equal(pending(), 0);
});

test("a tela não chega: aos 20 s, oferece tentar de novo, abrindo o endereço por inteiro", () => {
  const { watch, advance } = setup();
  watch.navigate("/estudantes", "/dossie");
  advance(STALLED_MS);
  assert.deepEqual(watch.getSnapshot(), { phase: "parado", kind: "pagina", retry: "/dossie" });
});

test("outro clique recomeça a contagem", () => {
  const { watch, advance, phase } = setup();
  watch.navigate("/estudantes", "/dossie");
  advance(SLOW_MS - 500);
  watch.navigate("/estudantes", "/usuarios");
  advance(SLOW_MS - 500);
  assert.equal(phase(), "carregando");
  advance(500);
  assert.equal(phase(), "lento");
  advance(STALLED_MS);
  assert.equal(watch.getSnapshot().retry, "/usuarios");
});

test("enviar um formulário: barra enquanto envia, aviso aos 3 s, sem 'tentar de novo'", async () => {
  const { watch, advance, phase, pending } = setup();
  const end = watch.send();
  assert.deepEqual(watch.getSnapshot(), { phase: "carregando", kind: "envio", retry: null });
  advance(STALLED_MS * 2);
  assert.deepEqual(watch.getSnapshot(), { phase: "lento", kind: "envio", retry: null });
  end();
  assert.equal(phase(), "quieto");
  await Promise.resolve();
  assert.equal(pending(), 0);
});

test("dois envios ao mesmo tempo: some quando os dois terminam, e terminar duas vezes não atrapalha", () => {
  const { watch, phase } = setup();
  const first = watch.send();
  const second = watch.send();
  first();
  first();
  assert.equal(phase(), "carregando");
  second();
  assert.equal(phase(), "quieto");
});

test("salvar e seguir para outra tela: a barra fica até a tela chegar", () => {
  const { watch, phase } = setup();
  const end = watch.send();
  watch.navigate("/estudantes/1/ppi", "/estudantes/1");
  end();
  assert.equal(watch.getSnapshot().kind, "pagina");
  watch.located("/estudantes/1");
  assert.equal(phase(), "quieto");
});

test("o mesmo endereço escrito de outro jeito (%20 ou +) não conta como tela nova", () => {
  const { watch, phase } = setup();
  assert.equal(navigationTarget("/estudantes?q=ana", "http://escola.test/estudantes?q=ana"), null);
  assert.equal(navigationTarget("/estudantes?q=Ravi%20A", "http://escola.test/estudantes?q=Ravi+A"), null);
  watch.navigate("/estudantes?q=Ravi%20A", "/dossie");
  watch.located("/estudantes?q=Ravi+A");
  assert.equal(phase(), "carregando");
  watch.located("/dossie");
  assert.equal(phase(), "quieto");
});

test("com esqueleto (loading.tsx), o endereço muda na hora: a tela só chegou quando o esqueleto sai", async () => {
  const { watch, advance, phase, pending } = setup();
  watch.navigate("/estudantes", "/dossie");
  const skeletonGone = watch.send("pagina");
  watch.located("/dossie");
  assert.deepEqual(watch.getSnapshot(), { phase: "carregando", kind: "pagina", retry: null });
  advance(SLOW_MS);
  assert.equal(phase(), "lento");
  advance(STALLED_MS);
  assert.deepEqual(watch.getSnapshot(), { phase: "parado", kind: "pagina", retry: "/dossie" });
  skeletonGone();
  assert.equal(phase(), "quieto");
  await Promise.resolve();
  assert.equal(pending(), 0);
});

test("o esqueleto pode aparecer depois de o endereço mudar: a contagem continua de onde estava", () => {
  const { watch, advance, phase } = setup();
  watch.navigate("/estudantes", "/dossie");
  advance(SLOW_MS - 1000);
  watch.located("/dossie");
  const skeletonGone = watch.send("pagina");
  advance(1000);
  assert.equal(phase(), "lento");
  skeletonGone();
  assert.equal(phase(), "quieto");
});
