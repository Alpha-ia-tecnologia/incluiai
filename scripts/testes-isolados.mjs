// Testes de ponta a ponta sempre num banco à parte. Para cada suíte: um banco de
// demonstração novo numa pasta temporária, o build (next start) apontando para ele,
// a suíte e o servidor desligado no fim. O banco do dia a dia (prisma/dev.db) não é
// tocado, e a demonstração não acumula sobras dos testes.
//
//   node scripts/testes-isolados.mjs e2e | playwright | visual | todos [argumentos da suíte]
//
// Antes: npm run build. Porta: PORTA (padrão 3214, a que os testes usam).
// Vários municípios têm um servidor próprio: veja e2e-multimunicipio.mjs.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SUITES = {
  playwright: ["npx", ["playwright", "test"]],
  e2e: [process.execPath, ["e2e-test.mjs"]],
  visual: [process.execPath, ["visual-check.mjs"]],
};
const [suite = "", ...extra] = process.argv.slice(2);
const chosen = suite === "todos" ? Object.keys(SUITES) : [suite];
if (!chosen.every((name) => name in SUITES)) {
  console.error(`\n✗ Diga a suíte: ${[...Object.keys(SUITES), "todos"].join(", ")}.\n`);
  process.exit(1);
}
if (!existsSync(".next/BUILD_ID")) {
  console.error("\n✗ Falta o build: rode npm run build antes.\n");
  process.exit(1);
}

const PORT = process.env.PORTA ?? "3214";
const BASE = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), "incluiedu-testes-"));
const template = join(dir, "demonstracao.db");
const database = join(dir, "testes.db");
// Sem chaves de IA: os testes conferem o caminho sem IA, que não custa nem depende de rede.
const env = { ...process.env, DATABASE_URL: `file:${database}`, SESSION_COOKIE_SECURE: "0", ANTHROPIC_API_KEY: "", DEEPSEEK_API_KEY: "", OPENAI_API_KEY: "" };

async function portBusy() {
  return fetch(`${BASE}/login`).then(() => true, () => false);
}

async function startServer() {
  copyFileSync(template, database);
  const server = spawn("npx", ["next", "start", "-p", PORT], { env, stdio: "ignore", detached: true });
  for (let second = 0; second < 60; second += 1) {
    if (await portBusy()) return server;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  stopServer(server);
  throw new Error(`o servidor não respondeu em ${BASE} em 60 s`);
}

function stopServer(server) {
  try {
    process.kill(-server.pid);
  } catch {
    // Já tinha saído.
  }
}

function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { env: { ...process.env, BASE }, stdio: "inherit" });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

let failed = 0;
try {
  if (await portBusy()) throw new Error(`a porta ${PORT} já está em uso: desligue o servidor que está nela ou escolha outra com PORTA`);
  console.log(`Banco de demonstração para os testes em ${template}`);
  const setup = { env: { ...env, DATABASE_URL: `file:${template}` }, stdio: ["ignore", "ignore", "inherit"] };
  execFileSync(process.execPath, ["scripts/prisma-db.mjs", "tabelas"], setup);
  execFileSync(process.execPath, ["prisma/seed.mjs"], setup);
  execFileSync(process.execPath, ["prisma/seed-resources.mjs"], setup);
  for (const name of chosen) {
    console.log(`\n▶ ${name} em ${BASE}, banco novo`);
    const server = await startServer();
    const [command, args] = SUITES[name];
    const code = await run(command, [...args, ...extra]);
    stopServer(server);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (code !== 0) failed += 1;
    console.log(`${code === 0 ? "✓" : "✗"} ${name}`);
  }
} catch (error) {
  console.error(`\n✗ ${error.message}\n`);
  failed += 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
