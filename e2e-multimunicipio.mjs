// Suite E2E de vários municípios — Chrome instalado via puppeteer-core.
// Roda contra um build com PLATFORM_DOMAIN (padrão: localhost) na porta 3214,
// com o banco da plataforma preparado por `npm run db:plataforma` (conta
// plataforma@incluiedu.test e o município "demo" com os dados de demonstração):
//   PLATFORM_DOMAIN=localhost DATABASE_URL="file:./e2e-plataforma.db" MUNICIPIO_DATABASE_URL="file:./{banco}.db" \
//     SESSION_COOKIE_SECURE=0 npx next start -p 3214
//   node e2e-multimunicipio.mjs
// Variáveis: E2E_DOMAIN (localhost), E2E_PORT (3214), CHROME_PATH. Para conferir a senha por e-mail, o
// servidor sobe com SMTP_URL=smtp://127.0.0.1:2526 EMAIL_FROM=incluiedu@teste.local, e a suíte com
// E2E_SMTP_PORT=2526 (ela mesma recebe as mensagens).
import { createRequire } from "node:module";
import { join } from "node:path";
import { clickByText, fill, launchChrome, login, newSession as openSession, report, startMailbox, studentHref, textOf, until } from "./e2e-support.mjs";
import { DEMO_ACCOUNTS, DEMO_STUDENTS, PLATFORM_DEMO_ACCOUNT } from "./prisma/demo-data.mjs";
import { SESSION_COOKIE } from "./src/lib/session-core.ts";
import { TEMPORARY_PASSWORD_PATTERN } from "./src/lib/accounts-core.ts";

const DOMAIN = process.env.E2E_DOMAIN ?? "localhost";
const PORT = process.env.E2E_PORT ?? "3214";
const origin = (label) => `http://${label ? `${label}.` : ""}${DOMAIN}:${PORT}`;
const ADMIN = origin("admin");
const DEMO = origin("demo");
const STAMP = Date.now().toString(36).slice(-6);
const SLUG = `e2e-${STAMP}`;
const CITY = origin(SLUG);
const CITY_NAME = `Vila Teste ${STAMP.toUpperCase()}`;
const ADMIN_EMAIL = `secretaria@${SLUG}.test`;
const PRIMARY = "#1d5f3a";
const MENU = "#2a1650";
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const { check, finish } = report();
const mailbox = process.env.E2E_SMTP_PORT ? await startMailbox(Number(process.env.E2E_SMTP_PORT)) : null;

const browser = await launchChrome({ args: [`--host-resolver-rules=MAP *.${DOMAIN} 127.0.0.1, MAP ${DOMAIN} 127.0.0.1`] });
const newSession = () => openSession(browser, { width: 1280, height: 900 });
const pathOf = (page) => new URL(page.url()).pathname;
const headingOf = (page) => page.$eval("h1", (h1) => h1.textContent.trim()).catch(() => null);
const isSession = (cookie) => cookie.name === SESSION_COOKIE;

// Regras do visual-check: axe (WCAG 2.2 AA), um h1, sem rolagem horizontal a 320 px.
async function audit(label, url, cookies = []) {
  const wide = await newSession();
  const narrow = await newSession();
  if (cookies.length) {
    await wide.page.setCookie(...cookies);
    await narrow.page.setCookie(...cookies);
  }
  await narrow.page.setViewport({ width: 320, height: 800 });
  await wide.page.goto(url, { waitUntil: "networkidle2" });
  await wide.page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
  await wide.page.addScriptTag({ path: AXE });
  const violations = await wide.page.evaluate(async (tags) => (await window.axe.run(document, { runOnly: { type: "tag", values: tags } })).violations.map((v) => `${v.id}(${v.nodes.length}) ${v.nodes[0].target.join(" ")}`), TAGS);
  const h1 = await wide.page.evaluate(() => document.querySelectorAll("h1").length);
  await narrow.page.goto(url, { waitUntil: "networkidle2" });
  const overflow = await narrow.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  const errors = [...wide.errors, ...narrow.errors];
  check(`acessibilidade: ${label}`, !violations.length && h1 === 1 && !overflow && !errors.length, JSON.stringify({ url: wide.page.url(), violations, h1, overflow, errors }));
  await wide.ctx.close();
  await narrow.ctx.close();
}

