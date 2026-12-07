import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, launchChrome, login, newSession, settle, studentHref, until } from "./e2e-support.mjs";
import { DEMO_STUDENTS } from "./prisma/demo-data.mjs";
import { getNavigation } from "./src/lib/navigation.ts";
import { STUDENT_TABS } from "./src/lib/student-tab-list.ts";
import { TEXT_SCALE_KEY } from "./src/lib/text-scale.ts";
import { parseTutorials, tutorialsForRole } from "./src/lib/tutorials-core.ts";
import { sampleFile } from "./src/lib/educacenso.fixture.mjs";

const OUT = process.argv[2] ?? null;
const SCALE = process.env.TEXT_SCALE ?? null;
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TUTORIALS_FILE = fileURLToPath(new URL("./public/tutoriais/tutoriais.json", import.meta.url));
const TUTORIALS = existsSync(TUTORIALS_FILE) ? parseTutorials(JSON.parse(readFileSync(TUTORIALS_FILE, "utf8"))) : [];
const tutorialFor = (role) => tutorialsForRole(TUTORIALS, role)[0]?.id ?? null;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
if (OUT) mkdirSync(OUT, { recursive: true });

const browser = await launchChrome();

async function open(width) {
  const { page, errors } = await newSession(browser, { width, height: 900 });
  if (SCALE) await page.evaluateOnNewDocument((key, value) => localStorage.setItem(key, value), TEXT_SCALE_KEY, SCALE);
  return { page, errors };
}

async function firstLink(page, path, selector, text) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  return page.evaluate((sel, words) => [...document.querySelectorAll(sel)].find((link) => !words || link.textContent.includes(words))?.getAttribute("href") ?? null, selector, text);
}

async function firstMatching(page, path, pattern) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  return page.evaluate((source) => [...document.querySelectorAll("a[href]")].map((link) => link.getAttribute("href")).find((href) => new RegExp(source).test(href)) ?? null, pattern.source);
}

