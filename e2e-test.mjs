import { existsSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BASE, afterAction, appears, clickByText, clickExact, emailOf, fill, launchChrome, login, newSession as openSession, report, settle, studentHref, textOf, totpCodes, until } from "./e2e-support.mjs";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_SCHOOL, DEMO_STUDENTS } from "./prisma/demo-data.mjs";
import { RECOVERY_CODE_COUNT, totpAt } from "./src/lib/totp.ts";
import { TEMPORARY_PASSWORD_PATTERN } from "./src/lib/accounts-core.ts";
import { DEFAULT_MONITOR } from "./src/lib/census-core.ts";
import { addDays, brDay, dayFromInput, formatDate, formatDateShort, isoToBr } from "./src/lib/dates.ts";
import { censusFile } from "./src/lib/educacenso.fixture.mjs";
import { firstName } from "./src/lib/format.ts";
import { CARD_TOKEN_PATTERN } from "./src/lib/student-card-core.ts";
import { normalizeName } from "./src/lib/student-identity.ts";
import { IMPORT_TEMPLATE } from "./src/lib/student-import.ts";
import { CONTENT_ID } from "./src/lib/landmarks.ts";
import { VLIBRAS_CHECKED_VERSION, VLIBRAS_ROOT } from "./src/lib/vlibras-core.ts";
import { LOGIN_MAX_FAILURES, SESSION_COOKIE } from "./src/lib/session-core.ts";
import { TEXT_SCALES } from "./src/lib/text-scale.ts";
import { PILLS } from "./src/lib/learning-pills.ts";
import { GAMES, gameById, gameNote } from "./src/lib/games/registry.ts";

const ONLY_WAIT = process.env.E2E_ONLY === "espera";
const PAID = process.env.E2E_PAGO === "1";
const { check, warn, section, finish } = report();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DANTE = DEMO_STUDENTS.dante.name;
const RAVI = DEMO_STUDENTS.ravi.name;
const [DANTE_FIRST, RAVI_FIRST] = [DANTE, RAVI].map(firstName);

const browser = await launchChrome();
const newSession = () => openSession(browser);
const FAB = 'button[aria-controls="assistente-painel"]';
const contentText = (page) => page.$eval(`#${CONTENT_ID}`, (main) => main.textContent ?? "").catch(() => "");
// Autorizações, carteirinha e quem acessou os dados ficam em "Privacidade e acessos", a um toque do portal.
async function openPrivacy(page) {
  const href = await page.$eval('a[href$="/privacidade"]', (link) => link.getAttribute("href")).catch(() => null);
  if (!href) throw new Error("link de privacidade não encontrado no portal");
  await page.goto(`${BASE}${href}`, { waitUntil: "networkidle2" });
  return href;
}
// "Contar para a escola": a conquista de casa fica num bloco que abre (com a pergunta da semana ligada) ou à vista.
async function tellAchievement(page, text) {
  await page.evaluate(() => [...document.querySelectorAll("#contar details")].filter((item) => item.querySelector("summary")?.textContent.includes("Teve uma conquista")).forEach((item) => { item.open = true; }));
  const legend = await page.evaluate(() => [...document.querySelectorAll("#contar legend")].map((item) => item.textContent).find((item) => /Qual conquista|O que aconteceu em casa/.test(item)));
  await typeOther(page, legend, text);
  await clickByText(page, "Enviar para a escola");
}

async function choose(page, label, value) {
  const handle = await page.evaluateHandle((l) => [...document.querySelectorAll("label")].find((item) => item.textContent.includes(l))?.control ?? null, label);
  const select = handle.asElement();
  if (!select) throw new Error(`campo não encontrado: ${label}`);
  await select.select(value);
  return select;
}
async function chooseOther(page, label, text) {
  const select = await choose(page, label, "__outro__");
  const id = await select.evaluate((element) => element.id);
  await page.waitForSelector(`[id="${id}-outro"]`, { timeout: 5000 });
  await page.type(`[id="${id}-outro"]`, text);
}
async function typeOther(page, legend, text) {
  const opened = await page.evaluate((l) => {
    const fieldset = [...document.querySelectorAll("fieldset")].find((item) => item.querySelector("legend")?.textContent.includes(l));
    const folded = fieldset?.closest("details");
    if (folded) folded.open = true;
    const button = fieldset?.querySelector("button[aria-expanded]");
    button?.click();
    return Boolean(button);
  }, legend);
  if (!opened) throw new Error(`grupo não encontrado: ${legend}`);
  const input = await page.waitForFunction((l) => [...document.querySelectorAll("fieldset")].find((item) => item.querySelector("legend")?.textContent.includes(l))?.querySelector('input[id$="-texto"]'), { timeout: 5000 }, legend);
  await input.asElement().type(text);
}

// Uma linha da tabela "Uso e adesão por escola" (Painel, vista Equipe), já como números.
async function adoptionRow(page, label) {
  return page.evaluate((wanted) => {
    const row = [...document.querySelectorAll("[data-adesao] tbody tr, [data-adesao] tfoot tr")].find((tr) => tr.querySelector("th")?.textContent.trim() === wanted);
    if (!row) return null;
    const [accounts, recent, never, families] = [...row.querySelectorAll("td")].map((td) => td.textContent.trim());
    return { accounts: Number(accounts), recent: parseInt(recent, 10), never: Number(never), families };
  }, label);
}

async function activitiesForm(page) {
  return page.evaluate(() => {
    const text = document.body.innerText;
    if (text.includes("Primeiro, registre como o estudante aprende")) return { skip: "o estudante ainda não tem o registro de como aprende" };
    if (text.includes("O plano precisa de pelo menos um objetivo ativo")) return { skip: "o plano não tem objetivo ativo" };
    return {
      button: [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Preparar 3 sugestões")),
      aiOn: text.includes("Três agentes de IA trabalham ao mesmo tempo"),
    };
  });
}

if (!ONLY_WAIT) {
  await section("sem sessão", async () => {
    const { ctx, page } = await newSession();
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    check("não autenticado → /login", page.url().includes("/login"));
    await ctx.close();
  });

  await section("entrar sem atrito: lembrar no celular da família e ícone na tela inicial", async () => {
    const cookieDays = async (page) => {
      const cookie = (await page.cookies()).find(({ name }) => name === SESSION_COOKIE);
      return cookie ? (cookie.expires * 1000 - Date.now()) / 86400000 : 0;
    };
    const enter = async (page, who) => {
      await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
      await page.click('input[name="lembrar"]');
      await fill(page, "#email", emailOf(who));
      await fill(page, "#password", DEMO_PASSWORD);
      await page.click('form:has(#password) button[type="submit"]');
      await until(page, () => location.pathname !== "/login", { timeout: 30000 });
      await settle(page);
    };
    // Na conta da família, 30 dias; na da equipe, o mesmo limite de 8 horas, marque-se ou não.
    const team = await newSession();
    await enter(team.page, "professor_aee");
    const teamDays = await cookieDays(team.page);
    await team.ctx.close();
    const { ctx, page, errors } = await newSession();
    await enter(page, "familia");
    const familyDays = await cookieDays(page);
    check("lembrar no celular: 30 dias só na conta da família", teamDays > 0 && teamDays < 0.5 && familyDays > 29 && familyDays <= 30, JSON.stringify({ teamDays, familyDays }));
    const portal = await page.$eval('a[href$="/privacidade"]', (link) => link.getAttribute("href").replace(/\/privacidade$/, "")).catch(() => page.evaluate(() => location.pathname));
    await page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    const device = () => page.$eval("#celular", (card) => card.innerText).catch(() => "");
    const remembered = await device();
    await clickByText(page, "Esquecer este aparelho");
    const forgot = await until(page, () => document.querySelector("#celular")?.innerText.includes("Lembrar neste celular"));
    const forgotDays = await cookieDays(page);
    check("lembrar no celular: a família vê até quando e pode esquecer o aparelho", /entra sem a senha até \d{2} de /.test(remembered) && forgot && forgotDays < 0.5, JSON.stringify({ remembered, forgot, forgotDays }));
    await clickByText(page, "Lembrar neste celular");
    const again = await until(page, () => document.querySelector("#celular")?.innerText.includes("entra sem a senha até"));
    check("lembrar no celular: liga também de dentro do portal", again && (await cookieDays(page)) > 29, await device());
    const home = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]')?.getAttribute("href");
      const manifest = link ? await (await fetch(link)).json() : null;
      const icon = manifest ? await fetch(manifest.icons[0].src) : null;
      const apple = document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href");
      const appleIcon = apple ? await fetch(apple) : null;
      return { link, name: manifest?.name, display: manifest?.display, icon: icon && [icon.status, icon.headers.get("content-type")], apple: appleIcon && [appleIcon.status, appleIcon.headers.get("content-type")], wrong: (await fetch("/marca/icone/4000")).status };
    });
    check("tela inicial: manifesto e ícones", home.name === "IncluiEdu" && home.display === "minimal-ui" && home.icon?.join() === "200,image/png" && home.apple?.join() === "200,image/png" && home.wrong === 404 && errors.length === 0, JSON.stringify({ home, errors }));
    // Este servidor não tem e-mail: o link não aparece e a página volta à entrada (o e2e de municípios confere o envio).
    const guest = await newSession();
    await guest.page.goto(`${BASE}/login/esqueci-senha`, { waitUntil: "networkidle2" });
    const offline = new URL(guest.page.url()).pathname === "/login" && !(await guest.page.$('a[href="/login/esqueci-senha"]'));
    if (process.env.SMTP_URL) warn("senha por e-mail: sem servidor de e-mail, a entrada não oferece", offline, "este servidor tem e-mail");
    else check("senha por e-mail: sem servidor de e-mail, a entrada não oferece", offline, guest.page.url());
    await guest.ctx.close();
    await ctx.close();
  });

  await section("login de produto", async () => {
    // V10: marca, "Entrar", e-mail, senha com olho e uma frase de ajuda; sem slogans nem seta de enfeite.
    // Este banco é de demonstração: o painel das contas aparece (fora dele, o e2e de municípios confere que some).
    const { ctx, page, errors } = await newSession();
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    const view = await page.evaluate(() => ({
      h1: document.querySelector("h1")?.textContent.trim(),
      text: document.body.innerText,
      arrow: Boolean(document.querySelector(".lucide-arrow-up-right")),
      submit: document.querySelector('form:has(#password) button[type="submit"]')?.textContent.trim(),
      demo: document.querySelector("#demo-title")?.textContent.trim() ?? null,
    }));
    const slogans = ["Que bom ter", "Um espaço para cada possibilidade", "Conectando escolas", "Educação que aproxima", "Muitas conexões", "Toda trajetória é única"].filter((slogan) => view.text.includes(slogan));
    check("login: o título é Entrar, e o botão também", view.h1 === "Entrar" && view.submit === "Entrar", JSON.stringify({ h1: view.h1, submit: view.submit }));
    check("login: sem slogans nem seta de enfeite", slogans.length === 0 && !view.arrow, JSON.stringify({ slogans, arrow: view.arrow }));
    check("login: uma frase de ajuda para o primeiro acesso e a senha esquecida", /Primeiro acesso ou esqueceu a senha\?/.test(view.text), view.text.slice(0, 300));
    check("login (demonstração): o painel das contas, com a senha", view.demo === "Contas de demonstração" && view.text.includes("demo123"), String(view.demo));
    // A senha com olho: mostra e esconde, com o nome do botão dizendo o que vai fazer, e alvo de 44 px.
    const eye = 'button[aria-controls="password"]';
    const before = await page.$eval(eye, (button) => ({ label: button.getAttribute("aria-label"), type: document.querySelector("#password").type, size: [button.getBoundingClientRect().width, button.getBoundingClientRect().height] })).catch(() => null);
    if (before) await page.click(eye);
    const shown = before ? await page.$eval(eye, (button) => ({ label: button.getAttribute("aria-label"), type: document.querySelector("#password").type })) : null;
    check("login: o olho mostra e esconde a senha", before?.type === "password" && before.label === "Mostrar a senha" && shown?.type === "text" && shown.label === "Ocultar a senha" && before.size.every((side) => side >= 44), JSON.stringify({ before, shown }));
    // No celular, o botão do VLibras (que vem do servidor do governo) não fica em cima do formulário.
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    // O botão fica no shadow root do widget (o wrapper em si é vazio); vlibras.tsx põe o lugar dele.
    if (await until(page, () => Boolean((window.VLibrasWidget?.access ?? document.getElementById("vlibras-access-wrapper")?.shadowRoot?.getElementById("vlibras-access"))?.getBoundingClientRect().width), { timeout: 30000 })) {
      const covered = await page.evaluate(() => {
        const libras = (window.VLibrasWidget?.access ?? document.getElementById("vlibras-access-wrapper").shadowRoot.getElementById("vlibras-access")).getBoundingClientRect();
        const overlaps = (box) => box.left < libras.right && libras.left < box.right && box.top < libras.bottom && libras.top < box.bottom;
        return [...document.querySelectorAll("form:has(#password) input, form:has(#password) button")].filter((control) => overlaps(control.getBoundingClientRect())).map((control) => control.id || control.textContent.trim() || control.getAttribute("aria-label"));
      });
      check("login no celular: o VLibras não cobre o formulário", covered.length === 0, JSON.stringify(covered));
    } else warn("login no celular: o VLibras não apareceu para conferir", false, "o widget vem do servidor do governo");
    check("login: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("sessão", async () => {
    const { ctx, page } = await newSession();
    await login(page, "professor_aee");
    const [session] = (await page.cookies()).filter((cookie) => cookie.name === SESSION_COOKIE);
    check("sessão: cookie httpOnly com código aleatório", Boolean(session?.httpOnly) && !String(session?.value ?? "").includes("."), JSON.stringify({ httpOnly: session?.httpOnly }));
    await clickByText(page, "Sair da plataforma");
    await until(page, () => location.pathname.startsWith("/login"), { timeout: 15000 });
    const other = await newSession();
    if (session) await other.page.setCookie({ name: session.name, value: session.value, domain: session.domain, path: session.path });
    await other.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    check("sessão: depois de sair, o cookie antigo não vale", other.page.url().includes("/login"), `url=${other.page.url()}`);
    await other.ctx.close();

    await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    let message = "";
    for (let attempt = 1; attempt <= LOGIN_MAX_FAILURES + 1; attempt++) {
      await fill(page, "#email", "bloqueio@teste.edu.br");
      await fill(page, "#password", `errada-${attempt}`);
      await afterAction(page, () => clickByText(page, "Entrar"));
      await until(page, () => !document.querySelector('form:has(#password) button[type="submit"]')?.disabled && Boolean(document.querySelector('[role="alert"]')));
      message = await textOf(page);
      if (attempt === 1) {
        await until(page, () => document.activeElement?.id === "password", { timeout: 5000 });
        const kept = await page.evaluate(() => ({ email: document.querySelector("#email")?.value, password: document.querySelector("#password")?.value, focus: document.activeElement?.id }));
        check("login: depois de errar, o e-mail fica e o foco vai para a senha", kept.email === "bloqueio@teste.edu.br" && kept.password === "" && kept.focus === "password", JSON.stringify(kept));
      }
    }
    check(`login: ${LOGIN_MAX_FAILURES + 1}ª tentativa errada seguida é bloqueada`, message.includes("Muitas tentativas"), message.slice(0, 200));
    await ctx.close();
  });

  await section("sessão: consultar sem renovar e voltar ao mesmo lugar depois de entrar", async () => {
    const { ctx, page, errors } = await newSession();
    const ask = (method) => page.evaluate(async (method) => (await fetch("/api/sessao", { method, cache: "no-store" })).json(), method);
    const enter = async () => {
      await fill(page, "#email", emailOf("professor_aee"));
      await fill(page, "#password", DEMO_PASSWORD);
      await afterAction(page, () => page.click('form:has(#password) button[type="submit"]'));
      await until(page, () => location.pathname !== "/login", { timeout: 30000 });
      await settle(page);
    };
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    const none = await ask("GET");
    check("sessão: sem entrar, a consulta diz que a sessão terminou", none.estado === "encerrada", JSON.stringify(none));
    await login(page, "professor_aee");
    const first = await ask("GET");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = await ask("GET");
    check("sessão: consultar não renova (o aviso pergunta sem contar como uso)",
      first.estado === "valida" && second.lastSeenAt === first.lastSeenAt && first.expiresAt - first.now > 7 * 3600e3, JSON.stringify({ first, second }));
    const renewed = await ask("POST");
    check("sessão: digitar renova, sem mudar o limite de 8 horas", renewed.lastSeenAt > first.lastSeenAt && renewed.expiresAt === first.expiresAt, JSON.stringify({ first, renewed }));

    // Sem sessão, a página leva ao login com o endereço dela; depois de entrar, volta a ela.
    const target = `${await studentHref(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`;
    await page.deleteCookie({ name: SESSION_COOKIE, url: BASE });
    await page.goto(`${BASE}${target}`, { waitUntil: "networkidle2" });
    const atLogin = new URL(page.url());
    check("sessão terminada: a página leva ao login com o lugar de volta", atLogin.pathname === "/login" && atLogin.searchParams.get("voltar") === target, page.url());
    await enter();
    check("depois de entrar de novo, volta ao mesmo lugar", new URL(page.url()).pathname === target, page.url());
    await page.goto(`${BASE}/login?voltar=${encodeURIComponent("/avisos")}`, { waitUntil: "networkidle2" });
    check("já conectado: o login com lugar de volta leva direto a ele", new URL(page.url()).pathname === "/avisos", page.url());
    await page.deleteCookie({ name: SESSION_COOKIE, url: BASE });
    await page.goto(`${BASE}/login?voltar=${encodeURIComponent("https://exemplo.com/x")}`, { waitUntil: "networkidle2" });
    await enter();
    check("lugar de volta fora da plataforma não vale: entra no Início", new URL(page.url()).pathname === "/", page.url());
    check("sessão e volta: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  for (const [role, path, h1part] of [
    ["secretaria", "/", "Início"],
    ["professor_sala", "/", "Início"],
    ["terapeuta", "/terapeuta", "Orientações para a escola"],
    ["familia", "/familia/", "Acompanhamento de"],
  ]) {
    const who = emailOf(role).split("@")[0];
    await section(`login ${who}`, async () => {
      const { ctx, page, errors } = await newSession();
      const url = await login(page, role);
      const h1 = (await page.evaluate(() => document.querySelector("h1")?.textContent)) ?? "";
      check(`login ${who} → ${path}`, url.includes(path) && h1.includes(h1part), `url=${url} h1=${h1}`);
      // O botão "Entrar" sai da página: o primeiro Tab parte do começo, não do fim do body (VLibras).
      await page.keyboard.press("Tab");
      const firstTab = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      check(`login ${who}: o primeiro Tab vai a "Pular para o conteúdo"`, firstTab === "Pular para o conteúdo", firstTab);
      check(`sem erros de cliente (${who})`, errors.length === 0, errors.join("; "));
      await ctx.close();
    });
  }

  await section("painel do professor", async () => {
    const { ctx, page } = await newSession();
    await login(page, "professor_sala");
    await page.goto(`${BASE}/painel`, { waitUntil: "networkidle2" });
    await settle(page);
    const h1 = await page.evaluate(() => document.querySelector("h1")?.textContent);
    const scoped = await page.evaluate(() => ({
      select: Boolean(document.querySelector("#escola")),
      team: Boolean(document.querySelector("#equipe")) || [...document.querySelectorAll('nav[aria-label="Vistas do painel"] a')].some((link) => link.textContent.trim() === "Equipe"),
      help: document.querySelector("#atencao h2")?.textContent.trim(),
    }));
    check("professor vê só o painel da própria escola", h1 === "Painel de indicadores" && !scoped.select && !scoped.team && scoped.help === "Estudantes que precisam de ajuda", `h1=${h1} ${JSON.stringify(scoped)}`);
    await ctx.close();
  });

  await section("boas-vindas: só no primeiro dia, curtas no celular", async () => {
    // O banco dos testes é novo: hoje é o primeiro dia de todo mundo, e as boas-vindas aparecem.
    // Do dia seguinte em diante elas somem sozinhas (a regra está em journey-welcome.test.mjs).
    const phone = { width: 390, height: 844, isMobile: true, hasTouch: true };
    const measure = (page) => page.evaluate(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
      const welcome = box('[aria-labelledby="boas-vindas-titulo"]');
      return { welcome: welcome ? Math.round(welcome.height) : null, filter: (box('nav[aria-label="Filtrar pendências"]') ?? box("#pendencias-titulo"))?.bottom ?? null, bar: box('nav[aria-label="Navegação no celular"]')?.top ?? null };
    });
    const teacher = await newSession();
    await teacher.page.setViewport(phone);
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    await settle(teacher.page);
    const home = await measure(teacher.page);
    check("boas-vindas: aparecem no primeiro dia (Início)", home.welcome !== null, JSON.stringify(home));
    check("boas-vindas no celular: até 300 px (Início)", home.welcome !== null && home.welcome <= 300, JSON.stringify(home));
    // O filtro só aparece com dois tipos de pendência ou mais; sem ele, vale o título das Pendências.
    check("boas-vindas no celular: as Pendências (e o filtro, quando há) ficam acima da barra de baixo", home.filter !== null && home.bar !== null && home.filter <= home.bar, JSON.stringify(home));
    check("boas-vindas (Início): sem erros de cliente", teacher.errors.length === 0, teacher.errors.join("; "));
    await teacher.ctx.close();

    const therapist = await newSession();
    await therapist.page.setViewport(phone);
    await login(therapist.page, "terapeuta");
    await therapist.page.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    await settle(therapist.page);
    const own = await measure(therapist.page);
    check("boas-vindas: aparecem no primeiro dia (terapeuta)", own.welcome !== null, JSON.stringify(own));
    check("boas-vindas no celular: até 300 px (terapeuta)", own.welcome !== null && own.welcome <= 300, JSON.stringify(own));
    check("boas-vindas (terapeuta): sem erros de cliente", therapist.errors.length === 0, therapist.errors.join("; "));
    await therapist.ctx.close();
  });

  await section("painel: visão geral em três perguntas e abas que trocam de vista", async () => {
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 1280, height: 900 });
    await login(page, "coordenacao");
    await page.goto(`${BASE}/painel`, { waitUntil: "networkidle2" });
    const overview = await page.evaluate(() => {
      const sections = [...document.querySelectorAll("main section[id]")].filter((item) => ["cobertura", "funciona", "atencao"].includes(item.id));
      return {
        order: sections.map((item) => item.id).join(),
        titles: sections.map((item) => item.querySelector("h2")?.textContent.trim()).join("|"),
        // A Cobertura não repete o primeiro número do placar; as outras perguntas abrem com "N de total".
        leads: sections.map((item) => /\d+ de \d+/.test(item.querySelector("h2 + p")?.textContent ?? "")),
        totals: [document.querySelector('section[aria-label="Números principais"] > *')?.textContent.match(/de (\d+)/)?.[1], document.querySelector("#atencao h2 + p")?.textContent.match(/de (\d+)/)?.[1]],
        score: [...document.querySelectorAll('section[aria-label="Números principais"] > *')].map((cell) => cell.textContent),
        students: document.querySelector('[data-testid="total-estudantes"]')?.textContent.match(/\d+/)?.[0],
        steps: document.querySelector('#funciona [data-trend-steps] [role="img"]')?.getAttribute("aria-label") ?? "",
        squares: document.querySelectorAll('#funciona [data-trend-steps] [role="img"] .size-full').length,
        flagged: [...document.querySelectorAll("#atencao li")].map((item) => item.textContent),
        current: document.querySelector('nav[aria-label="Vistas do painel"] [aria-current="page"]')?.textContent.trim(),
        cards: document.querySelectorAll("main .dash-card").length,
      };
    });
    check("painel: a visão geral responde, nesta ordem, cobertura, o que funciona e quem precisa de ajuda", overview.order === "cobertura,funciona,atencao" && overview.titles === "Cobertura|O que funciona|Estudantes que precisam de ajuda" && overview.leads.join() === "false,true,true" && overview.current === "Visão geral" && overview.cards === 3, JSON.stringify(overview));
    const classes = await page.$$eval("#onde-agir tbody tr", (rows) => rows.map((row) => row.querySelector("a")?.getAttribute("href") ?? ""));
    check("painel (escola): Onde agir por turma, com a lista da turma", classes.length >= 2 && classes.every((href) => href.startsWith("/estudantes?turma=")), JSON.stringify(classes));
    check("painel: o que funciona mostra os objetivos em degraus, agrupados pela tendência", overview.steps.includes("objetivos em acompanhamento") && overview.squares > 0, overview.steps);
    check("painel: quem precisa de ajuda lista só estudantes com aviso", overview.flagged.every((text) => text.includes("aviso")), JSON.stringify(overview.flagged));
    check("painel: placar e ajuda contam sobre o mesmo total de estudantes do recorte", overview.totals.every((value) => value && value === overview.students), JSON.stringify({ totals: overview.totals, students: overview.students }));
    // V4: cada número do placar em "N de total", sem percentual, comparado com o início do período.
    check("painel: o placar compara cada número com o início do período, sem percentual", overview.score.length === 4 && overview.score.every((text) => /\d+ de \d+/.test(text) && /desde \d{2}\/\d{2}/.test(text) && !text.includes("%")), JSON.stringify(overview.score));
    // A 1280 px os quatro cartões ficam numa linha: rótulo de duas linhas não desce o número.
    const numbers = await page.$$eval('section[aria-label="Números principais"] b', (items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
    check("painel: os números do placar ficam na mesma altura", numbers.length === 4 && new Set(numbers).size === 1, JSON.stringify(numbers));
    await page.goto(`${BASE}/painel?periodo=tudo`, { waitUntil: "networkidle2" });
    const whole = await page.$$eval('section[aria-label="Números principais"] > *', (cells) => cells.map((cell) => cell.textContent));
    check("painel: com todo o histórico não há início para comparar", whole.length === 4 && whole.every((text) => !text.includes("desde")), JSON.stringify(whole));

    const tabs = await page.$$eval('nav[aria-label="Vistas do painel"] a', (links) => links.map((link) => ({ label: link.textContent.trim(), href: link.getAttribute("href") })));
    const opened = [];
    for (const tab of tabs) {
      await page.goto(`${BASE}${tab.href}`, { waitUntil: "networkidle2" });
      opened.push(await page.evaluate((label) => {
        const bar = document.querySelector("[data-recorte]");
        return {
          label,
          current: document.querySelector('nav[aria-label="Vistas do painel"] [aria-current="page"]')?.textContent.trim(),
          title: document.querySelector("main h2")?.textContent.trim() ?? "",
          view: new URLSearchParams(location.search).get("vista"),
          bar: Boolean(bar?.querySelector('nav[aria-label="Período"]') && [...bar.querySelectorAll("summary")].some((summary) => summary.textContent.includes("Exportar o painel"))),
        };
      }, tab.label));
    }
    check("painel: uma barra só, com período e Exportar, em todas as abas", opened.length > 0 && opened.every((item) => item.bar), JSON.stringify(opened.map((item) => [item.label, item.bar])));
    check("painel: cada aba abre uma vista pelo próprio endereço", tabs.length === 8 && opened.every((item) => item.current === item.label && item.title) && opened[0].view === null && opened.slice(1).every((item) => item.view), JSON.stringify(opened));

    // Demandas e acesso (gestão): a escola vê números inteiros e quem falta pôr no plano.
    await page.goto(`${BASE}/painel?vista=demandas&periodo=tudo`, { waitUntil: "networkidle2" });
    const demands = await page.evaluate(() => ({ title: document.querySelector("#demandas h2")?.textContent ?? "", text: document.querySelector("#demandas")?.innerText ?? "", rows: document.querySelectorAll("#demandas tbody tr").length, students: [...document.querySelectorAll("#demandas ul a")].map((link) => link.getAttribute("href")) }));
    check("painel (coordenação): Demandas da escola, sem protegido e com quem falta pôr no plano", demands.title === "Demandas da escola" && demands.rows > 0 && !demands.text.includes("menos de 5") && demands.students.length > 0 && demands.students.every((href) => /^\/estudantes\/[^/]+\/ppi$/.test(href)), JSON.stringify(demands));
    await page.goto(`${BASE}/painel?vista=acesso&periodo=tudo`, { waitUntil: "networkidle2" });
    const access = await page.$eval("#acesso", (view) => view.innerText).catch(() => "");
    check("painel (coordenação): Acesso e permanência, com frequência, espera, revisões e movimento", ["Frequência no AEE", "Do cadastro ao 1º atendimento", "Do cadastro ao plano", "Revisões do plano no prazo", "Chegadas e saídas"].every((label) => access.includes(label)) && !access.includes("por escola"), access);

    // Exportar: a planilha da vista e o relatório imprimível.
    const exported = await page.$$eval('[data-recorte] details a', (links) => links.map((link) => ({ text: link.textContent.trim(), href: link.getAttribute("href") })));
    const sheetLink = exported.find((link) => link.text === "Planilha (CSV)")?.href ?? "";
    const sheet = await page.evaluate(async (href) => { const response = await fetch(href); return { type: response.headers.get("content-type"), name: response.headers.get("content-disposition"), text: await response.text() }; }, sheetLink);
    check("painel: a planilha é a da vista aberta", sheetLink.includes("vista=acesso") && sheet.type.startsWith("text/csv") && sheet.name.includes("painel-acesso-") && sheet.text.includes("Frequência no AEE") && sheet.text.includes("Chegadas e saídas"), JSON.stringify({ sheetLink, sheet }));
    const reportLink = exported.find((link) => link.text === "Relatório da escola")?.href ?? "";
    await page.goto(`${BASE}${reportLink}`, { waitUntil: "networkidle2" });
    const report = await page.evaluate(() => ({ title: document.querySelector("h1")?.textContent ?? "", text: document.querySelector("[data-relatorio]")?.innerText ?? "" }));
    check("relatório da escola: números de todas as áreas, sem nome de estudante", report.title === "Relatório da escola" && ["Como está o acompanhamento", "Aprendizagem", "Demandas", "Acesso e permanência", "Censo Escolar e Fundeb"].every((title) => report.text.includes(title)) && report.text.includes(DEMO_SCHOOL) && ![DANTE, RAVI, DEMO_STUDENTS.livia.name].some((name) => report.text.includes(name)), JSON.stringify(report));

    // A coordenação é da escola: o Painel e Escolas e turmas ficam na escola dela (o ?escola= de outra é conferido na seção da Secretaria).
    const otherSchool = "EMEF Paulo Freire";
    const ownPanel = async (path) => {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      return page.evaluate(() => ({ selector: Boolean(document.querySelector("select#escola")), text: document.querySelector("main")?.innerText ?? "" }));
    };
    const own = await ownPanel("/painel?periodo=tudo");
    check("painel (coordenação): fica na própria escola, sem seletor nem Toda a rede e sem a aba Equipe", !own.selector && !own.text.includes("Toda a rede") && own.text.includes(DEMO_SCHOOL) && !tabs.some((tab) => tab.label === "Equipe"), tabs.map((tab) => tab.label).join());
    await page.goto(`${BASE}/cadastros`, { waitUntil: "networkidle2" });
    const registries = await contentText(page);
    check("escolas e turmas (coordenação): só a própria escola, sem Nova escola", registries.includes(DEMO_SCHOOL) && !registries.includes(otherSchool) && !registries.includes("Nova escola"));
    await page.goto(`${BASE}/painel#aulas`, { waitUntil: "networkidle2" });
    check("painel: endereço antigo com âncora abre a vista que tem a seção", await until(page, () => new URLSearchParams(location.search).get("vista") === "aulas" && location.hash === "#aulas" && Boolean(document.querySelector("#aulas")), { timeout: 10000 }), page.url());

    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const phone = { scrolls: [], small: [] };
    for (const tab of tabs) {
      await page.goto(`${BASE}${tab.href}`, { waitUntil: "networkidle2" });
      const found = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Vistas do painel"]');
        const small = [...document.querySelectorAll("main a[href], main button, main select, main summary, main input:not([type=hidden])")]
          .filter((element) => element.checkVisibility({ visibilityProperty: true }) && !element.closest(".sr-only"))
          .map((element) => [element, element.getBoundingClientRect()])
          .filter(([, box]) => box.width < 44 || box.height < 44)
          .map(([element, box]) => `${Math.round(box.width)}x${Math.round(box.height)} ${(element.getAttribute("aria-label") || element.textContent).trim().slice(0, 30)}`);
        return { scrolls: nav.scrollWidth > nav.clientWidth || document.documentElement.scrollWidth > innerWidth, small };
      });
      if (found.scrolls) phone.scrolls.push(tab.label);
      phone.small.push(...found.small.map((item) => `${tab.label}: ${item}`));
    }
    check("painel no celular: as abas quebram linha, nada rola de lado", phone.scrolls.length === 0, phone.scrolls.join(", "));
    await page.goto(`${BASE}/painel`, { waitUntil: "networkidle2" });
    const grid = await page.$$eval('section[aria-label="Números principais"] > *', (cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().top)));
    check("painel no celular: o placar em 2 × 2", grid.length === 4 && grid[0] === grid[1] && grid[2] === grid[3] && grid[2] > grid[0], JSON.stringify(grid));
    check("painel no celular: todo alvo com 44 px", phone.small.length === 0, phone.small.join(" | "));

    await page.goto(`${BASE}/configuracao-ia`, { waitUntil: "networkidle2" });
    check("configuração da IA: fechada para quem não pode mudar", new URL(page.url()).pathname === "/" && !(await page.$('a[href="/configuracao-ia"]')), page.url());
    check("painel sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("família e terapeuta bloqueados", async () => {
    const { ctx, page } = await newSession();
    const familyHome = await login(page, "familia");
    const childId = new URL(familyHome).pathname.split("/").pop();
    for (const path of ["/estudantes", "/recursos", "/painel", `/estudantes/${childId}`, `/estudantes/${childId}/diario`, `/estudantes/${childId}/perfil`, `/estudantes/${childId}/atividades`]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      await settle(page);
      check(`família bloqueada de ${path.replace(childId, ":id")}`, page.url().includes("/familia/"), `url=${page.url()}`);
    }
    await page.goto(`${BASE}/familia/${childId}`, { waitUntil: "networkidle2" });
    const portal = await page.evaluate(() => ({
      home: Boolean(document.querySelector("#contar")),
      empty: [["#relatorios", "a[href]"], ["#materiais", "a[href]"], ["#casa", "li"]].filter(([section, item]) => document.querySelector(section) && !document.querySelector(`${section} ${item}`)),
    }));
    check("família: portal sem seções vazias (casa, materiais e relatórios)", portal.home && portal.empty.length === 0, JSON.stringify(portal));
    await ctx.close();

    const therapist = await newSession();
    await login(therapist.page, "terapeuta");
    for (const path of [`/estudantes/${childId}/diario`, `/estudantes/${childId}`, `/familia/${childId}`]) {
      await therapist.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      await settle(therapist.page);
      check(`terapeuta bloqueado de ${path.replace(childId, ":id")}`, new URL(therapist.page.url()).pathname === "/terapeuta", `url=${therapist.page.url()}`);
    }
    await therapist.ctx.close();
  });
}

let danteHref = "";
await section("acompanhamento de Dante", async () => {
  const { ctx, page, errors } = await newSession();
  await login(page, "professor_aee");
  await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
  danteHref = await page.evaluate((name) => [...document.querySelectorAll("main a[data-student-link]")]
    .find((link) => link.textContent.includes(name))?.getAttribute("href") ?? "", DANTE);
  check("lista de estudantes mostra Dante e seu acompanhamento", /^\/estudantes\/[^/]+$/.test(danteHref));
  if (!danteHref) return;
  for (const [tab, heading] of [
    ["", DANTE_FIRST],
    ["/perfil", "Como aprende"],
    ["/ppi", "Plano de ensino (PAEE e PEI)"],
    ["/atividades", "Atividade"],
    ["/atividades/dua", "Atividade"],
    ["/diario", "Registrar aula ou atendimento"],
    ["/linha-do-tempo", "Evolução"],
    ["/materiais", "Materiais de apoio"],
  ]) {
    await page.goto(`${BASE}${danteHref}${tab}`, { waitUntil: "networkidle2" });
    const hasHeading = await page.evaluate((expected) => [...document.querySelectorAll("h1, h2")].some((title) => title.textContent.includes(expected)), heading);
    check(`seção ${tab || "/resumo"} renderiza`, hasHeading);
  }
  {
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const signature = await page.evaluate(() => {
      const card = [...document.querySelectorAll("article")].find((item) => item.getAttribute("aria-label")?.startsWith("Objetivo: identificará seu nome"));
      return {
        head: document.querySelector('.student-head [data-support-steps="mini"][role="img"]')?.getAttribute("aria-label") ?? "",
        card: card?.querySelector('[data-support-steps="regular"] [role="img"]')?.getAttribute("aria-label") ?? "",
        trend: card?.querySelector(".status-pill")?.textContent ?? "",
      };
    });
    check("ficha: o cabeçalho mostra os degraus de apoio do objetivo em foco, em palavras", /\d+ aulas?:/.test(signature.head) && !/VERB|FIS-|\bSUP\b/.test(signature.head), signature.head);
    check("resumo: o objetivo em que o apoio diminuiu não aparece como “Pede atenção”", signature.card.includes("de Modelo para Instrução verbal") && /Avançando|Meta alcançada/.test(signature.trend) && !signature.trend.includes("Pede atenção"), JSON.stringify(signature));
    await page.goto(`${BASE}${danteHref}/linha-do-tempo`, { waitUntil: "networkidle2" });
    const steps = await page.$$eval('[data-support-steps="full"] [role="img"]', (items) => items.map((item) => item.getAttribute("aria-label") ?? ""));
    check("evolução: degraus de apoio de cada objetivo, com a meta", steps.length >= 2 && steps.every((label) => label.includes("meta ")), JSON.stringify(steps));
  }
  {
    await page.goto(`${BASE}${danteHref}/dua`, { waitUntil: "networkidle2" });
    const dua = await page.evaluate(() => ({
      path: location.pathname,
      tab: document.querySelector('nav[aria-label="Seções do estudante"] a[aria-current="page"]')?.textContent.trim() ?? "",
      view: document.querySelector('nav[aria-label="Vistas do passo Atividade"] a[aria-current="page"]')?.textContent.trim() ?? "",
      content: document.body.innerText.includes("Planejar participação em atividade"),
    }));
    check("DUA: o endereço antigo leva à vista com DUA do passo Atividade", dua.path === `${danteHref}/atividades/dua` && dua.tab === "Atividade" && dua.view === "Planejar com DUA" && dua.content, JSON.stringify(dua));
  }
  {
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const opened = await page.evaluate(() => { const details = document.querySelector("#revisao details"); if (details) details.open = true; return Boolean(details); });
    if (!opened) check("plano: formulário de revisão presente", false);
    else {
      const note = `Teste E2E: objetivos mantidos, apoio reduzido. ${Date.now()}`;
      await page.type("#review-summary", note);
      await clickByText(page, "Registrar revisão");
      await until(page, (text) => document.querySelector("#revisao")?.textContent.includes(text), { timeout: 20000 }, note);
      check("plano: revisão registrada no histórico", await page.evaluate((text) => Boolean(document.querySelector("#revisao")?.textContent.includes(text)), note));
    }
  }
  // PAEE e PEI (Portaria MEC nº 421/2026; orientação do INEP).
  {
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const text = await page.evaluate(() => document.body.innerText);
    check("plano: selo de orientação do Governo Federal com o link do INEP", text.includes("Orientação do Governo Federal") && await page.evaluate(() => Boolean(document.querySelector('a[href^="https://www.gov.br/inep/"]'))));
    check("plano: PAEE e PEI com a base na Portaria", Boolean(await page.$("#paee")) && Boolean(await page.$("#pei")) && text.includes("Portaria MEC nº 421/2026, art. 10") && text.includes("Portaria MEC nº 421/2026, art. 11"));
    const opened = await page.evaluate(() => { const details = document.querySelector("#completar-paee-pei"); if (details) details.open = true; return Boolean(details); });
    if (!opened) check("plano: formulário do PAEE e do PEI presente", false);
    else {
      const stamp = String(Date.now()).slice(-5);
      // Atendimentos do AEE e recursos na avaliação com os nomes do Educacenso.
      const form = await page.evaluate(() => {
        const box = document.querySelector("#completar-paee-pei");
        const checked = [...box.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.closest("label")?.textContent.trim());
        return { text: box.textContent, checked };
      });
      check("plano: PEI com os tipos de AEE e os recursos do Censo", form.text.includes("Atendimentos do AEE") && form.text.includes("Ensino do cálculo no Soroban") && form.text.includes("Auxílio ledor") && form.text.includes("Prova superampliada (fonte 24)"));
      check("plano: atendimento do AEE sugerido pelo estudo de caso", form.checked.includes("Comunicação alternativa e aumentativa (CAA)"), form.checked.join(", "));
      await page.evaluate(() => { for (const id of ["#editar-aee-teacher", "#editar-regular-teacher"]) document.querySelector(id).value = ""; });
      await page.type("#editar-aee-teacher", `Ana AEE ${stamp}`);
      await page.type("#editar-regular-teacher", `Bruno Regente ${stamp}`);
      await clickByText(page, "Salvar o PAEE e o PEI");
      await until(page, (value) => document.querySelector("#pei")?.textContent.includes(value), { timeout: 20000 }, `Bruno Regente ${stamp}`);
      check("plano: PAEE e PEI completados com quem elaborou", await page.evaluate((value) => Boolean(document.querySelector("#paee")?.textContent.includes(`Ana AEE ${value}`) && document.querySelector("#pei")?.textContent.includes(`Bruno Regente ${value}`)), stamp));
    }
  }
  check("prontuário sem erros de cliente", errors.length === 0, errors.join("; "));
  await page.goto(`${BASE}${danteHref}/estudo-de-caso`, { waitUntil: "networkidle2" });
  check("estudo de caso: AEE vê os campos clínicos", await page.evaluate(() => document.body.innerText.includes("Diagnóstico informado pela família")));
  await ctx.close();
  const roomTeacher = await newSession();
  await login(roomTeacher.page, "professor_sala");
  await roomTeacher.page.goto(`${BASE}${danteHref}/estudo-de-caso`, { waitUntil: "networkidle2" });
  const roomText = await roomTeacher.page.evaluate(() => document.body.innerText);
  check("estudo de caso: sala comum não vê os campos clínicos", !roomText.includes("Diagnóstico informado pela família") && roomText.includes("ficam visíveis só para o AEE e a coordenação"));
  await roomTeacher.ctx.close();
});
if (!danteHref) {
  console.log("Dante não foi encontrado na lista; os formulários não serão executados.");
  await browser.close();
  process.exit(finish());
}

if (!ONLY_WAIT) {
  await section("um desenho para o nível de apoio: degraus em todo lugar", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(RAVI)}`, { waitUntil: "networkidle2" });
    const raviHref = await page.evaluate((name) => [...document.querySelectorAll("main a[data-student-link]")].find((link) => link.textContent.includes(name))?.getAttribute("href")?.match(/^\/estudantes\/[^/?#]+/)?.[0] ?? "", RAVI);
    const row = await page.evaluate((href) => {
      const line = [...document.querySelectorAll("main tbody tr")].find((item) => item.querySelector(`a[href="${href}"]`));
      const cell = line?.querySelector('[data-support-steps="mini"]')?.closest("td");
      return { steps: Boolean(cell), text: cell?.innerText.trim() ?? "" };
    }, raviHref);
    check("estudantes: os degraus de cada linha dizem a tendência em palavras", row.steps && row.text.includes("Meta alcançada"), JSON.stringify(row));
    if (!raviHref) { await ctx.close(); return; }

    // Ravi: a última aula chegou à meta. O Resumo e o Plano leem o mesmo objetivo do mesmo jeito.
    const readObjectives = (selector) => page.evaluate((cards) => [...document.querySelectorAll(cards)].map((card) => ({
      steps: card.querySelector('[data-support-steps="regular"] [role="img"]')?.getAttribute("aria-label") ?? "",
      trend: [...card.querySelectorAll(".status-pill")].map((item) => item.textContent.trim()).find((text) => text.startsWith("Tendência: ")) ?? "",
      status: [...card.querySelectorAll("span")].map((item) => item.textContent.trim()).find((text) => ["Ativo", "Em revisão", "Alcançado"].includes(text)) ?? "",
      text: card.textContent,
    })), selector);
    await page.goto(`${BASE}${raviHref}`, { waitUntil: "networkidle2" });
    const summary = await readObjectives('article[aria-label^="Objetivo: "]');
    const profile = await page.evaluate(() => {
      const details = [...document.querySelectorAll("details")].find((item) => item.querySelector("summary")?.textContent.includes("Apoio de que precisa em cada área"));
      return { columns: details?.querySelectorAll("[data-step-columns]").length ?? 0, text: details?.textContent ?? "" };
    });
    check("resumo: o apoio de cada área do perfil é um degrau, com o nível em palavras", profile.columns === 12 && !profile.text.includes("Menos casas") && profile.text.includes("Leitura"), JSON.stringify({ ...profile, text: profile.text.slice(0, 200) }));

    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    const plan = await readObjectives('[id^="objetivo-"]');
    const planText = await textOf(page);
    check("plano: os degraus de apoio do objetivo no lugar da régua", !planText.includes("Mais apoio (5)") && !planText.includes("ir para a direita") && plan.some((card) => card.steps), JSON.stringify(plan.map((card) => card.steps)));
    const pairs = summary.map((card) => [card, plan.find((item) => item.steps === card.steps)]);
    check("plano e resumo: o mesmo objetivo, os mesmos degraus e a mesma tendência",
      summary.length > 0 && pairs.every(([card, mine]) => mine && mine.trend === card.trend && mine.status === "Ativo"), JSON.stringify(pairs.map(([card, mine]) => [card.trend, mine?.trend, mine?.status])));
    const reached = plan.filter((card) => card.trend === "Tendência: Meta alcançada" && card.status === "Ativo");
    check("plano: com a meta alcançada nas aulas, o objetivo ativo sugere marcar como alcançado",
      reached.length > 0 && reached.every((card) => card.text.includes("Vale marcar o objetivo como alcançado") && card.text.includes("Marcar como alcançado")), JSON.stringify(reached.map((card) => card.text.slice(0, 200))));

    await page.goto(`${BASE}${raviHref}/diario`, { waitUntil: "networkidle2" });
    const records = await page.evaluate(() => [...document.querySelectorAll('[id^="registro-"]')].map((card) => ({
      columns: card.querySelectorAll("[data-step-columns]").length,
      support: card.querySelector("[data-apoio]")?.textContent.replace(/\s+/g, " ").trim() ?? "",
      objective: card.textContent.includes("Objetivo: "),
    })));
    check("registros: o apoio de cada aula é um degrau, com o nível e a meta em palavras",
      records.length > 0 && records.every((item) => item.columns === 1 && /^Apoio: (Independente|Supervisão|Instrução verbal|Modelo|Físico parcial|Físico total)/.test(item.support) && (!item.objective || /na meta|meta: /.test(item.support))),
      JSON.stringify(records));
    check("degraus em todo lugar: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const coord = await newSession();
    await login(coord.page, "coordenacao");
    await coord.page.goto(`${BASE}/painel?vista=objetivos`, { waitUntil: "networkidle2" });
    const panel = await coord.page.evaluate(() => {
      const card = document.getElementById("apoio-titulo")?.closest("section");
      return { columns: card?.querySelectorAll("[data-step-columns] [data-nivel]").length ?? 0, text: card?.innerText ?? "" };
    });
    check("painel: o nível de apoio médio em degraus, do início a agora, com a meta", panel.columns === 2 && !panel.text.includes("Mais apoio (5)") && /No início/.test(panel.text) && /Agora/.test(panel.text) && /Meta/.test(panel.text), JSON.stringify(panel));
    await coord.ctx.close();
  });
  await section("cada coisa uma vez", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    // Na ficha, cada ação aparece uma vez: o botão do cabeçalho não volta no alerta nem em cada objetivo.
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    const hrefs = await page.$$eval("main a[data-student-link]", (links) => [...new Set(links.map((link) => link.getAttribute("href")))]);
    for (const href of hrefs) {
      await page.goto(`${BASE}${href}`, { waitUntil: "networkidle2" });
      const counts = await page.$eval(`#${CONTENT_ID}`, (main) => Object.fromEntries(["Registrar aula", "Revisar plano"].map((label) => [label, main.innerText.split(label).length - 1])));
      check(`resumo ${href}: cada ação aparece uma vez`, Object.values(counts).every((count) => count <= 1), JSON.stringify(counts));
    }
    // Estudantes: o total aparece uma vez, e a turma inteira tem um caminho só.
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    const list = await page.$eval(`#${CONTENT_ID}`, (main) => ({ totals: main.innerText.match(/\b\d+ estudantes?\b/g) ?? [], wholeClass: main.textContent.split("turma inteira").length - 1 }));
    check("estudantes: o total aparece uma vez", list.totals.length === 1, JSON.stringify(list.totals));
    check("estudantes: “turma inteira” aparece uma vez", list.wholeClass === 1, String(list.wholeClass));
    // Banco de recursos: cada cartão diz o uso uma vez.
    await page.goto(`${BASE}/recursos`, { waitUntil: "networkidle2" });
    const cards = await page.$$eval(`#${CONTENT_ID} a[href^="/recursos/"]`, (links) => links.map((link) => (link.textContent.match(/\d+x na rede|\d+ de \d+ aplicações|sem aplicações|em \d+ aplicaç/gi) ?? []).length));
    check("recursos: cada cartão diz o uso uma vez", cards.length > 0 && cards.every((count) => count === 1), JSON.stringify(cards.slice(0, 6)));
    check("cada coisa uma vez: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("caminho e voltar levam ao mesmo lugar", async () => {
    // No computador, só o caminho completo no topo; no celular, sem caminho, o "← Voltar".
    // Os dois levam ao mesmo lugar: o penúltimo passo do caminho é o destino do Voltar.
    const backOf = () => {
      // O Voltar da própria página (na ficha, o do cabeçalho leva à lista e vem antes).
      const back = [...document.querySelectorAll("main a:has(> svg.lucide-arrow-left)")].at(-1);
      const crumbs = [...document.querySelectorAll('nav[aria-label="Caminho"] li')].map((item) => ({ text: item.textContent.trim(), href: item.querySelector("a")?.getAttribute("href") ?? null }));
      return { back: back ? { href: back.getAttribute("href"), shown: back.checkVisibility() } : null, crumbs };
    };
    const visit = async (who, paths) => {
      const { ctx, page, errors } = await newSession();
      await login(page, who);
      for (const path of paths) {
        await page.setViewport({ width: 1280, height: 900 });
        await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
        await until(page, () => document.querySelectorAll('nav[aria-label="Caminho"] li').length >= 2, { timeout: 5000 });
        const wide = await page.evaluate(backOf);
        const parent = wide.crumbs.at(-2);
        check(`caminho ${path}: no computador, o caminho completo e nenhum Voltar à vista`, Boolean(wide.back) && !wide.back.shown && wide.crumbs.length >= 2 && !wide.crumbs.at(-1).href && Boolean(wide.crumbs.at(-1).text), JSON.stringify(wide));
        check(`caminho ${path}: o Voltar leva ao passo anterior do caminho`, Boolean(wide.back) && parent?.href === wide.back.href, JSON.stringify({ back: wide.back?.href, parent }));
        await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
        await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
        const narrow = await page.evaluate(backOf);
        check(`caminho ${path}: no celular, o Voltar à vista`, Boolean(narrow.back?.shown), JSON.stringify(narrow.back));
      }
      check(`caminho e voltar (${who}): sem erros de cliente`, errors.length === 0, errors.join(" | "));
      await ctx.close();
    };
    await visit("professor_aee", ["/estudantes?acao=registrar", `${danteHref}/estudo-de-caso/laudos`, `${danteHref}/sondagem/aplicar`, `/ajuda/pilulas/${PILLS[0].slug}`]);
    await visit("coordenacao", ["/estudantes/importar", "/usuarios/nova"]);
  });

  await section("tablet: o Início usa a largura toda", async () => {
    // A 820 px a lateral do Início vira duas colunas; um bloco sozinho na linha ocupa a linha inteira.
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 820, height: 1180, isMobile: true, hasTouch: true });
    await login(page, "professor_sala");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    const rows = await page.$eval(".dashboard-side", (side) => {
      const box = side.getBoundingClientRect();
      return [...side.children].filter((child) => child.checkVisibility()).map((child) => {
        const item = child.getBoundingClientRect();
        return { top: Math.round(item.top), left: Math.round(item.left - box.left), right: Math.round(box.right - item.right) };
      });
    });
    const lastInRow = rows.filter((row) => !rows.some((other) => other.top === row.top && other.left > row.left));
    check("tablet: na lateral do Início, nenhuma linha fica pela metade", rows.length > 0 && lastInRow.every((row) => row.right <= 2), JSON.stringify(rows));
    check("tablet: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("títulos por tela e menu da pessoa", async () => {
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 1280, height: 900 });
    await login(page, "professor_aee");
    // Cada tela tem o seu título; nas da ficha, com o nome do estudante.
    const titles = {};
    for (const path of ["/", "/estudantes", "/estudantes?acao=registrar", `${danteHref}/ppi`, `${danteHref}/estudo-de-caso/laudos`]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      titles[path] = await page.title();
    }
    check("títulos: Início, Estudantes e a escolha de quem registrar têm títulos próprios", titles["/"] === "Início · IncluiEdu" && titles["/estudantes"] === "Estudantes · IncluiEdu" && titles["/estudantes?acao=registrar"] === "Registrar aula · IncluiEdu", JSON.stringify(titles));
    // Ficha que não existe: a página é o "não encontramos", e o título diz isso em qualquer aba.
    await page.goto(`${BASE}/estudantes/naoexiste/ppi`, { waitUntil: "networkidle2" });
    titles.missing = await page.title();
    check("títulos: ficha que não existe tem título de página não encontrada", titles.missing === "Página não encontrada · IncluiEdu", titles.missing);
    check("títulos: as telas da ficha levam o nome do estudante", titles[`${danteHref}/ppi`] === `Plano · ${DANTE} · IncluiEdu` && titles[`${danteHref}/estudo-de-caso/laudos`] === `Laudos e relatórios de saúde · ${DANTE} · IncluiEdu`, JSON.stringify(titles));
    // Na troca de tela sem recarregar, o anunciador do Next lê o título novo para o leitor de tela.
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    await page.click('nav a[href="/estudantes"]');
    const announced = await until(page, () => document.querySelector("next-route-announcer")?.shadowRoot?.querySelector("#__next-route-announcer__")?.textContent === "Estudantes · IncluiEdu", { timeout: 10000 });
    check("títulos: o leitor de tela ouve a troca de tela", announced, await page.evaluate(() => `${document.title} | ${document.querySelector("next-route-announcer")?.shadowRoot?.textContent ?? "sem anunciador"}`));
    // Na ficha, trocar de aba troca o título e mantém o nome do estudante.
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    await page.click(`nav[aria-label="Seções do estudante"] a[href="${danteHref}/estudo-de-caso"]`);
    const tabAnnounced = await until(page, (name) => document.querySelector("next-route-announcer")?.shadowRoot?.querySelector("#__next-route-announcer__")?.textContent === `Estudo de caso · ${name} · IncluiEdu`, { timeout: 10000 }, DANTE);
    check("títulos: trocar de aba na ficha é anunciado com o nome do estudante", tabAnnounced, await page.evaluate(() => document.title));
    // Menu da pessoa: fecha com Esc (o foco volta ao botão), com clique fora e ao escolher um item.
    // Cada passo começa com o menu fechado e confere que ele abriu.
    const menuOpen = () => page.$eval("details.user-menu", (menu) => menu.open);
    const openMenu = async () => {
      await page.$eval("details.user-menu", (menu) => { menu.open = false; });
      await page.click("details.user-menu > summary");
      return menuOpen();
    };
    const opened = await openMenu();
    await page.keyboard.press("Escape");
    const escaped = !(await menuOpen()) && (await page.evaluate(() => document.activeElement?.matches("details.user-menu > summary") ?? false));
    check("menu da pessoa: Esc fecha e devolve o foco ao botão", opened && escaped, JSON.stringify({ opened, escaped }));
    const openedAgain = await openMenu();
    await page.click("main h1");
    check("menu da pessoa: clicar fora fecha", openedAgain && !(await menuOpen()));
    // O tamanho do texto é de alternar: o menu fica aberto para comparar.
    const openedForSize = await openMenu();
    await page.click('details.user-menu button[aria-pressed="true"]');
    check("menu da pessoa: o tamanho do texto deixa o menu aberto", openedForSize && (await menuOpen()));
    const openedToChoose = await openMenu();
    await page.click('details.user-menu a[href="/conta/seguranca"]');
    await until(page, () => location.pathname === "/conta/seguranca");
    check("menu da pessoa: escolher um item fecha o menu", openedToChoose && !(await menuOpen()) && new URL(page.url()).pathname === "/conta/seguranca", page.url());
    check("títulos e menu: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("atividade, registro e material", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const countSuggestions = () => page.evaluate(() => [...document.querySelectorAll("button")].filter((button) => button.textContent.trim() === "Usar esta atividade").length);

    await page.goto(`${BASE}${danteHref}/atividades`, { waitUntil: "networkidle2" });
    const form = await activitiesForm(page);
    if (form.skip) {
      console.log(`SKIP  preparar 3 sugestões: ${form.skip}`);
    } else if (!form.button) {
      check("preparar 3 sugestões: formulário presente", false);
    } else if (form.aiOn && !PAID) {
      console.log("SKIP  preparar 3 sugestões: com a IA ligada usa os agentes pagos (rode com E2E_PAGO=1)");
    } else {
      const suggestionsBefore = await countSuggestions();
      await chooseOther(page, "O que a turma vai estudar", "leitura de nomes na chamada");
      await clickByText(page, "Preparar 3 sugestões");
      await until(page, (before) => [...document.querySelectorAll("button")].filter((button) => button.textContent.trim() === "Usar esta atividade").length === before + 3, { timeout: form.aiOn ? 300000 : 30000 }, suggestionsBefore);
      check("preparar 3 sugestões de atividade", (await countSuggestions()) === suggestionsBefore + 3);
    }

    let acceptedDiaryHref = null;
    if ((await countSuggestions()) === 0) {
      console.log("SKIP  aceitar atividade e registrar a aula: não há sugestão aberta");
    } else {
      const acceptedBefore = await page.$$eval('a[href*="/diario?activityId="]', (links) => links.map((link) => link.getAttribute("href")));
      await clickByText(page, "Usar esta atividade");
      await until(page, (previous) => [...document.querySelectorAll('a[href*="/diario?activityId="]')].some((link) => !previous.includes(link.getAttribute("href"))), { timeout: 20000 }, acceptedBefore);
      acceptedDiaryHref = await page.evaluate((previous) => [...document.querySelectorAll('a[href*="/diario?activityId="]')].find((link) => !previous.includes(link.getAttribute("href")))?.getAttribute("href"), acceptedBefore);
      check("aceitar atividade (sugerida → aceita)", Boolean(acceptedDiaryHref));
    }

    {
      await page.goto(`${BASE}${acceptedDiaryHref ?? `${danteHref}/diario`}`, { waitUntil: "networkidle2" });
      await page.click('input[name="participation"][value="total"]');
      await page.select("#supportLevel", "1");
      await page.click('input[name="criterionMet"][value="sim"]');
      const diaryNote = `Teste E2E: identificou o nome com supervisão. ${Date.now()}`;
      await page.type("#note", diaryNote);
      await clickByText(page, "Salvar registro");
      await until(page, (note) => document.querySelector("#historico-registros")?.textContent.includes(note), { timeout: 20000 }, diaryNote);
      check("registro da aula salvo no histórico", await page.evaluate((note) => Boolean(document.querySelector("#historico-registros")?.textContent.includes(note)), diaryNote));
    }

    await page.goto(`${BASE}${danteHref}/materiais`, { waitUntil: "networkidle2" });
    const materialsBefore = await page.$$eval("article[id^='material-']", (items) => items.length);
    await page.$eval("input[name=kind][value=historia_social]", (radio) => radio.click());
    await clickByText(page, "Criar material");
    await until(page, (href) => /^\/[^/]+$/.test(location.pathname.slice(`${href}/materiais`.length)) && location.pathname.startsWith(`${href}/materiais/`) && Boolean(document.querySelector("article[id^='material-'] h2")), { timeout: 180000 }, danteHref);
    const opened = await page.evaluate(() => {
      const articles = document.querySelectorAll("article[id^='material-']");
      const article = articles[0];
      return {
        path: location.pathname,
        id: article?.id ?? "",
        single: articles.length === 1,
        // O título da IA pode não repetir o tipo; o selo do tipo fica no mesmo article.
        kind: Boolean(article?.textContent?.includes("História social")),
        title: Boolean(article?.querySelector("h2")?.textContent?.trim()),
        activities: Boolean(article?.textContent?.includes("Atividades para aplicar")),
        notice: document.body.innerText.includes("Material criado"),
      };
    });
    check("criar material: abre a página do material (história social, com atividades para aplicar)",
      opened.path.startsWith(`${danteHref}/materiais/`) && opened.single && opened.kind && opened.title && opened.activities && opened.notice, JSON.stringify(opened));
    // Material aprovado: a atividade levada dele já chega aceita, sem pedir outra aprovação.
    const materialPath = opened.path;
    await clickByText(page, "Aprovar para uso");
    await until(page, () => document.body.innerText.includes("aprovado por"), { timeout: 20000 });
    const carried = await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Levar para Atividade"))?.querySelector(".sr-only")?.textContent.replace(/^:\s*/, "") ?? "");
    await clickByText(page, "Levar para Atividade");
    await until(page, () => document.body.innerText.includes("Levada para o passo Atividade"), { timeout: 20000 });
    await page.goto(`${BASE}${danteHref}/atividades`, { waitUntil: "networkidle2" });
    const carriedCard = await page.evaluate((title) => {
      const heading = [...document.querySelectorAll("h2, h3")].find((item) => item.textContent.trim() === title);
      const card = heading?.closest(".ui-card");
      return card ? { aceita: card.textContent.includes("Aceita"), aceitar: [...card.querySelectorAll("button")].some((button) => button.textContent.includes("Aceitar")) } : null;
    }, carried);
    check("material aprovado: a atividade levada dele chega aceita, sem segunda aprovação", Boolean(carried) && carriedCard?.aceita === true && carriedCard.aceitar === false, JSON.stringify({ carried, carriedCard }));
    await page.goto(`${BASE}${materialPath}`, { waitUntil: "networkidle2" });
    await page.evaluate(() => document.querySelector("main a[data-voltar]")?.click());
    await until(page, (before) => document.querySelectorAll("article[id^='material-']").length === before + 1, { timeout: 20000 }, materialsBefore);
    const gallery = await page.evaluate(() => [...document.querySelectorAll("article[id^='material-']")].map((item) => item.id));
    check("galeria de materiais: um cartão a mais, o novo primeiro", gallery.length === materialsBefore + 1 && gallery[0] === opened.id, `${gallery.length} cartões`);
    check("fluxos sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("atividade: trocar, ajustar e usar de novo", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const activitiesHref = `${danteHref}/atividades`;
    await page.goto(`${BASE}${activitiesHref}`, { waitUntil: "networkidle2" });
    const form = await activitiesForm(page);
    if (form.skip || !form.button || form.aiOn) {
      console.log(`SKIP  trocar, ajustar e usar de novo: ${form.skip ?? (form.aiOn ? "com a IA ligada a troca usa os agentes pagos" : "formulário ausente")}`);
      await ctx.close();
      return;
    }
    const cardIds = () => page.$$eval('main .ui-card[id^="atividade-"]', (cards) => cards.map((card) => card.id.slice("atividade-".length)));
    const cardOf = (id) => page.evaluate((cardId) => {
      const card = document.getElementById(`atividade-${cardId}`);
      return card ? { title: card.querySelector("h3")?.textContent.trim() ?? "", text: card.textContent, register: Boolean(card.querySelector('a[href*="/diario?activityId="]')) } : null;
    }, id);
    const before = await cardIds();
    await chooseOther(page, "O que a turma vai estudar", "frações com receitas");
    await clickByText(page, "Preparar 3 sugestões");
    await until(page, (known) => [...document.querySelectorAll('main .ui-card[id^="atividade-"]')].filter((card) => !known.includes(card.id.slice(10))).length === 3, { timeout: 30000 }, before);
    const fresh = (await cardIds()).filter((id) => !before.includes(id));
    const freshCards = await Promise.all(fresh.map(async (id) => ({ id, ...(await cardOf(id)) })));
    const common = freshCards.find((card) => card.text.includes("Sala comum"));
    if (!common) throw new Error("sugestão da sala comum não encontrada");

    // Trocar: outra sugestão para o mesmo lugar, com o mesmo conteúdo da turma; a recusada guarda o motivo.
    await page.evaluate((id) => { const details = [...document.querySelectorAll(`#atividade-${id} details`)].find((item) => item.querySelector("summary")?.textContent.includes("não serve")); if (details) details.open = true; }, common.id);
    await page.select(`#atividade-${common.id} details select`, "Não temos o material necessário");
    await page.click(`#atividade-${common.id} button[name="intent"][value="trocar"]`);
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "trocada", { timeout: 30000 });
    const swappedId = await page.evaluate(() => new URLSearchParams(location.search).get("atividade"));
    const swapped = await cardOf(swappedId);
    const declined = await cardOf(common.id);
    check("trocar sugestão: outra para a sala comum, com o mesmo conteúdo da turma",
      Boolean(swapped) && swapped.text.includes("Outra sugestão pronta") && swapped.text.includes("Sala comum") && swapped.title !== common.title && swapped.title.includes("Frações com receitas"), JSON.stringify({ old: common.title, swapped: swapped?.title }));
    check("trocar sugestão: a recusada fica rejeitada, com o motivo", Boolean(declined?.text.includes("Rejeitada") && declined.text.includes("Motivo informado: Não temos o material necessário")), declined?.text.slice(0, 200));

    // Ajustar antes de usar: o aviso leva aos campos que faltam; salvo, a sugestão como veio fica guardada.
    await page.click(`#atividade-${swappedId} a[href$="/atividades/ajustar/${swappedId}"]`);
    await page.waitForSelector("#title");
    await page.$eval("#title", (input) => { input.value = ""; });
    await page.$eval("#steps", (input) => { input.value = ""; });
    await clickByText(page, "Salvar e usar esta atividade");
    await until(page, () => Boolean(document.querySelector('main [role="alert"] a[href="#title"]')), { timeout: 15000 });
    const alertLinks = await page.$$eval('main [role="alert"] a', (links) => links.map((link) => link.getAttribute("href")));
    check("ajustar: sem nome nem passos, o aviso lista os dois e leva aos campos", alertLinks.includes("#title") && alertLinks.includes("#steps"), JSON.stringify(alertLinks));
    await page.type("#title", "Frações na receita de bolo, em dupla");
    await page.type("#steps", "Mostre a receita para a turma.\nCada dupla separa as medidas.\nMostre a fração no cartão.");
    await clickByText(page, "Salvar e usar esta atividade");
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "ajustada", { timeout: 20000 });
    const adjusted = await cardOf(swappedId);
    const original = await page.evaluate((id) => [...document.querySelectorAll(`#atividade-${id} details`)].find((item) => item.querySelector("summary")?.textContent.includes("Ver a sugestão como veio"))?.textContent ?? "", swappedId);
    check("ajustar antes de usar: texto da equipe, selo e atividade escolhida",
      adjusted.title === "Frações na receita de bolo, em dupla" && adjusted.text.includes("Atividade ajustada e escolhida") && adjusted.text.includes("Ajustada pela equipe") && adjusted.text.includes("Aceita") && adjusted.register, JSON.stringify({ title: adjusted.title }));
    check("ajustar antes de usar: a sugestão como veio fica guardada", original.includes(swapped.title) && original.includes("ajustada por"), original.slice(0, 200));

    // Usar de novo: depois de registrar a aula com ela, a atividade aplicada volta a ser escolhida.
    await page.goto(`${BASE}${danteHref}/diario?activityId=${swappedId}`, { waitUntil: "networkidle2" });
    await page.click('input[name="participation"][value="total"]');
    await page.select("#supportLevel", "1");
    await page.click('input[name="criterionMet"][value="sim"]');
    await clickByText(page, "Salvar registro");
    await until(page, () => document.querySelector("#historico-registros")?.textContent.includes("Frações na receita de bolo, em dupla"), { timeout: 20000 });
    await page.goto(`${BASE}${activitiesHref}`, { waitUntil: "networkidle2" });
    const applied = await cardOf(swappedId);
    check("atividade aplicada: mostra quantas aulas e oferece usar de novo", applied.text.includes("Aplicada em 1 aula registrada") && applied.text.includes("Usar de novo") && !applied.register, applied.text.slice(0, 200));
    await page.evaluate((id) => [...document.querySelectorAll(`#atividade-${id} button`)].find((button) => button.textContent.includes("Usar de novo"))?.click(), swappedId);
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "de-novo", { timeout: 20000 });
    const again = await cardOf(swappedId);
    check("usar de novo: a atividade aplicada volta a ser escolhida, pronta para registrar outra aula", again.text.includes("Atividade escolhida de novo") && again.text.includes("Aceita") && again.register, again.text.slice(0, 200));
    await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
    check("usar de novo: a atividade volta à lista do registro de aula", await page.$eval("#activityId", (select, id) => [...select.options].some((option) => option.value === id), swappedId));
    check("trocar, ajustar e usar de novo: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();

    // Painel: das sugestões usadas, quantas a equipe ajustou antes de usar.
    const coord = await newSession();
    await login(coord.page, "coordenacao");
    await coord.page.goto(`${BASE}/painel?vista=atividades&periodo=tudo`, { waitUntil: "networkidle2" });
    const rulesRow = await coord.page.evaluate(() => {
      const table = [...document.querySelectorAll("table")].find((item) => item.querySelector("caption")?.textContent.includes("origem e adesão"));
      const headers = [...(table?.querySelectorAll("thead th") ?? [])].map((th) => th.textContent.trim());
      const row = [...(table?.querySelectorAll("tbody tr") ?? [])].find((tr) => tr.querySelector("th")?.textContent.trim() === "Regras da plataforma");
      return { headers, cells: [...(row?.querySelectorAll("td") ?? [])].map((td) => td.textContent.trim()) };
    });
    check("painel: a coluna Ajustadas mostra quantas sugestões das regras a equipe ajustou",
      rulesRow.headers.at(-1) === "Ajustadas" && /^[1-9]\d*%/.test(rulesRow.cells.at(-1) ?? ""), JSON.stringify(rulesRow));
    check("painel (ajustadas): sem erros de cliente", coord.errors.length === 0, coord.errors.join(" | "));
    await coord.ctx.close();
  });

  await section("plano: objetivo vivo (ajustar, voltar a trabalhar, quem e até quando)", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const cardOf = (id) => page.evaluate((objectiveId) => {
      const card = document.getElementById(`objetivo-${objectiveId}`);
      if (!card) return null;
      const buttons = [...card.querySelectorAll("a, button")].map((item) => item.textContent.replace(/\s+/g, " ").trim());
      return { text: card.textContent, buttons, deadline: card.querySelector("[data-prazo]")?.textContent.trim() ?? "" };
    }, id);
    const objectiveId = await page.evaluate(() => [...document.querySelectorAll('[id^="objetivo-"]')].find((card) => card.textContent.includes("Ativo") && [...card.querySelectorAll("a")].some((link) => link.textContent.includes("Ajustar")))?.id.slice("objetivo-".length) ?? "");
    check("objetivo vivo: o cartão ativo mostra quem acompanha, até quando e Ajustar", Boolean(objectiveId));
    if (!objectiveId) { await ctx.close(); return; }
    const before = await cardOf(objectiveId);
    check("objetivo vivo: quem acompanha e o prazo no cartão", before.text.includes("Acompanha:") && /^(até \d{2}\/\d{2}|vence|venceu)/.test(before.deadline), JSON.stringify({ deadline: before.deadline }));
    const createForm = await page.evaluate(() => {
      const fieldset = [...document.querySelectorAll("#novo-objetivo fieldset")].find((item) => item.querySelector("legend")?.textContent.includes("Quem acompanha"));
      return fieldset?.querySelector("input:checked")?.closest("label")?.textContent.trim() ?? "";
    });
    check("novo objetivo: pergunta quem acompanha, com AEE e sala comum marcado", createForm === "AEE e sala comum", createForm);

    // Ajustar: o formulário abre preenchido; sem a data-limite, o aviso leva ao campo.
    await page.click(`#objetivo-${objectiveId} a[href$="/ppi/objetivo/${objectiveId}"]`);
    await page.waitForSelector("#dueDay");
    const original = await page.$eval('input[type="hidden"][name="criterion"]', (input) => input.value);
    const dueLimits = await page.$eval("#dueDay", (input) => ({ value: input.value, min: input.min }));
    const today = brDay();
    check("ajustar objetivo: abre com o critério e a data-limite de hoje, sem aceitar data passada", Boolean(original) && Boolean(dueLimits.value) && dueLimits.min === addDays(today, 1), JSON.stringify({ original, ...dueLimits }));
    await page.$eval("#dueDay", (input) => { input.value = ""; });
    await clickByText(page, "Salvar o ajuste");
    await until(page, () => Boolean(document.querySelector('main [role="alert"] a[href="#dueDay"]')), { timeout: 15000 });
    check("ajustar objetivo: sem a data-limite, o aviso volta ligado ao campo", (await textOf(page)).includes("Escolha até quando trabalhar o objetivo."));
    await chooseOther(page, "Como saberemos que conseguiu", "4 de 5 tentativas na roda de conversa");
    await page.click('label:has(#acompanha-aee)');
    await page.$eval("#dueDay", (input, value) => { input.value = value; }, addDays(today, 10));
    await clickByText(page, "Salvar o ajuste");
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "ajustado", { timeout: 20000 });
    const adjusted = await cardOf(objectiveId);
    check("ajustar objetivo: a frase muda, e o cartão diz quem acompanha e que vence em 10 dias",
      adjusted.text.includes("Objetivo ajustado.") && adjusted.text.includes("4 de 5 tentativas na roda de conversa") && adjusted.text.includes("Acompanha: AEE") && !adjusted.text.includes("AEE e sala comum") && adjusted.deadline === "vence em 10 dias",
      JSON.stringify({ deadline: adjusted.deadline }));

    // Em revisão: o objetivo tem saída (ajustar e voltar, ou voltar como está).
    await page.evaluate((id) => [...document.querySelectorAll(`#objetivo-${id} button`)].find((button) => button.textContent.includes("Marcar para revisão"))?.click(), objectiveId);
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "revisao", { timeout: 20000 });
    const review = await cardOf(objectiveId);
    check("em revisão: oferece ajustar e voltar, ou voltar a trabalhar, e não registra aula",
      review.text.includes("Em revisão") && review.buttons.some((item) => item.startsWith("Ajustar e voltar a trabalhar")) && review.buttons.some((item) => item.startsWith("Voltar a trabalhar")) && !review.buttons.some((item) => item.startsWith("Registrar aula")) && review.deadline === "",
      JSON.stringify(review.buttons));
    await page.evaluate((id) => [...document.querySelectorAll(`#objetivo-${id} button`)].find((button) => button.textContent.trim().startsWith("Voltar a trabalhar"))?.click(), objectiveId);
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "reativado", { timeout: 20000 });
    const back = await cardOf(objectiveId);
    check("voltar a trabalhar: o objetivo fica ativo de novo, com Registrar aula", back.text.includes("Objetivo ativo de novo.") && back.text.includes("Ativo") && back.buttons.some((item) => item.startsWith("Registrar aula")), JSON.stringify(back.buttons));

    // Ajustar e voltar a trabalhar: o critério volta ao de antes, e o objetivo sai da revisão.
    await page.evaluate((id) => [...document.querySelectorAll(`#objetivo-${id} button`)].find((button) => button.textContent.includes("Marcar para revisão"))?.click(), objectiveId);
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "revisao", { timeout: 20000 });
    await page.click(`#objetivo-${objectiveId} a[href*="/ppi/objetivo/${objectiveId}?voltar=1"]`);
    await page.waitForSelector("#dueDay");
    await chooseOther(page, "Como saberemos que conseguiu", original);
    await page.click('label:has(#acompanha-ambos)');
    await page.$eval("#dueDay", (input, value) => { input.value = value; }, addDays(today, 42));
    await clickByText(page, "Salvar e voltar a trabalhar");
    await until(page, () => new URLSearchParams(location.search).get("aviso") === "ajustado", { timeout: 20000 });
    const restored = await cardOf(objectiveId);
    check("ajustar e voltar a trabalhar: ativo, com o critério de antes e até a nova data",
      restored.text.includes("Ativo") && !restored.text.includes("Em revisão") && restored.text.includes(original) && restored.text.includes("Acompanha: AEE e sala comum") && restored.deadline === `até ${isoToBr(addDays(today, 42)).slice(0, 5)}`,
      JSON.stringify({ deadline: restored.deadline }));
    check("objetivo vivo: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("plano: revisão guiada (manter, ajustar, alcançado) e o resumo montado", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const readForm = () => page.evaluate(() => {
      const details = document.querySelector("#revisao details");
      if (details) details.open = true;
      return [...document.querySelectorAll("#revisao fieldset[data-decisao]")].map((fieldset) => ({
        id: fieldset.dataset.decisao,
        action: fieldset.dataset.acao ?? "",
        reading: fieldset.querySelector("[data-leitura]")?.textContent.trim() ?? "",
        choices: [...fieldset.querySelectorAll('input[type="radio"]')].map((input) => input.closest("label")?.textContent.trim()),
        checked: fieldset.querySelector("input:checked")?.value ?? "",
      }));
    });
    const statusOf = (id) => page.evaluate((objectiveId) => {
      const card = document.getElementById(`objetivo-${objectiveId}`);
      return [...(card?.querySelectorAll("span") ?? [])].map((item) => item.textContent.trim()).find((text) => ["Ativo", "Em revisão", "Alcançado"].includes(text)) ?? "";
    }, id);
    const openCards = await page.evaluate(() => [...document.querySelectorAll('[id^="objetivo-"]')]
      .filter((card) => [...card.querySelectorAll("span")].some((item) => ["Ativo", "Em revisão"].includes(item.textContent.trim())))
      .map((card) => card.id.slice("objetivo-".length)));
    const groups = await readForm();
    check("revisão guiada: um grupo por objetivo aberto, com manter, ajustar e alcançado",
      groups.length >= 2 && groups.map((group) => group.id).join() === openCards.join() && groups.every((group) => group.choices.join("|") === "Manter|Ajustar|Alcançado"),
      JSON.stringify({ groups: groups.map((group) => group.choices), openCards }));
    check("revisão guiada: cada objetivo diz onde está e já vem com a escolha de onde está",
      groups.length >= 2 && groups.every((group) => /^(Ainda sem registro de aula\.|Último registro: .+ · meta: .+\.|Os registros mostram a meta alcançada \(.+\)\.)$/.test(group.reading) && ["manter", "ajustar"].includes(group.checked)),
      JSON.stringify(groups.map((group) => [group.reading, group.checked])));
    if (groups.length < 2) { await ctx.close(); return; }
    const [first, second] = groups;

    // Sem a escolha de um objetivo, o aviso volta ligado a ele.
    await page.evaluate((id) => document.querySelectorAll(`input[name="decisao-${id}"]`).forEach((input) => { input.checked = false; input.required = false; }), first.id);
    await clickByText(page, "Registrar revisão");
    await until(page, () => Boolean(document.querySelector('#revisao [role="alert"]')), { timeout: 15000 });
    const alert = await page.evaluate(() => ({ text: document.querySelector('#revisao [role="alert"]')?.textContent ?? "", links: [...document.querySelectorAll('#revisao [role="alert"] a')].map((link) => link.getAttribute("href")) }));
    check("revisão guiada: sem a escolha de um objetivo, o aviso leva a ele",
      alert.text.includes("Escolha manter, ajustar ou alcançado para cada objetivo.") && alert.links.includes(`#decisao-${first.id}-manter`), JSON.stringify(alert));

    await page.click(`label:has(#decisao-${first.id}-ajustar)`);
    await page.click(`label:has(#decisao-${second.id}-alcancado)`);
    await page.$eval("#review-summary", (input) => { input.value = ""; });
    await clickByText(page, "Registrar revisão");
    await until(page, () => (document.querySelector('#revisao ol[aria-label="Revisões registradas"] li')?.textContent ?? "").includes("Para ajustar:"), { timeout: 20000 });
    const summary = await page.$eval('#revisao ol[aria-label="Revisões registradas"] li .whitespace-pre-line', (item) => item.textContent);
    const kept = groups.slice(2).map((group) => group.action);
    check("revisão guiada: o resumo sai montado das escolhas, sem texto a escrever",
      summary.includes(`Para ajustar: ${first.action}.`) && summary.includes(`Alcançado: ${second.action}.`) && kept.every((action) => summary.includes(action)),
      summary);
    check("revisão guiada: ajustar põe o objetivo em revisão; alcançado vira conquista", (await statusOf(first.id)) === "Em revisão" && (await statusOf(second.id)) === "Alcançado",
      JSON.stringify([await statusOf(first.id), await statusOf(second.id)]));
    const after = await readForm();
    check("revisão guiada: depois, o alcançado sai da revisão, e o em revisão vem em ajustar",
      !after.some((group) => group.id === second.id) && after.find((group) => group.id === first.id)?.checked === "ajustar", JSON.stringify(after.map((group) => [group.id, group.checked])));
    await page.goto(`${BASE}${danteHref}/linha-do-tempo`, { waitUntil: "networkidle2" });
    check("revisão guiada: o objetivo alcançado entra na evolução como conquista", (await textOf(page)).includes("Objetivo alcançado"));

    // Os dois voltam a ser trabalhados, para as seções seguintes.
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    for (const id of [first.id, second.id]) {
      await page.evaluate((objectiveId) => [...document.querySelectorAll(`#objetivo-${objectiveId} button`)].find((button) => button.textContent.trim().startsWith("Voltar a trabalhar"))?.click(), id);
      await until(page, (objectiveId) => new URLSearchParams(location.search).get("aviso") === "reativado" && new URLSearchParams(location.search).get("objetivo") === objectiveId, { timeout: 20000 }, id);
    }
    check("revisão guiada: os dois voltam a ser trabalhados", (await statusOf(first.id)) === "Ativo" && (await statusOf(second.id)) === "Ativo");
    check("revisão guiada: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("plano: próximo degrau proposto pelos registros (subir, manter e o ritmo)", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(RAVI)}`, { waitUntil: "networkidle2" });
    const raviHref = await page.evaluate((name) => [...document.querySelectorAll("main a[data-student-link]")].find((link) => link.textContent.includes(name))?.getAttribute("href")?.match(/^\/estudantes\/[^/?#]+/)?.[0] ?? "", RAVI);
    check("degrau: a equipe do AEE abre o plano do Ravi", Boolean(raviHref), raviHref);
    if (!raviHref) { await ctx.close(); return; }

    // Um objetivo novo: no início com apoio físico parcial; meta, supervisão.
    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    const before = await page.$$eval('[id^="objetivo-"]', (cards) => cards.map((card) => card.id));
    for (const label of ["O que o estudante vai fazer", "Com qual apoio ou condição", "Como saberemos que conseguiu"]) {
      const value = await page.evaluate((l) => [...[...document.querySelectorAll("#novo-objetivo label")].find((item) => item.textContent.includes(l))?.control?.options ?? []].find((option) => option.value && !option.value.startsWith("__"))?.value ?? "", label);
      if (value) await choose(page, label, value);
    }
    await page.select("#currentSupport", "4");
    await page.select("#targetSupport", "1");
    await clickByText(page, "Salvar objetivo no plano");
    await until(page, () => (document.querySelector("#novo-objetivo")?.textContent ?? "").includes("Objetivo salvo no plano."), { timeout: 20000 });
    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    const objectiveId = (await page.$$eval('[id^="objetivo-"]', (cards) => cards.map((card) => card.id))).find((id) => !before.includes(id))?.slice("objetivo-".length) ?? "";
    check("degrau: o objetivo novo entra no plano", Boolean(objectiveId));
    if (!objectiveId) { await ctx.close(); return; }
    const box = () => page.evaluate((id) => {
      const card = document.getElementById(`objetivo-${id}`);
      const step = card?.querySelector("[data-degrau]");
      return {
        text: step?.textContent.replace(/\s+/g, " ").trim() ?? "",
        proposal: step?.querySelector("[data-proposta]")?.textContent.trim() ?? "",
        pace: step?.querySelector("[data-ritmo]")?.textContent.trim() ?? "",
        buttons: [...(step?.querySelectorAll("button") ?? [])].map((button) => button.textContent.replace(/:.*$/, "").trim()),
        history: [...(step?.querySelectorAll("details li") ?? [])].map((item) => item.textContent.replace(/\s+/g, " ").trim()),
      };
    }, objectiveId);
    const lesson = async (level, daysBack = 0) => {
      await page.goto(`${BASE}${raviHref}/diario?objetivo=${objectiveId}`, { waitUntil: "networkidle2" });
      if (daysBack) {
        await page.click("label:has(#dia-outro)");
        await appears(page, "#lessonDay", 5000);
        await page.$eval("#lessonDay", (input, value) => { input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); }, addDays(brDay(), -daysBack));
      }
      await page.click('input[name="participation"][value="total"]');
      await page.select("#supportLevel", String(level));
      await page.click('input[name="criterionMet"][value="parcial"]');
      await clickByText(page, "Salvar registro");
      await until(page, () => Boolean(document.querySelector("[data-resultado-registro]")), { timeout: 20000 });
      return page.evaluate(() => ({ text: document.querySelector("[data-proposta-degrau]")?.textContent.trim() ?? "", href: document.querySelector("[data-proposta-degrau] a")?.getAttribute("href") ?? "" }));
    };

    // Quatro aulas (há 3, 2 e 1 semana, e hoje): a primeira com apoio físico parcial, as três seguintes com modelo.
    await lesson(4, 21);
    await lesson(3, 14);
    const third = await lesson(3, 7);
    check("degrau: com menos de 3 aulas com menos apoio, o registro salvo não propõe mudar", third.text === "", third.text);
    const fourth = await lesson(3);
    check("degrau: no registro salvo, a proposta de subir e o caminho para decidir no Plano",
      fourth.text.startsWith("As 3 últimas aulas saíram com menos apoio que Apoio físico parcial. Os registros propõem subir para Modelo.") && fourth.href === `${raviHref}/ppi#objetivo-${objectiveId}`, JSON.stringify(fourth));
    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    const proposed = await box();
    check("degrau: o objetivo diz o degrau de trabalho, o que as atividades miram e a proposta dos registros",
      proposed.text.startsWith("Degrau de trabalho: Apoio físico parcial · as atividades miram Modelo") && proposed.proposal.endsWith("Os registros propõem subir para Modelo.") && JSON.stringify(proposed.buttons) === JSON.stringify(["Subir o degrau para Modelo", "Manter em Apoio físico parcial"]),
      JSON.stringify(proposed));
    check("degrau: com 4 aulas, só a equipe vê o ritmo até a meta", /^No ritmo atual, meta em ~\d+ semanas?\.$/.test(proposed.pace), proposed.pace);

    // Manter: fica no histórico, e a próxima proposta espera 3 aulas novas.
    await page.evaluate((id) => [...document.querySelectorAll(`#objetivo-${id} [data-degrau] button`)].find((button) => button.textContent.trim().startsWith("Manter em"))?.click(), objectiveId);
    await until(page, (id) => new URLSearchParams(location.search).get("aviso") === "degrau-mantido" && new URLSearchParams(location.search).get("objetivo") === id, { timeout: 20000 }, objectiveId);
    const kept = await box();
    check("degrau: manter fica no histórico, e a proposta espera 3 aulas novas",
      (await textOf(page)).includes("Degrau mantido.") && kept.buttons.length === 0 && kept.text.includes("Com 3 aulas registradas desde a última mudança, a plataforma propõe o próximo degrau.") && kept.history.length === 1 && kept.history[0].startsWith("Manteve em Apoio físico parcial"),
      JSON.stringify(kept));

    // Três aulas novas com modelo: a proposta volta, e subir muda o degrau de trabalho.
    for (let index = 0; index < 3; index += 1) await lesson(3);
    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    check("degrau: com 3 aulas novas, a proposta de subir volta", (await box()).buttons.includes("Subir o degrau para Modelo"));
    await page.evaluate((id) => [...document.querySelectorAll(`#objetivo-${id} [data-degrau] button`)].find((button) => button.textContent.trim().startsWith("Subir o degrau"))?.click(), objectiveId);
    await until(page, (id) => new URLSearchParams(location.search).get("aviso") === "degrau-subiu" && new URLSearchParams(location.search).get("objetivo") === id, { timeout: 20000 }, objectiveId);
    const climbed = await box();
    check("degrau: subir muda o degrau de trabalho, e as atividades passam a mirar o próximo",
      (await textOf(page)).includes("O degrau de trabalho subiu.") && climbed.text.startsWith("Degrau de trabalho: Modelo · as atividades miram Instrução verbal") && climbed.buttons.length === 0,
      JSON.stringify(climbed));
    check("degrau: o histórico guarda as duas decisões, a mais recente primeiro, com quem decidiu",
      climbed.history.length === 2 && climbed.history[0].startsWith("Subiu de Apoio físico parcial para Modelo") && climbed.history[0].includes(DEMO_ACCOUNTS.professor_aee.name) && climbed.history[1].startsWith("Manteve em Apoio físico parcial"),
      JSON.stringify(climbed.history));
    check("degrau: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("registro de aula: objetivo em foco, papel da conta e erros juntos", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const main = `#${CONTENT_ID}`;

    const quick = await page.evaluate((selector) => {
      const link = [...document.querySelectorAll(`${selector} a[href="/estudantes?acao=registrar"]`)].find((item) => item.textContent.includes("Registrar aula"));
      link?.click();
      return Boolean(link);
    }, main);
    if (!quick) throw new Error("botão Registrar aula não encontrado no Início");
    await until(page, () => location.search.includes("acao=registrar") && Boolean(document.querySelector("h1")?.textContent.includes("registrar a aula")));
    await settle(page);
    const picker = await page.evaluate((selector) => ({
      signUp: Boolean(document.querySelector(`${selector} a[href="/estudantes/novo"]`)),
      students: [...document.querySelectorAll(`${selector} a[href$="/diario"]`)].map((link) => link.getAttribute("href")),
    }), main);
    check("Registrar uma aula (Início): escolhe o estudante, sem Novo estudante", !picker.signUp && picker.students.includes(`${danteHref}/diario`), JSON.stringify(picker));
    await page.click(`${main} a[href="${danteHref}/diario"]`);
    await until(page, (path) => location.pathname === path && [...document.querySelectorAll("h2")].some((title) => title.textContent.includes("Registrar aula ou atendimento")), { timeout: 20000 }, `${danteHref}/diario`);
    await settle(page);
    check("Registrar uma aula (Início): chega ao registro do estudante", new URL(page.url()).pathname === `${danteHref}/diario`, page.url());

    const form = await page.evaluate(() => {
      const select = document.querySelector("#objectiveId");
      return { value: select?.value ?? null, options: [...(select?.options ?? [])].filter((option) => option.value).map((option) => option.textContent) };
    });
    check("registro: com objetivo no plano, um objetivo já vem escolhido", Boolean(form.value) && form.options.length > 0, JSON.stringify(form));
    check("registro: cada objetivo tem um rótulo próprio", new Set(form.options).size === form.options.length, JSON.stringify(form.options));
    const role = await page.evaluate(() => ({ shown: document.querySelector("[data-papel]")?.textContent, sent: [...document.querySelectorAll('input[type="hidden"][name="authorRole"]')].map((input) => input.value) }));
    check("registro: o papel vem da conta do AEE, sem perguntar", role.shown === "Professor(a) do AEE" && role.sent.length === 1 && role.sent[0] === "professor_aee" && !(await page.$("select#authorRole")), JSON.stringify(role));

    const posts = [];
    const onRequest = (request) => { if (request.method() === "POST") posts.push(request.url()); };
    page.on("request", onRequest);
    await clickByText(page, "Salvar registro");
    await until(page, () => document.activeElement?.matches('form [role="alert"]'), { timeout: 5000 });
    page.off("request", onRequest);
    const summary = await page.evaluate(() => {
      const alert = document.querySelector('form [role="alert"]');
      const targets = [...(alert?.querySelectorAll("a") ?? [])].map((link) => link.getAttribute("href"));
      return {
        text: alert?.textContent ?? "",
        targets,
        reachable: targets.every((href) => href?.startsWith("#") && Boolean(document.getElementById(href.slice(1)))),
        focused: document.activeElement === alert,
        inline: document.querySelectorAll('form p[id$="-erro"]').length,
      };
    });
    check("registro: os erros aparecem juntos, com link para cada campo e o foco no resumo",
      summary.text.includes("faltam 3 respostas") && summary.targets.length === 3 && summary.reachable && summary.focused && summary.inline === 3 && posts.length === 0, JSON.stringify({ ...summary, posts }));
    await page.click('input[name="participation"][value="parcial"]');
    const left = await page.evaluate(() => ({ text: document.querySelector('form [role="alert"]')?.textContent ?? "", inline: document.querySelectorAll('form p[id$="-erro"]').length }));
    check("registro: ao responder, o problema sai do resumo", left.text.includes("faltam 2 respostas") && left.inline === 2, JSON.stringify(left));

    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const overviewLinks = await page.$$eval('article[aria-label^="Objetivo:"] a[href*="/diario?objetivo="]', (links) => links.length);
    const overviewCards = await page.$$eval('article[aria-label^="Objetivo:"]', (cards) => cards.length);
    // Cada coisa uma vez: o Resumo não repete "Registrar aula" em cada objetivo; a aula de um objetivo se registra pelo Plano (abaixo).
    check("resumo: os objetivos não repetem o registrar a aula", overviewCards > 0 && overviewLinks === 0, `${overviewLinks} de ${overviewCards}`);

    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const objectiveLinks = await page.$$eval('a[href*="/diario?objetivo="]', (links) => links.map((link) => link.getAttribute("href")));
    const target = objectiveLinks.find((href) => !href.endsWith(`=${form.value}`)) ?? objectiveLinks[0];
    if (!target) check("plano: cada objetivo ativo oferece registrar a aula", false, "nenhum link com ?objetivo=");
    else {
      const wanted = new URL(target, BASE).searchParams.get("objetivo");
      await page.goto(`${BASE}${target}`, { waitUntil: "networkidle2" });
      const chosen = await page.$eval("#objectiveId", (select) => ({ value: select.value, label: select.selectedOptions[0]?.textContent ?? "" }));
      check("registro: o objetivo do link (?objetivo=) vem escolhido", chosen.value === wanted, JSON.stringify({ chosen, wanted }));
      await page.click('input[name="participation"][value="total"]');
      await page.select("#supportLevel", "2");
      await page.click('input[name="criterionMet"][value="parcial"]');
      const note = `Teste E2E: objetivo vindo do plano. ${Date.now()}`;
      await page.type("#note", note);
      // "O que tentar no próximo encontro", em Adicionar mais detalhes.
      const tried = await page.evaluate(() => {
        const group = [...document.querySelectorAll("fieldset")].find((item) => item.querySelector("legend")?.textContent.includes("O que tentar no próximo encontro"));
        group?.closest("details")?.setAttribute("open", "");
        const option = [...(group?.querySelectorAll("label") ?? [])].find((label) => label.textContent.trim() === "Trabalhar em dupla");
        option?.click();
        return Boolean(option);
      });
      check("registro: dá para deixar o que tentar no próximo encontro", tried);
      await clickByText(page, "Salvar registro");
      await until(page, (text) => document.querySelector("#historico-registros")?.textContent.includes(text), { timeout: 20000 }, note);
      const card = await page.evaluate((text) => [...document.querySelectorAll("#historico-registros [data-registro]")].find((item) => item.textContent.includes(text))?.textContent ?? "", note);
      const action = chosen.label.split(" · ")[1]?.replace(/…$/, "") ?? "";
      check("registro: só participação, apoio e resultado bastam para salvar, com o objetivo e o papel certos", Boolean(action) && card.includes(action) && card.includes("Professor(a) do AEE"), card.slice(0, 200));
      const result = await page.evaluate(() => {
        const box = document.querySelector("[data-resultado-registro]");
        const heading = box?.querySelector("h3");
        return {
          heading: heading?.textContent ?? "",
          focused: Boolean(heading) && document.activeElement === heading,
          steps: box?.querySelector('[data-support-steps="regular"] [role="img"]')?.getAttribute("aria-label") ?? "",
          highlighted: box?.querySelectorAll(".outline-brand").length ?? 0,
          sentence: box?.querySelector("[data-resultado-frase]")?.textContent ?? "",
          links: [...(box?.querySelectorAll("a") ?? [])].map((link) => [link.textContent.trim(), link.getAttribute("href")]),
          buttons: [...(box?.querySelectorAll("button") ?? [])].map((button) => button.textContent.trim()),
          form: Boolean(document.querySelector("#objectiveId")),
        };
      });
      check("registro salvo: o cartão troca o formulário pelos degraus do objetivo, com a aula nova em destaque e uma frase",
        result.heading === "Registro salvo" && result.focused && /aula/.test(result.steps) && result.highlighted === 1 && /Instrução verbal.*meta Supervisão|Meta alcançada/.test(result.sentence) && !result.form, JSON.stringify(result));
      check("registro salvo: os próximos passos (outro estudante, outra aula, evolução)",
        result.links.some(([text, href]) => text === "Registrar outro estudante" && href === "/estudantes?acao=registrar") && result.buttons.includes(`Outra aula de ${DANTE_FIRST}`) && result.links.some(([text, href]) => text === "Ver evolução" && href === `${danteHref}/linha-do-tempo`), JSON.stringify(result));
      await clickByText(page, `Outra aula de ${DANTE_FIRST}`);
      await until(page, () => document.activeElement?.id === "objectiveId", { timeout: 5000 });
      const again = await page.evaluate(() => ({ value: document.querySelector("#objectiveId")?.value, focus: document.activeElement?.id, participation: document.querySelector('input[name="participation"]:checked')?.value ?? null, card: Boolean(document.querySelector("[data-resultado-registro]")) }));
      check("registro salvo: 'Outra aula' volta ao formulário vazio, com um objetivo escolhido", Boolean(again.value) && again.focus === "objectiveId" && again.participation === null && !again.card, JSON.stringify(again));

      // A aula seguinte começa de onde a anterior parou: no registro e no cartão do objetivo, no Plano.
      const tip = `Da última aula (${formatDateShort(new Date())}, ${firstName(DEMO_ACCOUNTS.professor_aee.name)}): trabalhar em dupla`;
      const formTip = await page.evaluate(() => document.querySelector("[data-ultima-aula]")?.textContent.trim() ?? "");
      check("o que tentar: a aula seguinte do objetivo abre com a dica da última aula", again.value === wanted && formTip === tip, JSON.stringify({ formTip, tip, objective: again.value }));
      await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
      const cardTip = await page.evaluate((id) => document.querySelector(`#objetivo-${id} [data-ultima-aula]`)?.textContent.trim() ?? "", wanted);
      check("o que tentar: o cartão do objetivo no Plano mostra a dica da última aula", cardTip === tip, JSON.stringify({ cardTip, tip }));

      // A aula de ontem, registrada hoje, fica com o dia da aula.
      await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
      const dayField = await page.evaluate(() => ({ checked: document.querySelector('input[name="lessonDayChoice"]:checked')?.value ?? null, sent: document.querySelector('input[type="hidden"][name="lessonDay"]')?.value ?? null }));
      check("dia da aula: o registro começa em Hoje", dayField.checked === "hoje" && /^\d{4}-\d{2}-\d{2}$/.test(dayField.sent ?? ""), JSON.stringify(dayField));
      await page.click("label:has(#dia-outro)");
      await appears(page, "#lessonDay", 5000);
      const calendar = await page.$eval("#lessonDay", (input) => ({ min: input.min, max: input.max, value: input.value }));
      check("dia da aula: Outro dia abre o calendário de hoje até 30 dias atrás", calendar.max === dayField.sent && Boolean(calendar.min) && calendar.min < calendar.max && calendar.value === "", JSON.stringify(calendar));
      await page.click('input[name="participation"][value="parcial"]');
      await page.select("#supportLevel", "3");
      await page.click('input[name="criterionMet"][value="sim"]');
      await clickByText(page, "Salvar registro");
      await until(page, () => document.activeElement?.matches('form [role="alert"]'), { timeout: 5000 });
      const dayAlert = await page.evaluate(() => {
        const alert = document.querySelector('form [role="alert"]');
        return { text: alert?.textContent ?? "", targets: [...(alert?.querySelectorAll("a") ?? [])].map((link) => link.getAttribute("href")) };
      });
      check("dia da aula: Outro dia sem a data não salva e leva ao calendário", dayAlert.text.includes("falta 1 resposta") && dayAlert.text.includes("Escolha o dia da aula") && JSON.stringify(dayAlert.targets) === '["#lessonDay"]', JSON.stringify(dayAlert));
      await page.click("label:has(#dia-ontem)");
      const yesterdayNote = `Teste E2E: aula de ontem. ${Date.now()}`;
      await page.type("#note", yesterdayNote);
      await clickByText(page, "Salvar registro");
      await until(page, (text) => document.querySelector("#historico-registros")?.textContent.includes(text), { timeout: 20000 }, yesterdayNote);
      const yesterdayCard = await page.evaluate((text) => [...document.querySelectorAll("#historico-registros [data-registro]")].find((item) => item.textContent.includes(text))?.querySelector("h3")?.textContent ?? "", yesterdayNote);
      const yesterday = formatDate(new Date(Date.now() - 86_400_000));
      check("dia da aula: a aula de ontem fica com a data de ontem", yesterdayCard === yesterday, JSON.stringify({ yesterdayCard, yesterday }));

      // Corrigir e excluir: só quem registrou, por alguns dias, com rastro no histórico de acessos.
      const own = await page.evaluate((text) => {
        const card = [...document.querySelectorAll("#historico-registros [data-registro]")].find((item) => item.textContent.includes(text));
        return { id: card?.id ?? "", fix: card?.querySelector('a[href*="/diario/"]')?.getAttribute("href") ?? "" };
      }, yesterdayNote);
      const withoutFix = await page.$$eval("#historico-registros [data-registro]", (cards) => cards.filter((card) => !card.querySelector('a[href*="/diario/"]')).length);
      check("corrigir: o registro próprio tem Corrigir; os da demonstração, de outra pessoa, não", Boolean(own.id) && own.fix === `${danteHref}/diario/${own.id.replace("registro-", "")}` && withoutFix > 0, JSON.stringify({ own, withoutFix }));
      await page.goto(`${BASE}${own.fix}`, { waitUntil: "networkidle2" });
      const reopened = await page.evaluate(() => ({
        day: document.querySelector('input[name="lessonDayChoice"]:checked')?.value ?? null,
        participation: document.querySelector('input[name="participation"]:checked')?.value ?? null,
        support: document.querySelector("#supportLevel")?.value ?? null,
        criterion: document.querySelector('input[name="criterionMet"]:checked')?.value ?? null,
        note: document.querySelector("#note")?.value ?? null,
        buttons: [...document.querySelectorAll('button[type="submit"]')].map((button) => button.textContent.trim()),
      }));
      check("corrigir: o formulário reabre com as respostas e o dia da aula", reopened.day === "ontem" && reopened.participation === "parcial" && reopened.support === "3" && reopened.criterion === "sim" && reopened.note === yesterdayNote && reopened.buttons.includes("Salvar correção"), JSON.stringify(reopened));
      const other = await newSession();
      await login(other.page, "professor_sala");
      const otherResponse = await other.page.goto(`${BASE}${own.fix}`, { waitUntil: "networkidle2" });
      check("corrigir: outra pessoa da equipe não abre a correção", otherResponse?.status() === 404, `status=${otherResponse?.status()}`);
      await other.page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
      const classroomForm = await other.page.evaluate(() => ({ form: Boolean(document.querySelector('input[name="lessonDayChoice"]')), attendance: Boolean(document.querySelector('input[name="attendance"]')) }));
      check("frequência: a sala comum registra a aula sem a pergunta do AEE", classroomForm.form && !classroomForm.attendance, JSON.stringify(classroomForm));
      await other.ctx.close();
      await page.select("#supportLevel", "2");
      const fixedNote = `${yesterdayNote} Corrigido.`;
      await page.focus("#note");
      await page.keyboard.down("Control");
      await page.keyboard.press("KeyA");
      await page.keyboard.up("Control");
      await page.type("#note", fixedNote);
      await clickByText(page, "Salvar correção");
      await until(page, () => location.search.includes("aviso=corrigido"), { timeout: 20000 });
      await settle(page);
      const fixed = await page.evaluate((id) => {
        const card = document.getElementById(id);
        const focused = document.activeElement;
        return { text: card?.textContent ?? "", focused: Boolean(card?.contains(focused)) && focused?.getAttribute("role") === "status", hash: location.hash };
      }, own.id);
      check("corrigir: volta ao registro, com o aviso, o texto novo e a marca de corrigido", fixed.text.includes("Registro corrigido.") && fixed.text.includes(fixedNote) && fixed.text.includes("corrigido em") && fixed.focused && fixed.hash === `#${own.id}`, JSON.stringify(fixed).slice(0, 400));

      await page.goto(`${BASE}${own.fix}`, { waitUntil: "networkidle2" });
      await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { if (item.querySelector("summary")?.textContent.includes("Excluir")) item.open = true; }));
      await clickByText(page, "Excluir o registro");
      await until(page, () => location.search.includes("aviso=excluido"), { timeout: 20000 });
      await settle(page);
      const gone = await page.evaluate((id) => ({ card: Boolean(document.getElementById(id)), notice: document.querySelector("#historico-registros [role=status]")?.textContent ?? "" }), own.id);
      check("excluir: o registro sai do histórico, com o aviso", !gone.card && gone.notice.includes("Registro excluído."), JSON.stringify(gone));
      const family = await newSession();
      await login(family.page, "familia");
      await family.page.goto(`${BASE}/familia/${danteHref.split("/").pop()}/privacidade`, { waitUntil: "networkidle2" });
      const trail = await textOf(family.page);
      const lessonDayShort = formatDateShort(new Date(Date.now() - 86_400_000));
      check("corrigir e excluir deixam rastro no histórico de acessos", trail.split("\n").some((line) => line.startsWith("editou · ") && line.includes(`Registro de aula de ${lessonDayShort} (corrigido)`)) && trail.split("\n").some((line) => line.startsWith("excluiu · ") && line.includes(`Registro de aula de ${lessonDayShort}`)), trail.slice(0, 300));
      await family.ctx.close();

      // Frequência do AEE no mesmo envio: a falta de anteontem, sem aula; a aula de hoje já marcou o atendimento.
      await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
      const attendanceField = await page.evaluate(() => ({ options: [...document.querySelectorAll('input[name="attendance"]')].map((input) => input.value), checked: document.querySelector('input[name="attendance"]:checked')?.value ?? null }));
      check("frequência: o registro do AEE pergunta pelo atendimento, já em Realizado", JSON.stringify(attendanceField.options) === '["realizado","falta","cancelamento"]' && attendanceField.checked === "realizado", JSON.stringify(attendanceField));
      const missedDay = addDays(brDay(), -2);
      await page.click("label:has(#dia-outro)");
      await appears(page, "#lessonDay", 5000);
      await page.$eval("#lessonDay", (input, value) => { input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); }, missedDay);
      await page.click("label:has(#atendimento-falta)");
      const missedForm = await page.evaluate(() => ({
        participation: Boolean(document.querySelector('input[name="participation"]')),
        objective: Boolean(document.querySelector("#objectiveId")),
        reason: Boolean(document.querySelector("#attendanceReason")),
        buttons: [...document.querySelectorAll('button[type="submit"]')].map((button) => button.textContent.trim()),
      }));
      check("frequência: com Falta não houve aula, e só o motivo é perguntado", !missedForm.participation && !missedForm.objective && missedForm.reason && missedForm.buttons.includes("Registrar a falta"), JSON.stringify(missedForm));
      await clickByText(page, "Registrar a falta");
      await until(page, () => document.activeElement?.matches('form [role="alert"]'), { timeout: 5000 });
      const reasonAlert = await page.evaluate(() => {
        const alert = document.querySelector('form [role="alert"]');
        return { text: alert?.textContent ?? "", targets: [...(alert?.querySelectorAll("a") ?? [])].map((link) => link.getAttribute("href")) };
      });
      check("frequência: falta sem motivo não salva e leva ao campo", reasonAlert.text.includes("falta 1 resposta") && reasonAlert.text.includes("Diga o motivo da falta.") && JSON.stringify(reasonAlert.targets) === '["#attendanceReason"]', JSON.stringify(reasonAlert));
      const missedReason = `Consulta médica informada pela família ${Date.now()}`;
      await page.type("#attendanceReason", missedReason);
      await clickByText(page, "Registrar a falta");
      await until(page, () => document.querySelector("#registro-salvo")?.textContent === "Falta registrada", { timeout: 20000 });
      const missedCard = await page.evaluate(() => ({ text: document.querySelector("[data-resultado-registro]")?.textContent ?? "", focused: document.activeElement?.id === "registro-salvo" }));
      check("frequência: a falta é confirmada no lugar do registro", missedCard.text.includes(`Atendimento do AEE de ${isoToBr(missedDay)}.`) && missedCard.text.includes("Ver a frequência") && missedCard.focused, JSON.stringify(missedCard).slice(0, 300));
      await page.goto(`${BASE}${danteHref}/atendimentos-aee`, { waitUntil: "networkidle2" });
      const sessions = await page.$$eval("main li", (items) => items.map((item) => ({ day: item.querySelector("h3")?.textContent ?? "", text: item.textContent ?? "" })).filter((item) => item.day));
      const missedRow = sessions.find((item) => item.day === formatDate(dayFromInput(missedDay)));
      const todayRow = sessions.find((item) => item.day === formatDate(new Date()));
      check("frequência: a falta entra na frequência do AEE, com o motivo", Boolean(missedRow?.text.includes("Falta") && missedRow.text.includes(missedReason)), JSON.stringify(missedRow ?? sessions.slice(0, 3)));
      check("frequência: a aula do AEE registrada hoje marcou o atendimento como realizado", Boolean(todayRow?.text.includes("Realizado")), JSON.stringify(todayRow ?? sessions.slice(0, 3)));
      await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
      const noLesson = await page.evaluate((reason) => document.querySelector("#historico-registros")?.textContent.includes(reason) ?? false, missedReason);
      check("frequência: a falta não vira registro de aula", !noLesson);
    }
    check("registro de aula sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("terapeuta", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "terapeuta");
    for (const [legend, txt] of [
      ["Formas de comunicação mais eficazes", "Prancha com apoio visual funciona melhor."],
      ["Recursos de acessibilidade utilizados", "Fone abafador e prancha."],
      ["Fatores que facilitam a participação", "Antecipação e temas de interesse."],
      ["Estratégias que podem ser testadas", "Pareamento com miniaturas."],
      ["Orientações aplicáveis à escola", "Avisar transições 2 minutos antes."],
      ["Objetivos compartilhados escola-família", "Ampliar pedidos espontâneos pela prancha."],
    ]) await typeOther(page, legend, txt);
    // O envio fica segurado até conferir a espera: botão travado para um segundo clique e "Enviando…" anunciado.
    await page.setRequestInterception(true);
    let held = null;
    page.on("request", (request) => {
      if (!held && request.method() === "POST" && request.headers()["next-action"]) {
        held = request;
        return;
      }
      request.continue();
    });
    await clickByText(page, "Enviar para a equipe escolar");
    const waiting = await until(page, () => {
      const button = [...document.querySelectorAll("main button")].find((item) => item.textContent.includes("Enviar para a equipe escolar"));
      return Boolean(button?.disabled && button.getAttribute("aria-busy") === "true" && [...document.querySelectorAll('main [role="status"]')].some((status) => status.textContent.includes("Enviando a orientação…")));
    }, { timeout: 10000 });
    check("terapeuta: o envio espera, com o botão travado e Enviando a orientação anunciado", waiting);
    await held?.continue();
    check("terapeuta: a orientação enviada é confirmada em voz", await until(page, () => [...document.querySelectorAll('main [role="status"]')].some((status) => status.textContent.includes("Orientação enviada para a equipe escolar.")), { timeout: 20000 }));
    // Na lista das enviadas: "Pareamento com miniaturas" também é uma das opções do formulário.
    check("relatório de articulação intersetorial", await page.evaluate(() => [...document.querySelectorAll("main dd")].some((item) => item.textContent.includes("Pareamento com miniaturas."))));
    check("terapeuta sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("início: fila de trabalho", async () => {
    const queueOf = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-queue]")].map((group) => [
      group.dataset.queue,
      [...group.querySelectorAll("a[data-queue-kind]")].map((link) => ({ kind: link.dataset.queueKind, crossed: link.hasAttribute("data-crossed"), text: link.textContent.replace(/\s+/g, " "), href: link.getAttribute("href") })),
    ])));
    const open = async (role) => {
      const session = await newSession();
      await login(session.page, role);
      await session.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
      return { ...session, queue: await queueOf(session.page), text: await contentText(session.page) };
    };

    const coord = await open("coordenacao");
    const recent = coord.queue["desde-ontem"] ?? [];
    const due = coord.queue["pendencias"] ?? [];
    check("início: 'Desde ontem' traz a aula que a professora do AEE registrou, com link para o histórico", recent.some((item) => item.kind === "aula" && item.text.includes(DANTE) && item.href === `${danteHref}/diario#historico-registros`), JSON.stringify(recent));
    check("início: 'Desde ontem' traz a orientação do terapeuta", recent.some((item) => item.kind === "orientacao" && item.text.includes(DANTE)), JSON.stringify(recent));
    check("início: o estudante que avança não aparece como alerta", ![...recent, ...due].some((item) => item.crossed && item.text.includes(DANTE)), JSON.stringify([...recent, ...due].filter((item) => item.crossed)));
    check("início: sem contador de avisos nem 'Pede atenção'", !/com aviso|Pede atenção/.test(coord.text));
    const coordActions = await coord.page.$$eval("main .page-header a", (links) => links.map((link) => ({ text: link.textContent.trim(), href: link.getAttribute("href") })));
    check("início (coordenação): ações de quem acompanha a escola", coordActions.some((link) => link.text === "Acompanhar a escola" && link.href === "/painel") && coordActions.some((link) => link.text === "Consultar um estudante") && !coordActions.some((link) => link.text === "Registrar aula"), JSON.stringify(coordActions));
    check("início: sem erros de cliente (coordenação)", coord.errors.length === 0, coord.errors.join("; "));
    await coord.ctx.close();

    const teacher = await open("professor_aee");
    check("início: a própria aula não volta como novidade", !(teacher.queue["desde-ontem"] ?? []).some((item) => item.kind === "aula" && item.text.includes(DANTE)), JSON.stringify(teacher.queue["desde-ontem"]));
    await teacher.ctx.close();

    const network = await open("secretaria");
    const networkItems = Object.values(network.queue).flat();
    check("início (Secretaria): a revisão vencida passa do limite e aparece em número", (network.queue["pendencias"] ?? []).some((item) => item.kind === "revisao" && item.crossed), JSON.stringify(network.queue));
    check("início (Secretaria): fila sem nomes, ligada ao Painel", networkItems.length > 0 && networkItems.every((item) => item.href.startsWith("/painel")) && ![DANTE, RAVI, DEMO_STUDENTS.livia.name].some((name) => network.text.includes(name)), JSON.stringify(networkItems));
    await network.ctx.close();
  });

  await section("família", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "familia");
    const portal = await page.evaluate(() => ({
      sections: [...document.querySelectorAll("main h2")].map((h) => h.textContent.trim()).filter((title) => title !== "Recados da escola").slice(0, 3),
      steps: document.querySelectorAll("#plano [data-support-steps]").length,
      words: [...document.querySelectorAll("#plano li > p")].map((p) => p.textContent).join(" "),
      privacy: Boolean(document.querySelector('.page-hero a[href$="/privacidade"]')),
      consentsHere: Boolean(document.querySelector("#autorizacoes")),
    }));
    check("família: o portal começa pela última notícia, 'Esta semana na escola' e 'Contar para a escola'", portal.sections[0].startsWith("Última notícia") && portal.sections[1] === "Esta semana na escola" && portal.sections[2] === "Contar para a escola", JSON.stringify(portal.sections));
    check("família: objetivos com os degraus de apoio e uma frase na voz da família", portal.steps >= 1 && portal.steps <= 2 && /fez |objetivo é fazer|preferiu não fazer/.test(portal.words), JSON.stringify(portal));
    check("família: privacidade a um toque, fora do portal", portal.privacy && !portal.consentsHere, JSON.stringify(portal));
    await tellAchievement(page, "Teste E2E: pediu água pela prancha no jantar.");
    await until(page, () => document.body.innerText.includes("pediu água pela prancha no jantar"), { timeout: 20000 });
    check("família registra conquista de casa", await page.evaluate(() => document.body.innerText.includes("pediu água pela prancha no jantar")));
    check("família: 'Contar para a escola' agradece e deixa contar de novo", (await textOf(page)).includes("Obrigado! A escola vai ver") && await page.evaluate(() => [...document.querySelectorAll("#contar button")].some((button) => button.textContent.includes("Contar mais uma coisa"))));
    const privacy = await openPrivacy(page);
    check("família: a página de privacidade tem um título só", (await page.evaluate(() => document.querySelector("h1")?.textContent)) === "Privacidade e acessos" && privacy.endsWith("/privacidade"));
    check("família vê log de acessos (LGPD)", await page.evaluate(() => document.body.innerText.toLowerCase().includes("quem acessou os dados")));
    check("família vê o nome de quem acessou a ficha", new RegExp(`${firstName(DEMO_ACCOUNTS.professor_aee.name)}[\\s\\S]{0,800}visualizou`).test(await contentText(page)));
    check("família vê as autorizações", await page.evaluate(() => Boolean(document.querySelector("#autorizacoes"))));
    await clickByText(page, "Retirar a autorização: Conexão com o terapeuta");
    await until(page, () => [...document.querySelectorAll("#autorizacoes button")].some((button) => button.textContent.includes("Autorizar: Conexão com o terapeuta")), { timeout: 15000 });
    const therapistWaiting = await newSession();
    await login(therapistWaiting.page, "terapeuta");
    check("terapeuta em espera sem a autorização da família", await therapistWaiting.page.evaluate(() => document.body.innerText.includes("Aguardando a autorização da família")));
    await therapistWaiting.ctx.close();
    await clickByText(page, "Autorizar: Conexão com o terapeuta");
    await until(page, () => [...document.querySelectorAll("#autorizacoes button")].some((button) => button.textContent.includes("Retirar a autorização: Conexão com o terapeuta")), { timeout: 15000 });
    check("família autoriza de novo a conexão com o terapeuta", await page.evaluate(() => [...document.querySelectorAll("#autorizacoes button")].some((button) => button.textContent.includes("Retirar a autorização: Conexão com o terapeuta"))));
    check("família sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const team = await newSession();
    await login(team.page, "professor_aee");
    await team.page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    check("família: o que ela contou chega à escola (ficha do estudante)", (await textOf(team.page)).includes("pediu água pela prancha no jantar"));
    await team.ctx.close();
  });

  await section("Secretaria", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "secretaria");
    await page.goto(`${BASE}/painel-municipal`, { waitUntil: "networkidle2" });
    check("endereço antigo do painel municipal redireciona", page.url().endsWith("/painel"), page.url());
    await page.goto(`${BASE}/painel?periodo=tudo`, { waitUntil: "networkidle2" });
    const body = await page.evaluate(() => document.body.innerText);
    check("painel: a rede em três perguntas", ["Cobertura", "O que funciona", "Escolas que precisam de ajuda"].every((title) => body.includes(title)) && body.includes("Toda a rede"));
    const where = await page.$$eval("#onde-agir tbody tr", (rows) => rows.map((row) => ({ school: row.querySelector("th").textContent.trim(), cells: [...row.querySelectorAll("td")].map((cell) => cell.textContent.trim()), href: row.querySelector("a")?.getAttribute("href") ?? "" })));
    const flagged = where.map((row) => Number(/\d+/.exec(row.cells[4])?.[0] ?? 0));
    check("painel: Onde agir, uma linha por escola, as de mais avisos primeiro", where.length >= 2 && where.every((row) => /^\d+$/.test(row.cells[0]) && row.cells.slice(1, 4).every((cell) => /^\d+ de \d+$/.test(cell))) && flagged.join() === [...flagged].sort((a, b) => b - a).join(), JSON.stringify(where));
    check("painel: Onde agir leva ao painel da escola", where.every((row) => /^\/painel\?escola=[^&]+&periodo=tudo$/.test(row.href)), JSON.stringify(where.map((row) => row.href)));
    await page.goto(`${BASE}${where[0].href}`, { waitUntil: "networkidle2" });
    check("painel: dentro da escola, a Secretaria vê por turma, sem link para a lista com nomes", await page.evaluate(() => { const table = document.querySelector("#onde-agir table"); return !table || (table.querySelector("th").textContent === "Turma" && !table.querySelector("a")); }));
    await page.goto(`${BASE}/painel?periodo=tudo`, { waitUntil: "networkidle2" });
    const schoolOptions = await page.$$eval("select#escola option", (options) => options.map((option) => ({ value: option.value, label: option.textContent.trim() })));
    const otherSchoolId = schoolOptions.find((option) => option.label === "EMEF Paulo Freire")?.value;
    check("painel (Secretaria): escolhe entre Toda a rede e cada escola", schoolOptions.length === 3 && Boolean(otherSchoolId), JSON.stringify(schoolOptions));
    await page.goto(`${BASE}/cadastros`, { waitUntil: "networkidle2" });
    const registries = await contentText(page);
    check("escolas e turmas (Secretaria): todas as escolas e Nova escola", registries.includes(DEMO_SCHOOL) && registries.includes("EMEF Paulo Freire") && registries.includes("Nova escola"));
    if (otherSchoolId) {
      const coord = await newSession();
      await login(coord.page, "coordenacao");
      await coord.page.goto(`${BASE}/painel?escola=${otherSchoolId}&periodo=tudo`, { waitUntil: "networkidle2" });
      const forced = await contentText(coord.page);
      check("painel (coordenação): ?escola= de outra escola é ignorado", forced.includes(DEMO_SCHOOL) && !forced.includes("EMEF Paulo Freire") && !forced.includes(DEMO_STUDENTS.livia.name));
      await coord.ctx.close();
    }
    await page.goto(`${BASE}/painel?periodo=tudo`, { waitUntil: "networkidle2" });
    check("secretaria: painel sem nomes, com avisos por escola", body.includes("Números por escola, sem nomes") && !body.includes(DANTE));
    const views = await page.$$eval('nav[aria-label="Vistas do painel"] a', (links) => links.map((link) => link.getAttribute("href")));
    const leaks = [];
    for (const href of views) {
      await page.goto(`${BASE}${href}`, { waitUntil: "networkidle2" });
      const text = await contentText(page);
      const found = [DANTE, RAVI, DEMO_STUDENTS.livia.name, "Claude", "DeepSeek", "OpenAI"].filter((word) => text.includes(word));
      if (found.length) leaks.push(`${href}: ${found.join(", ")}`);
    }
    check("secretaria: nenhuma vista do painel mostra nome de estudante nem fornecedor de IA", views.length === 9 && leaks.length === 0, leaks.join(" | ") || `${views.length} vistas`);
    // Demandas na rede: de 1 a 4 estudantes, "menos de 5"; nunca quem.
    await page.goto(`${BASE}/painel?vista=demandas&periodo=tudo`, { waitUntil: "networkidle2" });
    const networkDemands = await page.evaluate(() => ({ title: document.querySelector("#demandas h2")?.textContent ?? "", cells: [...document.querySelectorAll("#demandas table td")].map((cell) => cell.textContent.trim()), links: document.querySelectorAll('#demandas a[href^="/estudantes"]').length }));
    check("painel (Secretaria): Demandas da rede protege os números pequenos", networkDemands.title === "Demandas da rede" && networkDemands.links === 0 && networkDemands.cells.length > 0 && networkDemands.cells.some((cell) => cell === "menos de 5") && networkDemands.cells.every((cell) => !/^[1-4]$/.test(cell)), JSON.stringify(networkDemands));
    await page.goto(`${BASE}/painel/relatorio?periodo=tudo`, { waitUntil: "networkidle2" });
    const networkReport = await page.evaluate(() => ({ title: document.querySelector("h1")?.textContent ?? "", text: document.querySelector("[data-relatorio]")?.innerText ?? "" }));
    check("relatório da rede (Secretaria): por escola, com o uso da plataforma e sem nomes", networkReport.title === "Relatório da rede" && ["Onde agir", "Demandas por território e escola", "Frequência no AEE por escola", "Uso e adesão por escola", "EMEF Paulo Freire"].every((text) => networkReport.text.includes(text)) && ![DANTE, RAVI, DEMO_STUDENTS.livia.name].some((name) => networkReport.text.includes(name)), JSON.stringify(networkReport));
    await page.goto(`${BASE}/painel?vista=equipe`, { waitUntil: "networkidle2" });
    const adoptionLabels = await page.$$eval("[data-adesao] tbody th, [data-adesao] tfoot th", (cells) => cells.map((cell) => cell.textContent.trim()));
    check("painel (Secretaria): uso e adesão de cada escola, das contas sem escola e da rede toda", JSON.stringify(adoptionLabels) === JSON.stringify([DEMO_SCHOOL, "EMEF Paulo Freire", "Secretaria e contas sem escola", "Toda a rede"]), JSON.stringify(adoptionLabels));
    const ownRow = await adoptionRow(page, "Secretaria e contas sem escola");
    check("painel (Secretaria): quem acabou de entrar conta em Entraram em 30 dias", ownRow?.accounts >= 1 && ownRow.recent >= 1, JSON.stringify(ownRow));
    if (otherSchoolId) {
      await page.goto(`${BASE}/painel?vista=equipe&escola=${otherSchoolId}`, { waitUntil: "networkidle2" });
      const scoped = await page.$$eval("[data-adesao] tbody th, [data-adesao] tfoot th", (cells) => cells.map((cell) => cell.textContent.trim()));
      check("painel (Secretaria): com uma escola no recorte, só a linha dela e sem o total", JSON.stringify(scoped) === JSON.stringify(["EMEF Paulo Freire"]), JSON.stringify(scoped));
    }
    await page.goto(`${BASE}/painel?vista=perfil&periodo=tudo`, { waitUntil: "networkidle2" });
    check("painel: banco de práticas agregado", (await contentText(page)).toLowerCase().includes("banco de práticas por perfil"));
    const aiLink = Boolean(await page.$('a[href="/configuracao-ia"]'));
    await page.goto(`${BASE}/configuracao-ia`, { waitUntil: "networkidle2" });
    const settings = await contentText(page);
    // À vista, o serviço pelo que faz; fornecedor, modelo e chaves só em "Para a equipe técnica" (fechado).
    const visible = await page.$eval(`#${CONTENT_ID}`, (main) => main.innerText).catch(() => "");
    check("configuração da IA: a Secretaria abre pelo menu e vê os serviços pelo que fazem", aiLink && ["Planos, atividades", "Reserva", "Imagens de apoio"].every((text) => visible.includes(text)) && visible.includes("Desligado"), visible.slice(0, 200));
    check("configuração da IA: sem fornecedor à vista; fornecedores em Para a equipe técnica", !/Claude|DeepSeek|OpenAI|Anthropic/.test(visible) && ["Claude", "DeepSeek", "OpenAI"].every((name) => settings.includes(name)), visible.slice(0, 200));
    await page.goto(`${BASE}/planejamento`, { waitUntil: "networkidle2" });
    check("secretaria: o planejamento leva aos indicadores do DUA no painel", new URL(page.url()).searchParams.get("vista") === "atividades" && Boolean(await page.$("#dua")), page.url());
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    check("secretaria: lista de estudantes só com busca", !(await textOf(page)).includes(DANTE));
    await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(DANTE.slice(0, 3))}`, { waitUntil: "networkidle2" });
    check("secretaria: busca com 3 letras encontra o estudante", (await textOf(page)).includes(DANTE));
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const asked = page.url().includes("/acesso-nominal/");
    const reopened = !asked && (await page.evaluate(() => document.body.innerText.includes("Acesso de leitura com motivo registrado")));
    check("secretaria: ficha com nome pede o motivo", asked || reopened, `url=${page.url()}`);
    if (asked || reopened) {
      if (asked) {
        await choose(page, "Motivo do acesso", "Transferência entre escolas");
        await page.type("#access-detail", "Teste E2E: conferir o plano antes da transferência.");
        await clickByText(page, "Registrar o motivo e abrir a ficha");
        await until(page, () => /\/estudantes\/[^/]+$/.test(location.pathname), { timeout: 20000 });
      }
      const record = await page.evaluate(() => ({
        banner: document.body.innerText.includes("Acesso de leitura com motivo registrado"),
        tabs: [...document.querySelectorAll('nav[aria-label="Seções do estudante"] a')].map((link) => link.textContent.trim()),
      }));
      check("secretaria: ficha aberta só para leitura", record.banner && !record.tabs.includes("Registro") && record.tabs.includes("Plano"), JSON.stringify(record));
      await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
      check("secretaria: aba de registro volta ao resumo", new URL(page.url()).pathname === danteHref, `url=${page.url()}`);
      const family = await newSession();
      await login(family.page, "familia");
      await openPrivacy(family.page);
      check("família vê o acesso justificado da Secretaria", (await contentText(family.page)).includes("acesso justificado"));
      await family.ctx.close();
    }
    check("assistente: botão flutuante em todas as telas", Boolean(await page.$(`${FAB}[aria-label^="Abrir o assistente"]`)));
    await page.goto(`${BASE}/assistente`, { waitUntil: "networkidle2" });
    check("assistente: página própria", (await page.evaluate(() => document.querySelector("h1")?.textContent)) === "Assistente");
    await page.goto(`${BASE}/recursos`, { waitUntil: "networkidle2" });
    check("banco de recursos renderiza", await page.evaluate(() => document.querySelector("h1")?.textContent === "Banco de recursos"));
    const bank = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('a[href^="/recursos/"]')];
      return { cards: cards.length, withPhoto: cards.filter((card) => card.querySelector('img[src*="activities"]')).length };
    });
    check("banco: cada recurso com fotografia", bank.cards > 0 && bank.withPhoto === bank.cards, JSON.stringify(bank));
    const resourceHref = await page.evaluate(() =>
      [...document.querySelectorAll("a")].find((a) => a.getAttribute("href")?.startsWith("/recursos/"))?.getAttribute("href")
    );
    check("recurso exibe atividades correspondentes", Boolean(resourceHref));
    if (resourceHref) {
      await page.goto(`${BASE}${resourceHref}`, { waitUntil: "networkidle2" });
      const detail = await page.evaluate(() => document.body.innerText);
      const normalizedDetail = detail.toLocaleLowerCase("pt-BR");
      check("atividade traz objetivo, aplicação e evidência", normalizedDetail.includes("como aplicar") && normalizedDetail.includes("evidência a observar"));
      check("recurso traz foto, preparação, modelo, níveis de apoio e continuidade", ["antes de começar", "modelo de apoio", "ajuste o apoio à participação", "para continuar"].every((part) => normalizedDetail.includes(part)) && await page.evaluate(() => Boolean(document.querySelector('figure img[src*="activities"]')?.getAttribute("alt"))));
      const firstActivity = 'article[id^="atividade-"]';
      const applications = () => page.$eval(firstActivity, (article) => Number(article.innerText.match(/(\d+) aplicaç(?:ão|ões)/)?.[1] ?? NaN));
      const usedBefore = await applications();
      await page.$eval(firstActivity, (article) => [...article.querySelectorAll("button")].find((button) => button.textContent.includes("Teve boa resposta"))?.click());
      const counted = await until(page, (selector, before) => Number(document.querySelector(selector)?.innerText.match(/(\d+) aplicaç(?:ão|ões)/)?.[1]) === before + 1, { timeout: 20000 }, firstActivity, usedBefore);
      check("resultado da atividade soma uma aplicação", counted, `antes=${usedBefore} depois=${await applications()}`);
      await page.goto(`${BASE}/recursos`, { waitUntil: "networkidle2" });
      const used = await page.$eval(`#${CONTENT_ID} a[href="${resourceHref}"]`, (link) => link.textContent).catch(() => "");
      check("recursos: o cartão aplicado diz a boa resposta e o uso uma vez cada", (used.match(/\d+%/g) ?? []).length === 1 && (used.match(/\d+x na rede|\d+ de \d+ aplicações|sem aplicações|em \d+ aplicaç/gi) ?? []).length === 1, used.slice(-90));
    }
    check("secretaria sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
}

const stubTurn = (page) => page.evaluateOnNewDocument(() => {
  const realFetch = window.fetch.bind(window);
  const encoder = new TextEncoder();
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/api/assistente/conversas/") && window.__conversation) {
      window.__asked = (window.__asked ?? 0) + 1;
      const body = JSON.stringify({ conversation: window.__conversation });
      return new Promise((resolve) => setTimeout(() => {
        window.__served = (window.__served ?? 0) + 1;
        resolve(new Response(body, { status: 200, headers: { "Content-Type": "application/json" } }));
      }, window.__conversationDelay ?? 0));
    }
    if (!url.includes("/api/assistente/turno")) return realFetch(input, init);
    window.__turns = (window.__turns ?? 0) + 1;
    const stream = new ReadableStream({
      start(controller) {
        window.__sse = (event) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        window.__sseEnd = () => controller.close();
      },
    });
    return Promise.resolve(new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
  };
});
const GARDEN = '[data-testid="espera-jardim"]';
const counter = (page, name) => page.evaluate((key) => window[key] ?? 0, name);
const counterAbove = (page, name, before) => until(page, (key, count) => (window[key] ?? 0) > count, { timeout: 5000 }, name, before);
const gardenIs = (page, attributes, timeout = 3000) => until(page, (selector, expected) => {
  const garden = document.querySelector(selector);
  return Boolean(garden) && Object.entries(expected).every(([name, value]) => garden.getAttribute(name) === value);
}, { timeout }, GARDEN, attributes);
const captionHas = (page, text, timeout = 3000) => until(page, (selector, expected) => Boolean(document.querySelector(`${selector} [data-testid="espera-legenda"]`)?.textContent.includes(expected)), { timeout }, GARDEN, text);
const drawn = (page, part, timeout = 3000) => until(page, (selector, wanted) => Boolean(document.querySelector(`${selector} ${wanted}`)), { timeout }, GARDEN, part);
const statusIs = (page, text, timeout = 3000) => until(page, (expected) => document.querySelector('[data-testid="espera-status"]')?.textContent === expected, { timeout }, text);
const statusHas = (page, text, timeout = 3000) => until(page, (expected) => Boolean(document.querySelector('[data-testid="espera-status"]')?.textContent.includes(expected)), { timeout }, text);
const nextFrames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

await section("espera do assistente", async () => {
  const { ctx, page, errors } = await newSession();
  await stubTurn(page);
  await page.setViewport({ width: 320, height: 568 });
  await login(page, "professor_sala");
  await page.evaluate(() => { document.documentElement.dataset.esperaEscala = "20"; });
  const sse = (event) => page.evaluate((e) => window.__sse(e), event);
  const sseEnd = () => page.evaluate(() => window.__sseEnd());
  const status = () => page.$eval('[data-testid="espera-status"]', (el) => el.textContent);
  const height = () => page.$eval(GARDEN, (el) => Math.round(el.getBoundingClientRect().height));
  const fab = (name) => page.$eval(FAB, (el, n) => el.getAttribute(n), name);
  const fabIs = (attributes) => until(page, (selector, expected) => {
    const button = document.querySelector(selector);
    return Boolean(button) && Object.entries(expected).every(([name, value]) => button.getAttribute(name) === value);
  }, { timeout: 3000 }, FAB, attributes);
  const focused = () => page.evaluate((selector) => (document.activeElement?.matches(selector) ? "fab" : document.activeElement?.tagName ?? ""), FAB);
  const lastItem = () => page.evaluate(() => [...document.querySelectorAll("#assistente-painel ol > li")].at(-1)?.textContent ?? "");
  const lastItemHas = (parts) => until(page, (wanted) => {
    const text = [...document.querySelectorAll("#assistente-painel ol > li")].at(-1)?.textContent ?? "";
    return wanted.every((part) => text.includes(part));
  }, { timeout: 3000 }, parts);
  const tipRegion = () => page.$eval('#assistente-painel [data-testid="espera-dica"]', (el) => el.textContent);
  const MARK = `${FAB} [data-activity]`;
  const markShape = () => page.$eval(MARK, (el) => { const style = getComputedStyle(el); return `${style.borderRadius} ${style.transform}`; }).catch(() => "");
  const markIs = (activity) => until(page, (selector, expected) => document.querySelector(selector)?.getAttribute("data-activity") === expected, { timeout: 3000 }, MARK, activity);
  const panelOpen = (open = true) => until(page, (wanted) => {
    const panel = document.querySelector("#assistente-painel");
    return Boolean(panel) && panel.hidden !== wanted;
  }, { timeout: 3000 }, open);
  const turnOver = () => until(page, () => document.querySelector("#assistente-painel textarea")?.readOnly === false, { timeout: 5000 });
  const writeAndSend = async (text) => {
    const before = await counter(page, "__turns");
    await page.focus("#assistente-painel textarea");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
    await counterAbove(page, "__turns", before);
  };
  const newConversation = async () => {
    await page.click('#assistente-painel button[aria-label="Nova conversa"]');
    await until(page, () => document.querySelectorAll("#assistente-painel ol > li").length === 0, { timeout: 3000 });
  };
  const stamp = () => new Date().toISOString();
  const done = (id, text) => sse({ type: "done", message: { id, role: "assistente", text, steps: [], createdAt: stamp() }, conversation: { id: "e-conv", title: "Teste", updatedAt: stamp() }, long: false });

  await page.click(FAB);
  await page.waitForSelector(GARDEN, { timeout: 20000 });
  await page.click('#assistente-painel button[aria-label="Nova conversa"]');
  await until(page, () => {
    const panel = document.querySelector("#assistente-painel");
    return Boolean(panel?.textContent.includes("O assistente ainda não foi ligado pela Secretaria") || panel?.querySelector("ul[aria-label='Sugestões'] button"));
  }, { timeout: 5000 });
  const assistantOff = await page.evaluate(() => Boolean(document.querySelector("#assistente-painel")?.textContent.includes("O assistente ainda não foi ligado pela Secretaria")));
  const turnsBefore = await counter(page, "__turns");
  const suggestion = assistantOff ? false : await page.evaluate(() => {
    const button = document.querySelector("#assistente-painel ul[aria-label='Sugestões'] button");
    button?.click();
    return Boolean(button);
  });
  if (assistantOff) {
    const off = await page.evaluate(() => { const panel = document.querySelector("#assistente-painel"); return { field: Boolean(panel?.querySelector("textarea")), text: panel?.textContent ?? "" }; });
    check("assistente desligado: sem campo de mensagem e sem jargão técnico", !off.field && !/Anthropic|chave|servidor|instalação/.test(off.text), off.text.slice(0, 200));
    console.log("SKIP  espera do assistente: assistente desligado nesta instalação");
  } else if (!suggestion) {
    check("espera: conversa nova mostra as sugestões", false);
  } else {
    await counterAbove(page, "__turns", turnsBefore);
    check("espera: pensando logo no envio", await captionHas(page, "no seu pedido", 2000));
    check("espera: popup de 568 px usa a faixa compacta", (await height()) <= 84, String(await height()));
    const field = await page.$eval("#assistente-painel textarea", (el) => [el.readOnly, el.disabled, el.getAttribute("aria-disabled")].join(","));
    check("espera: campo só leitura (não desligado) durante o turno", field === "true,false,true", field);
    check("espera: anúncio fora da conversa", await statusIs(page, "Pensando no seu pedido."), await status());
    check("espera: sem item vazio na conversa enquanto pensa", await page.evaluate(() => [...document.querySelectorAll("#assistente-painel ol > li")].every((item) => item.textContent.trim() !== "")));
    await sse({ type: "tool_start", step: { id: "e1", name: "ver_estudante", label: "Lendo o acompanhamento do estudante" } });
    check("espera: consulta vira raiz e é anunciada", (await drawn(page, '[data-part="raiz"][data-estado="vivo"]')) && (await statusIs(page, "Lendo o acompanhamento.")), await status());
    check("espera: legenda legível pelo leitor de tela", await page.$eval('[data-testid="espera-legenda"]', (el) => !el.closest("[aria-hidden=true]") && el.textContent.includes("Lendo o acompanhamento")));
    await sse({ type: "tool_end", step: { id: "e1", name: "ver_estudante", label: "Lendo o acompanhamento do estudante", ok: true } });
    const grew = await until(page, (selector) => document.querySelectorAll(`${selector} [data-part="folha"][data-on="true"]`).length === 1 && document.querySelectorAll(`${selector} [data-part="amarrilho"][data-off="true"]`).length === 1, { timeout: 3000 }, GARDEN);
    check("espera: passo real = folha nova e amarrilho a menos", grew && (await statusIs(page, "Organizando a resposta.")), await status());
    await sse({ type: "tool_start", step: { id: "e2", name: "propor_plano", label: "Preparando a proposta de plano com os agentes" } });
    await sse({ type: "tool_progress", id: "e2", progress: { agent: "Analista do caso", phase: "start" } });
    const analyst = await until(page, () => [...document.querySelectorAll('[data-part="degrau"][data-estado="ativo"]')].map((rung) => rung.getAttribute("data-agent")).join() === "analista", { timeout: 3000 });
    check("espera: só o degrau do agente real acende", analyst);
    check("espera: anúncio do agente com tempo habitual", await statusIs(page, "O analista lê o caso. Costuma levar de 1 a 3 minutos."), await status());
    check("espera: aos 20 s, aviso de que a resposta fica salva", await statusHas(page, "Pode fechar o painel", 5000), await status());
    const urlBefore = page.url();
    await page.click('#assistente-painel a[aria-label="Abrir em página inteira"]');
    await sleep(300);
    check("espera: página inteira espera o fim do turno", (await page.$eval('#assistente-painel a[aria-label="Abrir em página inteira"]', (el) => el.getAttribute("aria-disabled"))) === "true" && page.url() === urlBefore && (await page.$eval("#assistente-painel", (el) => !el.hidden)), page.url());
    await page.keyboard.press("Escape");
    check("espera: painel fechado avisa no botão", (await fabIs({ "aria-label": "Abrir o assistente (resposta em preparo)" })) && (await focused()) === "fab");
    await page.click(FAB);
    await sse({ type: "tool_end", step: { id: "e2", name: "propor_plano", label: "x", ok: true } });
    await sse({ type: "text", delta: "A proposta está pronta para a sua revisão. " });
    check("espera: texto chegando deixa a faixa compacta e parada", (await captionHas(page, "Escrevendo a resposta")) && (await gardenIs(page, { "data-respira": "false" })));
    await page.click('[data-testid="espera-regar"]');
    const tip = await until(page, () => (document.querySelector('[data-testid="espera-dica"]')?.textContent ?? "").length > 0, { timeout: 3000 });
    check("espera: regar mostra uma dica e não pega o foco do campo", tip && (await focused()) !== "TEXTAREA");
    await done("e-msg", "Proposta pronta.");
    await sseEnd();
    check("espera: final com flor e anúncio de resposta pronta", (await drawn(page, '[data-part="flor"][data-on="true"]')) && (await captionHas(page, "Resposta pronta.")) && (await statusIs(page, "Resposta pronta.")));
    const collapsed = (await gardenIs(page, { "data-aberta": "false" }, 6000)) && (await until(page, (selector) => Math.round(document.querySelector(selector).getBoundingClientRect().height) <= 1, { timeout: 3000 }, GARDEN));
    check("espera: depois do final, a faixa recolhe", collapsed);
    check("espera: sem rolagem horizontal a 320 px", (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320);
    check("espera: a dica do turno não volta com a faixa fechada", (await tipRegion()) === "", await tipRegion());

    await writeAndSend("Mais uma pergunta");
    check("espera: envio pelo teclado mantém o foco no campo", (await focused()) === "TEXTAREA");
    await page.keyboard.press("Escape");
    await panelOpen(false);
    await sse({ type: "text", delta: "Segunda " });
    await captionHas(page, "Escrevendo a resposta");
    check("espera: a dica velha não reaparece no turno seguinte", (await tipRegion()) === "" && !(await page.$eval('#assistente-painel [data-testid="espera-legenda"]', (el) => el.textContent)).includes("Dica:"), await tipRegion());
    await done("e-msg2", "Segunda resposta.");
    await sseEnd();
    const announced = await until(page, (selector) => document.querySelector(`${selector} + p[role=status]`)?.textContent === "A resposta do assistente está pronta.", { timeout: 3000 }, FAB);
    const readyMark = (await markIs("pronto")) ? await markShape() : "";
    check("espera: com o foco no botão, o nome fica e o status anuncia", announced && (await fab("aria-label")) === "Abrir o assistente (resposta em preparo)" && Boolean(readyMark), readyMark);
    await page.evaluate(() => document.activeElement?.blur());
    check("espera: fora do foco, o nome do botão mostra a resposta pronta", await fabIs({ "aria-label": "Abrir o assistente (resposta pronta)" }));
    const sproutAnimations = () => page.evaluate(() => [...([...document.querySelectorAll("#assistente-painel ol > li")].at(-1)?.querySelectorAll("svg") ?? [])].reduce((count, icon) => count + icon.getAnimations().length, 0));
    const animating = (expected) => until(page, (wanted) => [...([...document.querySelectorAll("#assistente-painel ol > li")].at(-1)?.querySelectorAll("svg") ?? [])].some((icon) => icon.getAnimations().length > 0) === wanted, { timeout: 3000 }, expected);
    await page.click(FAB);
    await panelOpen();
    const growing = await animating(true);
    const settled = await animating(false);
    await page.keyboard.press("Escape");
    await panelOpen(false);
    await page.click(FAB);
    await panelOpen();
    const reopened = (await sproutAnimations()) === 0;
    check("espera: broto da resposta nova cresce uma vez só", growing && settled && reopened && (await lastItem()).includes("Segunda resposta."), `${growing}/${settled}/${reopened}`);

    await writeAndSend("Pergunta com o painel aberto");
    await page.focus(FAB);
    await done("e-msg2b", "Resposta com o painel aberto.");
    await sseEnd();
    await turnOver();
    await page.keyboard.press("Enter");
    check("espera: fechar pelo botão focado mostra o estado de agora", (await fabIs({ "aria-expanded": "false" })) && (await fab("aria-label")) === "Abrir o assistente", await fab("aria-label"));
    await page.click(FAB);
    await panelOpen();

    await writeAndSend("Pergunta com erro");
    await sse({ type: "error", message: "Erro de teste." });
    await sseEnd();
    const retry = await lastItemHas(["Erro de teste.", "Usar a mesma mensagem"]);
    const alerts = await page.evaluate(() => document.querySelectorAll("#assistente-painel [role=alert]").length);
    check("espera: erro do turno sem alerta repetido, com reenvio", alerts === 0 && retry, `alertas=${alerts}`);

    const dropTurn = async (text, conversationId) => {
      await newConversation();
      await writeAndSend(text);
      await sse({ type: "conversation", conversation: { id: conversationId, title: text, updatedAt: stamp() } });
      await page.keyboard.press("Escape");
      await sse({ type: "tool_start", step: { id: `${conversationId}-t`, name: "propor_plano", label: "x" } });
      await sleep(1200);
      await sseEnd();
      await captionHas(page, "A conexão caiu.");
    };
    const savedConversation = (id, text, delay) => page.evaluate((conversation) => {
      window.__conversationDelay = conversation.delay;
      window.__conversation = {
        id: conversation.id, title: conversation.text, updatedAt: conversation.at, long: false, actions: [],
        messages: [
          { id: `${conversation.id}-m1`, role: "usuario", text: conversation.text, steps: [], createdAt: conversation.at },
          { id: `${conversation.id}-m2`, role: "assistente", text: "Resposta salva no servidor.", steps: [], createdAt: conversation.at },
        ],
      };
    }, { id, text, delay, at: stamp() });
    await dropTurn("Pergunta que cai", "e-conv2");
    check("espera: conexão caída não vira falha na faixa", (await captionHas(page, "A conexão caiu.")) && !(await page.$(`${GARDEN} [data-part="nuvem"][data-on="true"]`)));
    const fell = await until(page, (selector) => document.querySelector(`${selector} + p[role=status]`)?.textContent.startsWith("A conexão com o assistente caiu."), { timeout: 3000 }, FAB);
    const fallenMark = (await markIs("interrompida")) ? await markShape() : "";
    check("espera: botão avisa a queda com marca de outro formato", fell && Boolean(fallenMark) && fallenMark !== readyMark, `${readyMark} / ${fallenMark}`);
    await page.click(FAB);
    await panelOpen();
    await lastItemHas(["A conexão caiu antes de a resposta chegar"]);
    const dropped = await lastItem();
    check("espera: queda sem reenvio, com 'Ver se a resposta ficou pronta'", dropped.includes("A conexão caiu antes de a resposta chegar") && dropped.includes("Ver se a resposta ficou pronta") && !dropped.includes("Usar a mesma mensagem"), dropped);
    await writeAndSend("Mandei de novo");
    await sse({ type: "error", message: "Aguarde a resposta anterior terminar." });
    await sseEnd();
    await lastItemHas(["Aguarde a resposta anterior terminar."]);
    const busy = await lastItem();
    check("espera: depois da queda, o erro de ocupado oferece a consulta, não o reenvio", busy.includes("Aguarde a resposta anterior terminar.") && busy.includes("Ver se a resposta ficou pronta") && !busy.includes("Usar a mesma mensagem"), busy);
    await savedConversation("e-conv2", "Pergunta que cai", 800);
    const [asked, served] = [await counter(page, "__asked"), await counter(page, "__served")];
    await page.click("#assistente-painel ol > li:last-child button");
    await counterAbove(page, "__asked", asked);
    await page.click('#assistente-painel button[aria-label="Nova conversa"]');
    await counterAbove(page, "__served", served);
    await nextFrames(page);
    check("espera: consulta atrasada não desfaz 'Nova conversa'", (await page.$$eval("#assistente-painel ol > li", (items) => items.length)) === 0 && (await page.$eval("#assistente-painel header", (el) => el.textContent)).includes("Nova conversa"));
    await dropTurn("Outra pergunta que cai", "e-conv3");
    await page.click(FAB);
    await panelOpen();
    await page.evaluate(() => { const first = document.querySelector("#assistente-painel ol > li"); if (first) first.dataset.marca = "antes"; });
    await savedConversation("e-conv3", "Outra pergunta que cai", 0);
    await page.focus("#assistente-painel ol > li:last-child button");
    await page.keyboard.press("Enter");
    const answered = (await lastItemHas(["Resposta salva no servidor."])) && (await until(page, () => document.activeElement?.tagName === "TEXTAREA", { timeout: 3000 }));
    check("espera: 'Ver se a resposta ficou pronta' traz a resposta e devolve o foco ao campo", answered, await lastItem());
    check("espera: a consulta não recria (nem reanuncia) a pergunta já na tela", await page.evaluate(() => document.querySelector('#assistente-painel ol > li[data-marca="antes"]')?.textContent.includes("Outra pergunta que cai") ?? false));
  }
  check("espera: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
});

await section("espera na página a 320 px", async () => {
  const { ctx, page, errors } = await newSession();
  await stubTurn(page);
  await page.setViewport({ width: 320, height: 640 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await login(page, "professor_sala");
  await page.goto(`${BASE}/assistente`, { waitUntil: "networkidle2" });
  const assistantOff = await page.evaluate(() => document.body.innerText.includes("O assistente ainda não foi ligado pela Secretaria"));
  const started = await page.evaluate(() => {
    const button = document.querySelector("ul[aria-label='Sugestões'] button");
    button?.click();
    return Boolean(button);
  });
  if (assistantOff) {
    console.log("SKIP  espera com movimento reduzido: assistente desligado nesta instalação");
  } else if (!started) {
    check("espera: página do assistente mostra as sugestões", false);
  } else {
    await captionHas(page, "no seu pedido", 5000);
    check("espera: movimento reduzido sem animação", (await page.$eval('[data-part="planta"]', (el) => getComputedStyle(el).animationName).catch(() => "?")) === "none");
    check("espera: sem botão de pausa no movimento reduzido", (await page.$eval('[data-testid="espera-pausar"]', (el) => getComputedStyle(el).display).catch(() => "?")) === "none");
    check("espera: página a 320 px sem rolagem lateral", (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320, String(await page.evaluate(() => document.documentElement.scrollWidth)));
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
    await until(page, () => getComputedStyle(document.querySelector('[data-testid="espera-pausar"]')).display !== "none", { timeout: 2000 });
    const fit = await page.$eval(GARDEN, (root) => ({
      cut: [...root.querySelectorAll('[data-testid="espera-legenda"] p')].filter((line) => line.getClientRects().length && line.scrollWidth > line.clientWidth + 1).map((line) => line.textContent),
      pause: getComputedStyle(root.querySelector('[data-testid="espera-pausar"]')).display,
      overflow: document.documentElement.scrollWidth > 320,
    }));
    check("espera: faixa estreita com a legenda inteira e o botão de pausa", !fit.cut.length && fit.pause !== "none" && !fit.overflow, JSON.stringify(fit));
    const sse = (event) => page.evaluate((e) => window.__sse(e), event);
    const status = () => page.$eval('[data-testid="espera-status"]', (el) => el.textContent);
    await sse({ type: "tool_start", step: { id: "a1", name: "gerar_atividades", label: "Criando as 3 sugestões de atividade com os agentes" } });
    check("espera: atividades sem estimativa antes do primeiro evento", await statusIs(page, "Criando 3 sugestões de atividade."), await status());
    await sse({ type: "tool_progress", id: "a1", progress: { agent: "Ilustração", phase: "queued" } });
    await sse({ type: "tool_progress", id: "a1", progress: { agent: "Agente da sala comum", phase: "start" } });
    check("espera: com imagens, a estimativa anunciada é de 1 a 4 minutos", await statusIs(page, "Três agentes escrevem ao mesmo tempo. Costuma levar de 1 a 4 minutos, com as imagens."), await status());
    await page.evaluate(() => window.__sseEnd());
  }
  check("espera (página a 320 px): sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
});

if (danteHref) await section("espera inline", async () => {
  const { ctx, page, errors } = await newSession();
  await login(page, "professor_aee");
  await page.goto(`${BASE}${danteHref}/atividades`, { waitUntil: "networkidle2" });
  await page.evaluate(() => { document.documentElement.dataset.esperaEscala = "20"; });
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) return;
    request.continue();
  });
  const form = await activitiesForm(page);
  if (form.skip) {
    console.log(`SKIP  espera inline: ${form.skip}`);
  } else if (!form.button) {
    check("espera inline: formulário de atividades presente", false);
  } else if (!form.aiOn) {
    console.log("SKIP  espera inline: IA desligada nesta instalação");
  } else {
    await clickByText(page, "Preparar 3 sugestões");
    const inline = await appears(page, '[data-testid="espera-jardim"][data-variant="inline"]', 5000);
    check("espera inline aparece com a IA ligada", inline);
    if (inline) {
      const pendingStatus = await page.$eval('[data-testid="pending-status"]', (el) => el.textContent);
      const [pageText, ...estimates] = pendingStatus.split("Costuma levar");
      check("espera inline: status com o texto da página e uma estimativa só", pageText.trim().length > 0 && estimates.length === 1, pendingStatus);
      const card = '[data-testid="espera-jardim"][data-variant="inline"]';
      await page.click('[data-testid="espera-regar"]');
      const ticked = await until(page, (selector) => Boolean(document.querySelector(`${selector} [data-testid="espera-legenda"]`)?.textContent.includes("Mantenha esta página aberta")), { timeout: 5000 }, card);
      check("espera inline: regar e o relógio não reabrem o botão", ticked && (await page.evaluate(() => [...document.querySelectorAll("button[aria-busy]")].some((b) => b.getAttribute("aria-busy") === "true"))));
      const breath = () => page.$eval(card, (el) => getComputedStyle(el.querySelector('[data-part="planta"]')).animationPlayState);
      const canLeave = await page.$eval(card, (el) => document.documentElement.scrollHeight - window.innerHeight > el.getBoundingClientRect().bottom + window.scrollY);
      if (!canLeave) {
        console.log("SKIP  espera inline fora da tela: a página não rola o bastante");
      } else {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const away = await appears(page, `${card}[data-offscreen="true"]`, 3000);
        const pausedAway = away ? await breath() : "sem aviso do observador";
        await page.$eval(card, (el) => el.scrollIntoView({ block: "center" }));
        const back = await appears(page, `${card}[data-offscreen="false"]`, 3000);
        const runningBack = back ? await breath() : "sem aviso do observador";
        check("espera inline: fora da tela a respiração para e volta ao rolar de volta", pausedAway === "paused" && runningBack === "running", `${pausedAway}/${runningBack}`);
      }
    }
  }
  check("espera inline: sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
});

if (danteHref && PAID) await section("espera inline (foco)", async () => {
  const { ctx, page, errors } = await newSession();
  await login(page, "professor_aee");
  await page.goto(`${BASE}${danteHref}/atividades`, { waitUntil: "networkidle2" });
  const form = await activitiesForm(page);
  if (form.skip || !form.button || !form.aiOn) {
    console.log(`SKIP  foco depois da espera inline: ${form.skip ?? "formulário com IA indisponível"}`);
  } else {
    const submit = () => page.evaluateHandle(() => [...document.querySelectorAll("button[type=submit]")].find((button) => button.textContent.includes("Preparar 3 sugestões")));
    const finish = async () => {
      await page.waitForSelector('[data-testid="espera-jardim"][data-variant="inline"]', { hidden: true, timeout: 300000 });
      await nextFrames(page);
      return page.evaluate(() => {
        const active = document.activeElement;
        return active instanceof HTMLButtonElement && active.textContent.includes("Preparar 3 sugestões") ? "botão" : active?.tagName ?? "";
      });
    };
    await (await submit()).asElement().click();
    await page.waitForSelector('[data-testid="espera-jardim"][data-variant="inline"]', { timeout: 10000 });
    await page.click('[data-testid="espera-regar"]');
    const afterMouse = await finish();
    check("espera inline: depois de regar com o mouse, o foco não vai para o botão", afterMouse !== "botão", afterMouse);
    await (await submit()).asElement().focus();
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-testid="espera-jardim"][data-variant="inline"]', { timeout: 10000 });
    await page.keyboard.press("Tab");
    const inCard = await page.evaluate(() => document.activeElement?.closest('[data-testid="espera-jardim"]') !== null && document.activeElement?.matches(":focus-visible"));
    const afterKeyboard = await finish();
    check("espera inline: quem estava no cartão pelo teclado volta ao botão", inCard && afterKeyboard === "botão", `${inCard}/${afterKeyboard}`);
  }
  check("espera inline (foco): sem erros de cliente", errors.length === 0, errors.join("; "));
  await ctx.close();
});

const hasButton = (page, text, exact = false) => until(page, (t, e) => [...document.querySelectorAll("button")].some((b) => (e ? b.textContent.trim() === t : b.textContent.includes(t))), { timeout: 10000 }, text, exact);

if (!ONLY_WAIT) {
  await section("DUA", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_sala");
    await page.goto(`${BASE}/planejamento`, { waitUntil: "networkidle2" });
    await settle(page);
    const h1 = await page.evaluate(() => [...document.querySelectorAll("h1")].map((title) => title.textContent).join(" | "));
    check("DUA: professor abre o Planejamento com DUA", h1.includes("Planejamento com DUA"), `h1=${h1}`);

    await page.type("#novo-titulo", `Teste E2E DUA ${Date.now()}`);
    await clickByText(page, "Começar o planejamento");
    const editor = await page.waitForSelector("#dua-objetivo", { timeout: 30000 }).catch(() => null);
    check("DUA: cria a atividade e abre a etapa 1", Boolean(editor) && /\/planejamento\/[^/]+/.test(new URL(page.url()).pathname), page.url());

    if (editor) {
      await page.type("#dua-objetivo", "Identificar dois personagens principais e ordenar três acontecimentos da história.");
      await clickByText(page, "Adicionar critério observável");
      const criterion = await page.waitForFunction(() => [...document.querySelectorAll("label")].find((label) => label.textContent.trim() === "Critério 1")?.control ?? null, { timeout: 5000 }).catch(() => null);
      if (criterion) await criterion.asElement().type("Diz ou aponta os dois personagens principais.");
      const saved = await until(page, () => document.body.innerText.includes("Tudo salvo"), { timeout: 20000 });
      check("DUA: objetivo e critério com salvamento automático", Boolean(criterion) && saved, criterion ? "sem “Tudo salvo”" : "campo Critério 1 não apareceu");

      await clickByText(page, "Sugerir pelo objetivo");
      const suggestion = await page.waitForFunction(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Usar esta habilidade")), { timeout: 15000 }).catch(() => null);
      let picked = "";
      if (suggestion) {
        picked = await suggestion.evaluate((button) => button.textContent.match(/E[IFM]\d{2}[A-Z]{2,3}\d{2,3}/)?.[0] ?? "");
        await suggestion.evaluate((button) => button.click());
      }
      const kept = picked ? await until(page, (code) => Boolean(document.querySelector(`button[aria-label="Tirar a habilidade ${code}"]`)) && document.body.innerText.includes("Tudo salvo"), { timeout: 20000 }, picked) : false;
      check("DUA: habilidade da BNCC sugerida pelo objetivo e guardada", kept, picked ? `código ${picked}` : "sem sugestão");

      await clickByText(page, "Contexto e barreiras");
      const barrierChip = "Exigência de uma única forma de resposta";
      if (await hasButton(page, barrierChip)) await clickByText(page, barrierChip);
      const barrier = await until(page, (t) => [...document.querySelectorAll("textarea")].some((area) => area.value.includes(t)), { timeout: 5000 }, barrierChip);
      check("DUA: etapa 2 registra a barreira da tarefa", barrier);

      await clickByText(page, "Opções e apoios");
      if (await hasButton(page, "Fala", true)) await clickExact(page, "Fala");
      const option = await until(page, () => [...document.querySelectorAll("textarea")].some((area) => area.id.startsWith("opcao-") && area.value === "Fala"), { timeout: 5000 });
      check("DUA: etapa 3 adiciona a opção “Fala”", option);

      await clickByText(page, "Revisão para aplicação");
      if (await hasButton(page, "Validar para aplicação")) {
        await clickByText(page, "Validar para aplicação");
        const validated = await until(page, () => document.body.innerText.includes("validada para aplicação"), { timeout: 20000 });
        check("DUA: versão validada para aplicação", validated, validated ? "" : (await textOf(page)).match(/Para validar, ainda falta:[\s\S]{0,300}|Não foi possível[^\n]*/)?.[0] ?? "");
      } else {
        check("DUA: botão Validar para aplicação na etapa 4", false);
      }
    }

    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    const others = await page.evaluate((exclude) => [...new Map([...document.querySelectorAll("main a[data-student-link]")]
      .map((link) => [link.getAttribute("href") ?? "", { name: link.textContent ?? "", href: link.getAttribute("href") ?? "" }])).values()]
      .filter((item) => !item.name.includes(exclude) && /^\/estudantes\/[^/]+$/.test(item.href)), DANTE_FIRST);
    let gate = null;
    for (const student of others) {
      await page.goto(`${BASE}${student.href}/ppi`, { waitUntil: "networkidle2" });
      const body = await textOf(page);
      if (body.includes("Conclua o estudo de caso")) { gate = { ...student, ok: true }; break; }
      if (body.includes("Comece o plano do estudante") || body.includes("Preencher o plano do zero")) { gate = { ...student, ok: false }; break; }
    }
    if (gate) check("DUA: Plano de ensino pede o estudo de caso concluído", gate.ok, `${gate.name} (${gate.href}/ppi) mostra o formulário do plano`);
    else console.log(`SKIP  Plano de ensino sem estudo de caso: ${others.length ? "os estudantes sem estudo de caso concluído já têm plano ativo" : "nenhum estudante além de Dante na lista"}`);
    check("DUA: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("DUA (família)", async () => {
    const { ctx, page } = await newSession();
    await login(page, "familia");
    await page.goto(`${BASE}/planejamento`, { waitUntil: "networkidle2" });
    await settle(page);
    check("DUA: família não abre /planejamento", !new URL(page.url()).pathname.startsWith("/planejamento"), `url=${page.url()}`);
    await ctx.close();
  });
  await section("2FA", async () => {
    const role = "coordenacao";
    const secretFile = join(tmpdir(), "incluiedu-e2e-totp.json");
    const nextCode = totpCodes();
    const logoutFrom = async (page) => {
      await clickByText(page, "Sair da plataforma");
      await until(page, () => location.pathname.startsWith("/login"));
    };
    const disableWith = async (page, code) => {
      await page.goto(`${BASE}/conta/seguranca`, { waitUntil: "networkidle2" });
      await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
      await fill(page, "details:last-of-type input[name=code]", code);
      await clickByText(page, "Desligar");
      await until(page, () => document.body.innerText.includes("Ligar a verificação em duas etapas"), { timeout: 20000 });
    };

    const { ctx, page, errors } = await newSession();
    let url = await login(page, role);
    if (url.includes("/login/duas-etapas") && existsSync(secretFile)) {
      const { secret } = JSON.parse(readFileSync(secretFile, "utf8"));
      await fill(page, "input[name=code]", await nextCode(secret));
      await clickByText(page, "Entrar");
      await until(page, () => !location.pathname.startsWith("/login"));
      await disableWith(page, await nextCode(secret));
      await logoutFrom(page);
      url = await login(page, role);
    }
    check("2FA: sem as duas etapas ligadas, a senha basta", !url.includes("/login"), `url=${url}`);

    await page.goto(`${BASE}/conta/seguranca`, { waitUntil: "networkidle2" });
    await clickByText(page, "Ligar a verificação em duas etapas");
    await appears(page, "#totp-secret", 20000);
    const secret = (await page.$eval("#totp-secret", (item) => item.textContent).catch(() => "")).replace(/\s/g, "");
    const qr = await page.$('[role="img"][aria-label^="QR code"] svg');
    check("2FA: tela de ligar mostra o QR code e o código para digitar", Boolean(qr) && /^[A-Z2-7]{32}$/.test(secret), `segredo=${secret.length}`);
    writeFileSync(secretFile, JSON.stringify({ secret }));
    await fill(page, "input[name=code]", await nextCode(secret));
    await clickByText(page, "Confirmar e ligar");
    await appears(page, 'ul[aria-label="Códigos de recuperação"] li', 20000);
    const codes = await page.$$eval('ul[aria-label="Códigos de recuperação"] li', (items) => items.map((item) => item.textContent.trim()));
    check(`2FA: ao ligar, mostra ${RECOVERY_CODE_COUNT} códigos de recuperação`, codes.length === RECOVERY_CODE_COUNT && codes.every((code) => /^[A-Z2-7]{4}-[A-Z2-7]{4}$/.test(code)), JSON.stringify(codes));
    await clickByText(page, "Já guardei os códigos");
    await until(page, () => document.body.innerText.includes("Ligada desde"), { timeout: 20000 });
    check("2FA: a tela mostra a verificação ligada", (await textOf(page)).includes("Ligada desde"));

    await logoutFrom(page);
    // Entra pelo login com lugar de volta: ele espera pelas duas etapas.
    await page.goto(`${BASE}/login?voltar=${encodeURIComponent("/avisos")}`, { waitUntil: "networkidle2" });
    await fill(page, "#email", emailOf(role));
    await fill(page, "#password", DEMO_PASSWORD);
    await page.click('form:has(#password) button[type="submit"]');
    await until(page, () => location.pathname !== "/login", { timeout: 30000 });
    url = page.url();
    check("2FA: depois da senha, pede o código", url.includes("/login/duas-etapas"), `url=${url}`);
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    check("2FA: sessão sem o código não abre a plataforma", page.url().includes("/login"), `url=${page.url()}`);

    await page.goto(`${BASE}/login/duas-etapas`, { waitUntil: "networkidle2" });
    const wrong = totpAt(secret, Date.now()) === "000000" ? "111111" : "000000";
    await fill(page, "input[name=code]", wrong);
    await clickByText(page, "Entrar");
    await appears(page, '[role="alert"]', 15000);
    check("2FA: código errado é recusado", page.url().includes("/login/duas-etapas") && (await textOf(page)).includes("Código inválido"));
    const code = await nextCode(secret);
    await fill(page, "input[name=code]", code);
    await clickByText(page, "Entrar");
    await until(page, () => !location.pathname.startsWith("/login"));
    check("2FA: código certo entra na plataforma", !page.url().includes("/login"), `url=${page.url()}`);
    check("2FA: depois do código, volta ao lugar de antes", new URL(page.url()).pathname === "/avisos", page.url());

    await logoutFrom(page);
    await login(page, role);
    await fill(page, "input[name=code]", code);
    await clickByText(page, "Entrar");
    await appears(page, '[role="alert"]', 15000);
    check("2FA: o mesmo código não entra duas vezes", page.url().includes("/login/duas-etapas"), `url=${page.url()}`);

    await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
    await fill(page, "details input[name=code]", codes[0].toLowerCase());
    await clickByText(page, "Entrar com o código de recuperação");
    await until(page, () => location.pathname.startsWith("/conta/seguranca"));
    await settle(page);
    check("2FA: código de recuperação entra e avisa quantos restam", page.url().includes("aviso=recuperacao") && (await textOf(page)).includes(`Restam ${RECOVERY_CODE_COUNT - 1} códigos`), `url=${page.url()}`);

    await disableWith(page, codes[1]);
    check("2FA: desligar com código de recuperação", (await textOf(page)).includes("Ligar a verificação em duas etapas"));
    if (existsSync(secretFile)) unlinkSync(secretFile);
    await logoutFrom(page);
    url = await login(page, role);
    check("2FA: desligada, a entrada volta a pedir só a senha", !url.includes("/login"), `url=${url}`);
    check("2FA: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("contas", async () => {
    const childNames = [DEMO_STUDENTS.dante.name, DEMO_STUDENTS.ravi.name];
    const email = `familia.e2e.${Date.now()}@teste.edu.br`;
    const fillPasswords = async (page, password, current) => {
      await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
      if (current) await page.type('input[name="current"]', current);
      for (const name of ["password", "confirm"]) {
        await page.$eval(`input[name="${name}"]`, (input) => { input.value = ""; });
        await page.type(`input[name="${name}"]`, password);
      }
    };
    const { ctx, page, errors } = await newSession();
    // A Secretaria acompanha a conta nova na tabela de uso e adesão da escola.
    const network = await newSession();
    await login(network.page, "secretaria");
    const schoolAdoption = async () => {
      await network.page.goto(`${BASE}/painel?vista=equipe`, { waitUntil: "networkidle2" });
      return adoptionRow(network.page, DEMO_SCHOOL);
    };
    const adoptionBefore = await schoolAdoption();
    const familiesOf = (row) => (row?.families ?? "").match(/^(\d+) de (\d+)$/)?.slice(1).map(Number) ?? [0, 0];
    await login(page, "coordenacao");
    await page.goto(`${BASE}/usuarios`, { waitUntil: "networkidle2" });
    const list = await textOf(page);
    check("contas: a coordenação vê a equipe e as famílias da própria escola, sem a Secretaria", list.includes(emailOf("professor_aee")) && list.includes(emailOf("familia")) && !list.includes(emailOf("secretaria")));

    await page.goto(`${BASE}/usuarios/nova`, { waitUntil: "networkidle2" });
    await page.type('input[name="name"]', "Família Teste E2E");
    await page.type('input[name="email"]', email);
    await choose(page, "Perfil", "familia");
    await appears(page, 'input[name="studentIds"]', 10000);
    await page.evaluate((names) => {
      for (const label of document.querySelectorAll("label")) {
        if (names.some((name) => label.textContent.includes(name))) label.querySelector('input[name="studentIds"]')?.click();
      }
    }, childNames);
    await clickByText(page, "Criar a conta");
    await appears(page, "#senha-temporaria", 20000);
    const temp = (await page.$eval("#senha-temporaria", (item) => item.textContent).catch(() => "")).trim();
    check("contas: cria a família com senha temporária", TEMPORARY_PASSWORD_PATTERN.test(temp), `senha=${temp}`);
    const adoptionCreated = await schoolAdoption();
    const [enteredBefore, familiesBefore] = familiesOf(adoptionBefore);
    check(
      "adesão: a conta nova conta na escola e ainda não entrou",
      adoptionCreated?.accounts === adoptionBefore?.accounts + 1 && adoptionCreated.never === adoptionBefore.never + 1 && adoptionCreated.families === `${enteredBefore} de ${familiesBefore + 1}`,
      `${JSON.stringify(adoptionBefore)} → ${JSON.stringify(adoptionCreated)}`,
    );
    const accountHref = await page.evaluate(() => [...document.querySelectorAll('main a[href^="/usuarios/"]')].map((link) => link.getAttribute("href")).find((href) => /^\/usuarios\/(?!(?:nova|importar|convites)$)[^/?#]+$/.test(href)) ?? "");

    const family = await newSession();
    let url = await login(family.page, email, { password: temp });
    check("contas: senha temporária leva a criar a própria senha", url.includes("/login/nova-senha"), `url=${url}`);
    await family.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    check("contas: antes de criar a senha, a plataforma não abre", family.page.url().includes("/login"), `url=${family.page.url()}`);
    await family.page.goto(`${BASE}/login/nova-senha`, { waitUntil: "networkidle2" });
    await fillPasswords(family.page, "1234567890");
    await clickByText(family.page, "Salvar a senha e continuar");
    await appears(family.page, '[role="alert"]', 15000);
    check("contas: senha fraca é recusada", (await textOf(family.page)).includes("fácil de adivinhar"));
    await fillPasswords(family.page, "girassol no patio azul");
    await clickByText(family.page, "Salvar a senha e continuar");
    await until(family.page, () => !location.pathname.startsWith("/login"), { timeout: 20000 });
    await settle(family.page);
    const children = await family.page.$$eval('main a[href^="/familia/"]', (links) => links.length).catch(() => 0);
    check("contas: a família entra e escolhe entre os dois filhos", new URL(family.page.url()).pathname === "/familia" && children === 2, `url=${family.page.url()} filhos=${children}`);
    const adoptionEntered = await schoolAdoption();
    check(
      "adesão: depois do primeiro acesso, a família entrou nos últimos 30 dias",
      adoptionEntered?.never === adoptionBefore?.never && adoptionEntered.recent === adoptionCreated?.recent + 1 && adoptionEntered.families === `${enteredBefore + 1} de ${familiesBefore + 1}`,
      `${JSON.stringify(adoptionCreated)} → ${JSON.stringify(adoptionEntered)}`,
    );

    await family.page.goto(`${BASE}/conta/seguranca`, { waitUntil: "networkidle2" });
    await fillPasswords(family.page, "outra frase bem comprida", "senha errada aqui");
    await clickByText(family.page, "Trocar a senha");
    await appears(family.page, '[role="alert"]', 15000);
    const wrongCurrent = (await textOf(family.page)).includes("A senha atual não confere");
    await family.page.goto(`${BASE}/conta/seguranca`, { waitUntil: "networkidle2" });
    await fillPasswords(family.page, "outra frase bem comprida", "girassol no patio azul");
    await clickByText(family.page, "Trocar a senha");
    await until(family.page, () => document.body.innerText.includes("Senha trocada"), { timeout: 15000 });
    check("contas: trocar a própria senha confere a atual", wrongCurrent && (await textOf(family.page)).includes("Senha trocada"));

    await page.goto(`${BASE}${accountHref}`, { waitUntil: "networkidle2" });
    await clickByText(page, "Gerar senha temporária");
    await appears(page, "#senha-temporaria", 20000);
    const temp2 = (await page.$eval("#senha-temporaria", (item) => item.textContent).catch(() => "")).trim();
    await family.page.goto(`${BASE}/familia`, { waitUntil: "networkidle2" });
    check("contas: redefinir a senha encerra a sessão da pessoa", family.page.url().includes("/login") && TEMPORARY_PASSWORD_PATTERN.test(temp2), `url=${family.page.url()}`);
    url = await login(family.page, email, { password: temp2 });
    check("contas: com a senha redefinida, cria outra no acesso", url.includes("/login/nova-senha"), `url=${url}`);

    await page.goto(`${BASE}${accountHref}`, { waitUntil: "networkidle2" });
    await page.evaluate(() => document.querySelectorAll("details").forEach((item) => { item.open = true; }));
    await clickByText(page, "Desativar a conta");
    await until(page, () => document.body.innerText.includes("Reativar a conta"), { timeout: 20000 });
    const history = await textOf(page);
    check("contas: histórico com criar, redefinir e desativar", ["criou a conta", "criou a própria senha", "trocou a senha", "redefiniu a senha", "desativou a conta"].every((item) => history.includes(item)));
    const blocked = await newSession();
    await login(blocked.page, email, { password: temp2 });
    check("contas: conta desativada não entra", (await textOf(blocked.page)).includes("Esta conta está desativada"), `url=${blocked.page.url()}`);
    await blocked.ctx.close();
    const adoptionDeactivated = await schoolAdoption();
    check("adesão: a conta desativada sai da contagem", adoptionDeactivated?.accounts === adoptionBefore?.accounts && adoptionDeactivated.families === adoptionBefore.families, `${JSON.stringify(adoptionBefore)} → ${JSON.stringify(adoptionDeactivated)}`);
    check("adesão: sem erros de cliente", network.errors.length === 0, network.errors.join("; "));
    await network.ctx.close();
    check("contas: sem erros de cliente", errors.length === 0 && family.errors.length === 0, [...errors, ...family.errors].join("; "));
    await family.ctx.close();
    await ctx.close();

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/usuarios`, { waitUntil: "networkidle2" });
    check("contas: professor não abre Pessoas e acessos", !new URL(teacher.page.url()).pathname.startsWith("/usuarios"), `url=${teacher.page.url()}`);
    await teacher.ctx.close();
  });
  await section("planilha", async () => {
    const stamp = Date.now().toString(36);
    const names = [`Importado ${stamp} Um`, `Importado ${stamp} Dois`];
    const csvFile = join(tmpdir(), `incluiedu-importacao-${stamp}.csv`);
    writeFileSync(csvFile, "\uFEFF" + [
      "Nome do estudante;Data de nascimento;Ano;Turma;Turno;Responsável;AEE;Frequência AEE",
      `${names[0]};12/05/2017;3º ano;Turma B;Manhã;Responsável Um;sim;2x por semana`,
      `${names[1]};01/08/2013;7º ano;Turma C;tarde;Responsável Dois;não;`,
      `Linha Com Problema ${stamp};31/02/2016;4º ano;Turma B;manhã;Responsável Três;não;`,
    ].join("\r\n"));
    const upload = async (page) => {
      await page.goto(`${BASE}/estudantes/importar`, { waitUntil: "networkidle2" });
      const input = await page.$('input[type="file"]');
      await input.uploadFile(csvFile);
      await clickByText(page, "Conferir a planilha");
      await until(page, () => document.body.innerText.includes("Nada foi gravado ainda") || document.querySelector('[role="alert"]'), { timeout: 20000 });
      return textOf(page);
    };
    const listed = async (page) => {
      await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(`Importado ${stamp}`)}`, { waitUntil: "networkidle2" });
      const text = await textOf(page);
      return names.filter((name) => text.includes(name)).length;
    };
    const { ctx, page, errors } = await newSession();
    await login(page, "coordenacao");
    const template = await page.evaluate(async () => {
      const response = await fetch("/estudantes/importar/modelo");
      return { type: response.headers.get("content-type"), text: await response.text() };
    });
    check("planilha: modelo para baixar em CSV", String(template.type).startsWith("text/csv") && template.text.includes(IMPORT_TEMPLATE.replace("\uFEFF", "").split("\r\n")[0]), JSON.stringify(template.type));

    let text = await upload(page);
    check("planilha: confere sem gravar (2 prontos, 1 com problema)", text.includes("2 pronto(s) para importar") && text.includes("1 com problema") && text.includes("Linha 4"), text.slice(0, 300));
    check("planilha: a linha com problema diz o motivo", text.includes("nascimento inválido"));
    const before = await listed(page);
    check("planilha: nada entra antes de confirmar", before === 0, `encontrados=${before}`);

    await upload(page);
    await clickByText(page, "Importar 2 estudantes");
    await until(page, () => document.body.innerText.includes("estudantes importados"), { timeout: 30000 });
    check("planilha: importa as linhas prontas", (await textOf(page)).includes("2 estudantes importados"));
    check("planilha: os importados aparecem na lista", (await listed(page)) === 2);

    text = await upload(page);
    check("planilha: na segunda vez, aponta os já cadastrados", text.includes("0 pronto(s) para importar") && text.includes("2 já cadastrado(s)"), text.slice(0, 300));
    check("planilha: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
    unlinkSync(csvFile);

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/estudantes/importar`, { waitUntil: "networkidle2" });
    check("planilha: professor não importa", !new URL(teacher.page.url()).pathname.startsWith("/estudantes/importar"), `url=${teacher.page.url()}`);
    await teacher.ctx.close();
  });
  // Depois da planilha: a Turma B tem o Dante e um estudante importado.
  await section("aula da turma: uma linha por estudante, Faltou num toque", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const lessonsOf = async (href) => {
      await page.goto(`${BASE}${href}/diario`, { waitUntil: "networkidle2" });
      return page.$$eval("#historico-registros [data-registro]", (cards) => cards.length);
    };
    const danteBefore = await lessonsOf(danteHref);
    await page.goto(`${BASE}/estudantes?acao=registrar`, { waitUntil: "networkidle2" });
    const shortcuts = await page.$$eval('nav[aria-label="A turma inteira de uma vez"] a', (links) => links.map((link) => ({ text: link.textContent.trim(), href: link.getAttribute("href") })));
    const turmaB = shortcuts.find((item) => item.text.startsWith("Turma B"));
    check("aula da turma: no Registrar aula, um atalho para cada turma com 2 estudantes ou mais", Boolean(turmaB?.href.startsWith("/estudantes/registrar-turma?turma=")), JSON.stringify(shortcuts));
    if (!turmaB) { await ctx.close(); return; }
    const key = new URL(turmaB.href, BASE).searchParams.get("turma");
    await page.goto(`${BASE}/estudantes?${new URLSearchParams({ acao: "registrar", turma: key })}`, { waitUntil: "networkidle2" });
    const card = await page.$eval("[data-aula-turma]", (link) => ({ href: link.getAttribute("href"), text: link.textContent })).catch(() => null);
    check("aula da turma: com a turma escolhida, o cartão Registrar a aula da turma", card?.href === turmaB.href && card.text.includes("Registrar a aula da turma"), JSON.stringify(card));

    await page.goto(`${BASE}${turmaB.href}`, { waitUntil: "networkidle2" });
    const rows = await page.$$eval("li[data-linha]", (items) => items.map((item) => ({ id: item.dataset.linha, name: item.querySelector("p")?.textContent.trim() ?? "", objective: item.querySelector('select[name^="objetivo-"]')?.value ?? null })));
    const dante = rows.find((row) => row.name.includes(DANTE));
    const others = rows.filter((row) => row !== dante);
    await until(page, () => document.querySelectorAll('nav[aria-label="Caminho"] li').length >= 2, { timeout: 5000 });
    const trail = await page.$$eval('nav[aria-label="Caminho"] li', (items) => items.map((item) => item.textContent.trim()));
    check("aula da turma: o caminho é Estudantes › Aula da turma, não a ficha de um estudante", trail.join(" › ") === "Estudantes › Aula da turma", JSON.stringify(trail));
    check("aula da turma: uma linha por estudante, com o objetivo de cada um já escolhido", rows.length >= 2 && Boolean(dante?.objective) && others.every((row) => row.objective !== null), JSON.stringify(rows));
    if (!dante || !others.length) { await ctx.close(); return; }

    // Sem responder: um aviso por estudante, que leva à linha dele.
    await clickByText(page, "Salvar a aula da turma");
    await until(page, () => Boolean(document.querySelector('main form [role="alert"]')), { timeout: 15000 });
    const empty = await page.evaluate(() => ({ text: document.querySelector('main form [role="alert"]')?.textContent ?? "", links: [...document.querySelectorAll('main form [role="alert"] a')].map((link) => link.getAttribute("href")) }));
    check("aula da turma: sem responder, um aviso por estudante, com link para a linha dele",
      rows.every((row) => empty.links.includes(`#participacao-${row.id}-total`)) && empty.text.includes(`${DANTE_FIRST}: marque Faltou ou responda participação, apoio e resultado.`), JSON.stringify(empty));

    // Dante com os 3 toques; os outros faltaram. No AEE, a falta pede o motivo.
    await page.click(`#participacao-${dante.id}-total`);
    await page.select(`#apoio-${dante.id}`, "2");
    await page.click(`#resultado-${dante.id}-parcial`);
    // A barra de salvar fica presa no rodapé: como quem usa, rola a caixa até o meio da tela antes de tocar.
    for (const row of others) {
      await page.$eval(`#faltou-${row.id}`, (box) => box.scrollIntoView({ block: "center" }));
      await page.click(`#faltou-${row.id}`);
    }
    const absentRow = await page.evaluate((id) => ({
      answers: getComputedStyle(document.querySelector(`#objetivo-${id}`).closest("div.grid")).display,
      reason: Boolean(document.querySelector(`#motivo-${id}`)?.offsetParent),
    }), others[0].id);
    check("aula da turma: com Faltou, os 3 toques somem e aparece o motivo da falta do AEE", absentRow.answers === "none" && absentRow.reason, JSON.stringify(absentRow));
    await clickByText(page, "Salvar a aula da turma");
    const reasonAsked = await until(page, (id) => [...document.querySelectorAll('main form [role="alert"] a')].some((link) => link.getAttribute("href") === `#motivo-${id}`), { timeout: 15000 }, others[0].id);
    check("aula da turma: falta do AEE sem motivo não salva e leva ao campo", Boolean(reasonAsked));
    for (const row of others) await page.type(`#motivo-${row.id}`, "Consulta médica");
    await clickByText(page, "Salvar a aula da turma");
    await until(page, () => new URLSearchParams(location.search).has("salvo"), { timeout: 30000 });
    const saved = await page.evaluate(() => ({ notice: document.querySelector('main [role="status"]')?.textContent.trim() ?? "", absent: document.querySelectorAll("[data-faltou]:checked").length }));
    check("aula da turma: salva, diz quantas aulas e faltas, e a folha volta vazia",
      saved.notice === `Aula da turma salva: 1 aula registrada e ${others.length} ${others.length === 1 ? "falta" : "faltas"} na frequência do AEE.` && saved.absent === 0, JSON.stringify(saved));

    check("aula da turma: a aula do Dante entra no registro dele", (await lessonsOf(danteHref)) === danteBefore + 1);
    const otherHref = `/estudantes/${others[0].id}`;
    await page.goto(`${BASE}${otherHref}/atendimentos-aee`, { waitUntil: "networkidle2" });
    const sessions = await page.$$eval("main li", (items) => items.map((item) => ({ day: item.querySelector("h3")?.textContent ?? "", text: item.textContent ?? "" })).filter((item) => item.day));
    const today = sessions.find((item) => item.day === formatDate(new Date()));
    check("aula da turma: a falta entra na frequência do AEE de quem faltou, com o motivo", Boolean(today?.text.includes("Falta") && today.text.includes("Consulta médica")), JSON.stringify(sessions.slice(0, 2)));
    check("aula da turma: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("acessibilidade", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "familia");
    const hasRead = await page.evaluate(() => [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Ouvir esta página")));
    check("acessibilidade: botão Ouvir no portal da família", hasRead);
    // O tamanho do texto fica no menu "Aa"; repete até a página ficar interativa.
    // 16 px: o tamanho padrão da raiz no navegador, sobre o qual valem as porcentagens da escala.
    const [standard, largest] = [TEXT_SCALES[0], TEXT_SCALES.at(-1)];
    const pxOf = (scale) => `${(16 * (parseFloat(scale.fontSize) || 100)) / 100}px`;
    const pick = (scale) => until(page, (name, value) => {
      const button = document.querySelector(`main button[aria-label="${name}"]`);
      button?.closest("details")?.setAttribute("open", "");
      button?.click();
      return value ? document.documentElement.dataset.textScale === value : !document.documentElement.dataset.textScale;
    }, { timeout: 15000, polling: 500 }, scale.label, scale.fontSize ? scale.value : "");
    await pick(largest);
    const scaled = await page.evaluate(() => document.documentElement.dataset.textScale);
    await page.reload({ waitUntil: "networkidle2" });
    const kept = await page.evaluate((name) => ({ scale: document.documentElement.dataset.textScale, pressed: document.querySelector(`button[aria-label="${name}"]`)?.getAttribute("aria-pressed"), size: getComputedStyle(document.documentElement).fontSize }), largest.label);
    check("acessibilidade: texto maior vale na hora e depois de recarregar", scaled === largest.value && kept.scale === largest.value && kept.pressed === "true" && kept.size === pxOf(largest), JSON.stringify({ scaled, ...kept }));
    await pick(standard);
    check("acessibilidade: volta ao tamanho padrão", await page.evaluate((size) => !document.documentElement.dataset.textScale && getComputedStyle(document.documentElement).fontSize === size, pxOf(standard)));
    // Sem voz em português no Chrome de teste, o botão explica em vez de falhar calado.
    await clickByText(page, "Ouvir esta página");
    const reaction = await until(page, () => ["Parar a leitura", "não tem voz em português", "só tem voz pela internet"].some((text) => document.body.innerText.includes(text)), { timeout: 5000 });
    check("acessibilidade: Ouvir lê, pede confirmação ou explica a falta de voz", reaction);
    check("acessibilidade: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  if (danteHref) await section("alvos de toque no celular", async () => {
    const { ctx, page, errors } = await openSession(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
    await login(page, "professor_aee");
    for (const path of [danteHref, `${danteHref}/diario`, `${danteHref}/ppi`, `${danteHref}/dossie`, "/dossie", "/conta/seguranca"]) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      await settle(page);
      // Link dentro de uma frase fica de fora (exceção da WCAG 2.5.8).
      const small = await page.evaluate(() => {
        const seen = new Set();
        return [...document.querySelectorAll("a[href], button, select, input:not([type=hidden]), textarea, summary")].flatMap((control) => {
          const target = control.matches("input[type=checkbox], input[type=radio]") && control.labels?.[0] ? control.labels[0] : control;
          if (seen.has(target) || target.classList.contains("skip-link") || !target.checkVisibility({ visibilityProperty: true }) || target.closest(".sr-only")) return [];
          seen.add(target);
          const host = control.closest("p, li, td, dd");
          if (control.tagName === "A" && getComputedStyle(control).display === "inline" && host && host.textContent.trim().length > control.textContent.trim().length + 10) return [];
          const { width, height } = target.getBoundingClientRect();
          return width >= 44 && height >= 44 ? [] : [`${Math.round(width)}×${Math.round(height)} ${(control.getAttribute("aria-label") || control.textContent || "").trim().slice(0, 30)}`];
        });
      });
      check(`alvos de 44 px a 390 px: ${path.replace(danteHref, "ficha de Dante")}`, small.length === 0, small.slice(0, 5).join(" | "));
    }
    check("alvos de toque: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("BNCC", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    const students = await page.evaluate(() => [...new Set([...document.querySelectorAll("main a[data-student-link]")].map((link) => link.getAttribute("href")?.match(/^\/estudantes\/[^/?#]+/)?.[0]).filter(Boolean))]);
    let form = null;
    for (const student of students) {
      await page.goto(`${BASE}${student}/ppi`, { waitUntil: "networkidle2" });
      form = await page.$("#novo-objetivo");
      if (form) break;
    }
    if (!form) console.log("SKIP  BNCC no objetivo: nenhum estudante com plano aberto para novos objetivos");
    else {
      await page.type('#novo-objetivo input[type="search"]', "EF01LP");
      const result = await page.waitForFunction(() => [...document.querySelectorAll("#novo-objetivo button")].find((button) => button.textContent.includes("Usar esta habilidade")), { timeout: 15000 }).catch(() => null);
      const code = result ? await result.evaluate((button) => button.textContent.match(/EF01LP\d{2}/)?.[0] ?? "") : "";
      // Clique direto: na janela de teste (800×600) a barra de navegação do celular cobre a lista.
      if (result) await result.evaluate((button) => button.click());
      check("BNCC: busca pelo código e escolhe a habilidade", /^EF01LP\d{2}$/.test(code) && await page.evaluate((c) => [...document.querySelectorAll('#novo-objetivo input[name="bnccCode"]')].some((input) => input.value === c), code), `código=${code}`);
      for (const label of ["O que o estudante vai fazer", "Com qual apoio ou condição", "Como saberemos que conseguiu"]) {
        const value = await page.evaluate((l) => [...[...document.querySelectorAll("label")].find((item) => item.textContent.includes(l))?.control?.options ?? []].find((option) => option.value && !option.value.startsWith("__"))?.value ?? "", label);
        if (value) await choose(page, label, value);
      }
      await clickByText(page, "Salvar objetivo no plano");
      await until(page, (c) => document.body.innerText.includes(`BNCC ${c} ·`), { timeout: 20000 }, code);
      check("BNCC: o plano mostra o código com o texto da habilidade", await page.evaluate((c) => document.body.innerText.includes(`BNCC ${c} ·`), code));
    }
    check("BNCC: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const coord = await newSession();
    await login(coord.page, "coordenacao");
    await coord.page.goto(`${BASE}/painel?vista=objetivos`, { waitUntil: "networkidle2" });
    check("BNCC: painel conta objetivos por componente", (await textOf(coord.page)).includes("Objetivos por componente da BNCC"));
    await coord.ctx.close();
  });
  await section("relatório", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/relatorios`, { waitUntil: "networkidle2" });
    await clickByText(page, "Montar o relatório do período");
    await until(page, () => /\/relatorios\/[^/]+$/.test(location.pathname), { timeout: 30000 });
    await settle(page);
    const draft = await page.evaluate(() => ({ text: document.body.innerText, opinion: document.querySelector("#relatorio-parecer-texto")?.value ?? "" }));
    check("relatório: monta o rascunho com os registros do período", draft.text.includes("Rascunho: a família ainda não vê") && draft.text.includes("Objetivos do plano de ensino") && draft.opinion.startsWith("Entre "), draft.text.slice(0, 200));
    check("relatório: sem dados clínicos do estudo de caso", !/diagnóstico|Convulsões|Neurologia/i.test(draft.text));
    await clickByText(page, "Validar e publicar para a família");
    await appears(page, '[role="alert"]', 15000);
    check("relatório: não valida com o trecho a completar", (await textOf(page)).includes("Complete o trecho entre colchetes"));
    const finalText = draft.opinion.replace(/\[complete[^\]]*\]/, "manter a prancha de comunicação e ampliar a leitura de palavras do campo de interesse.");
    await page.$eval("#relatorio-parecer-texto", (area, value) => { area.value = value; }, finalText);
    await clickByText(page, "Validar e publicar para a família");
    await until(page, () => document.body.innerText.includes("Validado por"), { timeout: 20000 });
    check("relatório: o AEE valida e publica", (await textOf(page)).includes("Validado por") && (await textOf(page)).includes("ampliar a leitura de palavras"));
    const print = await page.evaluate(() => [...document.querySelectorAll("a")].find((link) => link.textContent.includes("Imprimir ou salvar em PDF"))?.getAttribute("href"));
    await page.goto(`${BASE}${print}`, { waitUntil: "networkidle2" });
    check("relatório: versão para imprimir ou salvar em PDF", await page.evaluate(() => [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Imprimir ou salvar em PDF")) && document.querySelectorAll("h1").length === 1));
    check("relatório: sem erros de cliente (equipe)", errors.length === 0, errors.join("; "));
    await ctx.close();

    const family = await newSession();
    await login(family.page, "familia");
    const link = await family.page.evaluate(() => [...document.querySelectorAll('#relatorios a')].at(0)?.getAttribute("href"));
    check("relatório: aparece no portal da família", Boolean(link));
    check("relatório: o portal avisa na semana que o relatório ficou pronto", await family.page.evaluate((href) => Boolean(document.querySelector(`#semana a[href="${href}"]`)), link));
    await openPrivacy(family.page);
    const history = await contentText(family.page);
    check("relatório: a família vê a validação no histórico de acessos", history.includes("validou") && history.includes("Relatório do período"));
    if (link) {
      await family.page.goto(`${BASE}${link}`, { waitUntil: "networkidle2" });
      const body = await textOf(family.page);
      const steps = await family.page.$$eval("main article [data-support-steps]", (items) => items.length);
      check("relatório: a família vê os degraus e a frase dela", steps > 0 && /fez |objetivo é fazer|preferiu não fazer/.test(body), JSON.stringify({ steps }));
      check("relatório: a família lê o relatório e o parecer", body.includes("Relatório da escola") && body.includes("Parecer da equipe") && body.includes("ampliar a leitura de palavras"));
    }
    check("relatório: sem erros de cliente (família)", family.errors.length === 0, family.errors.join("; "));
    await family.ctx.close();
  });
  await section("fechamento do período: situação de cada relatório, rascunhos e impressão em lote", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    check("fechamento: a lista de estudantes leva a ele", Boolean(await page.$('main a[href="/estudantes/fechamento"]')));
    const board = () => page.evaluate(() => ({ text: document.querySelector("main").innerText, rows: [...document.querySelectorAll("[data-fechamento]")].map((row) => ({ state: row.dataset.fechamento, text: row.innerText })) }));
    const rowOf = ({ rows }, name) => rows.find((row) => row.text.includes(name));
    await page.goto(`${BASE}/estudantes/fechamento`, { waitUntil: "networkidle2" });
    const before = await board();
    check("fechamento: o relatório que a família abriu e o estudante sem relatório, o que falta primeiro", rowOf(before, DANTE)?.state === "aberto" && rowOf(before, RAVI)?.state === "sem_relatorio" && before.rows[0].state === "sem_relatorio", JSON.stringify(before.rows));
    // Outras seções cadastram estudantes nesta escola: o lote é de quantos faltam.
    const missing = before.rows.filter((row) => row.state === "sem_relatorio").length;
    await clickByText(page, missing === 1 ? "Criar 1 rascunho" : `Criar ${missing} rascunhos`);
    await until(page, (text) => document.body.innerText.includes(text), { timeout: 30000 }, missing === 1 ? "1 rascunho criado" : `${missing} rascunhos criados`);
    await settle(page);
    const after = await board();
    check("fechamento: o rascunho do lote aparece para revisar", rowOf(after, RAVI)?.state === "rascunho" && rowOf(after, RAVI).text.includes("Revisar") && !/Criar \d/.test(after.text), JSON.stringify(after.rows));
    await page.goto(`${BASE}/estudantes/fechamento?situacao=aberto`, { waitUntil: "networkidle2" });
    const opened = await board();
    check("fechamento: o filtro pela situação", opened.rows.length === 1 && opened.rows[0].text.includes(DANTE), JSON.stringify(opened.rows));
    await page.goto(`${BASE}/estudantes/fechamento/imprimir`, { waitUntil: "networkidle2" });
    const printed = await page.evaluate(() => ({ sheets: [...document.querySelectorAll("[data-relatorio]")].map((sheet) => sheet.innerText), ids: [...document.querySelectorAll("[data-relatorio] [id]")].map((node) => node.id) }));
    check("fechamento: imprime só os validados, um por folha, com a assinatura da família", printed.sheets.length === 1 && printed.sheets[0].includes(DANTE) && printed.sheets[0].includes("Assinatura da família") && new Set(printed.ids).size === printed.ids.length, JSON.stringify(printed));
    check("fechamento: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("adaptar", async () => {
    const PROVA = ["1) Leia o texto. Depois, circule os animais que vivem na água.", "2) Ligue cada animal ao lugar onde ele vive.", "3) Qual é o alimento da vaca?", "a) capim", "b) carne", "c) peixe", "4) Desenhe um animal que você conhece."].join("\n");
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/atividades`, { waitUntil: "networkidle2" });
    const entry = await page.evaluate(() => [...document.querySelectorAll("a")].find((link) => link.textContent.includes("Adaptar a atividade da turma"))?.getAttribute("href"));
    check("adaptar: atalho no passo Atividade", Boolean(entry));
    await page.goto(`${BASE}${entry}`, { waitUntil: "networkidle2" });
    // O servidor dos testes roda sem IA: o que só a IA faz nem aparece para marcar.
    const offered = await page.$$eval('input[name="options"]', (inputs) => inputs.map((input) => input.value));
    check("adaptar: sem IA, nada de linguagem simples nem resposta por escolha para marcar", offered.length === 5 && !offered.includes("linguagem_simples") && !offered.includes("escolha"), offered.join());
    await page.click('input[name="kind"][value="prova"]');
    await page.type('input[name="title"]', "Prova de Ciências E2E");
    await page.type('textarea[name="text"]', PROVA);
    await clickByText(page, "Adaptar para o estudante");
    await until(page, () => /\/atividades\/adaptadas\/[^/]+$/.test(location.pathname), { timeout: 30000 });
    await settle(page);
    let body = await textOf(page);
    check("adaptar: prova adaptada em rascunho, com original e versão adaptada", body.includes("Prova adaptada") && body.includes("Rascunho") && body.includes("Original da turma") && body.includes("Versão adaptada"), page.url());
    check("adaptar: mantém as questões e mostra o apoio do professor", body.includes("Qual é o alimento da vaca?") && body.includes("capim") && body.includes("Para o professor:"));
    check("adaptar: a prova continua avaliando o mesmo", body.includes("mesmos da prova da turma"));
    const word = await page.evaluate(async () => {
      const href = [...document.querySelectorAll("a")].find((link) => link.textContent.includes("Baixar em Word"))?.getAttribute("href");
      const response = await fetch(href);
      return { type: response.headers.get("content-type"), size: (await response.arrayBuffer()).byteLength };
    });
    check("adaptar: baixa em Word (.docx)", String(word.type).includes("wordprocessingml") && word.size > 2000, JSON.stringify(word));
    await clickByText(page, "Aprovar para usar");
    await until(page, () => document.body.innerText.includes("Aprovada por"), { timeout: 20000 });
    check("adaptar: o professor aprova", (await textOf(page)).includes("Aprovada por"));
    const print = await page.evaluate(() => [...document.querySelectorAll("a")].find((link) => link.textContent.includes("Imprimir ou salvar em PDF"))?.getAttribute("href"));
    await page.goto(`${BASE}${print}`, { waitUntil: "networkidle2" });
    body = await textOf(page);
    check("adaptar: folha para imprimir sem o apoio do professor", body.includes("Qual é o alimento da vaca?") && !body.includes("Para o professor:"));
    check("adaptar: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/planejamento`, { waitUntil: "networkidle2" });
    const planning = await teacher.page.evaluate(() => [...document.querySelectorAll('a[href^="/planejamento/"]')].map((link) => link.getAttribute("href").match(/^\/planejamento\/[^/?#]+/)?.[0]).find(Boolean));
    await teacher.page.goto(`${BASE}${planning}/niveis`, { waitUntil: "networkidle2" });
    await teacher.page.type('input[name="title"]', "Animais e onde vivem");
    await teacher.page.type('textarea[name="text"]', PROVA);
    await clickByText(teacher.page, "Gerar os três níveis");
    await until(teacher.page, () => location.search.includes("lote="), { timeout: 30000 });
    await settle(teacher.page);
    body = await textOf(teacher.page);
    check("níveis: gera com mais apoio, padrão e com desafio", ["Com mais apoio", "Padrão", "Com desafio"].every((label) => body.includes(label)) && body.includes("explique como chegou à resposta"));
    const levelPrint = await teacher.page.evaluate(() => [...document.querySelectorAll("a")].find((link) => link.textContent.includes("Imprimir"))?.getAttribute("href"));
    await teacher.page.goto(`${BASE}${levelPrint}`, { waitUntil: "networkidle2" });
    body = await textOf(teacher.page);
    check("níveis: a folha impressa não diz o nível", !/Com mais apoio|Com desafio/.test(body) && body.includes("Ligue cada animal"));
    check("níveis: sem erros de cliente", teacher.errors.length === 0, teacher.errors.join("; "));
    await teacher.ctx.close();
  });
  await section("sondagem", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/sondagem/aplicar`, { waitUntil: "networkidle2" });
    await page.evaluate(() => document.querySelectorAll('select[name^="item-"]').forEach((select) => { select.value = ""; }));
    await clickByText(page, "Salvar a sondagem");
    await appears(page, '[role="alert"]', 15000);
    check("sondagem: pede pelo menos 5 itens observados", (await textOf(page)).includes("Observe pelo menos 5 itens"));
    const levels = { "com-01": "1", "com-02": "3", "com-04": "2", "le-01": "0", "le-02": "1", "le-03": "2", "le-08": "4", "ma-01": "4", "int-03": "5" };
    await page.evaluate((values) => {
      document.querySelectorAll('select[name^="item-"]').forEach((select) => { select.value = ""; });
      for (const [id, value] of Object.entries(values)) document.querySelector(`select[name="item-${id}"]`).value = value;
    }, levels);
    await clickByText(page, "Salvar a sondagem");
    await until(page, () => location.pathname.endsWith("/sondagem"), { timeout: 20000 });
    await settle(page);
    const body = await textOf(page);
    check("sondagem: salva e mostra o apoio por área", body.includes("Apoio por área") && body.includes("Comunicação e linguagem") && /Linha de base em/.test(body));
    const areas = await page.evaluate(() => document.querySelectorAll("[data-area-apoio] [data-step-columns]").length);
    check("sondagem: o apoio de cada área em degraus, sem a régua", areas >= 4 && !body.includes("Mais apoio (5)"), String(areas));
    check("sondagem: referência na BNCC para planejar", body.includes("Leitura e escrita: habilidades do 1º ano") && body.includes("Matemática: ainda antes das habilidades do 1º ano"));
    check("sondagem: sugestões de objetivo com a habilidade da BNCC", body.includes("Sugestões de objetivo") && body.includes("Espera a sua vez.") && body.includes("BNCC EF01MA02"));

    // "Usar como objetivo": o formulário do plano abre com área, ação, habilidade da BNCC e apoio já preenchidos.
    const use = await page.evaluate(() => [...document.querySelectorAll("main li")].find((item) => item.textContent.includes("Conta objetos até 10"))?.querySelector('a[href*="sugestao="]')?.getAttribute("href") ?? "");
    check("sondagem: cada sugestão leva ao objetivo pronto no plano", use === `${danteHref}/ppi?sugestao=ma-01#novo-objetivo`, use);
    if (use) {
      await page.goto(`${BASE}${use}`, { waitUntil: "networkidle2" });
      const filled = await page.evaluate(() => {
        const box = document.querySelector("#novo-objetivo");
        const value = (name) => box?.querySelector(`[name="${name}"]`)?.value ?? null;
        return { dimension: value("dimension"), action: value("action"), bncc: value("bnccCode"), current: value("currentSupport"), target: value("targetSupport"), note: box?.textContent.includes("Da sondagem") ?? false };
      });
      check("sondagem → objetivo: área, ação, BNCC e apoio de hoje já preenchidos, com a meta um degrau abaixo",
        filled.dimension === "matematica" && filled.action === "contará objetos até 10" && filled.bncc === "EF01MA02" && filled.current === "4" && filled.target === "3" && filled.note, JSON.stringify(filled));
      for (const label of ["Com qual apoio ou condição", "Como saberemos que conseguiu"]) {
        const value = await page.evaluate((l) => [...[...document.querySelectorAll("#novo-objetivo label")].find((item) => item.textContent.includes(l))?.control?.options ?? []].find((option) => option.value && !option.value.startsWith("__"))?.value ?? "", label);
        if (value) await choose(page, label, value);
      }
      await clickByText(page, "Salvar objetivo no plano");
      await until(page, () => new URLSearchParams(location.search).get("aviso") === "objetivo", { timeout: 20000 });
      await settle(page);
      const saved = await page.evaluate(() => {
        const id = new URLSearchParams(location.search).get("objetivo");
        const card = document.getElementById(`objetivo-${id}`);
        return { url: location.search, text: card?.textContent ?? "", focused: document.activeElement?.closest(`#objetivo-${id}`) !== null && document.activeElement?.getAttribute("role") === "status" };
      });
      check("sondagem → objetivo: salvo, o aviso fica no objetivo novo e o formulário volta limpo",
        saved.text.includes("contará objetos até 10") && saved.text.includes("EF01MA02") && saved.text.includes("Objetivo salvo no plano.") && saved.focused && !saved.url.includes("sugestao"), JSON.stringify({ ...saved, text: saved.text.slice(0, 200) }));
    }
    check("sondagem: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("ficha mais enxuta: o Resumo", async () => {
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 1400, height: 900 });
    await login(page, "professor_aee");
    // Depois da sondagem, Dante tem um objetivo novo ainda sem aula ("contará objetos até 10").
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const summary = await page.evaluate(() => {
      const titles = (selector) => [...(document.querySelector(selector)?.querySelectorAll("h2") ?? [])].map((title) => title.textContent.trim());
      return {
        side: titles("[data-coluna-lateral]"),
        main: titles("[data-coluna-principal]"),
        cards: [...document.querySelectorAll('article[aria-label^="Objetivo: "]')].map((card) => ({
          name: card.getAttribute("aria-label"),
          steps: card.querySelector('[data-support-steps="regular"] [role="img"]')?.getAttribute("aria-label") ?? "",
        })),
        rows: [...document.querySelectorAll("[data-sem-aula] li")].map((item) => ({ text: item.textContent.replace(/\s+/g, " ").trim(), href: item.querySelector("a")?.getAttribute("href") ?? "" })),
      };
    });
    check("resumo: objetivo sem aula vira uma linha que leva ao plano, sem cartão de grade vazia",
      summary.rows.some((row) => /contará objetos até 10/i.test(row.text) && row.text.includes("meta: ") && new RegExp(`^${danteHref}/ppi#objetivo-`).test(row.href))
        && summary.cards.length > 0 && summary.cards.every((card) => card.steps && !card.steps.startsWith("Ainda sem registro"))
        && !summary.cards.some((card) => /contará objetos até 10/i.test(card.name)),
      JSON.stringify(summary.rows) + JSON.stringify(summary.cards.map((card) => card.name)));
    const SIDE = ["Dados", "A família observou", "Orientações dos laudos", "Orientações da equipe de saúde"];
    check("resumo: a coluna lateral fica só com dados, família e orientações",
      summary.side[0] === "Dados" && summary.side.every((title) => SIDE.includes(title))
        && ["Como este estudante aprende", "Perguntas para a reunião", "Estudo de caso"].every((title) => summary.main.includes(title)),
      JSON.stringify(summary));
    // Na Evolução, o mesmo: o objetivo sem aula é uma linha (com o endereço #objetivo- do cabeçalho), não uma grade vazia.
    await page.goto(`${BASE}${danteHref}/linha-do-tempo`, { waitUntil: "networkidle2" });
    const evolution = await page.evaluate(() => ({
      rows: [...document.querySelectorAll("[data-sem-aula] li[id^='objetivo-']")].map((item) => item.textContent.replace(/\s+/g, " ").trim()),
      empty: [...document.querySelectorAll("section.dash-card[id^='objetivo-']")].filter((card) => /Ainda sem registro/.test(card.querySelector('[role="img"]')?.getAttribute("aria-label") ?? "")).length,
    }));
    check("evolução: objetivo sem aula vira uma linha, sem grade vazia", evolution.rows.some((row) => /contará objetos até 10/i.test(row) && row.includes("meta: ")) && evolution.empty === 0, JSON.stringify(evolution));
    check("ficha mais enxuta (Resumo): sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("abas da ficha: uma largura, títulos de 20 px, imprimir discreto e gráfico só com o que comparar", async () => {
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 1400, height: 900 });
    await login(page, "professor_aee");
    // Resumo, Como aprende e Estudo de caso usam a largura toda; as outras abas, uma coluna de 48rem (768 px).
    const WIDE = new Set(["", "/perfil", "/estudo-de-caso"]);
    const tabs = ["", "/perfil", "/estudo-de-caso", "/sondagem", "/ppi", "/atividades", "/atividades/dua", "/diario", "/atendimentos-aee", "/linha-do-tempo", "/materiais", "/relatorios", "/dossie"];
    const wide = [];
    const titles = [];
    for (const tab of tabs) {
      await page.goto(`${BASE}${danteHref}${tab}`, { waitUntil: "networkidle2" });
      const look = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Seções do estudante"]').getBoundingClientRect();
        const CARD = ".ui-card, .dash-card, details, [class*='rounded-2xl'], [class*='rounded-xl']";
        const shown = (el) => el.getClientRects().length > 0 && el.getBoundingClientRect().width > 2 && el.getBoundingClientRect().top > nav.bottom;
        const blocks = [...document.querySelectorAll("main .ui-card, main .dash-card, main section, main form, main h2")].filter(shown);
        const widest = blocks.reduce((max, el) => Math.max(max, Math.round(el.getBoundingClientRect().right - nav.left)), 0);
        const outside = [...document.querySelectorAll("main h2")].filter((title) => shown(title) && !title.closest(CARD));
        return {
          widest,
          titles: outside.map((title, index) => ({ text: title.textContent.trim().slice(0, 40), size: getComputedStyle(title).fontSize, weight: getComputedStyle(title).fontWeight, first: index === 0 })),
        };
      });
      if (!WIDE.has(tab) && look.widest > 769) wide.push(`${tab}: ${look.widest}`);
      for (const title of look.titles) {
        const pageTitle = title.first && title.size === "24px";
        if (!pageTitle && !(title.size === "20px" && title.weight === "500")) titles.push(`${tab} ${title.text} ${title.size}/${title.weight}`);
      }
    }
    check("abas: uma largura de leitura (48rem) fora do Resumo, do Como aprende e do Estudo de caso", wide.length === 0, wide.join("; "));
    check("abas: títulos de seção fora de cartão com 20 px", titles.length === 0, titles.join("; "));

    await page.goto(`${BASE}${danteHref}/dossie`, { waitUntil: "networkidle2" });
    const print = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Seções do estudante"]').getBoundingClientRect();
      const link = [...document.querySelectorAll("main a")].find((item) => item.getAttribute("href")?.endsWith("/dossie/imprimir") && !item.closest("details:not([open])") && item.getBoundingClientRect().top > nav.bottom);
      return link?.className ?? "";
    });
    // Discreto: o botão "quiet" (borda fina, fundo do papel), não o secundário azul.
    check("dossiê: imprimir é discreto", print.includes("border-line") && !print.includes("bg-action-soft"), print);

    await page.goto(`${BASE}${danteHref}/linha-do-tempo`, { waitUntil: "networkidle2" });
    const months = await page.evaluate(() => document.querySelector('[role="img"][aria-label^="Eventos por mês"]')?.getAttribute("aria-label") ?? "");
    check("evolução: o gráfico por mês começa no primeiro mês com evento", /^Eventos por mês/.test(months) && !/: [^;]+, 0;/.test(months.split(";")[0] + ";"), months);
    await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
    const weeks = await page.evaluate(() => document.querySelector('[role="img"][aria-label^="Registros de aula por semana"]')?.getAttribute("aria-label") ?? "");
    check("diário: o gráfico por semana começa na primeira semana com registro", /^Registros de aula por semana, desde a semana de /.test(weeks) && !/: [^;]+, 0;/.test(weeks.split(";")[0] + ";"), weeks);

    await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(RAVI)}`, { waitUntil: "networkidle2" });
    const raviHref = await page.evaluate((name) => [...document.querySelectorAll("main a[data-student-link]")].find((link) => link.textContent.includes(name))?.getAttribute("href")?.match(/^\/estudantes\/[^/?#]+/)?.[0] ?? "", RAVI);
    await page.goto(`${BASE}${raviHref}/ppi`, { waitUntil: "networkidle2" });
    const ring = await page.evaluate(() => ({ donut: Boolean(document.querySelector('[aria-label^="Objetivos do plano"]')), text: document.querySelector("[data-objetivos-do-plano]")?.innerText.replace(/\s+/g, " ").trim() ?? "" }));
    // Os objetivos do Ravi (o do seed e o do "degrau") seguem ativos: uma situação só, nada a comparar num anel.
    check("plano: objetivos todos na mesma situação viram frase, sem anel de 100%", !ring.donut && /^(1 objetivo No plano, ativo|\d+ objetivos No plano, todos ativos)\.$/.test(ring.text), JSON.stringify(ring));
    await page.goto(`${BASE}${raviHref}`, { waitUntil: "networkidle2" });
    const lessons = await page.evaluate(() => {
      const card = [...document.querySelectorAll("section.dash-card")].find((item) => item.getAttribute("aria-label") === "Participação e resultado das aulas");
      return { donut: Boolean(card?.querySelector('[role="img"]')), bar: Boolean(card?.querySelector(".hatch")), sentences: card?.querySelectorAll("[data-um-tipo]").length ?? 0, text: card?.innerText.replace(/\s+/g, " ") ?? "" };
    });
    // Ravi participou de toda a atividade em todas as aulas; o resultado varia (em parte e atingiu), e a barra fica.
    check("resumo: participação de um tipo só vira frase, sem rosca de 100%; o resultado que varia fica na barra",
      !lessons.donut && lessons.sentences === 1 && lessons.bar && /Participou de toda a atividade em todos os \d+ registros\./.test(lessons.text), JSON.stringify(lessons));
    check("abas da ficha: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("celular e tablet: cabeçalho enxuto, dados à mão, abas sem quebrar e listas compactas", async () => {
    const { ctx, page, errors } = await newSession();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const head = await page.evaluate(() => {
      const box = document.querySelector(".student-head").getBoundingClientRect();
      const tabs = document.querySelector('nav[aria-label="Seções do estudante"]').getBoundingClientRect();
      const shown = (element) => Boolean(element?.checkVisibility());
      const data = document.querySelector("[data-dados-celular]");
      return {
        height: Math.round(tabs.bottom - box.top),
        trend: [...document.querySelectorAll(".student-head .status-pill")].some((pill) => shown(pill) && pill.textContent.includes("Tendência")),
        plan: [...document.querySelectorAll(".student-head a")].some((link) => shown(link) && link.textContent.trim() === "Abrir plano"),
        data: data ? { gap: Math.round(data.getBoundingClientRect().top - tabs.bottom), text: data.innerText.replace(/\s+/g, " ").slice(0, 160) } : null,
      };
    });
    // ~200 px: nome com o selo de tendência, o botão do passo com o Mais e as abas; a linha de dados e a nota descem para o Resumo.
    check("celular: o cabeçalho da ficha cabe em ~220 px, com o selo de tendência e sem repetir o Plano", head.height <= 230 && head.trend && !head.plan, JSON.stringify(head));
    check("celular: dados, nota de cuidado e contatos logo abaixo do cabeçalho", Boolean(head.data) && head.data.gap <= 32 && /\d+ anos · /.test(head.data.text) && head.data.text.includes("Usa prancha de comunicação") && head.data.text.includes("Dados e contatos"), JSON.stringify(head.data));

    // Registros e Dossiê: uma linha por item, que abre o resto.
    await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
    const records = await page.$$eval("#historico-registros [data-registro]", (items) => items.map((item) => ({ height: Math.round(item.getBoundingClientRect().height), open: item.matches("[open]") || Boolean(item.querySelector("details[open]")), text: item.querySelector("summary")?.innerText.replace(/\s+/g, " ").slice(0, 120) ?? "" })));
    check("celular: registros anteriores em lista compacta (data, objetivo e apoio numa linha que abre o resto)", records.length >= 3 && records.every((record) => record.height <= 150 && !record.open && /Apoio: /.test(record.text)), JSON.stringify(records));
    await page.goto(`${BASE}${danteHref}/dossie`, { waitUntil: "networkidle2" });
    // Linhas coladas numa lista por grupo (sem cartão por item nem a linha "Ver o registro"): a altura é o texto.
    const dossier = await page.$$eval("[data-evidencia]", (items) => ({
      heights: items.map((item) => Math.round(item.getBoundingClientRect().height)),
      gaps: items.slice(1).map((item, index) => [items[index], item]).filter(([before, item]) => before.parentElement === item.parentElement).map(([before, item]) => Math.round(item.getBoundingClientRect().top - before.getBoundingClientRect().bottom)),
      seeLine: items.filter((item) => [...item.querySelectorAll("*")].some((element) => !element.closest(".sr-only") && [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.includes("Ver o registro")))).length,
    }));
    const evidenceAverage = dossier.heights.reduce((sum, height) => sum + height, 0) / Math.max(1, dossier.heights.length);
    check("celular: dossiê em lista compacta", dossier.heights.length >= 10 && evidenceAverage <= 130 && dossier.gaps.every((gap) => Math.abs(gap) <= 1) && dossier.seeLine === 0, `${dossier.heights.length} itens, média ${Math.round(evidenceAverage)} px, vãos ${[...new Set(dossier.gaps)].join(",")}, "Ver o registro" à vista em ${dossier.seeLine}`);

    // Tablet e notebook: com a grade, nenhum nome de aba quebra ("Estudo / de / caso").
    const lineCount = () => [...document.querySelectorAll('nav[aria-label="Seções do estudante"] .record-tabs-grid .record-tab')].filter((tab) => tab.checkVisibility()).map((tab) => {
      const tops = new Set();
      const walker = document.createTreeWalker(tab, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim() || node.parentElement.closest(".sr-only, [hidden]")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) if (rect.width > 1) tops.add(Math.round(rect.top));
      }
      return `${tab.textContent.trim()}:${tops.size}`;
    });
    const broken = [];
    let tablet = null;
    for (const width of [820, 1024, 1100, 1180, 1280, 1440]) {
      await page.setViewport({ width, height: 1000 });
      await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
      broken.push(...(await page.evaluate(lineCount)).filter((item) => !item.endsWith(":1")).map((item) => `${width}: ${item}`));
      if (width === 820) tablet = await page.evaluate(() => {
        const data = document.querySelector("[data-dados-celular]");
        return {
          head: [...document.querySelectorAll(".student-head p")].some((line) => line.checkVisibility() && /\d+ anos · /.test(line.textContent)),
          data: data?.checkVisibility() ? data.innerText.replace(/\s+/g, " ") : null,
        };
      });
    }
    check("tablet: nenhum nome de aba quebra em duas linhas", broken.length === 0, broken.join(" | "));
    // No tablet a linha de dados continua no cabeçalho: no alto do Resumo fica só "Dados e contatos", sem repetir.
    check("tablet: dados no cabeçalho e, no Resumo, só os contatos (sem repetir a linha)", Boolean(tablet?.head) && Boolean(tablet?.data) && !/anos · /.test(tablet.data) && tablet.data.includes("Dados e contatos"), JSON.stringify(tablet));

    // Passos do estudo de caso também abaixo de 1280 px: num bloco que abre, antes do formulário.
    await page.setViewport({ width: 1100, height: 1000 });
    await page.goto(`${BASE}${danteHref}/estudo-de-caso?editar=1`, { waitUntil: "networkidle2" });
    const steps = await page.evaluate(() => {
      const box = [...document.querySelectorAll("[data-passos]")].find((item) => item.checkVisibility());
      return box ? { text: box.querySelector("summary")?.textContent.replace(/\s+/g, " ").trim() ?? "", links: [...box.querySelectorAll("a")].map((link) => link.getAttribute("href")) } : null;
    });
    check("estudo de caso: os passos também no tablet (abaixo de 1280 px)", Boolean(steps) && steps.text.startsWith("Passos do estudo") && steps.links.includes("#essencial-1"), JSON.stringify(steps));
    check("celular e tablet (ficha): sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    // Pendências: o filtro só com o que há para separar, e sem sobrar um item sozinho numa linha.
    for (const role of ["coordenacao", "professor_aee"]) {
      const who = await newSession();
      for (const width of [390, 320]) {
        await who.page.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
        if (width === 390) await login(who.page, role);
        await who.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
        const filter = await who.page.evaluate(() => {
          const nav = document.querySelector('nav[aria-label="Filtrar pendências"]');
          if (!nav) return null;
          const items = [...nav.querySelectorAll("a")].map((link) => ({ text: link.textContent.trim(), top: Math.round(link.getBoundingClientRect().top) }));
          const rows = [...new Set(items.map((item) => item.top))].map((top) => items.filter((item) => item.top === top).length);
          const kinds = [...document.querySelectorAll('[data-queue="pendencias"] li')].length;
          return { items: items.map((item) => item.text), rows, kinds };
        });
        check(`pendências (${role}, ${width} px): filtro só com mais de um tipo e sem item sozinho na linha`,
          filter === null || (filter.items.length >= 3 && filter.rows.every((count) => count === filter.rows[0])), JSON.stringify(filter));
      }
      await who.ctx.close();
    }
  });
  await section("foco do teclado: a barra de salvar presa não cobre o campo em foco", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    // Formulários longos com a barra de salvar presa no rodapé: no computador, no tablet e no celular.
    const forms = [`${danteHref}/estudo-de-caso?editar=1`, `${danteHref}/perfil?modo=formulario`, `${danteHref}/diario`];
    for (const [width, height] of [[1280, 720], [820, 1000], [390, 844]]) {
      await page.setViewport({ width, height, isMobile: width < 1024, hasTouch: width < 1024 });
      for (const path of forms) {
        await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
        const started = await page.evaluate(() => {
          const bar = [...document.querySelectorAll("main .save-bar")].find((item) => item.checkVisibility());
          const first = bar?.closest("form")?.querySelector("input:not([type=hidden]):not([disabled]), textarea, select");
          first?.focus();
          return Boolean(first);
        });
        const where = path.split("/").pop().split("?")[0];
        if (!started) {
          check(`foco (${width} px, ${where}): o formulário tem a barra de salvar`, false, path);
          continue;
        }
        const covered = [];
        for (let step = 0; step < 45; step += 1) {
          await page.keyboard.press("Tab");
          await new Promise((resolve) => setTimeout(resolve, 60));
          const hit = await page.evaluate(() => {
            const active = document.activeElement;
            if (!active || active === document.body || active.closest(".save-bar")) return null;
            const form = active.closest("main form");
            const bar = form && [...form.querySelectorAll(".save-bar")].find((item) => item.checkVisibility());
            if (!bar) return null;
            const own = active.getBoundingClientRect();
            const cover = bar.getBoundingClientRect();
            // A barra só cobre quando está presa (acima do lugar dela no fim do formulário).
            const stuck = cover.bottom <= window.innerHeight && cover.bottom > window.innerHeight - 40;
            const label = (active.closest("label")?.textContent || active.getAttribute("aria-label") || active.getAttribute("name") || active.textContent).replace(/\s+/g, " ").trim().slice(0, 30);
            return stuck && own.bottom > cover.top + 1 && own.top < cover.bottom ? `${label} (${Math.round(own.bottom - cover.top)} px)` : null;
          });
          if (hit) covered.push(hit);
        }
        check(`foco (${width} px, ${where}): o campo em foco fica acima da barra de salvar`, covered.length === 0, covered.join(", "));
      }
    }
    check("foco: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  await section("rascunho automático: estudo de caso e sondagem em andamento", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const raviHref = await studentHref(page, DEMO_STUDENTS.ravi.name);
    const casePath = `${raviHref}/estudo-de-caso`;
    const draftState = () => page.evaluate(() => document.querySelector("[data-rascunho]")?.dataset.rascunho ?? "");
    // Digita no fim do texto que já estiver salvo (o foco num textarea põe o cursor no começo).
    const toEnd = (box) => { box.scrollIntoView({ block: "center" }); box.focus(); box.setSelectionRange(box.value.length, box.value.length); };
    const kept = () => until(page, () => document.querySelector("[data-rascunho]")?.dataset.rascunho === "guardado", { timeout: 15000 });
    await page.goto(`${BASE}${casePath}`, { waitUntil: "networkidle2" });
    const name = await page.$eval(`#${CONTENT_ID} form textarea`, (field) => field.name);
    const field = `#${CONTENT_ID} form textarea[name="${name}"]`;
    const typed = `Rascunho ${Date.now().toString(36)}`;
    await page.$eval(field, toEnd);
    await page.type(field, ` ${typed}`);
    check("rascunho: o que se digita é guardado sozinho, sem apertar Salvar", Boolean(await kept()), await draftState());

    await page.goto(`${BASE}${casePath}`, { waitUntil: "networkidle2" });
    const back = await page.evaluate((selector) => ({ value: document.querySelector(selector)?.value ?? "", notice: document.querySelector("[data-rascunho-restaurado]")?.textContent ?? "" }), field);
    check("rascunho: ao voltar, o texto está lá, com o aviso de que ainda não foi salvo",
      back.value.endsWith(typed) && back.notice.includes("Você continua de onde parou") && back.notice.includes("ainda não foi salvo"), JSON.stringify(back));

    const other = await newSession();
    await login(other.page, "coordenacao");
    await other.page.goto(`${BASE}${casePath}`, { waitUntil: "networkidle2" });
    const seen = await other.page.evaluate((text) => document.body.innerText.includes(text) || [...document.querySelectorAll("textarea")].some((box) => box.value.includes(text)), typed);
    check("rascunho: é só de quem escreveu (a coordenação não vê)", !seen);
    await other.ctx.close();

    await clickByText(page, "Descartar o rascunho");
    await until(page, () => !document.querySelector("[data-rascunho-restaurado]"), { timeout: 15000 });
    await settle(page);
    const discarded = await page.$eval(field, (box) => box.value);
    check("rascunho: descartar volta ao que estava salvo", !discarded.includes(typed), discarded.slice(-80));

    await page.$eval(field, toEnd);
    await page.type(field, ` ${typed}`);
    await kept();
    await clickByText(page, "Salvar rascunho");
    await until(page, () => new URLSearchParams(location.search).has("salvo"), { timeout: 20000 });
    // Ao salvar, o foco sai do campo (o navegador avisa "change"): isso não pode recriar o rascunho que o salvamento apagou.
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await page.goto(`${BASE}${casePath}`, { waitUntil: "networkidle2" });
    const saved = await page.evaluate((selector) => ({ value: document.querySelector(selector)?.value ?? "", notice: Boolean(document.querySelector("[data-rascunho-restaurado]")) }), field);
    check("rascunho: salvar de verdade grava o texto e apaga o rascunho", saved.value.endsWith(typed) && !saved.notice, JSON.stringify(saved));

    // Sondagem: o rascunho é a sondagem "em andamento", com o link para continuar.
    await page.goto(`${BASE}${raviHref}/sondagem/aplicar`, { waitUntil: "networkidle2" });
    const item = await page.$eval('select[name^="item-"]', (select) => select.name);
    await page.select(`select[name="${item}"]`, "2");
    check("sondagem: marcar um item já guarda o rascunho", Boolean(await kept()), await draftState());
    await page.goto(`${BASE}${raviHref}/sondagem`, { waitUntil: "networkidle2" });
    const going = await page.evaluate(() => ({ text: document.querySelector("[data-sondagem-andamento]")?.textContent ?? "", href: document.querySelector("[data-sondagem-andamento] a")?.getAttribute("href") ?? "" }));
    check("sondagem em andamento: aparece na sondagem, com o link para continuar", going.text.includes("Sondagem em andamento") && going.href === `${raviHref}/sondagem/aplicar`, JSON.stringify(going));
    await page.goto(`${BASE}${raviHref}/sondagem/aplicar`, { waitUntil: "networkidle2" });
    const resumed = await page.$eval(`select[name="${item}"]`, (select) => select.value);
    check("sondagem em andamento: continua com o que já foi marcado", resumed === "2", resumed);
    await clickByText(page, "Descartar o rascunho");
    await until(page, () => !document.querySelector("[data-rascunho-restaurado]"), { timeout: 15000 });
    check("rascunho: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("rascunho automático: PAEE e PEI em passos", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const planPath = `${await studentHref(page, DEMO_STUDENTS.dante.name)}/ppi`;
    const BOX = "#completar-paee-pei";
    const draftState = () => page.evaluate((box) => document.querySelector(`${box} [data-rascunho]`)?.dataset.rascunho ?? "", BOX);
    const kept = () => until(page, (box) => document.querySelector(`${box} [data-rascunho]`)?.dataset.rascunho === "guardado", { timeout: 15000 }, BOX);
    const openBox = () => page.evaluate((box) => { document.querySelector(box).open = true; }, BOX);
    const teacher = "#editar-aee-teacher";
    const toEnd = (input) => { input.scrollIntoView({ block: "center" }); input.focus(); input.setSelectionRange(input.value.length, input.value.length); };
    await page.goto(`${BASE}${planPath}`, { waitUntil: "networkidle2" });
    const steps = await page.evaluate((box) => ({
      // Os passos ao lado do formulário (no computador largo); abaixo de 1280 px, os mesmos ficam no [data-passos].
      links: [...document.querySelectorAll(`${box} nav[aria-label="Partes do PAEE e do PEI"] a`)].filter((link) => !link.closest("[data-passos]")).map((link) => link.getAttribute("href")),
      targets: ["editar-censo", "editar-paee", "editar-pei", "editar-equipe"].every((id) => document.querySelector(`${box} #${id}`)),
    }), BOX);
    check("PAEE e PEI: em passos, como o estudo de caso (Censo, PAEE, PEI e equipe)",
      steps.links.join(" ") === "#editar-censo #editar-paee #editar-pei #editar-equipe" && steps.targets, JSON.stringify(steps));

    await openBox();
    const original = await page.$eval(teacher, (input) => input.value);
    const typed = ` rascunho ${Date.now().toString(36)}`;
    await page.$eval(teacher, toEnd);
    await page.type(teacher, typed);
    check("PAEE e PEI: o que se escreve é guardado sozinho, sem apertar Salvar", Boolean(await kept()), await draftState());

    await page.goto(`${BASE}${planPath}`, { waitUntil: "networkidle2" });
    const back = await page.evaluate((box, field) => ({
      open: document.querySelector(box)?.open ?? false,
      value: document.querySelector(field)?.value ?? "",
      notice: document.querySelector(`${box} [data-rascunho-restaurado]`)?.textContent ?? "",
    }), BOX, teacher);
    check("PAEE e PEI: ao voltar, o formulário já vem aberto, com o texto e o aviso de que não foi salvo",
      back.open && back.value === `${original}${typed}`.trim() && back.notice.includes("Você continua de onde parou"), JSON.stringify(back));

    await clickByText(page, "Descartar o rascunho");
    await until(page, () => !document.querySelector("[data-rascunho-restaurado]"), { timeout: 15000 });
    await settle(page);
    check("PAEE e PEI: descartar volta ao que estava salvo", (await page.$eval(teacher, (input) => input.value)) === original);

    // Digitar e apagar deixa tudo como estava: não há o que guardar.
    await openBox();
    await page.$eval(teacher, toEnd);
    await page.type(teacher, "x");
    await page.keyboard.press("Backspace");
    await new Promise((resolve) => setTimeout(resolve, 2500));
    check("PAEE e PEI: digitar e apagar não cria rascunho", (await draftState()) === "quieto", await draftState());

    // Salvar de verdade apaga o rascunho, e a linha de "guardado" some.
    const revised = " (revisado)";
    await page.type(teacher, revised);
    await kept();
    await clickByText(page, "Salvar o PAEE e o PEI");
    const quiet = await until(page, (box) => document.querySelector(`${box} [data-rascunho]`)?.dataset.rascunho === "quieto", { timeout: 20000 }, BOX);
    check("PAEE e PEI: depois de salvar, não diz mais que há rascunho guardado", Boolean(quiet), await draftState());
    await page.goto(`${BASE}${planPath}`, { waitUntil: "networkidle2" });
    const saved = await page.evaluate((box, field) => ({ notice: Boolean(document.querySelector(`${box} [data-rascunho-restaurado]`)), value: document.querySelector(field)?.value ?? "" }), BOX, teacher);
    check("PAEE e PEI: salvar de verdade grava e apaga o rascunho", !saved.notice && saved.value === `${original}${revised}`.trim(), JSON.stringify(saved));
    check("PAEE e PEI: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("alertas: três faltas seguidas no AEE viram pendência e aviso", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    const raviHref = await studentHref(page, DEMO_STUDENTS.ravi.name);
    const attendanceHref = `${raviHref}/atendimentos-aee`;
    // Hoje, ontem e anteontem: os três dias mais recentes, um atendimento por dia.
    for (const back of [2, 1, 0]) {
      await page.goto(`${BASE}${raviHref}/diario`, { waitUntil: "networkidle2" });
      if (back === 1) await page.click("label:has(#dia-ontem)");
      if (back === 2) {
        await page.click("label:has(#dia-outro)");
        await appears(page, "#lessonDay", 5000);
        await page.$eval("#lessonDay", (input, value) => { input.value = value; input.dispatchEvent(new Event("change", { bubbles: true })); }, addDays(brDay(), -2));
      }
      await page.click("label:has(#atendimento-falta)");
      await appears(page, "#attendanceReason", 5000);
      await page.type("#attendanceReason", "A família avisou que o estudante não viria.");
      await clickByText(page, "Registrar a falta");
      if (!(await until(page, () => document.querySelector("#registro-salvo")?.textContent === "Falta registrada", { timeout: 20000 }))) check(`alertas: falta de ${back} dia(s) atrás registrada`, false);
    }

    await page.goto(`${BASE}/?pendencias=registro`, { waitUntil: "networkidle2" });
    const row = await page.evaluate((href) => [...document.querySelectorAll('a[data-queue-kind="aee"]')].find((link) => link.getAttribute("href") === href)?.textContent ?? "", attendanceHref);
    check("início: três faltas seguidas no AEE viram pendência no filtro Registro, com a frase do aviso",
      row.includes("Frequência no AEE pede atenção") && /Faltou às \d+ últimas aulas do AEE\./.test(row), row.slice(0, 200));

    await page.goto(`${BASE}${raviHref}`, { waitUntil: "networkidle2" });
    const summary = await page.evaluate((href) => ({ text: document.querySelector("main")?.innerText ?? "", link: Boolean(document.querySelector(`main a[href="${href}"]`)) }), attendanceHref);
    check("resumo: o aviso das faltas leva à frequência do AEE", /Faltou às \d+ últimas aulas do AEE\./.test(summary.text) && summary.link, summary.text.slice(0, 200));

    await page.goto(`${BASE}/painel`, { waitUntil: "networkidle2" });
    const flagged = await page.evaluate(() => [...document.querySelectorAll("#atencao li")].map((item) => item.textContent));
    check("painel: as faltas seguidas no AEE põem o estudante entre os que precisam de ajuda",
      flagged.some((text) => text.includes(RAVI_FIRST) && text.includes("3 faltas seguidas")), JSON.stringify(flagged).slice(0, 300));
    check("alertas: sem erros de cliente", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("lembretes: a terceira falta seguida chega ao sino da equipe", async () => {
    // Depois de "alertas": o AEE registrou as três faltas seguidas do Ravi.
    const REMINDER = `${RAVI_FIRST} faltou às 3 últimas aulas do AEE.`;
    const noticeLink = (page) => page.evaluate((title) => {
      const link = [...document.querySelectorAll("main li a")].find((item) => item.textContent.includes(title));
      return link ? { href: link.getAttribute("href"), text: link.textContent } : null;
    }, REMINDER);
    const team = await newSession();
    await login(team.page, "coordenacao");
    const bell = await team.page.evaluate(() => document.querySelector('header a[href="/avisos"]')?.getAttribute("aria-label") ?? "");
    check("lembretes: o sino da coordenação acende", /^Avisos: \d+ novos?$/.test(bell), bell);
    await team.page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const item = await noticeLink(team.page);
    check("lembretes: a coordenação recebe as faltas seguidas, novo, com o link da frequência", Boolean(item?.href?.endsWith("/atendimentos-aee") && item.text.includes("Novo")), JSON.stringify(item));
    const prefs = await team.page.evaluate(() => {
      const box = document.querySelector('input[type="checkbox"][name="weeklySummary"]');
      return box ? { disabled: box.disabled, label: box.closest("label")?.textContent ?? "" } : null;
    });
    check("resumo semanal: a equipe pode pedir o resumo por e-mail", Boolean(prefs?.label.includes("Resumo semanal por e-mail")), JSON.stringify(prefs));
    if (prefs?.disabled) check("resumo semanal: sem e-mail ligado, a preferência explica", prefs.label.includes("ainda não foi ligado pela Secretaria"), prefs.label);
    check("lembretes: a página diz que os lembretes ficam no sino, um por estudante a cada semana", (await textOf(team.page)).includes("no máximo um por estudante a cada semana"));
    check("lembretes: sem erros de cliente (coordenação)", team.errors.length === 0, team.errors.join(" | "));
    await team.ctx.close();

    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const own = await noticeLink(page);
    check("lembretes: quem registrou a falta fica com o lembrete, já lido", Boolean(own) && !own.text.includes("Novo"), JSON.stringify(own));
    check("lembretes: sem erros de cliente (AEE)", errors.length === 0, errors.join(" | "));
    await ctx.close();
  });

  await section("avisos", async () => {
    const NOTE = `Foi ao parque com o avô (${Date.now()}).`;
    const family = await newSession();
    await login(family.page, "familia");
    const portal = new URL(family.page.url()).pathname;
    const bell = () => family.page.evaluate(() => document.querySelector('header a[href="/avisos"]')?.getAttribute("aria-label") ?? "");
    const before = await bell();
    check("avisos: o sino mostra os avisos novos da família", /^Avisos: \d+ novos?$/.test(before), before);
    await family.page.click('header a[href="/avisos"]');
    await until(family.page, () => location.pathname === "/avisos", { timeout: 15000 });
    await settle(family.page);
    let body = await textOf(family.page);
    check("avisos: a família vê o relatório validado", body.includes(`O relatório do período de ${DANTE_FIRST} está disponível`));
    check("avisos: abrir a página zera o sino", (await bell()) === "Avisos", await bell());
    check("avisos: a família não vê o resumo semanal da equipe", !(await family.page.$('input[type="checkbox"][name="weeklySummary"]')));
    const emailOn = await family.page.$eval('input[name="notifyByEmail"]', (box) => !box.disabled).catch(() => false);
    if (emailOn) warn("avisos: sem e-mail configurado, a preferência explica", false, "este servidor tem e-mail (SMTP_URL e EMAIL_FROM); a explicação não se aplica");
    else check("avisos: sem e-mail ligado, a preferência explica sem jargão técnico", body.includes("o envio por e-mail ainda não foi ligado pela Secretaria"));

    await family.page.$eval('input[name="weeklyCheckIn"]', (box) => { box.checked = false; });
    await clickByText(family.page, "Salvar as preferências");
    await until(family.page, () => document.body.innerText.includes("Preferências salvas"), { timeout: 15000 });
    await family.page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    check("pergunta da semana: some quando a família desliga", !(await family.page.$("#pergunta-da-semana")));
    await family.page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    await family.page.$eval('input[name="weeklyCheckIn"]', (box) => { box.checked = true; });
    await clickByText(family.page, "Salvar as preferências");
    await until(family.page, () => document.body.innerText.includes("Preferências salvas"), { timeout: 15000 });

    await family.page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    const answered = (await textOf(family.page)).includes("Você já contou como foi esta semana");
    if (answered) await family.page.$eval("#pergunta-da-semana summary", (summary) => summary.click());
    // As opções são botões de escolha (caixas escondidas dentro do rótulo): toca em cada uma que precisa mudar.
    await family.page.evaluate(() => [...document.querySelectorAll("#pergunta-da-semana fieldset label")].forEach((label) => {
      const box = label.querySelector('input[type="checkbox"]');
      if (box && box.checked !== ["Dormiu bem", "Teve uma conquista"].includes(label.textContent.trim())) label.click();
    }));
    await family.page.$eval("#checkin-nota", (area, value) => { area.value = value; }, NOTE);
    await clickByText(family.page, "Enviar para a escola");
    await until(family.page, () => document.body.innerText.includes("Obrigado! A escola vai ver"), { timeout: 15000 });
    check(`pergunta da semana: a família ${answered ? "muda a resposta" : "responde"}`, (await textOf(family.page)).includes("Obrigado! A escola vai ver"));
    await family.page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    body = await textOf(family.page);
    check("pergunta da semana: o portal resume a resposta e deixa mudar", body.includes("Você já contou como foi esta semana") && body.includes(NOTE) && body.includes("Mudar a resposta"));
    check("avisos: sem erros de cliente (família)", family.errors.length === 0, family.errors.join("; "));
    await family.ctx.close();

    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/diario`, { waitUntil: "networkidle2" });
    body = await textOf(page);
    check("pergunta da semana: o AEE vê a resposta no diário", body.includes("Da família, nesta semana") && body.includes("Dormiu bem, Teve uma conquista") && body.includes(NOTE));
    await page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    check("avisos: a equipe é avisada da resposta da família", (await textOf(page)).includes(`A família de ${DANTE_FIRST} respondeu a pergunta da semana`));
    check("avisos: a equipe é avisada da conquista que a família contou", (await textOf(page)).includes(`A família de ${DANTE_FIRST} contou uma conquista de casa`));
    check("avisos: sem erros de cliente (equipe)", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
  if (danteHref) await section("ciclo escola e família: recado, reunião, visto e resposta curta", async () => {
    const STAMP = Date.now().toString(36).slice(-5);
    const MESSAGE = `Amanhã tem passeio no parque ${STAMP}`;
    const PLACE = `Sala do AEE ${STAMP}`;
    const REPLY = `Que bom! Vamos usar isso na aula ${STAMP}`;
    const day = addDays(brDay(), 3);
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/familia`, { waitUntil: "networkidle2" });
    const rowOf = (where, text) => where.evaluate((wanted) => [...document.querySelectorAll("#recados li, #contou li, #contar li")].find((item) => item.textContent.includes(wanted))?.innerText ?? "", text);

    // O dia da reunião só aparece no convite; um dia que já passou não vai, e o que foi escrito fica.
    const dateShown = () => page.$eval("#recado-dia", (input) => input.checkVisibility());
    const asMessage = await dateShown();
    await page.$eval('input[name="kind"][value="reuniao"]', (radio) => radio.click());
    const asMeeting = await dateShown();
    const setValue = (selector, value) => page.$eval(selector, (input, text) => { input.value = text; }, value);
    await setValue("#recado-dia", addDays(brDay(), -1));
    await setValue("#recado-hora", "14:00");
    await fill(page, "#recado-lugar", PLACE);
    await clickByText(page, "Enviar à família");
    const refused = await until(page, () => document.querySelector("#recados [role=alert]")?.textContent.includes("já passaram"));
    check("recado: o convite pede dia e hora, e não aceita dia que passou", !asMessage && asMeeting && refused && (await page.$eval("#recado-lugar", (input) => input.value)) === PLACE, JSON.stringify({ asMessage, asMeeting, refused }));
    await setValue("#recado-dia", day);
    await clickByText(page, "Enviar à família");
    await until(page, (place) => [...document.querySelectorAll("#recados li")].some((item) => item.textContent.includes(place)), {}, PLACE);
    await until(page, () => document.querySelector("#recado-lugar")?.value === "");
    await page.$eval('input[name="kind"][value="recado"]', (radio) => radio.click());
    await fill(page, "#recado-texto", MESSAGE);
    await clickByText(page, "Enviar à família");
    await until(page, (text) => [...document.querySelectorAll("#recados li")].some((item) => item.textContent.includes(text)), {}, MESSAGE);
    const sent = [await rowOf(page, MESSAGE), await rowOf(page, PLACE)];
    check("recado: a escola manda o recado e o convite, e vê que ainda não há resposta", sent.every((text) => text.includes("Sem resposta")) && sent[1].includes("às 14:00"), JSON.stringify(sent));
    // O que a família contou: visto com um toque, ou uma resposta curta.
    const told = await page.evaluate(() => [...document.querySelectorAll("#contou li")].slice(0, 2).map((item) => item.querySelector("p")?.textContent.replace(/[“”]/g, "") ?? ""));
    if (told.length === 2) {
      await page.evaluate(() => [...document.querySelectorAll("#contou li")][0].querySelector("details").setAttribute("open", ""));
      const area = await page.$("#contou li:first-child textarea");
      await area.type(REPLY);
      await page.evaluate(() => document.querySelector("#contou li:first-child details form button[type=submit]").click());
      await until(page, (reply) => [...document.querySelectorAll("#contou li p")].some((item) => item.textContent.includes(reply) && item.textContent.includes("Resposta da escola")), {}, REPLY);
      await page.evaluate(() => [...document.querySelectorAll("#contou li")][1].querySelector("form button[type=submit]").click());
      await until(page, () => [...document.querySelectorAll("#contou li")][1]?.textContent.includes("visto por"));
      const rows = [await rowOf(page, told[0]), await rowOf(page, told[1])];
      check("visto: a escola responde ou marca como visto", rows[0].includes(REPLY) && rows.every((text) => text.includes("visto por")), JSON.stringify(rows));
    } else check("visto: a família contou algo para a escola ver", false, `${told.length} registros`);

    const family = await newSession();
    const portal = new URL(await login(family.page, "familia")).pathname;
    const shown = [await rowOf(family.page, MESSAGE), await rowOf(family.page, PLACE)];
    check("recado: a família vê o recado e a reunião, com as respostas de um toque", shown[0].includes("Ciente") && shown[1].includes("Vou") && shown[1].includes("Não posso ir"), JSON.stringify(shown));
    const answerRow = (text, button) => family.page.evaluate((wanted, label) => [...[...document.querySelectorAll("#recados li")].find((item) => item.textContent.includes(wanted)).querySelectorAll("button")].find((item) => item.textContent.includes(label)).click(), text, button);
    await answerRow(MESSAGE, "Ciente");
    await until(family.page, () => document.querySelector("#recados").textContent.includes("Vocês marcaram que leram"));
    await answerRow(PLACE, "Vou");
    await until(family.page, () => document.querySelector("#recados").textContent.includes("Vocês avisaram que vão"));
    const told2 = (await textOf(family.page));
    check("visto: a família vê a resposta e o visto da escola", told2.includes(REPLY) && told2.includes("visto pela escola em"));
    await family.page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const notices = await textOf(family.page);
    check("recado: a família é avisada no sino", [`A escola deixou um recado sobre ${DANTE_FIRST}`, `A escola marcou uma reunião sobre ${DANTE_FIRST}`, `A escola respondeu o que vocês contaram sobre ${DANTE_FIRST}`].every((text) => notices.includes(text)));
    // Abrir um material conta para a escola.
    await family.page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    const material = await family.page.$eval('#materiais a[href*="/materiais/"]', (link) => link.getAttribute("href")).catch(() => null);
    if (material) {
      await family.page.goto(`${BASE}${material}`, { waitUntil: "networkidle2" });
      await page.goto(`${BASE}${danteHref}/materiais`, { waitUntil: "networkidle2" });
      const card = await page.$eval(`#material-${material.split("/").pop()}`, (item) => item.innerText).catch(() => "");
      check("materiais: a escola vê quando a família abriu", card.includes("Aberto pela família em"), card);
    }

    await page.goto(`${BASE}${danteHref}/familia`, { waitUntil: "networkidle2" });
    const answered = [await rowOf(page, MESSAGE), await rowOf(page, PLACE)];
    check("recado: a escola vê a resposta", answered[0].includes("Ciente") && answered[0].includes("Resposta de") && answered[1].includes("Vai à reunião"), JSON.stringify(answered));
    await page.evaluate((place) => {
      const row = [...document.querySelectorAll("#recados li")].find((item) => item.textContent.includes(place));
      row.querySelector("details").open = true;
      row.querySelector("details button").click();
    }, PLACE);
    await until(page, (place) => [...document.querySelectorAll("#recados li")].find((item) => item.textContent.includes(place))?.textContent.includes("Cancelada"), {}, PLACE);
    await family.page.goto(`${BASE}${portal}`, { waitUntil: "networkidle2" });
    const gone = await family.page.evaluate(() => document.querySelector("#recados")?.innerText ?? "");
    check("recado: a reunião cancelada aparece assim para a família", gone.includes("A escola cancelou a reunião"), gone);
    await page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    check("recado: a equipe é avisada da resposta da reunião", (await textOf(page)).includes(`A família de ${DANTE_FIRST} respondeu ao recado da escola`));
    check("ciclo escola e família: sem erros de cliente", [...errors, ...family.errors].length === 0, [...errors, ...family.errors].join("; "));
    await family.ctx.close();
    await ctx.close();
  });

  await section("códigos só para a equipe", async () => {
    // Escala de apoio (IND, SUP, VERB, MOD, FIS-P, FIS-T) e BNCC: só nas telas da equipe.
    // Depois de "avisos": abrir /avisos zera o sino que aquela seção confere.
    const CODES = /(?<![\p{L}\d-])(?:IND|SUP|VERB|MOD|FIS-[PT])(?![\p{L}\d-])|\bE[IFM]\d{2}[A-Z]{2}\d{2,3}\b|\bBNCC\b/u;
    const family = await newSession();
    const portal = new URL(await login(family.page, "familia")).pathname;
    const links = await family.page.evaluate(() => [...document.querySelectorAll('#relatorios a, #materiais a[href*="/materiais/"]')].map((link) => link.getAttribute("href")));
    const familyPages = [portal, `${portal}/privacidade`, "/jornada", "/avisos", ...links.slice(0, 2)];
    for (const path of familyPages) {
      await family.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      const text = await contentText(family.page);
      const found = text.match(CODES);
      check(`códigos: a família não vê códigos internos em ${path.replace(portal, "/familia/:id")}`, !found, found?.[0]);
      if (path.includes("/relatorios/")) {
        check("códigos: o relatório da família diz a habilidade da BNCC em palavras", text.includes("Ligado ao que a turma aprende em"), text.slice(0, 300));
        // Só a área; o texto literal da habilidade fica para a equipe.
        const link = text.match(/Ligado ao que a turma aprende em ([^.:]{1,60})([.:])/);
        check("códigos: o relatório da família diz a área, sem o texto literal da BNCC", link?.[2] === ".", link?.[0] ?? text.slice(0, 300));
      }
    }
    check("códigos: o relatório da família foi conferido", links.some((href) => href.includes("/relatorios/")), JSON.stringify(links));
    check("códigos: sem erros de cliente (família)", family.errors.length === 0, family.errors.join("; "));
    await family.ctx.close();

    const therapist = await newSession();
    await login(therapist.page, "terapeuta");
    for (const path of ["/terapeuta", "/jornada", "/avisos"]) {
      await therapist.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
      const found = (await contentText(therapist.page)).match(CODES);
      check(`códigos: o terapeuta não vê códigos internos em ${path}`, !found, found?.[0]);
    }
    await therapist.ctx.close();

    // A equipe lê o apoio em palavras (o código da escala saiu das telas, V2) e continua com o código da BNCC.
    const SUPPORT_CODE = /(?<![\p{L}\d-])(?:IND|SUP|VERB|MOD|FIS-[PT])(?![\p{L}\d-])/u;
    const team = await newSession();
    await login(team.page, "professor_aee");
    for (const tab of ["", "/ppi", "/perfil", "/atividades", "/diario"]) {
      await team.page.goto(`${BASE}${danteHref}${tab}`, { waitUntil: "networkidle2" });
      const text = await contentText(team.page);
      const found = text.match(SUPPORT_CODE);
      check(`códigos: a equipe lê o apoio em palavras em ${tab || "/resumo"}`, !found, found ? text.slice(Math.max(0, found.index - 80), found.index + 20) : "");
      if (tab === "/ppi") check("códigos: a equipe continua vendo a habilidade da BNCC no plano", /BNCC EF\d{2}[A-Z]{2}\d{2}/.test(text), text.slice(0, 300));
    }
    await team.ctx.close();
  });
  await section("dossiê", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/dossie`, { waitUntil: "networkidle2" });
    let body = await textOf(page);
    check("dossiê: aba com o checklist das normas", body.includes("Dossiê de evidências") && body.includes("Estudo de caso concluído") && body.includes("Decreto, art. 11, § 3º") && body.includes("PEI: devolutivas à família"));
    check("dossiê: a devolutiva validada conta como evidência", /Último relatório do período validado em \d{2}\/\d{2}\/\d{4}/.test(body));
    check("dossiê: sem exigência de laudo", body.includes("Sem exigência de laudo"));
    check("dossiê: registro de referência do Censo, pela orientação do INEP", body.includes("Orientação do Governo Federal") && body.includes("Registro de referência para declarar no Censo Escolar") && body.includes("Respaldo da declaração"));
    // O nome da exigência é o link (a linha inteira responde ao toque); "Ver o registro" fica só para o leitor de tela.
    check("dossiê: cada item leva ao registro", await page.evaluate(() => [...document.querySelectorAll("[data-evidencia] a")].some((link) => {
      const hidden = link.querySelector(".sr-only")?.textContent ?? "";
      return hidden.includes("Ver o registro") && link.textContent.replace(hidden, "").trim().length > 0 && link.getAttribute("href").endsWith("/estudo-de-caso");
    })));
    await page.goto(`${BASE}${danteHref}/dossie/imprimir`, { waitUntil: "networkidle2" });
    body = await textOf(page);
    check("dossiê: versão para imprimir, sem links", body.includes(`Dossiê de evidências: ${DANTE_FIRST}`) && body.includes("Gerado em") && !body.includes("Ver o registro"));
    check("dossiê: sem erros de cliente (AEE)", errors.length === 0, errors.join("; "));
    await ctx.close();

    const family = await newSession();
    await login(family.page, "familia");
    await openPrivacy(family.page);
    check("dossiê: a impressão fica no histórico que a família vê", (await contentText(family.page)).includes("Impressão do dossiê de evidências"));
    await family.ctx.close();

    const coord = await newSession();
    await login(coord.page, "coordenacao");
    await coord.page.goto(`${BASE}/dossie?filtro=pendentes`, { waitUntil: "networkidle2" });
    body = await textOf(coord.page);
    check("dossiê da escola: a coordenação vê os estudantes e o que falta", body.includes("O que mais falta") && body.includes("Só com pendências") && await coord.page.evaluate(() => document.querySelectorAll('main a[href$="/dossie"]').length > 0));
    check("dossiê da escola: sem erros de cliente", coord.errors.length === 0, coord.errors.join("; "));
    await coord.ctx.close();

    const network = await newSession();
    await login(network.page, "secretaria");
    await network.page.goto(`${BASE}/dossie`, { waitUntil: "networkidle2" });
    body = await textOf(network.page);
    check("dossiê da rede: a Secretaria vê números por escola, sem nomes", body.includes("Por escola") && !body.includes(DANTE_FIRST) && await network.page.evaluate(() => !document.querySelector('main a[href^="/estudantes/"]')));
    await network.ctx.close();

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/dossie`, { waitUntil: "networkidle2" });
    check("dossiê da escola: o professor da sala comum não abre", new URL(teacher.page.url()).pathname === "/");
    await teacher.ctx.close();
  });
  await section("pílulas", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/ajuda`, { waitUntil: "networkidle2" });
    check("pílulas: todas na Ajuda", (await textOf(page)).includes("Formação em pílulas") && await page.evaluate((count) => document.querySelectorAll('#pilulas a[href^="/ajuda/pilulas/"]').length === count, PILLS.length));
    await page.goto(`${BASE}${danteHref}/sondagem`, { waitUntil: "networkidle2" });
    const more = await page.evaluate(() => [...document.querySelectorAll("main a")].find((link) => link.textContent.trim().startsWith("Saiba mais"))?.getAttribute("href"));
    check("pílulas: Saiba mais ao lado da sondagem", more === "/ajuda/pilulas/sondagem", String(more));
    await page.goto(`${BASE}/ajuda/pilulas/sondagem`, { waitUntil: "networkidle2" });
    const body = await textOf(page);
    check("pílulas: por que, como fazer, exemplo e onde fazer", ["Sondagem: linha de base e reavaliação", "Por que importa", "Como fazer", "Um exemplo", "Cuidado com", "Na plataforma"].every((part) => body.includes(part)) && /Leitura de \d min/.test(body));
    check("pílulas: dá para ouvir a pílula", await page.evaluate(() => [...document.querySelectorAll("button")].some((button) => button.textContent.includes("Ouvir esta pílula"))));
    check("pílulas: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const family = await newSession();
    await login(family.page, "familia");
    await family.page.goto(`${BASE}/ajuda`, { waitUntil: "networkidle2" });
    const familyHelp = await textOf(family.page);
    await family.page.goto(`${BASE}/ajuda/pilulas/dua`, { waitUntil: "networkidle2" });
    check("pílulas: são da equipe (a família não vê)", !familyHelp.includes("Formação em pílulas") && new URL(family.page.url()).pathname === "/ajuda");
    await family.ctx.close();
  });
  await section("censo", async () => {
    const SCHOOL_IN_FILE = normalizeName(DEMO_SCHOOL);
    const inFile = (student) => ({ name: normalizeName(student.name), birth: isoToBr(student.birthDate) });
    const CAA = 9;
    const file = censusFile({
      school: { code: "21000001", name: SCHOOL_IN_FILE },
      classes: [
        { code: "T2B", name: "TURMA GIRASSOL", kind: "curricular", stage: "302", days: Object.fromEntries([1, 2, 3, 4, 5].map((day) => [day, "07:00-11:00"])) },
        { code: "SRM", name: "SALA DE RECURSOS MULTIFUNCIONAIS", kind: "aee", days: { 1: "13:00-15:00" } },
        { code: "SRM2", name: "AEE MANHA", kind: "aee", days: { 2: "08:00-09:00" } },
      ],
      people: [
        { code: "P1", inepId: "210000000001", ...inFile(DEMO_STUDENTS.dante), types: [9] },
        { code: "P2", inepId: "210000000002", ...inFile(DEMO_STUDENTS.ravi), types: [9] },
        { code: "P3", inepId: "210000000003", name: "ALUNA NOVA DO CENSO", birth: "15/08/2018", types: [9] },
        { code: "P4", ...inFile(DEMO_STUDENTS.livia), types: [9] },
      ],
      enrollments: [
        { person: "P1", klass: "T2B" }, { person: "P1", klass: "SRM", services: [CAA, 1] }, { person: "P2", klass: "SRM" },
        { person: "P3", klass: "T2B" }, { person: "P3", klass: "SRM2", services: [CAA] }, { person: "P4", klass: "T2B" },
      ],
    }).join("\r\n");
    const filePath = join(mkdtempSync(join(tmpdir(), "censo-")), "migracao.txt");
    writeFileSync(filePath, file, "latin1");

    const stepsInOneLine = (target) => target.evaluate(() => [...document.querySelectorAll("main ol[data-passos-em-linha]")].map((list) => new Set([...list.children].map((item) => Math.round(item.getBoundingClientRect().top))).size).join() === "1");
    const { ctx, page, errors } = await newSession();
    await login(page, "coordenacao");
    await page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    check("censo: os passos ficam numa linha", await stepsInOneLine(page));
    const schoolHref = await page.evaluate(() => document.querySelector('main a[href^="/censo/escolas/"]')?.getAttribute("href"));
    check("censo: a coordenação abre a própria escola", Boolean(schoolHref));
    await page.goto(`${BASE}${schoolHref}`, { waitUntil: "networkidle2" });
    check("censo: na escola também, e no celular", await stepsInOneLine(page) && await (async () => {
      const phone = await openSession(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
      await login(phone.page, "coordenacao");
      await phone.page.goto(`${BASE}${schoolHref}`, { waitUntil: "networkidle2" });
      const ok = await stepsInOneLine(phone.page) && await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      await phone.ctx.close();
      return ok;
    })());

    // Os IDs INEP de todos, na tabela, num salvamento só.
    const inepInputs = await page.$$eval("table[data-tabela-inep] input", (inputs) => inputs.map((input) => input.id));
    check("censo: antes do primeiro arquivo, a tabela traz todos os estudantes com AEE", inepInputs.length >= 2, String(inepInputs.length));
    const [first, second] = inepInputs;
    const typeIneps = (values) => page.evaluate((pairs) => { for (const [id, value] of pairs) document.getElementById(id).value = value; }, values);
    const inepValues = (ids) => page.evaluate((list) => list.map((id) => document.getElementById(id)?.value ?? null), ids);
    await typeIneps([[first, "219999999901"], [second, "123"]]);
    await clickByText(page, "Salvar tudo");
    await until(page, () => document.querySelector('form [role="alert"]')?.textContent.includes("12 números"), { timeout: 15000 });
    check("censo: um número errado aponta o campo e não salva nenhum", await page.evaluate((id) => document.querySelector('form [role="alert"] a')?.getAttribute("href") === `#${id}` && document.querySelector('form [role="alert"]').textContent.includes("Nada foi salvo"), second) && (await inepValues([first, second])).join() === "219999999901,123");
    await page.reload({ waitUntil: "networkidle2" });
    check("censo: e nada ficou gravado", (await inepValues([first, second])).join() === ",", (await inepValues([first, second])).join());
    await typeIneps([[first, "2199.9999.9901"], [second, "219999999902"]]);
    await clickByText(page, "Salvar tudo");
    await until(page, () => document.body.innerText.includes("IDs INEP salvos."), { timeout: 15000 });
    await page.reload({ waitUntil: "networkidle2" });
    check("censo: Salvar tudo grava os IDs INEP de vários estudantes de uma vez", (await inepValues([first, second])).join() === "219999999901,219999999902", (await inepValues([first, second])).join());
    // Volta ao que era: o arquivo do teste reconhece os estudantes pelo nome.
    await typeIneps([[first, ""], [second, ""]]);
    await clickByText(page, "Salvar tudo");
    await until(page, () => document.body.innerText.includes("IDs INEP salvos."), { timeout: 15000 });

    const sendFile = async (path) => {
      await page.goto(`${BASE}${schoolHref}`, { waitUntil: "networkidle2" });
      await (await page.$('input[type="file"][name="file"]')).uploadFile(path);
      await clickByText(page, "Ler o arquivo e ver a prévia");
      await until(page, () => location.pathname.startsWith("/censo/importacoes/"), { timeout: 30000 });
      await settle(page);
    };
    const otherPath = join(mkdtempSync(join(tmpdir(), "censo-")), "migracao.txt");
    writeFileSync(otherPath, file.replaceAll(SCHOOL_IN_FILE, "UNIDADE INTEGRADA OUTRO BAIRRO"), "latin1");
    await sendFile(otherPath);
    const nameNote = () => page.evaluate(() => document.querySelector("[data-nome-da-escola]")?.textContent ?? "");
    check("censo: avisa quando o arquivo é de outra escola", (await nameNote()).includes("UNIDADE INTEGRADA OUTRO BAIRRO") && (await nameNote()).includes(DEMO_SCHOOL), await nameNote());
    await clickByText(page, "Descartar a prévia");
    await until(page, () => location.pathname.startsWith("/censo/escolas/"), { timeout: 30000 });

    await sendFile(filePath);
    check("censo: sem aviso quando o nome é o mesmo", (await nameNote()) === "", await nameNote());
    let body = await textOf(page);
    check("censo: prévia do arquivo com a edição do leiaute", body.includes(`Prévia do Censo: ${SCHOOL_IN_FILE}`) && body.includes("leiaute 2025"), body.slice(0, 200));
    check("censo: a prévia diz o que a dependência da escola muda no Fundeb", body.includes("Escola municipal: o AEE oferecido aqui conta para a rede municipal"));
    const preview = await page.evaluate(() => document.body.textContent);
    check("censo: a prévia aponta AEE sem tipo de atendimento e horário coincidente", preview.includes("Vínculo no AEE sem tipo de atendimento") && preview.includes("Horário do AEE coincide com o da classe comum"));
    check("censo: Dante conciliado pelo nome e nascimento (ou pelo ID INEP já gravado)", new RegExp(`${DANTE}[\\s\\S]*(ID INEP: de vazio para 210000000001|Sem mudança)`).test(body) || body.includes("Sem mudança no cadastro"));
    check("censo: a prévia traz a turma nova, com o turno do horário", /Turmas novas \(1\)[\s\S]{0,40}TURMA GIRASSOL · Manhã/.test(body));
    check("censo: a aluna de outra escola da rede pede revisão", body.includes(inFile(DEMO_STUDENTS.livia).name) && body.includes("outra escola da rede"));
    check("censo: aplicar fica bloqueado com revisão pendente", await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Aplicar e guardar"))?.disabled === true));
    await page.evaluate(() => { document.querySelector('input[name="decision"][value="ignore"]').checked = true; });
    await page.$eval('textarea[name="reason"]', (area) => { area.value = "Estuda em outra escola da rede."; });
    await clickByText(page, "Salvar a decisão");
    await until(page, () => document.body.innerText.includes("Ignorados (1)"), { timeout: 20000 });
    check("censo: a revisão registra o motivo", (await textOf(page)).includes("Estuda em outra escola da rede."));
    await until(page, () => [...document.querySelectorAll("button")].find((button) => button.textContent.includes("Aplicar e guardar"))?.disabled === false, { timeout: 10000 });
    await clickByText(page, "Aplicar e guardar como referência");
    await until(page, () => location.pathname.startsWith("/censo/escolas/"), { timeout: 30000 });
    await settle(page);
    body = await textOf(page);
    check("censo: aplicado, com a referência da escola", body.includes("Arquivo aplicado") && body.includes("Conferido com o arquivo aplicado"));
    check("censo: dupla matrícula não confirmada para quem está só no AEE", new RegExp(`Matrícula no AEE sem classe comum[\\s\\S]*${RAVI}[\\s\\S]*sem tipo de atendimento`).test(body));
    check("censo: dupla matrícula com alerta de horário coincidente", /Com dupla matrícula, mas com alerta no vínculo[\s\S]*Aluna Nova do Censo[\s\S]*Horário do AEE coincide/.test(body));
    check("censo: Dante confirmado com classe comum e AEE", await page.evaluate((name) => [...document.querySelectorAll("details")].some((item) => item.textContent.includes("Confirmados") && item.textContent.includes(name)), DANTE));
    check("censo: registro de referência na escola, com o selo federal", body.includes("Registro de referência para declarar no Censo") && body.includes("Orientação do Governo Federal") && await page.evaluate((name) => [...document.querySelectorAll("details")].some((item) => item.textContent.includes("Com registro de referência") && item.textContent.includes(name)), DANTE));
    check("censo: o histórico mostra até 3 importações", await page.evaluate(() => { const section = document.querySelector('section[aria-labelledby="censo-importacoes"]'); return section?.querySelector(":scope > ul")?.children.length === 2 && /Aplicada[\s\S]*Descartada/.test(section.textContent); }));
    await page.goto(`${BASE}${danteHref}/ppi`, { waitUntil: "networkidle2" });
    const pei = await page.evaluate(() => document.querySelector("#pei")?.textContent ?? "");
    check("censo: o PEI aponta o tipo de AEE diferente do arquivo", pei.includes("Diferente do último arquivo do Censo") && pei.includes("Desenvolvimento de vida autônoma"), pei.slice(-300));
    await page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    await clickByText(page, "Verificar agora");
    await until(page, () => document.body.innerText.includes("Verificação registrada"), { timeout: 20000 });
    await page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    body = await textOf(page);
    check("censo: verificação manual no histórico", body.includes(`manual, por ${DEMO_ACCOUNTS.coordenacao.name}`));
    check("censo: contagens da escola (educação especial, AEE e dupla matrícula)", body.includes("Educação especial no Censo") && body.includes("Dupla matrícula no arquivo"));
    check("censo: estimativa do AEE considerado, com o que fica de fora", /AEE que o FNDE deve considerar \(estimativa\)\s*2\s*Por etapa: Ensino fundamental 2/.test(body) && body.includes("com vínculo que o Educacenso recusa ou não importa"), body.slice(body.indexOf("AEE que o FNDE"), body.indexOf("AEE que o FNDE") + 300));
    await page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    check("censo: a coordenação recebe o aviso da pendência", (await textOf(page)).includes("Censo:"));
    check("censo: sem erros de cliente (coordenação)", errors.length === 0, errors.join("; "));
    await ctx.close();

    const network = await newSession();
    await login(network.page, "secretaria");
    await network.page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    body = await textOf(network.page);
    check("censo: a Secretaria vê números, sem nomes", body.includes("Contagens da rede") && ![DANTE_FIRST, RAVI_FIRST, "Aluna Nova"].some((name) => body.includes(name)) && !(await network.page.$('main a[href^="/censo/escolas/"]')));
    await network.page.$eval("#fnde-aee", (input) => { input.value = "136"; });
    await network.page.$eval("#fnde-ano", (input) => { input.value = "2026"; });
    await clickExact(network.page, "Salvar");
    await until(network.page, () => document.body.innerText.includes("Número do FNDE salvo"), { timeout: 20000 });
    await network.page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    check("censo: comparação com o FNDE, sem afirmar perda", /O FNDE considerou \d+ matrículas de AEE a mais/.test(await textOf(network.page)));
    const bars = await network.page.$$eval("[data-fnde-barras] li", (items) => items.map((item) => ({ text: item.textContent, width: item.querySelector("[style]")?.getBoundingClientRect().width ?? 0 })));
    check("censo: FNDE e arquivos em barras", bars.length === 2 && bars[0].text.includes("FNDE · Fundeb 2026136") && bars[1].text.includes("Estimativa dos arquivos2") && bars[0].width > bars[1].width * 5, JSON.stringify(bars));
    const brasilia = (minutes) => {
      const date = new Date(Date.now() + minutes * 60_000);
      return { day: date.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }), time: date.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) };
    };
    const soon = brasilia(2);
    const setWindow = (start, end, times) => network.page.evaluate((values) => {
      document.querySelector("details summary")?.click();
      document.querySelector("#censo-inicio").value = values.start;
      document.querySelector("#censo-fim").value = values.end;
      document.querySelectorAll('input[name="times"]').forEach((input, index) => { input.value = values.times[index] ?? ""; });
      document.querySelector('input[name="enabled"]').checked = true;
    }, { start, end, times });
    // A janela começa hoje: perto da meia-noite, daqui a 2 minutos já é amanhã e o monitor seguiria ativo.
    await setWindow(brasilia(0).day, soon.day, [soon.time]);
    await clickByText(network.page, "Salvar a janela");
    await until(network.page, () => document.body.innerText.includes("Janela salva"), { timeout: 20000 });
    await network.page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    check("censo: monitor ativo com a próxima verificação", (await textOf(network.page)).includes(`Próxima verificação: ${soon.day.split("-").reverse().join("/")} às ${soon.time}`));
    const latestCheck = () => network.page.evaluate(() => document.querySelector('section[aria-labelledby="censo-historico"] tbody tr')?.textContent ?? "");
    let scheduled = false;
    for (let attempt = 0; attempt < 24 && !scheduled; attempt += 1) {
      await sleep(10000);
      await network.page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
      scheduled = (await latestCheck()).includes("agendada");
    }
    warn("censo: a verificação agendada roda sozinha no horário", scheduled, "nenhuma verificação agendada em 4 minutos (CENSUS_MONITOR=0 ou relógio do servidor)");
    await setWindow(DEFAULT_MONITOR.periodStart, DEFAULT_MONITOR.periodEnd, DEFAULT_MONITOR.times);
    await clickByText(network.page, "Salvar a janela");
    await until(network.page, () => document.body.innerText.includes("Janela salva"), { timeout: 20000 });
    check("censo: sem erros de cliente (Secretaria)", network.errors.length === 0, network.errors.join("; "));
    await network.ctx.close();

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/censo`, { waitUntil: "networkidle2" });
    check("censo: o professor não abre", new URL(teacher.page.url()).pathname === "/");
    await teacher.ctx.close();
    unlinkSync(filePath);
  });
  // O widget vem do jsDelivr.
  // Depois do Censo: "Aluna Nova do Censo" entrou com o turno da turma, sem ano nem responsável.
  await section("cadastro vivo: completar, editar, encerrar, virar o ano e transferir", async () => {
    const NEW_STUDENT = "Aluna Nova do Censo";
    const { ctx, page, errors } = await newSession();
    await login(page, "coordenacao");
    const pending = await page.evaluate(() => [...document.querySelectorAll('[data-queue-kind="cadastro"]')].map((row) => ({ href: row.getAttribute("href"), text: row.textContent })));
    check("cadastro: o Início avisa a coordenação dos cadastros a completar", pending.length === 1 && pending[0].href === "/estudantes/completar" && /Cadastros? a completar/.test(pending[0].text), JSON.stringify(pending));
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    check("cadastro: a lista leva aos cadastros a completar", await page.evaluate(() => /cadastros? a completar/.test(document.querySelector('a[href="/estudantes/completar"]')?.textContent ?? "")));

    await page.goto(`${BASE}/estudantes/completar`, { waitUntil: "networkidle2" });
    const row = await page.evaluate((name) => {
      const item = [...document.querySelectorAll("[data-a-completar]")].find((li) => li.textContent.includes(name));
      return item ? { id: item.dataset.aCompletar, text: item.innerText, fields: [...item.querySelectorAll("input, select")].map((field) => field.name.split("-")[0]) } : null;
    }, NEW_STUDENT);
    check("cadastro: a linha diz o que falta e só pede isso", Boolean(row) && row.text.includes("Falta ano e responsável") && row.fields.join(",") === "gradeYear,guardianName,guardianPhone", JSON.stringify(row));
    const id = row.id;
    await page.select(`[id="gradeYear-${id}"]`, "2º ano");
    await clickByText(page, "Salvar tudo");
    await until(page, () => /cadastros? salvos?/.test(document.body.innerText), { timeout: 15000 });
    check("cadastro: dá para salvar só o que se sabe; o resto continua na fila", await page.evaluate((key) => document.querySelector(`[data-a-completar="${key}"]`)?.innerText.includes("Falta responsável"), id));
    await page.type(`[id="guardianName-${id}"]`, "Rita de Souza");
    await clickByText(page, "Salvar tudo");
    await until(page, (key) => !document.querySelector(`[data-a-completar="${key}"]`), { timeout: 15000 }, id);
    check("cadastro: completo, sai da fila", !(await page.$(`[data-a-completar="${id}"]`)));

    const registry = `${BASE}/estudantes/${id}/cadastro`;
    await page.goto(registry, { waitUntil: "networkidle2" });
    check("cadastro: a ficha abre com o que foi completado", await page.evaluate(() => document.getElementById("cadastro-ano")?.value === "2º ano" && document.getElementById("cadastro-responsavel")?.value === "Rita de Souza"));
    await fill(page, "#cadastro-telefone", "(98) 98888-0000");
    await page.select("#cadastro-turma", "__outro__");
    await page.waitForSelector("#cadastro-turma-outro");
    await fill(page, "#cadastro-turma-outro", "Turma Virada");
    await clickByText(page, "Salvar cadastro");
    await until(page, () => document.body.innerText.includes("Cadastro salvo."), { timeout: 15000 });
    await page.goto(registry, { waitUntil: "networkidle2" });
    check("cadastro: a edição fica gravada", await page.evaluate(() => document.getElementById("cadastro-telefone")?.value === "(98) 98888-0000" && document.getElementById("cadastro-turma-outro")?.value === "Turma Virada"));

    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(registry, { waitUntil: "networkidle2" });
    const teacherView = await textOf(teacher.page);
    check("cadastro: a professora edita os dados, mas não transfere nem encerra", teacherView.includes("Salvar cadastro") && !teacherView.includes("Transferir para outra escola") && !teacherView.includes("Encerrar o acompanhamento"), teacherView.slice(0, 200));
    await teacher.ctx.close();

    // Encerrar com motivo: sai da lista, fica no filtro e na busca, e volta quando precisar.
    await clickByText(page, "Encerrar o acompanhamento", "summary");
    await page.select("#encerrar-motivo", "parou");
    await page.evaluate(() => document.querySelector("#encerrar-motivo").closest("form").querySelector("button[type=submit], button:not([type])").click());
    await page.waitForFunction(() => location.search.includes("aviso=encerrado"), { timeout: 15000 });
    await page.goto(`${BASE}/estudantes/${id}`, { waitUntil: "networkidle2" });
    let text = await textOf(page);
    check("cadastro: a ficha encerrada diz quando e por quê, sem próximo passo", text.includes("Acompanhamento encerrado em") && text.includes("Parou de frequentar") && !text.includes("Próximo passo"), text.slice(0, 300));
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    check("cadastro: quem encerrou sai da lista", !(await contentText(page)).includes(NEW_STUDENT));
    await page.goto(`${BASE}/estudantes?situacao=inativo`, { waitUntil: "networkidle2" });
    check("cadastro: o filtro Encerrados mostra quem saiu", (await contentText(page)).includes(NEW_STUDENT));
    await page.goto(`${BASE}/estudantes?q=${encodeURIComponent(NEW_STUDENT)}`, { waitUntil: "networkidle2" });
    check("cadastro: a busca pelo nome também encontra quem saiu", (await contentText(page)).includes(NEW_STUDENT));
    await page.goto(registry, { waitUntil: "networkidle2" });
    await clickByText(page, "Voltar a acompanhar");
    await page.waitForFunction(() => location.search.includes("aviso=retomado"), { timeout: 15000 });
    await until(page, () => document.body.innerText.includes("Em acompanhamento"), { timeout: 10000 });
    text = await textOf(page);
    check("cadastro: dá para retomar, e o histórico guarda a saída e a volta", text.includes("Acompanhamento retomado") && text.includes("Acompanhamento encerrado") && text.includes("Parou de frequentar"), text.slice(-500));

    // Virada do ano da turma dela.
    await page.goto(`${BASE}/cadastros/virada`, { waitUntil: "networkidle2" });
    const classKey = await page.$$eval("#virada-turma option", (options) => options.find((option) => option.textContent.includes("Turma Virada"))?.value ?? "");
    await page.goto(`${BASE}/cadastros/virada?turma=${encodeURIComponent(classKey)}`, { waitUntil: "networkidle2" });
    const turn = await page.evaluate((key) => ({
      checked: document.querySelector(`[data-virada="${key}"] input[type=radio]:checked`)?.value,
      labels: [...document.querySelectorAll(`[data-virada="${key}"] label`)].map((label) => label.textContent.trim()),
    }), id);
    check("virada: avançar já vem marcado, com o ano novo à vista", turn.checked === "avanca" && turn.labels.includes("Avança para 3º ano") && turn.labels.includes("Continua em 2º ano"), JSON.stringify(turn));
    await clickByText(page, "Virar o ano da turma");
    await page.waitForFunction(() => location.search.includes("feito="), { timeout: 15000 });
    await until(page, () => document.body.innerText.includes("1 estudante avançou."), { timeout: 10000 });
    await page.goto(registry, { waitUntil: "networkidle2" });
    check("virada: o estudante está no ano novo, e o histórico diz de onde veio", (await page.$eval("#cadastro-ano", (select) => select.value)) === "3º ano" && (await textOf(page)).includes("2º ano, Turma Virada → 3º ano, Turma Virada"));

    // Transferência: a ficha vai inteira; a escola antiga deixa de ver.
    await clickByText(page, "Transferir para outra escola da rede", "summary");
    const target = await page.$$eval("#transferir-escola option", (options) => options.filter((option) => option.value).map((option) => ({ value: option.value, label: option.textContent }))[0]);
    await page.select("#transferir-escola", target.value);
    await clickExact(page, "Transferir");
    await page.waitForFunction(() => location.search.includes("aviso=transferido"), { timeout: 15000 });
    await until(page, () => document.body.innerText.includes("Transferência feita."), { timeout: 10000 });
    check("transferência: confirma e sai da lista da escola antiga", !(await contentText(page)).includes(NEW_STUDENT));
    await page.goto(registry, { waitUntil: "networkidle2" });
    check("transferência: a escola antiga não abre mais a ficha", !new URL(page.url()).pathname.startsWith("/estudantes/"), page.url());
    check("cadastro vivo: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const network = await newSession();
    await login(network.page, "secretaria");
    await network.page.goto(`${BASE}/estudantes?q=${encodeURIComponent(NEW_STUDENT)}`, { waitUntil: "networkidle2" });
    const found = await contentText(network.page);
    check("transferência: na rede, o estudante aparece na escola nova", found.includes(NEW_STUDENT) && found.includes(target.label), found.slice(0, 300));
    await network.page.goto(`${BASE}/cadastros/virada`, { waitUntil: "networkidle2" });
    check("virada: a Secretaria não vira o ano (a ficha é da escola)", new URL(network.page.url()).pathname === "/cadastros", network.page.url());
    await network.ctx.close();
  });

  await section("autorização em papel: a Secretaria libera, a escola registra e a palavra da família no portal vale mais", async () => {
    const network = await newSession();
    await login(network.page, "secretaria");
    const school = await newSession();
    await login(school.page, "coordenacao");
    const idOf = async (name) => school.page.evaluate((wanted) => [...document.querySelectorAll('a[href^="/estudantes/"]')].find((link) => link.textContent.trim() === wanted)?.getAttribute("href").split("/")[2] ?? "", name);
    await school.page.goto(`${BASE}/autorizacoes`, { waitUntil: "networkidle2" });
    const raviId = await idOf(RAVI);
    const danteId = await idOf(DANTE);
    let text = await textOf(school.page);
    const before = Number(/IA autorizada: (\d+) de \d+/.exec(text)?.[1] ?? -1);
    check("termo: a lista diz quantos autorizaram e que o papel ainda não foi liberado", before >= 1 && text.includes("ainda não foi liberado pela Secretaria") && !text.includes("Registrar o termo"), text.slice(0, 300));
    await school.page.goto(`${BASE}/estudantes/${raviId}/autorizacao`, { waitUntil: "networkidle2" });
    check("termo: sem liberação, a ficha não oferece o registro", !(await school.page.$("#termo-arquivo")));

    await network.page.goto(`${BASE}/configuracoes/autorizacoes`, { waitUntil: "networkidle2" });
    check("termo: liberar pede a conferência do jurídico ou do encarregado de dados", await network.page.evaluate(() => document.querySelector('input[name="conferido"]')?.required && document.body.innerText.includes("encarregado de dados")));
    await network.page.click('input[name="conferido"]');
    await clickByText(network.page, "Liberar para as escolas");
    check("termo: a Secretaria libera, com quem e quando", await until(network.page, () => /Liberado em .* por /.test(document.body.innerText), { timeout: 15000 }));
    await network.page.goto(`${BASE}/autorizacoes/imprimir?modelo=1`, { waitUntil: "networkidle2" });
    const model = await network.page.$$eval("[data-termo]", (terms) => terms.map((term) => term.innerText));
    check("termo: a Secretaria confere o modelo em branco, sem nomes", model.length === 1 && model[0].includes("SIM, autorizo") && ![DANTE, RAVI].some((name) => model[0].includes(name)), model[0]?.slice(0, 200));

    await school.page.goto(`${BASE}/autorizacoes/imprimir`, { waitUntil: "networkidle2" });
    const printed = await school.page.$$eval("[data-termo]", (terms) => terms.map((term) => term.innerText).join("\n"));
    check("termo: imprime os que faltam, só de quem não decidiu", printed.includes(RAVI) && !printed.includes(DANTE));
    await school.page.goto(`${BASE}/estudantes/${danteId}/autorizacao`, { waitUntil: "networkidle2" });
    check("termo: onde a família decidiu no portal, a escola não registra por cima", !(await school.page.$("#termo-arquivo")) && (await textOf(school.page)).includes("A família já decidiu pelo portal"));

    const png = join(mkdtempSync(join(tmpdir(), "termo-")), "termo.png");
    writeFileSync(png, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    await school.page.goto(`${BASE}/estudantes/${raviId}/autorizacao`, { waitUntil: "networkidle2" });
    await school.page.click('input[name="aiUse"]');
    await fill(school.page, "#termo-responsavel", "Joana Almeida");
    await (await school.page.$("#termo-arquivo")).uploadFile(png);
    await clickByText(school.page, "Registrar o termo");
    await school.page.waitForFunction(() => location.search.includes("aviso=registrado"), { timeout: 20000 });
    text = await textOf(school.page);
    check("termo: registrado, com quem assinou e quem registrou", text.includes("Termo registrado.") && text.includes("Assinado por Joana Almeida") && text.includes(DEMO_ACCOUNTS.coordenacao.name), text.slice(-700));
    const file = await school.page.evaluate(() => document.querySelector('a[href^="/api/autorizacoes/"]')?.getAttribute("href") ?? "");
    const fetchStatus = (page) => page.evaluate(async (href) => { const response = await fetch(href); return `${response.status} ${response.headers.get("content-type")}`; }, file);
    check("termo: a escola vê o arquivo assinado", (await fetchStatus(school.page)) === "200 image/png");
    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    check("termo: a professora não abre o arquivo nem registra", (await fetchStatus(teacher.page)).startsWith("404"));
    await teacher.page.goto(`${BASE}/estudantes/${raviId}/autorizacao`, { waitUntil: "networkidle2" });
    check("termo: a página de registro é da coordenação e da gestão", new URL(teacher.page.url()).pathname === `/estudantes/${raviId}`, teacher.page.url());
    await teacher.ctx.close();

    await school.page.goto(`${BASE}/autorizacoes`, { waitUntil: "networkidle2" });
    text = await textOf(school.page);
    check("termo: conta como autorizada, dizendo que veio do papel", Number(/IA autorizada: (\d+) de \d+/.exec(text)?.[1]) === before + 1 && text.includes("no termo em papel"), text.slice(0, 400));
    await school.page.goto(`${BASE}/painel?vista=familia`, { waitUntil: "networkidle2" });
    check("termo: o Painel mostra IA autorizada X de Y", new RegExp(`IA autorizada pela família[\\s\\S]{0,40}${before + 1} de`).test(await textOf(school.page)));
    check("termo: sem erros de cliente", school.errors.length + network.errors.length === 0, [...school.errors, ...network.errors].join("; "));
    await school.ctx.close();
    await network.ctx.close();
  });

  if (danteHref) await section("terapeuta nos dois sentidos: pedido da escola, resposta, resultado e objetivos", async () => {
    const STAMP = Date.now().toString(36).slice(-5);
    const ASK = `Como ajudar na hora do recreio? ${STAMP}`;
    const TRY = `Pausa curta antes do sinal ${STAMP}`;
    const WARN = `Avisar a mudança de sala ${STAMP}`;
    const PHONE = { width: 390, height: 844 };
    const school = await newSession();
    await login(school.page, "professor_aee");
    await school.page.goto(`${BASE}${danteHref}/terapeuta`, { waitUntil: "networkidle2" });
    await fill(school.page, "#pedido-orientacao", ASK);
    await clickByText(school.page, "Pedir ao terapeuta");
    const askRow = () => school.page.evaluate((text) => [...document.querySelectorAll("#pedir li")].find((item) => item.textContent.includes(text))?.innerText ?? "", ASK);
    await until(school.page, (text) => [...document.querySelectorAll("#pedir li")].some((item) => item.textContent.includes(text)), {}, ASK);
    const asked = await askRow();
    check("terapeuta: a escola pede uma orientação e vê que está aguardando", asked.includes("Aguardando") && asked.includes("Apagar o pedido"), asked);

    const therapist = await newSession();
    const own = therapist.page;
    await own.setViewport(PHONE);
    await login(own, "terapeuta");
    await own.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    await own.evaluate(() => [...document.querySelectorAll("main button")].find((item) => item.textContent.trim() === "Agora não")?.click());
    await until(own, () => !document.querySelector("#boas-vindas-titulo"));
    const screen = await own.evaluate(() => {
      const form = document.querySelector("#novo-relatorio");
      return { request: document.querySelector("#pedidos")?.innerText ?? "", top: Math.round(form.getBoundingClientRect().top + window.scrollY), height: Math.round(form.getBoundingClientRect().height), groups: form.querySelectorAll("details").length, open: form.querySelectorAll("details[open]").length, sight: document.querySelector("#o-que-voce-ve")?.innerText ?? "", goals: Boolean(document.querySelector("#objetivos")) };
    });
    check("terapeuta: o pedido da escola aparece no alto", screen.request.includes(ASK), screen.request);
    check("terapeuta no celular: o formulário começa na primeira tela, com os grupos recolhidos", screen.top < 844 && screen.height < 1300 && screen.groups === 7 && screen.open === 1, JSON.stringify({ ...screen, sight: undefined, request: undefined }));
    check("terapeuta: a tela diz o que se vê e o que não se vê", /O que você vê[\s\S]+O que você não vê[\s\S]+diário/.test(screen.sight), screen.sight);

    // O que falta escolher abre sozinho; depois de enviar, o formulário volta vazio.
    await typeOther(own, "Formas de comunicação mais eficazes", "Prancha com figuras");
    await clickByText(own, "Enviar para a equipe escolar");
    const opened = await until(own, () => document.querySelector('[data-grupo="strategiesToTry"] details')?.open);
    check("terapeuta: o grupo obrigatório que faltou abre no envio", opened);
    for (const [legend, text] of [
      ["Estratégias que podem ser testadas", TRY],
      ["Orientações aplicáveis à escola", WARN],
      ["Recursos de acessibilidade utilizados", "Prancha"],
      ["Fatores que facilitam a participação", "Rotina"],
      ["Objetivos compartilhados escola-família", "Pedir ajuda"],
    ]) await typeOther(own, legend, text);
    await clickByText(own, "Enviar para a equipe escolar");
    await until(own, () => [...document.querySelectorAll('main [role="status"]')].some((item) => item.textContent.includes("Orientação enviada para a equipe escolar.")), { timeout: 20000 });
    const group = () => own.$eval('[data-grupo="strategiesToTry"] summary', (item) => item.textContent);
    await until(own, () => !document.querySelector("#pedidos"));
    const emptied = await group();
    await clickByText(own, "Começar da última orientação");
    await until(own, () => document.querySelector('[data-grupo="strategiesToTry"] summary')?.textContent.includes("1 escolhido"));
    const refilled = await group();
    check("terapeuta: depois do envio o formulário esvazia, e dá para começar da última orientação", emptied.includes("Escolher") && refilled.includes("1 escolhido") && refilled.includes(TRY), JSON.stringify({ emptied, refilled }));

    // A escola vê a resposta e conta o resultado com um toque.
    await school.page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const noticeHref = await school.page.evaluate((path) => [...document.querySelectorAll("main a")].some((link) => link.getAttribute("href")?.startsWith(`${path}/terapeuta`)), danteHref);
    await school.page.goto(`${BASE}${danteHref}/terapeuta`, { waitUntil: "networkidle2" });
    const answered = await askRow();
    check("terapeuta: a escola recebe a orientação e o pedido fica respondido", noticeHref && answered.includes("Respondido em") && !answered.includes("Apagar o pedido"), JSON.stringify({ noticeHref, answered }));
    const mark = (item, label) => school.page.evaluate((text, wanted) => [...[...document.querySelectorAll("[data-orientacao]")].find((row) => row.textContent.includes(text)).querySelectorAll("button")].find((button) => button.textContent.trim() === wanted).click(), item, label);
    const pressed = (item) => school.page.evaluate((text) => [...document.querySelectorAll("[data-orientacao]")].find((row) => row.textContent.includes(text))?.querySelector('[aria-pressed="true"]')?.textContent.trim() ?? null, item);
    const waitPressed = (item, label) => until(school.page, (text, wanted) => [...document.querySelectorAll("[data-orientacao]")].find((row) => row.textContent.includes(text))?.querySelector('[aria-pressed="true"]')?.textContent.trim() === wanted, {}, item, label);
    await mark(TRY, "Ajudou");
    await waitPressed(TRY, "Ajudou");
    await mark(WARN, "Testamos");
    await waitPressed(WARN, "Testamos");
    await mark(WARN, "Não ajudou");
    await waitPressed(WARN, "Não ajudou");
    const summary = await school.page.$eval("#orientacoes", (card) => card.innerText);
    check("terapeuta: a escola marca o que testou e troca o resultado com um toque", (await pressed(TRY)) === "Ajudou" && (await pressed(WARN)) === "Não ajudou" && summary.includes("2 de 2 testadas, 1 ajudou"), summary.slice(0, 200));

    await own.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const therapistNotices = await textOf(own);
    await own.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    const feedback = await own.$eval("[data-retorno]", (item) => item.innerText).catch(() => "");
    check("terapeuta: vê no que deu cada orientação e recebe o aviso", therapistNotices.includes(`A escola pediu uma orientação sobre ${DANTE_FIRST}`) && therapistNotices.includes(`A escola contou o que testou das orientações para ${DANTE_FIRST}`) && feedback.includes(TRY) && feedback.includes("Ajudou") && feedback.includes("Não ajudou"), JSON.stringify({ feedback, therapistNotices: therapistNotices.slice(0, 300) }));

    // Os objetivos do plano só com a autorização da família, e só enquanto ela vale.
    const family = await newSession();
    await login(family.page, "familia");
    await openPrivacy(family.page);
    await clickByText(family.page, "Mostrar os objetivos");
    await until(family.page, () => [...document.querySelectorAll("#objetivos-terapeuta button")].some((button) => button.textContent.includes("Deixar de mostrar os objetivos")));
    await own.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    const allowed = await own.$$eval("#objetivos li", (rows) => rows.map((row) => row.innerText));
    await clickByText(family.page, "Deixar de mostrar os objetivos");
    await until(family.page, () => [...document.querySelectorAll("#objetivos-terapeuta button")].some((button) => button.textContent.includes("Mostrar os objetivos")));
    await own.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    const hidden = !(await own.$("#objetivos"));
    check("terapeuta: os objetivos do plano só com a autorização da família", !screen.goals && allowed.length > 0 && hidden, JSON.stringify({ before: screen.goals, allowed, hidden }));
    check("terapeuta: os objetivos vão sem códigos internos", !allowed.some((text) => /(?<![\p{L}\d-])(?:IND|SUP|VERB|MOD|FIS-[PT])(?![\p{L}\d-])|\bE[IFM]\d{2}[A-Z]{2}\d{2,3}\b|\bBNCC\b/u.test(text)), allowed.join(" | "));

    await own.setViewport({ width: 1280, height: 900 });
    await own.goto(`${BASE}/terapeuta`, { waitUntil: "networkidle2" });
    const cut = await own.$$eval("aside a, aside a span, header nav a", (items) => items.filter((item) => item.checkVisibility() && item.clientWidth > 1 && item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent.trim()));
    check("terapeuta: o menu não corta nenhum item", cut.length === 0, JSON.stringify(cut));
    for (const [who, { errors }] of [["escola", school], ["terapeuta", therapist], ["família", family]]) check(`terapeuta nos dois sentidos: sem erros de cliente (${who})`, errors.length === 0, errors.join("; "));
    await Promise.all([school, therapist, family].map(({ ctx }) => ctx.close()));
  });

  if (danteHref) await section("reuniões: o que foi combinado vira pendência, linha do tempo e portal", async () => {
    const STAMP = Date.now().toString(36).slice(-5);
    const AGREED = `Usar a prancha também em casa ${STAMP}`;
    const STEP = `Enviar as figuras da rotina ${STAMP}`;
    const path = `${danteHref}/reunioes`;
    const OWNER = DEMO_ACCOUNTS.professor_aee.name;
    const { ctx, page, errors } = await newSession();
    await login(page, "coordenacao");
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    const shortcut = await page.$(`a[href="${path}#registrar"]`);
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
    const setValue = (selector, value) => page.$eval(selector, (input, text) => { input.value = text; }, value);
    const pick = (label) => page.evaluate((text) => [...document.querySelectorAll("#reuniao-quem label")].find((item) => item.textContent.trim() === text).querySelector("input").click(), label);
    await pick("Família");
    await pick("AEE");
    await fill(page, "#reuniao-combinado", AGREED);
    await fill(page, "#reuniao-passo", STEP);
    // Um passo sem responsável nem prazo não passa, e o que foi escrito fica.
    await clickByText(page, "Registrar reunião", "button");
    await until(page, () => document.querySelector("#registrar [role=alert]")?.textContent.includes("Diga com quem ficou"));
    const kept = await page.$eval("#reuniao-combinado", (area) => area.value);
    const refused = await page.$eval("#registrar [role=alert]", (item) => item.textContent);
    check("reunião: o próximo passo pede responsável e prazo, sem perder o que foi escrito", Boolean(shortcut) && kept === AGREED && refused.includes("Diga até quando"), refused);
    const ownerId = await page.$$eval("#reuniao-responsavel option", (options, name) => options.find((option) => option.textContent === name)?.value, OWNER);
    await page.select("#reuniao-responsavel", ownerId);
    await setValue("#reuniao-prazo", addDays(brDay(), 2));
    await page.$eval('#registrar input[name="shared"]', (box) => box.click());
    await clickByText(page, "Registrar reunião", "button");
    await until(page, (text) => [...document.querySelectorAll("[data-reuniao]")].some((item) => item.textContent.includes(text)), {}, AGREED);
    const rowText = (where) => where.evaluate((text) => [...document.querySelectorAll("[data-reuniao]")].find((item) => item.textContent.includes(text))?.innerText ?? "", AGREED);
    await until(page, () => document.querySelector("#reuniao-combinado")?.value === "");
    const saved = await rowText(page);
    check("reunião: fica com quem participou, o combinado, o próximo passo e o prazo", saved.includes("com Família e AEE") && saved.includes(STEP) && saved.includes(OWNER) && saved.includes("Vence em 2 dias") && saved.includes("a família vê"), saved);

    // Quem ficou com o passo: aviso no sino e pendência no Início.
    const teacher = await newSession();
    await login(teacher.page, "professor_aee");
    await teacher.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    const pending = () => teacher.page.$$eval('[data-queue="pendencias"] a[data-queue-kind="combinado"]', (links) => links.map((link) => ({ text: link.textContent, href: link.getAttribute("href") })));
    const mine = (await pending()).find((item) => item.text.includes(STEP));
    await teacher.page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const noticed = (await textOf(teacher.page)).includes(`Um combinado da reunião sobre ${DANTE_FIRST} ficou com você`);
    check("reunião: o próximo passo vira pendência e aviso de quem ficou com ele", mine?.href === path && noticed, JSON.stringify({ mine, noticed }));
    const other = await newSession();
    await login(other.page, "professor_sala");
    await other.page.goto(`${BASE}/?pendencias=combinados`, { waitUntil: "networkidle2" });
    check("reunião: quem não ficou com o passo não recebe a pendência", !(await textOf(other.page)).includes(STEP));
    await other.ctx.close();

    await page.goto(`${BASE}${danteHref}/linha-do-tempo`, { waitUntil: "networkidle2" });
    check("reunião: entra na linha do tempo", (await textOf(page)).includes(AGREED));
    const family = await newSession();
    await login(family.page, "familia");
    const shown = await family.page.$eval("#combinados", (card) => card.innerText).catch(() => "");
    check("reunião: a família vê no portal o que foi combinado", shown.includes(AGREED) && shown.includes(STEP) && shown.includes(OWNER), shown);

    // Feito: sai das pendências e aparece como feito para a família.
    await teacher.page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
    await teacher.page.evaluate((text) => [...[...document.querySelectorAll("[data-reuniao]")].find((item) => item.textContent.includes(text)).querySelectorAll("button")].find((button) => button.textContent.includes("Marcar como feito")).click(), AGREED);
    await until(teacher.page, (text) => [...document.querySelectorAll("[data-reuniao]")].find((item) => item.textContent.includes(text))?.textContent.includes("Feito em"), {}, AGREED);
    const locked = !(await rowText(teacher.page)).includes("Corrigir ou apagar");
    await teacher.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    const left = (await pending()).some((item) => item.text.includes(STEP));
    await family.page.reload({ waitUntil: "networkidle2" });
    const done = await family.page.$eval("#combinados", (card) => card.innerText).catch(() => "");
    check("reunião: o passo feito sai das pendências e a família vê", !left && done.includes("feito em") && locked, JSON.stringify({ left, done, locked }));

    // Quem registrou (ou a coordenação) apaga, e some de todo lugar.
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
    await page.evaluate((text) => {
      const row = [...document.querySelectorAll("[data-reuniao]")].find((item) => item.textContent.includes(text));
      row.querySelector("details").open = true;
      [...row.querySelectorAll("button")].find((button) => button.textContent.includes("Apagar a reunião")).click();
    }, AGREED);
    await until(page, (text) => ![...document.querySelectorAll("[data-reuniao]")].some((item) => item.textContent.includes(text)), {}, AGREED);
    await family.page.reload({ waitUntil: "networkidle2" });
    check("reunião: apagada, some da ficha e do portal", !(await textOf(page)).includes(AGREED) && !(await textOf(family.page)).includes(AGREED));
    for (const [who, list] of [["coordenação", errors], ["AEE", teacher.errors], ["família", family.errors]]) check(`reunião: sem erros de cliente (${who})`, list.length === 0, list.join("; "));
    await Promise.all([ctx, teacher.ctx, family.ctx].map((item) => item.close()));
  });

  await section("família no celular: a primeira tela, os acessos por dia e os avisos novos", async () => {
    const { ctx, page, errors } = await openSession(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
    const portal = new URL(await login(page, "familia")).pathname;
    await settle(page);
    const first = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
      const [a, b] = [...document.querySelectorAll("#contar fieldset label")].map((label) => label.getBoundingClientRect());
      return { hero: box(".page-hero")?.height ?? 0, news: box("#noticia")?.bottom ?? null, bar: box('nav[aria-label="Navegação no celular"]')?.top ?? null, goal: document.querySelectorAll("#noticia p").length > 1, steps: Boolean(document.querySelector("#noticia [data-support-steps]")), columns: Boolean(a && b && Math.abs(a.top - b.top) < 2 && b.left > a.right), empty: ["#plano", "#casa", "#semana"].filter((id) => document.querySelector(id) && !document.querySelector(`${id} li`)) };
    });
    // A conquista não é de um objetivo só: vem sem degraus.
    check("família no celular: o topo é baixo e a última notícia, com os degraus, cabe na primeira tela", first.hero > 0 && first.hero <= 160 && first.news !== null && first.news < first.bar && first.steps === first.goal, JSON.stringify(first));
    check("família no celular: as opções da semana ficam em duas colunas, e nenhuma seção vazia aparece", first.columns && first.empty.length === 0, JSON.stringify(first));
    await page.$eval(".page-hero details summary", (summary) => summary.click());
    const menu = await page.evaluate(() => {
      const panel = document.querySelector(".page-hero .menu-panel");
      const { left, right } = panel.getBoundingClientRect();
      return { left, right, text: panel.innerText };
    });
    check("família no celular: o menu Aa tem o tamanho do texto e a velocidade, com rótulo, dentro da tela", menu.left >= 0 && menu.right <= 390 && menu.text.includes("Tamanho do texto") && menu.text.includes("Velocidade da leitura") && menu.text.includes("Normal"), JSON.stringify(menu));

    const team = await newSession();
    await login(team.page, "professor_aee");
    await team.page.goto(`${BASE}/estudantes/${portal.split("/").pop()}/familia`, { waitUntil: "networkidle2" });
    await fill(team.page, "#recado-texto", `Recado para o teste dos avisos ${Date.now().toString(36).slice(-5)}`);
    await clickByText(team.page, "Enviar à família");
    await until(team.page, () => [...document.querySelectorAll("#recados [role=status]")].some((item) => item.textContent.includes("Enviado")));
    await team.ctx.close();
    await page.goto(`${BASE}${portal}/privacidade`, { waitUntil: "networkidle2" });
    const days = await page.evaluate(() => [...document.querySelectorAll("#acessos ol > li")].map((day) => ({ day: day.querySelector("h3")?.textContent, shown: day.checkVisibility(), people: [...day.querySelectorAll("ul > li")].map((person) => person.querySelector("p")?.textContent) })));
    const repeated = days.filter((day) => new Set(day.people).size !== day.people.length);
    check("família: quem acessou aparece por dia, uma vez por pessoa, com os dias antigos recolhidos", days.length > 0 && new Set(days.map((day) => day.day)).size === days.length && repeated.length === 0 && days.filter((day) => day.shown).length <= 3, JSON.stringify(days.slice(0, 4)));

    await page.goto(`${BASE}/avisos`, { waitUntil: "networkidle2" });
    const fresh = await page.$$eval("main li a[data-novo]", (links) => links.map((link) => link.textContent));
    await page.reload({ waitUntil: "networkidle2" });
    const read = await page.$$eval("main li a[data-novo]", (links) => links.length);
    check("avisos: o que é novo vem marcado, e deixa de ser novo depois de visto", fresh.some((text) => text.startsWith("Novo: A escola deixou um recado")) && read === 0, JSON.stringify({ fresh, read }));
    check("família no celular: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  if (danteHref) await section("sem conexão: o aviso, a tela que fica e a volta", async () => {
    const { ctx, page, errors } = await openSession(browser, { width: 390, height: 844, isMobile: true, hasTouch: true });
    const notice = () => page.evaluate(() => { const box = document.querySelector("[data-conexao]"); return { phase: box?.getAttribute("data-conexao"), text: box?.innerText.replace(/\s+/g, " ").trim() ?? "" }; });
    const phase = (value) => until(page, (expected) => document.querySelector("[data-conexao]")?.getAttribute("data-conexao") === expected, { timeout: 15000 }, value);
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}/atendimentos-aee`, { waitUntil: "networkidle2" });
    check("sem conexão: com internet, nada aparece", (await notice()).phase === "ligada" && (await notice()).text === "");
    const typed = "Observação escrita antes de a internet cair.";
    await fill(page, 'form textarea[name="note"]', typed);
    await page.setOfflineMode(true);
    check("sem conexão: a tela avisa, com Tentar agora", await phase("caiu") && (await notice()).text.includes("Sem conexão. O que está nesta tela continua aqui.") && (await notice()).text.includes("Tentar agora"), JSON.stringify(await notice()));
    const box = await page.$eval("[data-conexao]", (element) => { const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right, height: rect.height, page: document.documentElement.scrollWidth }; });
    check("sem conexão: o aviso cabe no celular e é baixo", box.left >= 0 && box.right <= 390 && box.page <= 390 && box.height <= 100, JSON.stringify(box));
    const path = new URL(page.url()).pathname;
    await page.$eval('nav a[href="/estudantes"], main a[href="/estudantes"]', (link) => link.click());
    await until(page, () => document.querySelector("[data-conexao]")?.innerText.includes("nada foi enviado"), { timeout: 5000 });
    await clickByText(page, "Registrar atendimento");
    await sleep(1500);
    const kept = await page.evaluate(() => ({ path: location.pathname, note: document.querySelector('form textarea[name="note"]')?.value, alert: [...document.querySelectorAll('form [role="alert"]')].map((item) => item.textContent).join() }));
    check("sem conexão: tocar num link ou enviar não sai da tela, e o texto fica", kept.path === path && kept.note === typed && kept.alert === "" && (await notice()).text.includes("nada foi enviado"), JSON.stringify(kept));
    await page.setOfflineMode(false);
    await clickByText(page, "Tentar agora").catch(() => {});
    check("sem conexão: avisa que voltou", await phase("voltou") && (await notice()).text === "A conexão voltou. Pode tentar de novo.", JSON.stringify(await notice()));
    check("sem conexão: e o aviso some sozinho", await phase("ligada"));
    await page.$eval('nav a[href="/estudantes"], main a[href="/estudantes"]', (link) => link.click());
    check("sem conexão: com a internet de volta, o link abre", await until(page, () => location.pathname === "/estudantes", { timeout: 15000 }));
    check("sem conexão: sem erros de cliente", errors.filter((error) => !/ERR_INTERNET_DISCONNECTED|Failed to (fetch|load)/.test(error)).length === 0, errors.join("; "));
    await ctx.close();

    const guest = await newSession();
    await guest.page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    await guest.page.setOfflineMode(true);
    check("sem conexão: vale também na entrada", await until(guest.page, () => document.querySelector("[data-conexao]")?.getAttribute("data-conexao") === "caiu", { timeout: 15000 }));
    await guest.page.setOfflineMode(false);
    await guest.ctx.close();
  });
  if (danteHref) await section("central de privacidade: encarregado, pedido da família, cópia e guarda de quem saiu", async () => {
    const STAMP = Date.now().toString(36).slice(-5);
    const DPO = `Encarregado ${STAMP}`;
    const visitor = await newSession();
    const network = await newSession();
    await login(network.page, "secretaria");
    await network.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    const pending = await contentText(network.page);
    check("privacidade: sem encarregado, a Central avisa a Secretaria", pending.includes("Falta informar o encarregado de dados") && pending.includes("ainda não definiu por quanto tempo"), pending.slice(0, 300));
    await network.page.goto(`${BASE}/privacidade/aviso`, { waitUntil: "networkidle2" });
    await fill(network.page, "#encarregado-nome", DPO);
    await network.page.$eval("#encarregado-email", (input) => { input.required = false; });
    await clickByText(network.page, "Salvar");
    const refused = await until(network.page, () => document.querySelector("[role=alert]")?.textContent.includes("e-mail ou o telefone"));
    await fill(network.page, "#encarregado-email", "dados@municipio.example");
    await fill(network.page, "#guarda-anos", "5");
    await clickByText(network.page, "Salvar");
    await until(network.page, () => [...document.querySelectorAll("[role=status]")].some((item) => item.textContent.includes("já mostra os dados novos")));
    await visitor.page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    const loginLink = await visitor.page.$('a[href="/aviso-de-privacidade"]');
    await visitor.page.goto(`${BASE}/aviso-de-privacidade`, { waitUntil: "networkidle2" });
    const notice = await textOf(visitor.page);
    check("privacidade: o aviso abre sem entrar, com o encarregado e as regras da rede", refused && Boolean(loginLink) && notice.includes(DPO) && notice.includes("dados@municipio.example") && notice.includes("5 anos depois da saída"), notice.slice(0, 200));

    // A família pede a cópia; o mesmo pedido não entra duas vezes.
    const family = await newSession();
    const portal = new URL(await login(family.page, "familia")).pathname;
    const privacy = `${BASE}${portal}/privacidade`;
    await family.page.goto(privacy, { waitUntil: "networkidle2" });
    const hidden = await family.page.$eval("#pedido-texto", (area) => !area.checkVisibility());
    await family.page.goto(`${BASE}${portal}/copia`, { waitUntil: "networkidle2" });
    const closedCopy = new URL(family.page.url()).pathname === `${portal}/privacidade`;
    await clickByText(family.page, "Enviar o pedido");
    await until(family.page, () => document.querySelector("#pedidos li [data-status], #pedidos li")?.closest("ul") && document.querySelector("#pedidos").textContent.includes("Resposta até"));
    await clickByText(family.page, "Enviar o pedido");
    const repeated = await until(family.page, () => document.querySelector("#pedidos [role=alert]")?.textContent.includes("Já há um pedido em andamento"));
    check("privacidade: a família pede a cópia, com prazo, e não repete o pedido", hidden && closedCopy && Boolean(repeated), JSON.stringify({ hidden, closedCopy }));
    await family.page.$eval('input[name="kind"][value="correcao"]', (radio) => radio.click());
    await clickByText(family.page, "Enviar o pedido");
    check("privacidade: corrigir um dado pede a explicação", await until(family.page, () => document.querySelector("#pedidos [role=alert]")?.textContent.includes("o que está errado")));

    // A Secretaria acompanha o prazo, sem o nome do estudante.
    await network.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    const seen = await network.page.$eval("#pedidos", (card) => card.innerText);
    check("privacidade: a Secretaria vê o pedido e o prazo, sem o nome", seen.includes("Cópia dos dados") && seen.includes("Responder até") && !seen.includes(DANTE), seen);

    // A escola vê nas pendências, confere a cópia e responde.
    const school = await newSession();
    await login(school.page, "coordenacao");
    await school.page.goto(`${BASE}/?pendencias=familia`, { waitUntil: "networkidle2" });
    const queued = await school.page.$eval('[data-queue="pendencias"]', (box) => box.innerText);
    await school.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    const copyHref = await school.page.$eval('[data-pedido="copia"] a[href$="/copia"]', (link) => link.getAttribute("href"));
    await school.page.goto(`${BASE}${copyHref}`, { waitUntil: "networkidle2" });
    const copy = await school.page.$$eval("[data-copia]", (parts) => parts.map((part) => part.dataset.copia));
    check("privacidade: o pedido entra nas pendências da coordenação, que confere a cópia", queued.includes("Pedido da família sobre os dados") && ["Cadastro", "Planos de ensino", "Registros de aula", "Quem acessou os dados"].every((title) => copy.includes(title)), JSON.stringify({ queued, copy }));
    await school.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    await school.page.$eval('[data-pedido="copia"] details', (details) => { details.open = true; });
    await school.page.$eval('[data-pedido="copia"] input[value="atendido"]', (radio) => radio.click());
    const area = await school.page.$('[data-pedido="copia"] textarea');
    await area.type(`Cópia liberada ${STAMP}`);
    await school.page.$eval('[data-pedido="copia"] form button', (button) => button.click());
    check("privacidade: respondido, o pedido sai da lista e fica no histórico", await until(school.page, () => !document.querySelector('[data-pedido="copia"]') && document.querySelector("#pedidos summary")?.textContent.includes("Respondidos")));
    await family.page.goto(privacy, { waitUntil: "networkidle2" });
    const answered = await family.page.$eval("#pedidos", (card) => card.innerText);
    await clickByText(family.page, "Abrir a cópia dos dados", "a");
    await until(family.page, () => location.pathname.endsWith("/copia") && document.querySelector("[data-copia]"));
    const own = await textOf(family.page);
    check("privacidade: a família lê a resposta e abre a cópia", answered.includes(`Cópia liberada ${STAMP}`) && own.includes(DANTE) && own.includes("Registros de aula"), answered.slice(0, 300));

    // Quem saiu há mais tempo que a guarda: a escola elimina, com o nome escrito.
    const GONE = `Saída Antiga ${STAMP}`;
    const csvFile = join(tmpdir(), `incluiedu-guarda-${STAMP}.csv`);
    writeFileSync(csvFile, "\uFEFF" + ["Nome do estudante;Data de nascimento;Ano;Turma;Turno;Responsável;AEE;Frequência AEE", `${GONE};12/05/2012;9º ano;Turma G;Manhã;Responsável G;sim;2x por semana`].join("\r\n"));
    await school.page.goto(`${BASE}/estudantes/importar`, { waitUntil: "networkidle2" });
    await (await school.page.$('input[type="file"]')).uploadFile(csvFile);
    await clickByText(school.page, "Conferir a planilha");
    await until(school.page, () => document.body.innerText.includes("Nada foi gravado ainda"));
    await clickByText(school.page, "Importar 1 estudante");
    await until(school.page, () => document.body.innerText.includes("importado"), { timeout: 30000 });
    unlinkSync(csvFile);
    const gone = await studentHref(school.page, GONE);
    await school.page.goto(`${BASE}${gone}/cadastro`, { waitUntil: "networkidle2" });
    await clickByText(school.page, "Encerrar o acompanhamento", "summary");
    await school.page.select("#encerrar-motivo", "concluiu");
    await school.page.$eval("#encerrar-dia", (input) => { input.value = "2019-12-20"; });
    await school.page.evaluate(() => document.querySelector("#encerrar-motivo").closest("form").querySelector("button[type=submit], button:not([type])").click());
    await school.page.waitForFunction(() => location.search.includes("aviso=encerrado"), { timeout: 15000 });
    await school.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    const overdue = await school.page.$eval("#encerrados", (card) => card.innerText);
    check("guarda: quem passou do prazo aparece separado", overdue.includes("Prazo terminado") && overdue.includes(GONE) && overdue.includes("prazo até 20/12/2024"), overdue);
    const typeName = async (name) => {
      await school.page.evaluate((wanted) => { const item = [...document.querySelectorAll("#encerrados li")].find((row) => row.textContent.includes(wanted)); item.querySelector("details").open = true; item.querySelector("input[name=name]").id = "eliminar-teste"; }, GONE);
      await fill(school.page, "#eliminar-teste", name);
      await school.page.$eval("#eliminar-teste", (input) => input.closest("form").querySelector("button").click());
    };
    await typeName("Outro Nome");
    const guarded = await until(school.page, () => document.querySelector("#encerrados [role=alert]")?.textContent.includes("nome completo"));
    await school.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    await typeName(GONE.toLowerCase());
    await school.page.waitForFunction(() => location.search.includes("aviso=eliminado"), { timeout: 15000 });
    await school.page.goto(`${BASE}${gone}`, { waitUntil: "networkidle2" });
    const missing = (await textOf(school.page)).includes(GONE);
    await school.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    const after = await school.page.$eval("#encerrados", (card) => card.innerText);
    check("guarda: só com o nome certo a ficha é eliminada, e fica o registro sem o nome", Boolean(guarded) && !missing && !after.includes(GONE) && after.includes("ficha eliminada"), after);

    // Acessos justificados: o relatório e a planilha.
    await school.page.goto(`${BASE}/privacidade/acessos?periodo=tudo`, { waitUntil: "networkidle2" });
    const accesses = await school.page.$$eval("[data-acesso]", (rows) => rows.length);
    const sheet = await school.page.evaluate(async () => { const response = await fetch("/privacidade/acessos/planilha?periodo=tudo"); return { type: response.headers.get("content-type"), lines: (await response.text()).trim().split("\r\n").length }; });
    check("privacidade: o relatório de acessos justificados e a planilha dizem o mesmo", String(sheet.type).startsWith("text/csv") && sheet.lines === accesses + 1, JSON.stringify({ accesses, sheet }));
    const teacher = await newSession();
    await login(teacher.page, "professor_aee");
    await teacher.page.goto(`${BASE}/privacidade`, { waitUntil: "networkidle2" });
    check("privacidade: a Central é da gestão", new URL(teacher.page.url()).pathname === "/", teacher.page.url());
    const errors = [visitor, network, family, school, teacher].flatMap((session) => session.errors);
    check("privacidade: sem erros de cliente", errors.length === 0, errors.join("; "));
    for (const session of [visitor, network, family, school, teacher]) await session.ctx.close();
  });

  await section("implantação: planilha de escolas e o que falta em cada uma", async () => {
    const NEW_SCHOOL = "EMEF Roteiro Novo";
    const { ctx, page, errors } = await newSession();
    await login(page, "secretaria");
    await page.goto(`${BASE}/cadastros`, { waitUntil: "networkidle2" });
    check("implantação: Escolas e turmas leva ao roteiro e à planilha", Boolean(await page.$('a[href="/cadastros/implantacao"]')) && Boolean(await page.$('a[href="/cadastros/importar"]')));
    const sheet = join(mkdtempSync(join(tmpdir(), "escolas-")), "escolas.csv");
    writeFileSync(sheet, `nome;regiao;inep\n${DEMO_SCHOOL};Sede;\n${NEW_SCHOOL};Zona rural;21999999\nEMEF Sem Região;;\n`);
    await page.goto(`${BASE}/cadastros/importar`, { waitUntil: "networkidle2" });
    check("implantação: o modelo de escolas baixa em CSV", await page.evaluate(async () => { const response = await fetch("/cadastros/importar/modelo"); return response.headers.get("content-type").startsWith("text/csv") && (await response.text()).includes("nome;regiao;inep"); }));
    await (await page.$('input[type="file"]')).uploadFile(sheet);
    await clickByText(page, "Conferir a planilha");
    await until(page, () => document.body.innerText.includes("Nada foi gravado ainda"), { timeout: 20000 });
    let text = await textOf(page);
    check("implantação: a conferência separa a nova, a que já existe e a com problema", text.includes("1 escola para importar, 1 que já está na plataforma e 1 com problema") && text.includes("região em branco") && text.includes(`${NEW_SCHOOL} · Zona rural · INEP 21999999`), text.slice(0, 600));
    await clickByText(page, "Importar 1 escola");
    await until(page, () => document.body.innerText.includes("1 escola importada"), { timeout: 20000 });
    await page.goto(`${BASE}/cadastros/implantacao`, { waitUntil: "networkidle2" });
    const school = await page.evaluate((name) => {
      const item = [...document.querySelectorAll("[data-escola]")].find((row) => row.textContent.includes(name));
      return item && { summary: item.querySelector("summary").textContent, steps: [...item.querySelectorAll("[data-passo]")].map((step) => [step.dataset.passo, step.querySelector("a")?.getAttribute("href") ?? null]) };
    }, NEW_SCHOOL);
    check("implantação: a escola nova aparece com 0 de 7 e o próximo passo", Boolean(school) && school.summary.includes("0 de 7") && school.summary.includes("Próximo: Conta da gestão ou da coordenação"), JSON.stringify(school));
    check("implantação: na rede, Censo, famílias e autorizações ficam com a escola", school?.steps.filter(([, href]) => !href).map(([key]) => key).join() === "censo,familias,autorizacoes", JSON.stringify(school?.steps));
    check("implantação: a rede vê quantas prontas, em andamento e paradas", /Escolas prontas[\s\S]*Em andamento[\s\S]*Ainda não começaram/.test(await textOf(page)));
    check("implantação: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const own = await newSession();
    await login(own.page, "coordenacao");
    await own.page.goto(`${BASE}/cadastros/implantacao`, { waitUntil: "networkidle2" });
    text = await textOf(own.page);
    check("implantação: a coordenação vê só a própria escola, com o Censo já aplicado", text.includes(DEMO_SCHOOL) && !text.includes(NEW_SCHOOL) && /Arquivo do Censo\s*Aplicado em/.test(text), text.slice(0, 500));
    await own.page.goto(`${BASE}/cadastros/importar`, { waitUntil: "networkidle2" });
    check("implantação: importar escolas é só da Secretaria", new URL(own.page.url()).pathname === "/cadastros");
    await own.ctx.close();
    const teacher = await newSession();
    await login(teacher.page, "professor_sala");
    await teacher.page.goto(`${BASE}/cadastros/implantacao`, { waitUntil: "networkidle2" });
    check("implantação: o professor não abre", new URL(teacher.page.url()).pathname === "/");
    await teacher.ctx.close();
  });

  await section("contas em lote: planilha, carta de acesso de uso único e acesso da família pela ficha", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "coordenacao");
    const FAMILY_LINK = 'a[href^="/usuarios/nova?perfil=familia"]';
    await page.goto(`${BASE}/estudantes`, { waitUntil: "networkidle2" });
    const raviHref = await page.evaluate((name) => [...document.querySelectorAll("main a[data-student-link]")].find((link) => link.textContent.includes(name))?.getAttribute("href"), RAVI);
    await page.goto(`${BASE}${raviHref}`, { waitUntil: "networkidle2" });
    const giveAccess = await page.evaluate((selector) => document.querySelector(selector)?.getAttribute("href") ?? "", FAMILY_LINK);
    check("contas: a ficha de quem não tem família na plataforma oferece o acesso", giveAccess.endsWith(`estudante=${raviHref.split("/")[2]}`), giveAccess);
    await page.goto(`${BASE}${giveAccess}`, { waitUntil: "networkidle2" });
    const form = await page.evaluate(() => ({ role: document.querySelector('select[name="role"]')?.value, checked: [...document.querySelectorAll('input[name="studentIds"]:checked')].map((box) => box.value) }));
    check("contas: o formulário abre com o perfil e o estudante marcados", form.role === "familia" && form.checked.join() === raviHref.split("/")[2], JSON.stringify(form));
    const sheet = join(mkdtempSync(join(tmpdir(), "contas-")), "contas.csv");
    const TEACHER = { name: "Teresa Planilha", email: "teresa.planilha@escola.exemplo.br" };
    const RELATIVE = { name: "Rosa Carteira", email: "rosa.carteira@escola.exemplo.br" };
    writeFileSync(sheet, `nome;email;perfil;escola;estudantes\n${TEACHER.name};${TEACHER.email};Professora do AEE;;\n${RELATIVE.name};${RELATIVE.email};Família;;${RAVI}\nOutra Pessoa;${DEMO_ACCOUNTS.professor_sala.email};apoio;;\nSem Permissão;sem@escola.exemplo.br;Secretaria de Educação;;\n`);
    await page.goto(`${BASE}/usuarios/importar`, { waitUntil: "networkidle2" });
    await (await page.$('input[type="file"]')).uploadFile(sheet);
    await clickByText(page, "Conferir a planilha");
    await until(page, () => document.body.innerText.includes("Nada foi gravado ainda"), { timeout: 20000 });
    let text = await textOf(page);
    check("contas: a conferência separa as novas, a que já existe e a que a escola não pode criar", text.includes("2 contas para importar, 1 que já está na plataforma e 1 com problema") && text.includes("você não cria contas de Secretaria de Educação"), text.slice(0, 700));
    await clickByText(page, "Importar 2 contas");
    await until(page, () => document.body.innerText.includes("2 contas criadas"), { timeout: 20000 });
    await clickByText(page, "Gerar as cartas de acesso", "a");
    await until(page, () => location.pathname === "/usuarios/convites" && document.querySelector('input[name="ids"]'), { timeout: 20000 });
    const pick = (names) => page.evaluate((wanted) => {
      const boxes = [...document.querySelectorAll('input[name="ids"]')];
      for (const box of boxes) if (box.checked !== wanted.some((name) => box.closest("label").textContent.includes(name))) box.click();
      return boxes.filter((box) => box.checked).length;
    }, names);
    check("contas: as novas já vêm marcadas para receber a carta", await page.evaluate((names) => names.every((name) => [...document.querySelectorAll('input[name="ids"]:checked')].some((box) => box.closest("label").textContent.includes(name))), [TEACHER.name, RELATIVE.name]));
    await pick([TEACHER.name, RELATIVE.name]);
    const letters = async () => {
      await clickByText(page, "Gerar ");
      await until(page, () => document.querySelector("[data-carta]"), { timeout: 20000 });
      return page.$$eval("[data-carta]", (items) => items.map((item) => ({ text: item.innerText, qr: Boolean(item.querySelector("svg")), url: /https?:\S+\/convite\/\S+/.exec(item.innerText)?.[0] ?? "" })));
    };
    const first = await letters();
    check("contas: uma carta por pessoa, com nome, e-mail, QR e endereço", first.length === 2 && first.every((letter) => letter.qr && letter.url) && first.some((letter) => letter.text.includes(TEACHER.email)), JSON.stringify(first.map((letter) => letter.text.slice(0, 120))));
    const path = (letter) => new URL(letter.url).pathname;
    const oldPath = path(first.find((letter) => letter.text.includes(TEACHER.email)));
    await page.goto(`${BASE}/usuarios/convites`, { waitUntil: "networkidle2" });
    check("contas: os endereços não aparecem de novo", !(await page.content()).includes("/convite/"));
    await pick([TEACHER.name]);
    const teacherPath = path((await letters())[0]);

    const guest = await newSession();
    await guest.page.goto(`${BASE}${oldPath}`, { waitUntil: "networkidle2" });
    check("contas: a carta nova cancela a anterior", (await textOf(guest.page)).includes("Esta carta não vale mais"));
    await guest.page.goto(`${BASE}${teacherPath}`, { waitUntil: "networkidle2" });
    check("contas: a carta abre sem entrar e cumprimenta pelo nome", (await textOf(guest.page)).includes("Olá, Teresa"));
    await fill(guest.page, 'input[name="password"]', "girassol no patio azul");
    await fill(guest.page, 'input[name="confirm"]', "girassol no patio azul");
    await clickByText(guest.page, "Salvar a senha");
    await guest.page.waitForFunction(() => location.pathname === "/login", { timeout: 20000 });
    check("contas: senha criada, a pessoa vai para a entrada", (await textOf(guest.page)).includes("Senha criada."));
    await guest.page.goto(`${BASE}${teacherPath}`, { waitUntil: "networkidle2" });
    check("contas: a carta vale uma vez só", (await textOf(guest.page)).includes("Esta carta já foi usada"));
    await guest.page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    await fill(guest.page, 'input[name="email"]', TEACHER.email);
    await fill(guest.page, 'input[name="password"]', "girassol no patio azul");
    await clickExact(guest.page, "Entrar");
    await guest.page.waitForFunction(() => location.pathname !== "/login", { timeout: 20000 });
    check("contas: entra com a senha que criou", !new URL(guest.page.url()).pathname.startsWith("/login/nova-senha"), guest.page.url());
    check("contas: sem erros de cliente (convite)", guest.errors.length === 0, guest.errors.join("; "));
    await guest.ctx.close();

    await page.goto(`${BASE}/usuarios/convites`, { waitUntil: "networkidle2" });
    check("contas: quem já tem senha sai da lista de cartas", !(await textOf(page)).includes(TEACHER.name) && (await textOf(page)).includes(RELATIVE.name));

    await page.goto(`${BASE}${raviHref}`, { waitUntil: "networkidle2" });
    check("contas: com a família já na plataforma, a ficha não oferece mais o acesso", Boolean(await page.$(`a[href="${raviHref}/cadastro"]`)) && !(await page.$(FAMILY_LINK)));
    check("contas: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });

  await section("vlibras", async () => {
    const { ctx, page, errors } = await newSession();
    const sent = [];
    const analytics = [];
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST" };
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("traducao2.vlibras.gov.br")) {
        if (request.method() === "POST") sent.push(request.postData() ?? "");
        return request.respond({ status: 200, contentType: "text/plain", headers: cors, body: "ESTUDANTE" });
      }
      if (url.includes("posthog.com")) { analytics.push(url); return request.abort(); }
      return request.continue();
    });
    await login(page, "professor_aee");
    await page.goto(`${BASE}${danteHref}`, { waitUntil: "networkidle2" });
    warn("vlibras: botão de Libras na tela", await appears(page, "#vlibras-access-wrapper", 30000), "o widget vem do servidor do governo (rede, NEXT_PUBLIC_VLIBRAS)");
    const birth = isoToBr(DEMO_STUDENTS.dante.birthDate);
    const reply = await page.evaluate(async (text) => {
      const response = await fetch("https://traducao2.vlibras.gov.br/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      return { status: response.status, text: await response.text() };
    }, `${DANTE} e a mãe, Carla, na ${DEMO_SCHOOL}. CPF 111.222.333-44, nascido em ${birth}.`);
    const body = sent.at(-1) ?? "";
    check("vlibras: o texto chega ao tradutor sem nome, CPF, data e escola", reply.status === 200 && reply.text === "ESTUDANTE" && body.includes("o estudante") && ![...DANTE.split(" "), "Carla", "Maria Firmina", "111.222", birth].some((part) => body.includes(part)), body);
    const statistics = await page.evaluate(async () => (await fetch("https://us.i.posthog.com/e/", { method: "POST", body: "{}" })).status);
    check("vlibras: a estatística de uso (PostHog) não sai", statistics === 204 && analytics.length === 0, `${statistics} ${analytics.length}`);
    const review = await page.evaluate(async () => (await fetch("https://traducao2.vlibras.gov.br/review", { method: "POST", body: "{}" })).status);
    check("vlibras: outros pedidos ao tradutor são bloqueados", review === 403 && sent.length === 1, `${review} ${sent.length}`);
    const elsewhere = await page.evaluate(async () => (await fetch("https://exemplo.com/coleta", { method: "POST", body: "texto" })).status);
    check("vlibras: envio de dados a outro site é bloqueado (fechado por padrão)", elsewhere === 403, String(elsewhere));
    const inUrl = await page.evaluate(async () => (await fetch("https://exemplo.com/coleta?texto=Dante")).status);
    check("vlibras: texto no endereço de um GET a outro site também é bloqueado", inUrl === 403, String(inUrl));
    const served = await fetch(`${VLIBRAS_ROOT}/vlibras-plugin.js`, { method: "HEAD", redirect: "manual" }).then((response) => response.headers.get("location") ?? "", () => "sem rede");
    warn(`vlibras: o governo trocou a versão do widget (conferida: ${VLIBRAS_CHECKED_VERSION}); confira de novo src/lib/vlibras-core.ts`, served.includes(`@v${VLIBRAS_CHECKED_VERSION}/`), served);
    check("vlibras: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();

    const family = await newSession();
    await login(family.page, "familia");
    const familyText = await family.page.evaluate(async (text) => (await (await fetch("/api/libras/anonimizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) })).json()).text, `${DANTE_FIRST} e ${RAVI}`);
    check("vlibras: a família só tem trocados os nomes que já vê", familyText === `o estudante e ${RAVI}`, familyText);
    await family.ctx.close();
    const visitor = await newSession();
    await visitor.page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
    const visitorText = await visitor.page.evaluate(async (text) => (await (await fetch("/api/libras/anonimizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) })).json()).text, `${DANTE}, ${isoToBr(DEMO_STUDENTS.dante.birthDate)}`);
    check("vlibras: sem sessão, troca só documentos, datas e contatos", visitorText === `${DANTE}, (informação omitida)`, visitorText);
    await visitor.ctx.close();
  });

  await section("carteirinha", async () => {
    const family = await newSession();
    const childId = new URL(await login(family.page, "familia")).pathname.split("/").pop();
    const aee = await newSession();
    await login(aee.page, "professor_aee");
    const cardPage = `${BASE}/estudantes/${childId}/carteirinha`;
    await aee.page.goto(cardPage, { waitUntil: "networkidle2" });
    check("carteirinha: sem autorização da família, a equipe não faz", (await textOf(aee.page)).includes("ainda não autorizou a carteirinha"));

    await family.page.goto(`${BASE}/familia/${childId}/privacidade`, { waitUntil: "networkidle2" });
    await clickByText(family.page, "Autorizar: Carteirinha digital");
    check("carteirinha: autorizar cria a carteirinha (em Privacidade e acessos)", await appears(family.page, "#carteirinha", 15000));
    await family.page.click('input[name="mostrarComoAjudar"]');
    await family.page.click('input[name="mostrarContato"]');
    await family.page.$eval("#contato-telefone", (input) => { input.value = ""; });
    await family.page.type("#contato-telefone", "11987654321");
    await family.page.select("#contato-parentesco", "Mãe");
    await clickByText(family.page, "Salvar a carteirinha");
    await until(family.page, () => document.body.innerText.includes("Carteirinha atualizada"), { timeout: 15000 });
    const familyCard = await family.page.$eval("#carteirinha", (card) => card.innerText);
    check("carteirinha: a família vê o verso e o contato que escolheu", familyCard.includes("Como me ajudar") && familyCard.includes("Em emergência") && familyCard.includes("(11) 98765-4321"), familyCard.slice(0, 300));
    check("carteirinha: sem diagnóstico no cartão", !/autis|TEA|CID|laudo|diagn/i.test(familyCard));
    check("carteirinha: o parentesco salvo continua no formulário", (await family.page.$eval("#contato-parentesco", (select) => select.value)) === "Mãe");

    const photoFile = join(tmpdir(), `carteirinha-${Date.now()}.png`);
    writeFileSync(photoFile, await aee.page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 160, height: 200 } }));
    await aee.page.goto(cardPage, { waitUntil: "networkidle2" });
    await (await aee.page.$("#carteirinha-foto")).uploadFile(photoFile);
    await until(aee.page, () => !document.body.innerText.includes("Preparando a foto"), { timeout: 15000 });
    await clickByText(aee.page, "Enviar a foto");
    await until(aee.page, () => document.body.innerText.includes("Foto salva"), { timeout: 15000 });
    unlinkSync(photoFile);
    await aee.page.goto(cardPage, { waitUntil: "networkidle2" });
    const photo = await aee.page.evaluate(async () => {
      const img = document.querySelector('.id-card img[alt^="Foto de"]');
      if (!img) return null;
      const response = await fetch(img.getAttribute("src"));
      return { status: response.status, type: response.headers.get("content-type"), cache: response.headers.get("cache-control"), loaded: img.naturalWidth > 0 };
    });
    check("carteirinha: a foto aparece, sem cache público", photo?.loaded && photo.status === 200 && photo.type === "image/jpeg" && photo.cache === "private, no-store", JSON.stringify(photo));
    const qrPath = await aee.page.$eval("[data-qr-path]", (el) => el.getAttribute("data-qr-path"));
    check("carteirinha: QR com código aleatório", qrPath?.startsWith("/c/") && CARD_TOKEN_PATTERN.test(qrPath.slice(3)) && await aee.page.$eval("[data-qr-path] svg", (svg) => svg.querySelectorAll("path").length > 0), qrPath);
    const photoPath = await aee.page.$eval('.id-card img[alt^="Foto de"]', (img) => img.getAttribute("src"));
    const therapist = await newSession();
    await login(therapist.page, "terapeuta");
    check("carteirinha: o terapeuta não vê a foto", (await therapist.page.evaluate(async (src) => (await fetch(src)).status, photoPath)) === 404);
    await therapist.ctx.close();

    const reader = await newSession();
    await reader.page.goto(`${BASE}${qrPath}`, { waitUntil: "networkidle2" });
    const gate = await textOf(reader.page);
    check("carteirinha: o QR sem login leva à entrada, sem dados do estudante", reader.page.url().endsWith("/login") && gate.includes("Você leu o código de uma carteirinha") && !gate.includes(DANTE_FIRST), reader.page.url());
    const landed = await login(reader.page, "professor_sala");
    check("carteirinha: depois do login, o professor cai na ficha do estudante", landed.includes(`/estudantes/${childId}`), landed);
    await reader.page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    check("carteirinha: depois de usado, o código não fica guardado", new URL(reader.page.url()).pathname === "/", reader.page.url());
    await aee.page.goto(cardPage, { waitUntil: "networkidle2" });
    await clickByText(aee.page, "Gerar código novo");
    await until(aee.page, (old) => document.querySelector("[data-qr-path]")?.getAttribute("data-qr-path") !== old, { timeout: 15000 }, qrPath);
    await reader.page.goto(`${BASE}${qrPath}`, { waitUntil: "networkidle2" });
    check("carteirinha: código trocado não abre mais", reader.page.url().endsWith("/carteirinha/inativa") && !(await textOf(reader.page)).includes(DANTE_FIRST), reader.page.url());
    await reader.ctx.close();

    await family.page.goto(`${BASE}/familia/${childId}/privacidade`, { waitUntil: "networkidle2" });
    const history = await family.page.evaluate(() => { document.querySelectorAll("details").forEach((d) => { d.open = true; }); return document.body.innerText; });
    check("carteirinha: a leitura do QR entra no histórico da família", /visualizou · [^\n]*Código QR da carteirinha/.test(history) && /enviou · [^\n]*Foto da carteirinha/.test(history), history.slice(history.indexOf("Quem acessou"), history.indexOf("Quem acessou") + 600));
    await clickByText(family.page, "Retirar a autorização: Carteirinha digital");
    await until(family.page, () => !document.querySelector("#carteirinha"), { timeout: 15000 });
    check("carteirinha: retirar a autorização apaga a carteirinha", !(await family.page.$("#carteirinha")) && (await aee.page.evaluate(async (src) => (await fetch(src)).status, photoPath)) === 404);
    check("carteirinha: sem erros de cliente", [...family.errors, ...aee.errors].length === 0, [...family.errors, ...aee.errors].join("; "));
    await family.ctx.close();
    await aee.ctx.close();
  });

  await section("jogos", async () => {
    const { ctx, page, errors } = await newSession();
    await login(page, "professor_aee");
    await page.goto(`${BASE}/jogos`, { waitUntil: "networkidle2" });
    check("jogos: no menu da equipe", await page.evaluate(() => [...document.querySelectorAll("nav a")].some((a) => a.getAttribute("href") === "/jogos")));
    const studentId = await page.evaluate((name) => [...document.querySelectorAll("#jogo-estudante option")].find((o) => o.textContent.includes(name))?.value, firstName(DANTE));
    await page.select("#jogo-estudante", studentId);
    check("jogos: o estudante escolhido fica no endereço", await until(page, (id) => location.search.includes(`estudante=${id}`), { timeout: 5000 }, studentId), page.url());
    const library = await page.evaluate(() => ({
      games: document.querySelectorAll('button[aria-label^="Jogar "]').length,
      fullScreen: [...document.querySelectorAll('form[action^="/jogar/"]')].map((form) => form.querySelector('input[name="estudante"]')?.value),
    }));
    check("jogos: todos os jogos juntos, numa página só", library.games === GAMES.length && library.fullScreen.length === GAMES.filter((game) => game.kind === "tela-cheia").length, JSON.stringify(library));
    check("jogos: os de tela cheia levam o estudante escolhido", library.fullScreen.every((id) => id === studentId), JSON.stringify(library.fullScreen));

    await page.evaluate(() => document.querySelector('input[name="game-level"][value="facil"]').click());
    await page.click("#play-encontre");
    await hasButton(page, "Ver uma pista");
    const findRounds = gameById("encontre").rounds;
    for (let round = 0; round < findRounds; round += 1) {
      const last = round === findRounds - 1;
      await clickByText(page, "Ver uma pista");
      await appears(page, "[data-hint]", 5000);
      if (round === 0) {
        await page.evaluate(() => [...document.querySelectorAll('section[aria-label^="Partida"] button[aria-pressed]')].find((b) => !b.dataset.hint && !b.textContent.includes("pista"))?.click());
        await appears(page, "[data-selected]", 5000);
      }
      await page.click("[data-hint]");
      await hasButton(page, last ? "Concluir partida" : "Próxima descoberta");
      await clickByText(page, last ? "Concluir partida" : "Próxima descoberta");
      if (!last) await hasButton(page, "Ver uma pista");
    }
    const registerLabel = `Registrar a aula de ${firstName(DANTE)}`;
    check("jogos: fotografias com o registro da aula no fim", await until(page, (label) => document.body.innerText.includes(label), { timeout: 10000 }, registerLabel));
    await clickByText(page, "Registrar a aula");
    check("jogos: registra a aula do jogo de fotografias", await until(page, () => document.body.innerText.includes("Aula registrada"), { timeout: 15000 }));

    await page.goto(`${BASE}/jogar/memoria?estudante=${studentId}&nivel=facil&tema=animais`, { waitUntil: "networkidle2" });
    await clickByText(page, "Dica");
    const pics = await page.$$eval("[data-pic]", (cards) => cards.map((card) => card.getAttribute("data-pic")));
    const pairs = new Set(pics).size;
    const firstOther = pics.findIndex((pic) => pic !== pics[0]);
    const cards = await page.$$("[data-pic]");
    await cards[0].click();
    await cards[firstOther].click();
    await until(page, (total) => document.querySelectorAll('[data-pic][aria-label^="Carta "]').length === total, { timeout: 5000 }, pics.length);
    for (const pic of [...new Set(pics)]) {
      const [first, second] = await page.$$(`[data-pic="${pic}"]`);
      await first.click();
      await until(page, (key) => !document.querySelector(`[data-pic="${key}"]`)?.getAttribute("aria-label").startsWith("Carta "), { timeout: 5000 }, pic);
      await second.click();
      await until(page, (key) => [...document.querySelectorAll(`[data-pic="${key}"]`)].every((card) => card.getAttribute("aria-label").endsWith("par encontrado")), { timeout: 5000 }, pic);
    }
    await until(page, () => document.body.innerText.includes("Você terminou"), { timeout: 10000 });
    const summary = await textOf(page);
    check("jogos: memória até o fim, com a dica e o erro no resumo", summary.includes(`${pairs} de ${pairs} pares`) && summary.includes("1 dica") && summary.includes("1 tentativa a mais"), summary.slice(0, 200));
    await clickByText(page, "Registrar a aula");
    check("jogos: registra a aula no fim", await until(page, () => document.body.innerText.includes("Aula registrada"), { timeout: 15000 }));
    await clickByText(page, "Jogar de novo");
    await until(page, () => location.search.includes("partida="), { timeout: 15000 });
    await settle(page);
    check("jogos: jogar de novo abre uma partida nova", page.url().includes("partida=") && (await textOf(page)).includes(`0 de ${pairs} pares`), page.url());

    await page.goto(`${BASE}/jogar/sequencia?estudante=${studentId}&nivel=facil&rotina=maos`, { waitUntil: "networkidle2" });
    for (let step = 0; await page.$(`[data-step="${step}"]`); step += 1) {
      await page.click(`[data-step="${step}"]`);
      await until(page, (placed) => !document.querySelector(`[data-step="${placed}"]`), { timeout: 5000 }, step);
    }
    check("jogos: sequência da rotina até o fim", await until(page, () => document.body.innerText.includes("Você terminou"), { timeout: 10000 }));

    for (const path of ["associacao?modo=quantidade&nivel=medio", "emocoes?nivel=desafio"]) {
      await page.goto(`${BASE}/jogar/${path.replace("?", `?estudante=${studentId}&`)}`, { waitUntil: "networkidle2" });
      await page.evaluate(() => [...document.querySelectorAll('ul[aria-label="Opções"] button')].find((b) => !b.dataset.answer)?.click());
      await until(page, () => [...document.querySelectorAll('ul[aria-label="Opções"] button')].some((b) => !b.dataset.answer && b.getAttribute("aria-disabled") === "true"), { timeout: 5000 });
      let played = 0;
      while (played < 20 && !(await textOf(page)).includes("Você terminou")) {
        await page.click('[data-answer="sim"]:not([aria-disabled])');
        played += 1;
        await until(page, () => document.body.innerText.includes("Você terminou") || Boolean(document.querySelector('[data-answer="sim"]:not([aria-disabled])')), { timeout: 5000 });
      }
      const end = await textOf(page);
      check(`jogos: ${path.split("?")[0]} até o fim, com cada rodada e o erro contados`, end.includes(`${played} de ${played} rodadas`) && end.includes("1 tentativa a mais"), end.slice(0, 160));
    }

    await page.goto(`${BASE}/estudantes/${studentId}/diario`, { waitUntil: "networkidle2" });
    // Cada registro é uma linha que abre: o texto do jogo fica no corpo, fechado até a pessoa abrir.
    const diary = await page.evaluate(() => document.querySelector("#historico-registros")?.textContent ?? "");
    check("jogos: o registro aparece em Registro", diary.includes(gameNote(gameById("memoria"), "facil", "Animais", { done: pairs, total: pairs, hints: 1, retries: 1 })));
    check("jogos: o registro do jogo de fotografias também", diary.includes(gameNote(gameById("encontre"), "facil", null, { done: findRounds, total: findRounds, hints: findRounds, retries: 1 })), diary.slice(0, 300));

    await page.goto(`${BASE}/jogar/emocoes?nivel=facil`, { waitUntil: "networkidle2" });
    const alone = await textOf(page);
    check("jogos: tela cheia sem estudante", page.url().includes("/jogar/emocoes") && alone.includes("Emoções") && ![DANTE_FIRST, RAVI_FIRST].some((name) => alone.includes(`com ${name}`)) && !alone.includes("Registrar a aula"), page.url());
    const family = await newSession();
    await login(family.page, "familia");
    await family.page.goto(`${BASE}/jogar/memoria?estudante=${studentId}`, { waitUntil: "networkidle2" });
    check("jogos: fora do alcance da família", !family.page.url().includes("/jogar/"), family.page.url());
    await family.ctx.close();
    check("jogos: sem erros de cliente", errors.length === 0, errors.join("; "));
    await ctx.close();
  });
}

await browser.close();
process.exit(finish());