let adminCookies = [];
let cityTemp = "";

// ---------- 1. Endereços fora dos municípios ----------
{
  const { ctx, page } = await newSession();
  for (const base of [origin(""), origin("www")]) {
    await page.goto(`${base}/login`, { waitUntil: "networkidle2" });
    check(`página neutra em ${new URL(base).host}`, (await textOf(page)).includes("Entre pelo endereço do seu município") && !(await page.$("#email")));
  }
  await page.goto(`${origin("nao-existe")}/login`, { waitUntil: "networkidle2" });
  check("município não cadastrado: aviso, sem formulário", (await textOf(page)).includes("Nenhum município usa este endereço") && !(await page.$("#email")));
  const api = await page.evaluate(async () => (await fetch("/api/bncc")).status);
  check("município não cadastrado: rota da API responde 404", api === 404, `status=${api}`);
  await ctx.close();
}

// ---------- 2. Área da plataforma: só o painel e o login ----------
{
  const { ctx, page } = await newSession();
  await page.goto(`${ADMIN}/`, { waitUntil: "networkidle2" });
  check("admin: / leva ao login do painel", pathOf(page) === "/login" && (await textOf(page)).includes("Administração da plataforma"), page.url());
  await page.goto(`${ADMIN}/estudantes`, { waitUntil: "networkidle2" });
  check("admin: telas do município não abrem", !pathOf(page).startsWith("/estudantes"), page.url());
  await login(page, "secretaria", { base: ADMIN });
  check("admin: conta de município não entra", pathOf(page) === "/login" && (await textOf(page)).includes("E-mail ou senha inválidos"), page.url());
  await ctx.close();
}