let problems = 0;
const checked = new Set();
const titled = new Map();
async function check(wide, narrow, label, path, expectedStatus = 200) {
  checked.add(path.split("?")[0]);
  const response = await wide.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  await settle(wide.page);
  // Página muito longa não cabe numa captura inteira: fica só a parte de cima.
  if (OUT) await wide.page.screenshot({ path: join(OUT, `${label}.png`), fullPage: true }).catch(() => wide.page.screenshot({ path: join(OUT, `${label}.png`) }));
  // Cada coisa uma vez: no máximo duas garantias e dois "Como ler" à vista em cada tela.
  const repeats = await wide.page.evaluate(() => {
    const assurances = [...document.querySelectorAll("[data-garantia]")].filter((el) => el.checkVisibility()).length;
    const howTo = [...document.querySelectorAll("main details > summary")].filter((el) => el.checkVisibility() && el.textContent.trim().startsWith("Como ler")).length;
    return [...(assurances > 2 ? [`${assurances} garantias`] : []), ...(howTo > 2 ? [`${howTo} "Como ler"`] : [])];
  });
  // Corte: o texto escolhido num seletor cabe nele, e texto com limite de linhas (line-clamp)
  // não parte uma palavra no meio (o calendário mostrava "Pesso / a co…").
  const cuts = await wide.page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d");
    const widthOf = (text, style) => { context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; return context.measureText(text).width; };
    const room = (el, style) => el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const selects = [...document.querySelectorAll("select")].filter((el) => el.checkVisibility() && el.selectedOptions[0]).flatMap((el) => {
      const style = getComputedStyle(el);
      const text = el.selectedOptions[0].textContent.trim();
      // Sem appearance: none, a seta do navegador fica fora do padding.
      return widthOf(text, style) > room(el, style) - (style.appearance === "none" ? 0 : 24) + 1 ? [`seletor "${text.slice(0, 40)}"`] : [];
    });
    const words = [...document.querySelectorAll("main *")].filter((el) => el.checkVisibility() && getComputedStyle(el).webkitLineClamp !== "none").flatMap((el) => {
      const style = getComputedStyle(el);
      const longest = el.textContent.trim().split(/\s+/).reduce((a, b) => (widthOf(b, style) > widthOf(a, style) ? b : a), "");
      return longest && widthOf(longest, style) > room(el, style) + 1 ? [`palavra partida "${longest.slice(0, 20)}"`] : [];
    });
    const all = [...selects, ...words];
    return all.length ? [`${all.slice(0, 3).join(", ")}${all.length > 3 ? ` (+${all.length - 3})` : ""}`] : [];
  });
  // Os menus (<details> com .menu-panel) abrem um de cada vez, como a pessoa usa:
  // abertos todos juntos, um cobre o outro e o axe acusa alvo pequeno que não existe.
  await wide.page.evaluate(() => document.querySelectorAll("details:not(:has(> .menu-panel))").forEach((item) => { item.open = true; }));
  await wide.page.addScriptTag({ path: AXE });
  const violations = await wide.page.evaluate(async (tags) => {
    const run = async (context) => (await window.axe.run(context, { runOnly: { type: "tag", values: tags } })).violations;
    const found = await run(document);
    for (const menu of document.querySelectorAll("details:has(> .menu-panel)")) {
      if (!menu.checkVisibility()) continue;
      menu.open = true;
      found.push(...(await run(menu)));
      menu.open = false;
    }
    const byId = new Map();
    for (const { id, nodes } of found) byId.set(id, [...(byId.get(id) ?? []), ...nodes]);
    return [...byId].map(([id, nodes]) => `${id}(${nodes.length}) ${nodes[0].target.join(" ")}`);
  }, TAGS);
  const h1 = await wide.page.evaluate(() => document.querySelectorAll("h1").length);
  // Título da aba: cada tela tem o seu (o leitor de tela anuncia a troca por ele), com o nome
  // do estudante nas telas da ficha; o login e o 404 ficam com o título da marca.
  const { title, student } = await wide.page.evaluate(() => ({ title: document.title.trim(), student: document.querySelector(".student-head-name")?.textContent.trim() ?? "" }));
  // O endereço final: um endereço antigo que redireciona tem o título da tela aonde leva.
  const pathname = new URL(wide.page.url()).pathname;
  const owner = label.split("_")[0];
  const twin = titled.get(`${owner}|${title}`);
  const titling = expectedStatus !== 200 || label === "login" ? []
    : [...(/^IncluiEdu\b/.test(title) ? [`sem título próprio ("${title}")`] : []),
      ...(twin && twin !== pathname ? [`título repetido de ${twin} ("${title}")`] : []),
      ...(student && !title.includes(student) ? [`sem o nome do estudante ("${title}")`] : [])];
  if (!twin) titled.set(`${owner}|${title}`, pathname);
  // Tipografia: 12 px é só de selo e gráfico (frase, rótulo e título ficam em 14 px ou mais;
  // a carteirinha tem o tamanho do cartão impresso) e o placeholder tem contraste de texto.
  const typography = await wide.page.evaluate(() => {
    const pill = (el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) >= 100;
    const tiny = [...document.querySelectorAll("main :is(p, label, legend, h1, h2, h3, h4)")]
      .filter((el) => el.checkVisibility() && !el.closest(".id-card, .sr-only") && !pill(el) && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 14)
      .map((el) => `"${el.textContent.trim().slice(0, 30)}"`);
    const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const rgba = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
    const luminance = (rgb) => rgb.slice(0, 3).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const backgroundOf = (el) => { for (let node = el; node; node = node.parentElement) { const color = rgba(getComputedStyle(node).backgroundColor); if (color[3] > 0.5) return color; } return [255, 255, 255, 1]; };
    const faint = [...document.querySelectorAll("input[placeholder], textarea[placeholder]")].filter((el) => el.checkVisibility()).flatMap((el) => {
      const bg = backgroundOf(el); const [r, g, b, a] = rgba(getComputedStyle(el, "::placeholder").color);
      const [x, y] = [luminance([r * a + bg[0] * (1 - a), g * a + bg[1] * (1 - a), b * a + bg[2] * (1 - a)]), luminance(bg)].sort((m, n) => n - m);
      const ratio = (x + 0.05) / (y + 0.05);
      return ratio < 4.5 ? [`"${el.placeholder.slice(0, 24)}" ${ratio.toFixed(2)}:1`] : [];
    });
    return [...(tiny.length ? [`texto < 14 px: ${tiny.slice(0, 3).join(", ")}${tiny.length > 3 ? ` (+${tiny.length - 3})` : ""}`] : []), ...(faint.length ? [`placeholder: ${faint.join(", ")}`] : [])];
  });
  await narrow.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  const overflow = await narrow.page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return "";
    return [...document.querySelectorAll("main *")].filter((el) => el.getBoundingClientRect().right > width + 1).slice(0, 2).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`).join(" | ") || "rolagem";
  });
  const status = response?.status() ?? 0;
  const errors = [...wide.errors, ...narrow.errors];
  wide.errors.length = 0;
  narrow.errors.length = 0;
  const bad = violations.length || typography.length || repeats.length || cuts.length || titling.length || overflow || (status >= 400 && status !== expectedStatus) || errors.length || h1 !== 1;
  if (bad) problems += 1;
  console.log(`${bad ? "✗" : "✓"} ${label} [${status}] h1=${h1}${violations.length ? ` axe: ${violations.join(" | ")}` : ""}${typography.length ? ` tipografia: ${typography.join(" | ")}` : ""}${repeats.length ? ` repetição: ${repeats.join(" | ")}` : ""}${cuts.length ? ` corte: ${cuts.join(" | ")}` : ""}${titling.length ? ` título: ${titling.join(" | ")}` : ""}${overflow ? ` 320px: ${overflow}` : ""}${errors.length ? ` erros: ${errors.join(" | ")}` : ""}`);
}

async function signedIn(role) {
  const wide = await open(1280);
  const narrow = await open(320);
  await login(wide.page, role);
  await login(narrow.page, role);
  return { wide, narrow, close: async () => { await wide.page.browserContext().close(); await narrow.page.browserContext().close(); } };
}

const visited = [];
async function account(role, short, paths) {
  const session = await signedIn(role);
  visited.push([role, short]);
  for (const item of await paths(session.wide.page)) {
    if (!item) continue;
    const [label, path, expectedStatus] = item;
    await check(session.wide, session.narrow, `${short}_${label}`, path, expectedStatus);
  }
  await session.close();
}

{
  const wide = await open(1280);
  const narrow = await open(320);
  await check(wide, narrow, "login", "/login");
  await check(wide, narrow, "aviso_privacidade", "/aviso-de-privacidade");
  await check(wide, narrow, "nao-existe", "/endereco-que-nao-existe", 404);
  await wide.page.browserContext().close();
  await narrow.page.browserContext().close();
}

await account("professor_aee", "aee", async (page) => {
  const student = await firstLink(page, "/estudantes", "main a[data-student-link]");
  const resource = await firstLink(page, "/recursos", 'a[href^="/recursos/"]');
  const material = student ? await firstLink(page, `${student}/materiais`, `a[href^="${student}/materiais/"]`) : null;
  const report = student ? await firstLink(page, `${student}/relatorios`, `a[href^="${student}/relatorios/"]`) : null;
  const adapted = student ? await firstLink(page, `${student}/atividades`, `a[href^="${student}/atividades/adaptadas/"]`) : null;
  const tabs = student ? [...STUDENT_TABS.map((tab) => tab.slug), "atividades/dua", "sondagem/aplicar", "dossie/imprimir"].map((slug) => [`estudante${slug ? `_${slug.replaceAll("/", "_")}` : ""}`, `${student}${slug ? `/${slug}` : ""}`]) : [];
  // O primeiro estudante da lista ainda não tem plano: a ficha de Dante mostra os degraus de apoio
  // (cabeçalho, cartões do Resumo, Evolução e Registro) para o axe e a checagem de 320 px.
  const dante = await studentHref(page, DEMO_STUDENTS.dante.name);
  if (!dante) { problems += 1; console.log(`✗ ${DEMO_STUDENTS.dante.name}: estudante não encontrado na lista`); }
  const signature = dante ? ["", "linha-do-tempo", "diario"].map((slug) => [`dante${slug ? `_${slug}` : ""}`, `${dante}${slug ? `/${slug}` : ""}`]) : [];
  return [
    ["inicio", "/"], ["estudantes", "/estudantes"], ["estudantes_registrar", "/estudantes?acao=registrar"], ["estudantes_novo", "/estudantes/novo"], ["jornada", "/jornada"], ["assistente", "/assistente"],
    ["calendario", "/calendario"], ["ajuda", "/ajuda"], ["recursos", "/recursos"], resource && ["recurso", resource],
    ...tabs, ...signature, material && ["material", material], material && ["material_imprimir", `${material}/imprimir`],
    report && ["relatorio", report], report && ["relatorio_imprimir", `${report}/imprimir`],
    ["fechamento", "/estudantes/fechamento"], ["fechamento_imprimir", "/estudantes/fechamento/imprimir"],
    student && ["adaptar", `${student}/atividades/adaptar`], adapted && ["adaptada", adapted], adapted && ["adaptada_imprimir", `${adapted}/imprimir`],
    ["jogos", "/jogos"], ...(student ? [["jogos_estudante", `/jogos?estudante=${student.split("/")[2]}`], ...["memoria", "sequencia", "associacao", "emocoes"].map((game) => [`jogar_${game}`, `/jogar/${game}?estudante=${student.split("/")[2]}&nivel=desafio`])] : []),
    ["planejamento", "/planejamento"], ["conta_seguranca", "/conta/seguranca"], ["avisos", "/avisos"], ["dossie", "/dossie"], ["pilula_sondagem", "/ajuda/pilulas/sondagem"], ["pilula_estudo", "/ajuda/pilulas/estudo-de-caso"], ["pilula_prova", "/ajuda/pilulas/adaptar-prova"], ["estudante_naoexiste", "/estudantes/naoexiste", 404],
    tutorialFor("professor_aee") && ["ajuda_videos", "/ajuda/videos"], tutorialFor("professor_aee") && ["ajuda_video", `/ajuda/videos/${tutorialFor("professor_aee")}`],
  ];
});

await account("professor_sala", "professor", async (page) => {
  const plan = await firstMatching(page, "/planejamento", /^\/planejamento\/[^/?#]+/).then((href) => href?.match(/^\/planejamento\/[^/?#]+/)?.[0]);
  const material = plan ? await firstLink(page, `${plan}/materiais`, `a[href^="${plan}/materiais/"]`) : null;
  const level = plan ? await firstLink(page, `${plan}/niveis`, `a[href^="${plan}/niveis/"]`) : null;
  return [["inicio", "/"], level && ["nivel_imprimir", level], ...(plan ? ["", "/apoios", "/aplicacao", "/materiais", "/niveis", "/historico"].map((tab) => [`planejamento${tab.replaceAll("/", "_")}`, `${plan}${tab}`]) : []), material && ["planejamento_material", material]];
});

await account("coordenacao", "coordenacao", async (page) => {
  const student = await firstLink(page, "/estudantes", "main a[data-student-link]");
  const accountLink = await firstMatching(page, "/usuarios", /^\/usuarios\/(?!(?:nova|importar|convites)$)[^/?#]+$/);
  const censusSchool = await firstLink(page, "/censo", 'main a[href^="/censo/escolas/"]');
  let censusPreview = null;
  if (censusSchool) {
    await page.goto(`${BASE}${censusSchool}`, { waitUntil: "networkidle2" });
    const sample = join(mkdtempSync(join(tmpdir(), "censo-")), "migracao.txt");
    const code = await page.$eval("#escola-inep", (input) => input.value).catch(() => "");
    writeFileSync(sample, code ? sampleFile(2025, { code }) : sampleFile(2025), "latin1");
    await (await page.$('input[type="file"][name="file"]'))?.uploadFile(sample);
    await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Ler o arquivo"))?.click());
    if (await until(page, () => location.pathname.startsWith("/censo/importacoes/"), { timeout: 30000 })) censusPreview = new URL(page.url()).pathname;
  }
  return [["censo", "/censo"], censusSchool && ["censo_escola", censusSchool], censusPreview && ["censo_previa", censusPreview], ["painel", "/painel"], ...["objetivos", "aulas", "atividades", "perfil", "familia", "demandas", "acesso"].map((view) => [`painel_${view}`, `/painel?vista=${view}`]), ["relatorio", "/painel/relatorio"], ["dossie", "/dossie"], ["dossie_pendentes", "/dossie?filtro=pendentes"], ["cadastros", "/cadastros"], ["virada", "/cadastros/virada"], ["completar", "/estudantes/completar"], student && ["cadastro", `${student}/cadastro`], student && ["autorizacao", `${student}/autorizacao`], student && ["copia", `${student}/copia`], ["implantacao", "/cadastros/implantacao"], ["usuarios_importar", "/usuarios/importar"], ["convites", "/usuarios/convites"], ["jornada", "/jornada"], ["estudantes", "/estudantes"], ["estudantes_importar", "/estudantes/importar"], ["usuarios", "/usuarios"], ["usuarios_nova", "/usuarios/nova"], accountLink && ["usuario", accountLink]];
});

await account("secretaria", "secretaria", async (page) => {
  const accountLink = await firstMatching(page, "/usuarios", /^\/usuarios\/(?!(?:nova|importar|convites)$)[^/?#]+$/);
  return [["inicio", "/"], ["painel", "/painel"], ["painel_equipe", "/painel?vista=equipe"], ["painel_demandas", "/painel?vista=demandas"], ["painel_acesso", "/painel?vista=acesso"], ["relatorio", "/painel/relatorio"], ["implantacao", "/cadastros/implantacao"], ["escolas_importar", "/cadastros/importar"], ["usuarios_importar", "/usuarios/importar"], ["convites", "/usuarios/convites"], ["privacidade_acessos", "/privacidade/acessos"], ["privacidade_aviso", "/privacidade/aviso"], ["autorizacoes_configurar", "/configuracoes/autorizacoes"], ["autorizacoes_imprimir", "/autorizacoes/imprimir?modelo=1"], ["configuracao_ia", "/configuracao-ia"], ["avisos", "/avisos"], ["dossie", "/dossie"], ["censo", "/censo"], ["estudantes_importar", "/estudantes/importar"], ["usuarios", "/usuarios"], ["usuarios_nova", "/usuarios/nova"], accountLink && ["usuario", accountLink]];
});

await account("familia", "familia", async (page) => {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  const portal = new URL(page.url()).pathname;
  const material = await firstLink(page, portal, 'a[href*="/materiais/"]');
  const report = await firstLink(page, portal, 'a[href*="/relatorios/"]');
  return [["portal", portal], ["privacidade", `${portal}/privacidade`], ["jornada", "/jornada"], ["conta_seguranca", "/conta/seguranca"], ["avisos", "/avisos"], material && ["material", material], report && ["relatorio", report]];
});

await account("terapeuta", "terapeuta", async () => [["portal", "/terapeuta"], ["jornada", "/jornada"], ["avisos", "/avisos"]]);

for (const [role, short] of visited) {
  const missing = getNavigation(role, ["_"]).filter((item) => !item.href.startsWith("/familia/") && !checked.has(item.href));
  if (!missing.length) continue;
  const session = await signedIn(role);
  for (const item of missing) await check(session.wide, session.narrow, `${short}_${item.href.slice(1).replaceAll("/", "_")}`, item.href);
  await session.close();
}

await browser.close();
console.log(problems ? `\n${problems} tela(s) com problema` : "\nTodas as telas passaram.");
process.exit(problems ? 1 : 0);
