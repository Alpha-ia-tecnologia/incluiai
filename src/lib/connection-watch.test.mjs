import { test } from "node:test";
import assert from "node:assert/strict";
import { BACK_MS, RETRY_MS, createConnectionWatch, leavesPage } from "./connection-watch.ts";

// Relógio e rede na mão: `network.up` é o que o servidor responde; `advance` dispara o que venceu, em ordem.
function setup() {
  let clock = 0;
  let timers = [];
  const network = { up: true, pings: 0 };
  const watch = createConnectionWatch({
    ping: async () => {
      network.pings += 1;
      if (!network.up) throw new TypeError("Failed to fetch");
      return true;
    },
    schedule: (run, ms) => {
      const timer = { at: clock + ms, run };
      timers.push(timer);
      return () => { timers = timers.filter((item) => item !== timer); };
    },
  });
  const flush = async () => { for (let turn = 0; turn < 5; turn += 1) await Promise.resolve(); };
  const advance = async (ms) => {
    const until = clock + ms;
    for (;;) {
      const next = timers.filter((item) => item.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers = timers.filter((item) => item !== next);
      clock = next.at;
      next.run();
      await flush();
    }
    clock = until;
  };
  const suspect = async () => { watch.check(); await flush(); };
  return { watch, network, advance, suspect, flush, phase: () => watch.getSnapshot().phase, pending: () => timers.length };
}

test("uma falha com o servidor respondendo não avisa", async () => {
  const { suspect, phase, pending } = setup();
  await suspect();
  assert.equal(phase(), "ligada");
  assert.equal(pending(), 0);
});

test("sem resposta do servidor, avisa e continua tentando até a conexão voltar", async () => {
  const { watch, network, advance, suspect, phase, pending } = setup();
  const seen = [];
  watch.subscribe(() => seen.push(watch.getSnapshot().phase));
  network.up = false;
  await suspect();
  assert.equal(phase(), "caiu");
  await advance(RETRY_MS * 3);
  assert.equal(phase(), "caiu");
  assert.equal(network.pings, 4);
  network.up = true;
  await advance(RETRY_MS);
  assert.equal(phase(), "voltou");
  await advance(BACK_MS);
  assert.equal(phase(), "ligada");
  assert.equal(pending(), 0);
  assert.deepEqual(seen, ["caiu", "voltou", "ligada"]);
});

test("várias falhas ao mesmo tempo perguntam uma vez só", async () => {
  const { watch, network, flush, pending } = setup();
  network.up = false;
  watch.check();
  watch.check();
  watch.check();
  await flush();
  assert.equal(network.pings, 1);
  assert.equal(pending(), 1);
});

test("um toque sem internet é segurado, e a conexão é conferida na hora", async () => {
  const { watch, network, suspect, flush, phase } = setup();
  assert.equal(watch.attempt(), false, "com internet, segue");
  network.up = false;
  await suspect();
  assert.equal(watch.getSnapshot().tried, false);
  const before = network.pings;
  assert.equal(watch.attempt(), true);
  await flush();
  assert.equal(network.pings, before + 1);
  assert.equal(watch.getSnapshot().tried, true);
  network.up = true;
  assert.equal(watch.attempt(), true, "ainda não sabia que voltou");
  await flush();
  assert.equal(phase(), "voltou");
  assert.equal(watch.getSnapshot().tried, true, "o aviso diz que já pode tentar de novo");
  assert.equal(watch.attempt(), false);
});

test("a conexão que cai de novo logo depois de voltar mostra o aviso outra vez", async () => {
  const { network, advance, suspect, phase, flush, watch } = setup();
  network.up = false;
  await suspect();
  watch.attempt();
  await flush();
  network.up = true;
  await advance(RETRY_MS);
  assert.equal(phase(), "voltou");
  network.up = false;
  await suspect();
  assert.deepEqual(watch.getSnapshot(), { phase: "caiu", tried: false });
  await advance(BACK_MS);
  assert.equal(phase(), "caiu");
});

const HERE = "http://escola.test/estudantes?q=ana";
test("quais links tirariam a pessoa desta tela", () => {
  const leaves = (href, rest = {}) => leavesPage({ href, ...rest }, HERE);
  assert.equal(leaves("/dossie"), true);
  assert.equal(leaves("https://www.gov.br/inep"), true);
  assert.equal(leaves("/estudantes?q=ana"), true, "recarregar");
  assert.equal(leaves("/estudantes?q=ana#lista"), false, "âncora da própria tela");
  assert.equal(leaves("/dossie", { target: "_blank" }), false, "outra aba");
  assert.equal(leaves("/api/planilha", { download: true }), false);
  assert.equal(leaves("tel:+559899990000"), false);
  assert.equal(leaves("mailto:escola@exemplo.br"), false);
});