// ---------- 3. Login da plataforma: e-mail e senha abrem o painel ----------
{
  const { ctx, page, errors } = await newSession();
  await login(page, PLATFORM_DEMO_ACCOUNT.email, { base: ADMIN });
  const panel = await until(page, () => location.pathname === "/plataforma");
  check("plataforma: a senha abre o painel, sem as duas etapas", panel && (await textOf(page)).includes("Municípios"), page.url());
  check("plataforma: o município demo aparece na lista", (await textOf(page)).includes(`demo.${DOMAIN}`));
  check("plataforma: o painel não tem personagens", !(await page.$('img[src*="characters"]')));
  adminCookies = (await page.cookies()).filter(isSession);

  // ---------- 4. Novo município com logo ----------
  await page.goto(`${ADMIN}/plataforma/novo`, { waitUntil: "networkidle2" });
  await page.type('input[name="name"]', CITY_NAME);
  const suggested = await page.$eval('input[name="slug"]', (input) => input.value);
  check("novo município: endereço sugerido pelo nome", suggested === `vila-teste-${STAMP}`, suggested);
  await fill(page, 'input[name="slug"]', SLUG);
  const network = await page.$eval('input[name="networkName"]', (input) => input.value);
  check("novo município: nome da rede sugerido", network === `Secretaria Municipal de Educação de ${CITY_NAME}`, network);
  await page.select('select[name="uf"]', "MG");
  const file = await page.$('input[type="file"][name="logo"]');
  await file.uploadFile(join(process.cwd(), "e2e-fixtures", "logo-municipio.png"));
  await until(page, () => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Sugerir cores pelo logo") && !b.disabled), { timeout: 10000 });
  await clickByText(page, "Sugerir cores pelo logo");
  check("novo município: sugere as cores pelo logo", await until(page, () => /Sugestão (da IA|pela regra)/.test(document.body.innerText), { timeout: 90000 }));
  await fill(page, 'input[aria-label="Cor principal, código hexadecimal"]', PRIMARY);
  await fill(page, 'input[aria-label="Cor do menu, código hexadecimal"]', MENU);
  const chosen = await page.evaluate(() => ({ primary: document.querySelector('input[name="primaryColor"]')?.value, menu: document.querySelector('input[name="menuColor"]')?.value, source: document.querySelector('input[name="colorSource"]')?.value }));
  check("novo município: cores escolhidas à mão", chosen.primary === PRIMARY && chosen.menu === MENU && chosen.source === "manual", JSON.stringify(chosen));
  await page.type('input[name="adminName"]', "Secretaria de Teste");
  await page.type('input[name="adminEmail"]', ADMIN_EMAIL);
  await clickByText(page, "Cadastrar e preparar o ambiente");
  await until(page, () => Boolean(document.querySelector("#senha-temporaria")), { timeout: 180000 });
  const temp = (await page.$eval("#senha-temporaria", (item) => item.textContent).catch(() => "")).trim();
  const address = await page.$eval("#endereco-municipio", (link) => link.getAttribute("href")).catch(() => "");
  check("novo município: ambiente pronto com senha temporária", TEMPORARY_PASSWORD_PATTERN.test(temp), `senha=${temp} ${(await textOf(page)).slice(0, 300)}`);
  check("novo município: mostra o endereço", address === CITY, address);
  await page.goto(`${ADMIN}/plataforma`, { waitUntil: "networkidle2" });
  const card = await page.evaluate((name) => [...document.querySelectorAll("li")].find((item) => item.textContent.includes(name))?.innerText ?? "", CITY_NAME);
  check("novo município: na lista, ativo, com as cores", card.includes("Ativo") && card.includes(PRIMARY) && card.includes(MENU), card);
  check("plataforma: sem erros de cliente", errors.length === 0, errors.join("; "));
  cityTemp = temp;
  await ctx.close();
}

// ---------- 5. A Secretaria entra no endereço novo, com a marca do município ----------
let cityCookies = [];
{
  const { ctx, page, errors } = await newSession();
  // Login de produto (V10): a marca do município em cima e nenhum painel de contas de demonstração.
  await page.goto(`${CITY}/login`, { waitUntil: "networkidle2" });
  const entry = await page.evaluate(() => {
    const img = document.querySelector('main img[src^="/marca/logo"]');
    return { logo: Boolean(img?.complete && img.naturalWidth > 0), h1: document.querySelector("h1")?.textContent.trim(), demo: Boolean(document.querySelector("#demo-title")) || document.body.innerText.includes("demo123") };
  });
  check("município novo: login com o logo do município, Entrar e sem contas de demonstração", entry.logo && entry.h1 === "Entrar" && !entry.demo, JSON.stringify(entry));
  // O login fica com o título da marca do município; dentro, cada tela tem o seu (T4).
  check("município novo: título do login com o nome do município", (await page.title()) === `IncluiEdu — ${CITY_NAME}`, await page.title());
  await login(page, ADMIN_EMAIL, { base: CITY, password: cityTemp });
  check("município novo: senha temporária leva a criar a própria", pathOf(page) === "/login/nova-senha", page.url());
  check("município novo: a tela da senha nova tem o logo e o nome do município", await page.evaluate((name) => Boolean(document.querySelector('main img[src^="/marca/logo"]')) && document.querySelector("main").innerText.includes(name), CITY_NAME));
  for (const name of ["password", "confirm"]) await fill(page, `input[name="${name}"]`, "girassol na varanda azul");
  await clickByText(page, "Salvar a senha e continuar");
  await until(page, () => !location.pathname.startsWith("/login") && Boolean(document.querySelector("h1")));
  check("município novo: a Secretaria entra no início", pathOf(page) === "/" && (await headingOf(page)) === "Início", page.url());
  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return { brand: style.getPropertyValue("--brand").trim().toLowerCase(), navy: style.getPropertyValue("--navy").trim().toLowerCase() };
  });
  check("município novo: --brand e --navy são as cores escolhidas", tokens.brand === PRIMARY && tokens.navy === MENU, JSON.stringify(tokens));
  const logo = await page.$eval('aside img[src^="/marca/logo"]', (img) => ({ src: img.getAttribute("src"), ok: img.complete && img.naturalWidth > 0 })).catch(() => null);
  check("município novo: logo no menu", Boolean(logo?.ok), JSON.stringify(logo));
  const served = logo ? await page.evaluate(async (src) => { const response = await fetch(src); return { status: response.status, type: response.headers.get("content-type") }; }, logo.src) : null;
  check("município novo: logo servido pelo endereço do município", served?.status === 200 && served.type === "image/png", JSON.stringify(served));
  check("município novo: nome do município e IncluiEdu no menu", await page.evaluate((name) => { const rail = document.querySelector("aside")?.innerText ?? ""; return rail.includes(name) && rail.includes("IncluiEdu"); }, CITY_NAME));
  check("município novo: dentro, o título é o da tela", (await page.title()) === "Início · IncluiEdu", await page.title());
  await page.goto(`${CITY}/estudantes?q=Dan`, { waitUntil: "networkidle2" });
  check("isolamento: os estudantes do demo não aparecem no município novo", !(await textOf(page)).includes(DEMO_STUDENTS.dante.name));
  cityCookies = (await page.cookies()).filter(isSession);
  check("município novo: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
}

// ---------- 6. Isolamento entre endereços ----------
{
  const demo = await newSession();
  await login(demo.page, "secretaria", { base: DEMO });
  check("demo: a Secretaria de demonstração entra", pathOf(demo.page) === "/", demo.page.url());
  check("demo: marca padrão, sem logo", (await demo.page.evaluate(() => document.querySelector("aside")?.innerText ?? "")).includes("Município Demonstração") && !(await demo.page.$('img[src^="/marca/logo"]')), await demo.page.title());
  await demo.page.goto(`${DEMO}/estudantes?q=Dan`, { waitUntil: "networkidle2" });
  check("demo: os estudantes do demo aparecem no demo", (await textOf(demo.page)).includes(DEMO_STUDENTS.dante.name));
  const danteHref = await studentHref(demo.page, DEMO_STUDENTS.dante.name, { base: DEMO });
  const [demoCookie] = (await demo.page.cookies()).filter(isSession);

  const thief = await newSession();
  if (demoCookie) await thief.page.setCookie({ name: demoCookie.name, value: demoCookie.value, domain: `${SLUG}.${DOMAIN}`, path: "/" });
  await thief.page.goto(`${CITY}/`, { waitUntil: "networkidle2" });
  check("isolamento: o cookie do demo não vale no município novo", Boolean(demoCookie) && pathOf(thief.page) === "/login", thief.page.url());
  if (demoCookie) await thief.page.setCookie({ name: demoCookie.name, value: demoCookie.value, domain: `admin.${DOMAIN}`, path: "/" });
  await thief.page.goto(`${ADMIN}/plataforma`, { waitUntil: "networkidle2" });
  check("isolamento: o cookie do demo não abre o painel", pathOf(thief.page) === "/login", thief.page.url());
  await thief.ctx.close();

  const city = await newSession();
  await city.page.setCookie(...cityCookies);
  if (danteHref) {
    await city.page.goto(`${CITY}${danteHref}`, { waitUntil: "networkidle2" });
    check("isolamento: a ficha de um estudante do demo não existe no município novo", (await textOf(city.page)).includes("Não encontramos o que você procurava"), city.page.url());
  } else check("isolamento: achou um estudante do demo para comparar", false);
  await city.page.goto(`${CITY}/plataforma`, { waitUntil: "networkidle2" });
  check("isolamento: /plataforma bloqueado no endereço do município", !pathOf(city.page).startsWith("/plataforma") && !(await textOf(city.page)).includes("Novo município"), city.page.url());
  await city.page.setExtraHTTPHeaders({ "x-municipio": "demo" });
  await city.page.goto(`${CITY}/`, { waitUntil: "networkidle2" });
  const cityRail = await city.page.evaluate(() => document.querySelector("aside")?.innerText ?? "");
  check("isolamento: o cabeçalho x-municipio do navegador não troca o município", cityRail.includes(CITY_NAME) && !cityRail.includes("Município Demonstração") && pathOf(city.page) === "/", `${cityRail.slice(0, 80)} ${city.page.url()}`);
  await city.ctx.close();

  const admin = await newSession();
  await admin.page.setCookie(...adminCookies);
  for (const path of ["/", "/estudantes", "/conta/seguranca", "/marca/logo"]) {
    await admin.page.goto(`${ADMIN}${path}`, { waitUntil: "networkidle2" });
    check(`isolamento: ${path} no admin volta ao painel`, pathOf(admin.page) === "/plataforma", admin.page.url());
  }
  const apiStatus = await admin.page.evaluate(async () => { const response = await fetch("/api/bncc", { redirect: "manual" }); return response.type === "opaqueredirect" ? "redirect" : response.status; });
  check("isolamento: API do município não responde no admin", apiStatus === "redirect", String(apiStatus));
  await admin.ctx.close();
  await demo.ctx.close();
}

// ---------- 6b. Consumo, plano e novo acesso da Secretaria ----------
{
  const { ctx, page, errors } = await newSession();
  await page.setCookie(...adminCookies);
  await page.goto(`${ADMIN}/plataforma/consumo`, { waitUntil: "networkidle2" });
  const rows = () => page.evaluate(() => [...document.querySelectorAll("table tbody tr")].map((row) => [...row.children].map((cell) => cell.innerText.trim())));
  const rowOf = (list, name) => list.find(([first]) => first.startsWith(name));
  let list = await rows();
  check("consumo: o município novo tem uma conta, que entrou este mês, e a IA no plano", rowOf(list, CITY_NAME)?.slice(1).join("|") === "Com IA|1|1|0|US$ 0,00", JSON.stringify(list));
  check("consumo: o demo conta as contas dele", Number(rowOf(list, "Município Demonstração")?.[2]) > 5, JSON.stringify(list));
  check("consumo: só contagens, sem nome de estudante", !(await textOf(page)).includes(DEMO_STUDENTS.dante.name));
  await page.type("#dolar", "5,5");
  await clickByText(page, "Salvar os preços");
  await until(page, () => document.body.innerText.includes("Preços salvos"));
  await page.reload({ waitUntil: "networkidle2" });
  check("consumo: com o dólar cadastrado, o custo sai em reais", rowOf(await rows(), CITY_NAME)?.[5] === "R$ 0,00", JSON.stringify(await rows()));

  const city = `${ADMIN}/plataforma/municipios/${SLUG}`;
  await page.goto(city, { waitUntil: "networkidle2" });
  await clickByText(page, "Tirar a IA do plano");
  await until(page, () => document.body.innerText.includes("O plano não inclui a IA"));
  check("plano: sem IA, com registro no histórico", (await textOf(page)).includes("tirou a IA do plano") && Boolean(await page.evaluate(() => [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Incluir a IA no plano")))));
  await page.goto(`${ADMIN}/plataforma`, { waitUntil: "networkidle2" });
  check("plano: a lista mostra quem está sem IA", (await page.evaluate((name) => [...document.querySelectorAll("li")].find((item) => item.textContent.includes(name))?.innerText ?? "", CITY_NAME)).includes("Sem IA"));
  await page.goto(city, { waitUntil: "networkidle2" });
  await clickByText(page, "Incluir a IA no plano");
  check("plano: a IA volta", await until(page, () => document.body.innerText.includes("O plano inclui a IA")));

  const access = async (name, email) => {
    await page.goto(city, { waitUntil: "networkidle2" });
    await page.type('input[name="name"][minlength]', name);
    await page.type('form input[type="email"]', email);
    await clickByText(page, "Criar o acesso");
    await until(page, () => Boolean(document.querySelector("#senha-temporaria") || document.querySelector('main [role="alert"]')));
    return page.evaluate(() => ({ password: document.querySelector("#senha-temporaria")?.textContent.trim() ?? "", text: document.querySelector("main").innerText }));
  };
  const second = `segunda@${SLUG}.test`;
  const created = await access("Segunda Secretaria", second);
  check("acesso da Secretaria: conta nova com senha temporária, no histórico", TEMPORARY_PASSWORD_PATTERN.test(created.password) && created.text.includes("Conta da Secretaria criada"), created.text.slice(0, 300));
  const again = await access("Segunda Secretaria", second.toUpperCase());
  check("acesso da Secretaria: e-mail que já existe ganha outra senha", TEMPORARY_PASSWORD_PATTERN.test(again.password) && again.password !== created.password && again.text.includes("Acesso devolvido"), again.text.slice(0, 300));
  const entering = await newSession();
  await login(entering.page, second, { base: CITY, password: created.password });
  check("acesso da Secretaria: a primeira senha deixou de valer", pathOf(entering.page) === "/login", entering.page.url());
  await login(entering.page, second, { base: CITY, password: again.password });
  check("acesso da Secretaria: a senha nova entra e pede a própria", pathOf(entering.page) === "/login/nova-senha", entering.page.url());
  await entering.ctx.close();
  await page.goto(`${ADMIN}/plataforma/municipios/demo`, { waitUntil: "networkidle2" });
  await page.type('input[name="name"][minlength]', "Pessoa Qualquer");
  await page.type('form input[type="email"]', DEMO_ACCOUNTS.professor_aee.email);
  await clickByText(page, "Criar o acesso");
  check("acesso da Secretaria: não mexe na conta de outro perfil", await until(page, () => document.body.innerText.includes("outro perfil")) && !(await page.$("#senha-temporaria")));
  check("consumo e acesso: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
}

// ---------- 6c. A conta de quem administra a plataforma ----------
{
  const { ctx, page, errors } = await newSession();
  await page.setCookie(...adminCookies);
  await page.goto(`${ADMIN}/plataforma`, { waitUntil: "networkidle2" });
  await Promise.all([until(page, () => location.pathname === "/plataforma/conta"), page.click('aside a[href="/plataforma/conta"]')]);
  await until(page, () => document.querySelector("h1")?.textContent === "Minha conta");
  check("minha conta: no menu do painel, com senha e duas etapas", (await headingOf(page)) === "Minha conta" && (await textOf(page)).includes("Verificação em duas etapas"), page.url());
  await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
  await fill(page, 'input[name="current"]', "senha errada mesmo");
  for (const name of ["password", "confirm"]) await fill(page, `input[name="${name}"]`, "girassol na varanda azul");
  await clickByText(page, "Trocar a senha", "button");
  check("minha conta: trocar a senha confere a atual", await until(page, () => document.body.innerText.includes("A senha atual não confere")));
  await clickByText(page, "Ligar a verificação em duas etapas");
  check("minha conta: as duas etapas mostram o QR code", await until(page, () => Boolean(document.querySelector("#totp-secret"))));
  await clickByText(page, "Cancelar");
  check("minha conta: dá para cancelar", await until(page, () => !document.querySelector("#totp-secret")));
  check("minha conta: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
}

// ---------- 6d. Senha esquecida, por e-mail ----------
if (mailbox) {
  const EMAIL = DEMO_ACCOUNTS.familia.email;
  const NEW_PASSWORD = "pé de manga carregado";
  const ask = async (page, base, email) => {
    await page.goto(`${base}/login`, { waitUntil: "networkidle2" });
    const offered = Boolean(await page.$('a[href="/login/esqueci-senha"]'));
    await page.goto(`${base}/login/esqueci-senha`, { waitUntil: "networkidle2" });
    if (!(await page.$("#email"))) return { offered, answer: "" };
    await fill(page, "#email", email);
    await clickByText(page, "Mandar o e-mail");
    const said = () => [...document.querySelectorAll('[role="status"]')].map((item) => item.textContent.trim()).find((text) => text.includes("mensagem chega")) ?? "";
    await until(page, said);
    return { offered, answer: await page.evaluate(said) };
  };
  const { ctx, page, errors } = await newSession();
  const unknown = await ask(page, DEMO, `ninguem-${STAMP}@teste.edu.br`);
  const known = await ask(page, DEMO, EMAIL);
  check("senha por e-mail: a resposta é a mesma, exista a conta ou não", known.offered && known.answer.startsWith("Se este e-mail tem uma conta") && known.answer === unknown.answer, JSON.stringify({ known, unknown }));
  const mail = await mailbox.arrives(EMAIL);
  const link = /https?:\/\/\S+/.exec(mail?.text ?? "")?.[0] ?? "";
  check("senha por e-mail: o endereço é o do município", link.startsWith(`${DEMO}/login/senha/`) && mailbox.count(`ninguem-${STAMP}@teste.edu.br`) === 0, JSON.stringify({ mail, link }));
  // O mesmo endereço não abre em outro município: cada um tem o seu banco.
  await page.goto(link.replace(DEMO, CITY), { waitUntil: "networkidle2" });
  check("senha por e-mail: não vale em outro município", (await textOf(page)).includes("Este endereço não vale mais"), page.url());
  const before = await newSession();
  await login(before.page, "familia", { base: DEMO });
  await page.goto(link, { waitUntil: "networkidle2" });
  for (const name of ["password", "confirm"]) await fill(page, `input[name="${name}"]`, NEW_PASSWORD);
  await clickByText(page, "Salvar a senha");
  await until(page, () => location.pathname === "/login");
  check("senha por e-mail: senha criada, a pessoa vai para a entrada", pathOf(page) === "/login" && (await textOf(page)).includes("Senha criada."), page.url());
  await before.page.reload({ waitUntil: "networkidle2" });
  check("senha por e-mail: as sessões de antes caem", pathOf(before.page) === "/login", before.page.url());
  await before.ctx.close();
  const notice = await mailbox.arrives(EMAIL, { after: 1 });
  check("senha por e-mail: um aviso conta que a senha mudou", Boolean(notice?.text.includes("acabou de ser trocada")) && !/https?:/.test(notice.text), JSON.stringify(notice));
  await page.goto(link, { waitUntil: "networkidle2" });
  check("senha por e-mail: o endereço serve uma vez só", (await textOf(page)).includes("já foi usado"));
  await login(page, "familia", { base: DEMO, password: NEW_PASSWORD });
  check("senha por e-mail: entra com a senha nova", !pathOf(page).startsWith("/login"), page.url());
  for (let turn = 0; turn < 4; turn += 1) await ask(await ctx.newPage(), DEMO, DEMO_ACCOUNTS.terapeuta.email);
  await mailbox.arrives(DEMO_ACCOUNTS.terapeuta.email, { after: 2 });
  await new Promise((resolve) => setTimeout(resolve, 2000));
  check("senha por e-mail: no máximo 3 mensagens por hora", mailbox.count(DEMO_ACCOUNTS.terapeuta.email) === 3, String(mailbox.count(DEMO_ACCOUNTS.terapeuta.email)));
  await page.goto(`${ADMIN}/login/esqueci-senha`, { waitUntil: "networkidle2" });
  check("senha por e-mail: o painel da plataforma não oferece", pathOf(page) === "/login", page.url());
  check("senha por e-mail: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
  await audit("esqueci a senha", `${DEMO}/login/esqueci-senha`);
} else console.log("AVISO senha por e-mail: sem E2E_SMTP_PORT, não dá para conferir a mensagem");

// ---------- 6e. O ícone da tela inicial é o do município ----------
{
  const { ctx, page } = await newSession();
  const homeScreen = async (base) => {
    await page.goto(`${base}/login`, { waitUntil: "networkidle2" });
    return page.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]')?.getAttribute("href");
      if (!href) return null;
      const manifest = await (await fetch(href)).json();
      const icon = await fetch(manifest.icons[0].src);
      const bitmap = await createImageBitmap(await icon.blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      return { name: manifest.name, theme: manifest.theme_color, side: bitmap.width, corner: [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(), middle: [...context.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data.slice(0, 3)].join() };
    });
  };
  const city = await homeScreen(CITY);
  const demo = await homeScreen(DEMO);
  const admin = await homeScreen(ADMIN);
  check("tela inicial: o nome, a cor e o logo do município", city?.name === `IncluiEdu · ${CITY_NAME}` && city.theme === MENU && city.side === 192 && city.corner === "255,255,255" && city.middle !== "255,255,255", JSON.stringify(city));
  check("tela inicial: sem logo, o broto na cor da marca", demo?.name === "IncluiEdu · Município Demonstração" && demo.corner === "10,106,154", JSON.stringify(demo));
  check("tela inicial: o painel da plataforma não tem", admin === null, JSON.stringify(admin));
  await ctx.close();
}

// ---------- 7. Acessibilidade das telas da plataforma ----------
await audit("login do admin", `${ADMIN}/login`);
await audit("lista de municípios", `${ADMIN}/plataforma`, adminCookies);
await audit("novo município", `${ADMIN}/plataforma/novo`, adminCookies);
await audit("consumo", `${ADMIN}/plataforma/consumo`, adminCookies);
await audit("minha conta", `${ADMIN}/plataforma/conta`, adminCookies);
await audit("página do município", `${ADMIN}/plataforma/municipios/${SLUG}`, adminCookies);
await audit("página neutra", `${origin("")}/`);
await audit("login com a marca do município", `${CITY}/login`);

// ---------- 8. Suspender e reativar ----------
{
  const { ctx, page, errors } = await newSession();
  // Uma pessoa com um formulário aberto quando o acesso é suspenso.
  const typing = await newSession();
  await typing.page.setCookie(...cityCookies);
  await typing.page.goto(`${CITY}/cadastros`, { waitUntil: "networkidle2" });
  await typing.page.type("#school-name", "Escola Escrita Antes");
  const region = await typing.page.$("#nova-escola select");
  await region.select(await region.evaluate((select) => [...select.options].find((option) => option.value)?.value ?? ""));
  await page.setCookie(...adminCookies);
  await page.goto(`${ADMIN}/plataforma/municipios/${SLUG}`, { waitUntil: "networkidle2" });
  await page.type("#motivo-suspensao", "Teste automático");
  await clickByText(page, "Suspender o acesso");
  await until(page, () => document.body.innerText.includes("Reativar o acesso"));
  check("suspender: o painel mostra Suspenso e o histórico", (await textOf(page)).includes("Suspenso") && (await textOf(page)).includes("suspendeu o acesso"));

  await clickByText(typing.page, "Salvar escola");
  await until(typing.page, () => document.body.innerText.includes("está suspenso"));
  const refused = await typing.page.evaluate(() => ({ text: document.querySelector('#nova-escola [role="alert"]')?.innerText ?? document.body.innerText.slice(0, 200), name: document.querySelector("#school-name")?.value }));
  check("suspender: quem estava escrevendo lê o motivo e não perde o texto", refused.text.includes(`O acesso de ${CITY_NAME} está suspenso`) && refused.name === "Escola Escrita Antes", JSON.stringify(refused));
  errors.push(...typing.errors);
  await typing.ctx.close();

  const visitor = await newSession();
  await visitor.page.setCookie(...cityCookies);
  await visitor.page.goto(`${CITY}/`, { waitUntil: "networkidle2" });
  check("suspender: o endereço leva à página de suspenso", pathOf(visitor.page) === "/indisponivel" && (await textOf(visitor.page)).includes("O acesso está suspenso") && !(await visitor.page.$("#email")), visitor.page.url());
  const api = await visitor.page.evaluate(async () => (await fetch("/api/bncc")).status);
  check("suspender: rotas da API respondem 503", api === 503, `status=${api}`);
  await audit("página de suspenso", `${CITY}/login`);

  await clickByText(page, "Reativar o acesso");
  await until(page, () => document.body.innerText.includes("Suspender o acesso"));
  // Aba nova da mesma sessão: na mesma aba, carregar o início logo depois de uma página
  // fora do grupo (app) dispara um erro de hidratação que já existia antes do recurso
  // (reproduz com /jogar/memoria → / no modo de um município).
  const back = await visitor.ctx.newPage();
  back.on("pageerror", (error) => visitor.errors.push(error.message.slice(0, 200)));
  await back.goto(`${CITY}/indisponivel`, { waitUntil: "networkidle2" });
  check("reativar: a página de aviso volta ao início", pathOf(back) === "/", back.url());
  check("reativar: a sessão de antes volta a valer", (await headingOf(back)) === "Início", back.url());
  check("suspender e reativar: sem erros de cliente", [...errors, ...visitor.errors].length === 0, [...errors, ...visitor.errors].join("; "));
  await visitor.ctx.close();
  await ctx.close();
}

await browser.close();
mailbox?.close();
process.exit(finish());
