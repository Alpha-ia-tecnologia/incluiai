// Proposta visual da interface do IncluiEdu: gera proposta-visual.html e o PDF.
// Uso (na raiz do educa-especial): node docs/proposta-visual/fonte/gerar.mjs [pasta-para-previas-png]
// Cores, fonte (Noto Sans) e ícones (lucide-react) são os mesmos da plataforma.
import { writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const PASTA = resolve(AQUI, "..");
const RAIZ = resolve(PASTA, "../..");
const require = createRequire(join(RAIZ, "package.json"));
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const L = require("lucide-react");

// ---------------------------------------------------------------- utilidades
const I = (nome, tam = 18) => {
  const C = L[nome];
  if (!C) throw new Error(`ícone inexistente: ${nome}`);
  return renderToStaticMarkup(React.createElement(C, { size: tam, strokeWidth: 2, "aria-hidden": "true" }));
};
const TAM = { sm: 16, "": 18, lg: 20 };
function btn(rotulo, { v = "primary", s = "", icon, fim, so = false, extra = "", k } = {}) {
  const t = TAM[s];
  return `<button type="button" class="btn ${v} ${s} ${so ? "icon" : ""} ${extra}"${so ? ` aria-label="${rotulo}"` : ""}${k ? ` data-k="${k}"` : ""}>${icon ? I(icon, t) : ""}${so ? "" : `<span>${rotulo}</span>`}${fim ? I(fim, t) : ""}</button>`;
}
const SIT = {
  done: ["CircleCheck", "Concluído"], doing: ["CircleDot", "Em andamento"], todo: ["CircleDashed", "A fazer"],
  soon: ["Clock", "Vence em breve"], late: ["CircleAlert", "Vencido"], warn: ["TriangleAlert", "Atenção"],
  lock: ["Lock", "Restrito"], off: ["Ban", "Desativado"], info: ["Info", "Informação"], ok: ["CircleCheck", "Em dia"],
};
const st = (k, texto) => `<span class="st ${k}">${I(SIT[k][0], 14)}<span>${texto ?? SIT[k][1]}</span></span>`;
const av = (ini, tom = "sky", tam = "") => `<span class="av ${tom} ${tam}" aria-hidden="true">${ini}</span>`;
const kbd = (t) => `<kbd>${t}</kbd>`;

// Degraus de apoio (assinatura da plataforma): cada aula é um quadrado; a altura é o nível de apoio.
function degraus(colunas, { meta = 3, cel = 8, gap = 2 } = {}) {
  const p = cel + gap, w = colunas.length * p - gap, h = 6 * p - gap;
  let s = `<svg class="degraus" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">`;
  colunas.forEach((c, i) => {
    const x = i * p;
    for (let n = 0; n < 6; n++) {
      const y = (5 - n) * p;
      if (n !== c.n) s += `<circle cx="${x + cel / 2}" cy="${y + cel / 2}" r="${cel > 10 ? 1.3 : 0.9}" fill="#9fb3bf"/>`;
    }
    const y = (5 - c.n) * p, cor = c.n >= meta ? "#23703f" : "#06243a", r = cel > 10 ? 3 : 2;
    if (c.p === "r") s += `<rect x="${x + 0.75}" y="${y + 0.75}" width="${cel - 1.5}" height="${cel - 1.5}" rx="${r}" fill="#fff" stroke="${cor}" stroke-width="1.5"/>`;
    else if (c.p === "m") s += `<rect x="${x + 0.75}" y="${y + 0.75}" width="${cel - 1.5}" height="${cel - 1.5}" rx="${r}" fill="#fff" stroke="${cor}" stroke-width="1.5"/><rect x="${x}" y="${y + cel / 2}" width="${cel}" height="${cel / 2}" rx="${r}" fill="${cor}"/>`;
    else s += `<rect x="${x}" y="${y}" width="${cel}" height="${cel}" rx="${r}" fill="${cor}"/>`;
  });
  const ym = (5 - meta) * p + cel + gap / 2 - p;
  s += `<line x1="0" x2="${w}" y1="${ym + p}" y2="${ym + p}" stroke="#4a6577" stroke-width="1" stroke-dasharray="2 2"/>`;
  return s + "</svg>";
}
const DG = {
  ravi: [{ n: 1 }, { n: 1, p: "m" }, { n: 2 }, { n: 1, p: "r" }, { n: 2 }, { n: 2, p: "m" }, { n: 3 }, { n: 2 }],
  dante: [{ n: 1 }, { n: 2 }, { n: 2 }, { n: 3 }, { n: 3, p: "m" }, { n: 3 }, { n: 4 }, { n: 4 }],
  arthur: [{ n: 0 }, { n: 1 }, { n: 1, p: "m" }, { n: 1 }, { n: 2 }, { n: 2 }, { n: 2, p: "m" }, { n: 2 }],
  ravi12: [{ n: 0 }, { n: 1 }, { n: 1 }, { n: 1, p: "m" }, { n: 1, p: "m" }, { n: 2 }, { n: 1, p: "r" }, { n: 2 }, { n: 2 }, { n: 2, p: "m" }, { n: 3 }, { n: 2 }],
  ravi12b: [{ n: 2 }, { n: 2 }, { n: 3 }, { n: 3 }, { n: 3, p: "m" }, { n: 4 }, { n: 3 }, { n: 4 }, { n: 4 }, { n: 4, p: "m" }, { n: 5 }, { n: 4 }],
};
const etapa = (feitas, rotulo, { total = false } = {}) => `<span class="etapa"><span class="seg" role="img" aria-label="Etapa ${feitas + (feitas < 6 ? 1 : 0)} de 6">${Array.from({ length: 6 }, (_, i) => `<i class="${i < feitas ? "on" : i === feitas ? "cur" : ""}"></i>`).join("")}</span><span>${total ? `<b>${feitas + (feitas < 6 ? 1 : 0)} de 6</b> · ` : ""}${rotulo}</span></span>`;

// ---------------------------------------------------------------- moldura da plataforma
const NAV = {
  aee: {
    grupos: [
      ["Dia a dia", [["House", "Início"], ["Users", "Estudantes"], ["Layers", "Planejamento DUA"], ["CalendarDays", "Calendário inclusivo"]]],
      ["Materiais", [["Library", "Banco de recursos"], ["Shapes", "Jogos educativos"]]],
      ["Acompanhamento", [["ChartColumn", "Painel de indicadores"], ["FolderCheck", "Dossiê de evidências"]]],
    ],
    rodape: [["Route", "Minha jornada"], ["CircleHelp", "Ajuda"]],
    pessoa: ["B", "Beatriz", "Prof.ª do AEE"],
  },
  coord: {
    grupos: [
      ["Dia a dia", [["House", "Início"], ["Users", "Estudantes"], ["CalendarDays", "Calendário inclusivo"]]],
      ["Acompanhamento", [["ChartColumn", "Painel de indicadores"], ["FolderCheck", "Dossiê de evidências"], ["Library", "Banco de recursos"]]],
      ["Gestão da rede", [["ClipboardList", "Censo Escolar"], ["School", "Escolas e turmas"], ["UserCog", "Pessoas e acessos"], ["Settings", "Configurações"]]],
    ],
    rodape: [["CircleHelp", "Ajuda"]],
    pessoa: ["AC", "Ana Costa", "Coordenação"],
  },
};
function rail(perfil, ativo, recolhido) {
  const n = NAV[perfil];
  const item = ([ic, rot]) => `<a href="#" class="nav-i ${rot === ativo ? "on" : ""}"${rot === ativo ? ' aria-current="page"' : ""}${recolhido ? ` aria-label="${rot}"` : ""}>${I(ic, 20)}${recolhido ? "" : `<span>${rot}</span>`}</a>`;
  return `<nav class="rail ${recolhido ? "mini" : ""}" aria-label="Menu principal" data-k="rail">
    <div class="logo">${I("Sprout", recolhido ? 28 : 30)}${recolhido ? "" : "<span>IncluiEdu</span>"}</div>
    ${n.grupos.map(([g, itens], i) => `<div class="grp" data-k="grp-${i}">${recolhido ? '<span class="grp-sep"></span>' : `<span class="grp-t">${g}</span>`}${itens.map(item).join("")}</div>`).join("")}
    <div class="rail-pe">${n.rodape.map(item).join("")}<a href="#" class="nav-i" data-k="recolher"${recolhido ? ' aria-label="Abrir menu"' : ""}>${I(recolhido ? "PanelLeftOpen" : "PanelLeftClose", 20)}${recolhido ? "" : "<span>Recolher menu</span>"}</a></div>
  </nav>`;
}
function topo(perfil, caminho) {
  const [ini, nome, papel] = NAV[perfil].pessoa;
  const cam = caminho.map((c, i) => i === caminho.length - 1 ? `<span aria-current="page">${c}</span>` : `<a href="#">${c}</a>${I("ChevronRight", 14)}`).join("");
  return `<header class="top">
    <nav class="crumbs" aria-label="Caminho" data-k="crumbs">${cam}</nav>
    <div class="top-r">
      <button type="button" class="search" data-k="search">${I("Search", 16)}<span>Buscar estudante ou ação</span>${kbd("Ctrl K")}</button>
      ${btn("Assistente", { v: "secondary", s: "sm", icon: "Sparkles", k: "assist" })}
      <button type="button" class="btn quiet sm icon bell" aria-label="Avisos (2 novos)">${I("Bell", 16)}<span class="dot"></span></button>
      <button type="button" class="user" data-k="user">${av(ini, "navy", "sm")}<span class="user-t"><b>${nome}</b><small>${papel}</small></span>${I("ChevronDown", 16)}</button>
    </div>
  </header>`;
}
function tela({ perfil = "aee", ativo, caminho, corpo, h = 860, recolhido = false, sobre = "" }) {
  return `<div class="app" style="height:${h}px">
    <div class="frame">
      ${rail(perfil, ativo, recolhido)}
      <div class="main">${topo(perfil, caminho)}<div class="content">${corpo}</div></div>
    </div>
    <div class="stripe" aria-hidden="true"><i></i><i></i><i></i></div>
    ${sobre}
  </div>`;
}
const cab = (titulo, lede, acoes = "") => `<div class="ph"><div><div class="ph-t">${titulo}</div>${lede ? `<p class="ph-l">${lede}</p>` : ""}</div><div class="ph-a" data-k="acoes">${acoes}</div></div>`;

// ---------------------------------------------------------------- telas
const SEM = '<span class="muted">—</span>';
const ESTUDANTES = [
  ["RA", "rose", "Ravi Almeida", "9 anos · 4º ano C", etapa(4, "Registro"), degraus(DG.ravi), st("late", "31 dias sem registro"), "01/11", btn("Registrar aula", { v: "quiet", s: "sm", icon: "NotebookPen", k: "acao-linha" })],
  ["DO", "teal", "Dante Oliveira", "7 anos · 2º ano B", etapa(6, "Evolução"), degraus(DG.dante), st("soon", "4 sugestões novas"), "10/11", btn("Revisar sugestões", { v: "quiet", s: "sm", icon: "Puzzle" })],
  ["MC", "peach", "Miguel Costa", "12 anos · 7º ano C", etapa(1, "Plano"), SEM, st("doing", "Plano em elaboração"), "", btn("Continuar plano", { v: "quiet", s: "sm", icon: "Target" })],
  ["SL", "sage", "Sofia Lima", "9 anos · 3º ano B", etapa(2, "Como aprende"), SEM, st("doing", "Perfil em elaboração"), "", btn("Continuar perfil", { v: "quiet", s: "sm", icon: "Lightbulb" })],
  ["LS", "sky", "Lara Souza", "8 anos · 2º ano B", etapa(0, "Estudo de caso"), SEM, st("todo", "Estudo de caso"), "", btn("Fazer estudo de caso", { v: "quiet", s: "sm", icon: "FileSearch" })],
  ["DR", "rose", "Davi Rocha", "6 anos · 1º ano A", etapa(0, "Estudo de caso"), SEM, st("todo", "Estudo de caso"), "", btn("Fazer estudo de caso", { v: "quiet", s: "sm", icon: "FileSearch" })],
  ["HM", "teal", "Helena Martins", "10 anos · 5º ano A", etapa(3, "Atividade"), SEM, st("ok"), "28/11", btn("Preparar atividade", { v: "quiet", s: "sm", icon: "Puzzle" })],
  ["AP", "peach", "Arthur Pereira", "11 anos · 6º ano A", etapa(4, "Registro"), degraus(DG.arthur), st("ok"), "02/12", btn("Registrar aula", { v: "quiet", s: "sm", icon: "NotebookPen" })],
];
function telaEstudantes() {
  const linhas = ESTUDANTES.map(([ini, tom, nome, meta, et, dg, sit, ult, acao]) => `<tr>
    <td><span class="who">${av(ini, tom)}<span><a href="#" class="who-n">${nome}</a><small>${meta}</small></span></span></td>
    <td>${et}</td><td>${dg}</td><td><span class="sit">${sit}<small>${ult ? `Último registro em ${ult}` : "Nenhum registro ainda"}</small></span></td>
    <td class="acts">${acao}<button type="button" class="btn ghost sm icon" aria-label="Mais ações de ${nome}">${I("Ellipsis", 16)}</button></td></tr>`).join("");
  return tela({
    ativo: "Estudantes", caminho: ["Estudantes"], h: 860,
    corpo: `${cab("Estudantes", "9 estudantes no AEE · EMEF Maria Firmina dos Reis", `${btn("Mais ações", { v: "quiet", so: true, icon: "Ellipsis" })}${btn("Importar planilha", { v: "quiet", icon: "FileUp" })}${btn("Novo estudante", { icon: "Plus" })}`)}
      <div class="toolbar" data-k="filtros">
        <label class="field search-f">${I("Search", 16)}<input type="text" value="" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"></label>
        <label class="select"><span class="sr">Turma</span><span>Todas as turmas</span>${I("ChevronDown", 16)}</label>
        <label class="select"><span class="sr">Etapa</span><span>Todas as etapas</span>${I("ChevronDown", 16)}</label>
        <span class="chip">Com pendência<button type="button" aria-label="Tirar filtro Com pendência">${I("X", 14)}</button></span>
        <span class="grow"></span>
        <span class="seg-c" role="group" aria-label="Ver como" data-k="vista"><button type="button" class="on" aria-pressed="true">${I("List", 16)}<span>Lista</span></button><button type="button" aria-pressed="false">${I("LayoutGrid", 16)}<span>Cartões</span></button></span>
      </div>
      <table class="tbl fixed">
        <colgroup><col style="width:218px"><col style="width:132px"><col style="width:138px"><col style="width:206px"><col></colgroup>
        <thead><tr><th>Estudante</th><th data-k="th-etapa">Etapa</th><th data-k="th-degraus">Degraus de apoio</th><th data-k="th-sit">Situação ${I("ArrowUpDown", 13)}</th><th><span class="sr">Ações</span></th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
      <div class="tbl-pe"><span>8 de 9 estudantes · ordenados pela situação mais urgente</span><a href="#">Preparar atividade para uma turma inteira ${I("ArrowRight", 14)}</a></div>`,
  });
}

function telaInicio() {
  const pend = [
    ["late", "Sem registro há 31 dias", "Ravi Almeida", "4º ano C · último registro em 01/11", btn("Registrar aula", { v: "quiet", s: "sm", icon: "NotebookPen" })],
    ["soon", "Vence em 2 dias", "4 sugestões de atividade aguardando revisão", "Dante Oliveira · 2º ano B", btn("Revisar", { v: "quiet", s: "sm", icon: "Puzzle" })],
    ["late", "Vencida em 22/11", "Revisão do plano", "Ravi Almeida · 4º ano C", btn("Revisar plano", { v: "quiet", s: "sm", icon: "Target" })],
    ["todo", "A fazer", "Estudo de caso", "Lara Souza e Davi Rocha · 2 estudantes", btn("Abrir lista", { v: "quiet", s: "sm", icon: "Users" })],
  ];
  const datas = [["3", "dez", "Dia Internacional da Pessoa com Deficiência", "Hoje"], ["13", "dez", "Dia Nacional da Pessoa com Deficiência Visual", "Em 10 dias"], ["4", "jan", "Dia Mundial do Braille", "Em 32 dias"]];
  return tela({
    ativo: "Início", caminho: ["Início"], h: 820,
    corpo: `${cab("Início", "Quarta-feira, 3 de dezembro · EMEF Maria Firmina dos Reis", `${btn("Preparar atividade", { v: "secondary", icon: "Puzzle" })}${btn("Registrar aula", { icon: "NotebookPen" })}`)}
      <div class="cols">
        <div class="col-main">
          <section class="box" data-k="pend">
            <div class="box-h"><span class="box-t">Pendências</span><span class="count">4</span><span class="grow"></span><span class="seg-c sm" role="group" aria-label="Filtrar pendências"><button type="button" class="on" aria-pressed="true"><span>Todas</span></button><button type="button" aria-pressed="false"><span>Registro</span></button><button type="button" aria-pressed="false"><span>Plano</span></button><button type="button" aria-pressed="false"><span>Atividade</span></button></span></div>
            <ul class="rows">${pend.map(([k, sit, t, m, a]) => `<li>${st(k, sit)}<span class="rows-t"><b>${t}</b><small>${m}</small></span>${a}</li>`).join("")}</ul>
          </section>
          <section class="box">
            <div class="box-h"><span class="box-t">Últimos registros</span><span class="grow"></span><a href="#" class="lnk">Ver todos ${I("ArrowRight", 14)}</a></div>
            <ul class="rows">
              <li>${degraus(DG.arthur)}<span class="rows-t"><b>Arthur Pereira</b><small>Reconhecerá o próprio nome entre três opções · 02/12</small></span>${st("doing", "Avançando")}</li>
              <li>${degraus(DG.dante)}<span class="rows-t"><b>Dante Oliveira</b><small>Identificará seu nome entre 5 opções · 10/11</small></span>${st("done", "Na meta")}</li>
            </ul>
          </section>
        </div>
        <aside class="col-side">
          <section class="box">
            <div class="box-h"><span class="box-t">Próximas datas</span></div>
            <ul class="dates">${datas.map(([d, m, t, q]) => `<li><span class="date-b"><b>${d}</b><small>${m}</small></span><span><b>${t}</b><small>${q}</small></span></li>`).join("")}</ul>
            <a href="#" class="lnk">${I("CalendarDays", 14)} Abrir calendário inclusivo</a>
          </section>
          <section class="box quiet-box">
            <div class="box-h"><span class="box-t">Primeiros passos</span><span class="grow"></span><span class="muted">2 de 6</span></div>
            <div class="bar"><i style="width:33%"></i></div>
            <p class="small">Próximo: fazer o primeiro estudo de caso.</p>
            <a href="#" class="lnk">Continuar ${I("ArrowRight", 14)}</a>
          </section>
        </aside>
      </div>`,
  });
}

function paleta() {
  const grupo = (t, itens, k) => `<div class="pal-g"${k ? ` data-k="${k}"` : ""}><div class="pal-gt">${t}</div>${itens.map(([ic, txt, meta]) => `<div class="pal-i ${meta === "ativo" ? "on" : ""}">${I(ic, 18)}<span>${txt}</span>${meta === "ativo" ? `<span class="pal-k">Abrir ${kbd("Enter")}</span>` : meta ? `<small>${meta}</small>` : ""}</div>`).join("")}</div>`;
  return `<div class="scrim"></div><div class="palette" role="dialog" aria-label="Busca rápida">
    <div class="pal-in" data-k="busca-in">${I("Search", 20)}<span class="typed">rav</span><span class="caret"></span>${kbd("Esc")}</div>
    ${grupo("Estudantes", [["UserRound", "Ravi Almeida", "ativo"], ["UserRound", "Davi Rocha", "6 anos · 1º ano A"]])}
    ${grupo("Ações", [["NotebookPen", "Registrar aula de Ravi Almeida"], ["Target", "Abrir o plano de Ravi Almeida"], ["Printer", "Imprimir o dossiê de Ravi Almeida"]], "busca-acoes")}
    ${grupo("Páginas", [["ChartColumn", "Painel de indicadores"]])}
    <div class="pal-pe" data-k="busca-teclas"><span>${kbd("↑")}${kbd("↓")} navegar</span><span>${kbd("Enter")} abrir</span><span>${kbd("Esc")} fechar</span></div>
  </div>`;
}
function telaBusca() {
  return tela({
    ativo: "Estudantes", caminho: ["Estudantes"], h: 820, recolhido: true,
    corpo: `${cab("Estudantes", "9 estudantes no AEE · EMEF Maria Firmina dos Reis", `${btn("Importar planilha", { v: "quiet", icon: "FileUp" })}${btn("Novo estudante", { icon: "Plus" })}`)}
      <table class="tbl"><thead><tr><th>Estudante</th><th>Etapa</th><th>Situação</th><th>Último registro</th></tr></thead><tbody>
      ${ESTUDANTES.slice(0, 7).map(([ini, tom, nome, meta, et, , sit, ult]) => `<tr><td><span class="who">${av(ini, tom)}<span><a href="#" class="who-n">${nome}</a><small>${meta}</small></span></span></td><td>${et}</td><td>${sit}</td><td class="num">${ult || "—"}</td></tr>`).join("")}
      </tbody></table>`,
    sobre: paleta(),
  });
}

function telaFicha() {
  const abas = [["LayoutGrid", "Resumo", "", true], ["FileSearch", "Estudo de caso", "done"], ["Target", "Plano", "warn"], ["Lightbulb", "Como aprende", "done"], ["Puzzle", "Atividade", "done"], ["NotebookPen", "Registro", "late"], ["TrendingUp", "Evolução", ""]];
  const marca = { done: ["CircleCheck", "feito"], warn: ["TriangleAlert", "revisão vencida"], late: ["CircleAlert", "atrasado"] };
  return tela({
    ativo: "Estudantes", caminho: ["Estudantes", "Ravi Almeida", "Resumo"], h: 860,
    corpo: `<div class="fh">
        <span class="fh-av" data-k="fh">${av("RA", "rose", "lg")}</span>
        <div class="fh-t"><div class="fh-n">Ravi Almeida ${st("late", "31 dias sem registro")}</div><p class="ph-l">9 anos · 4º ano C · Manhã · EMEF Maria Firmina dos Reis</p></div>
        <div class="ph-a" data-k="acoes">${btn("Mais", { v: "quiet", icon: "Ellipsis", fim: "ChevronDown" })}${btn("Abrir plano", { v: "quiet", icon: "Target" })}${btn("Registrar aula", { icon: "NotebookPen" })}</div>
      </div>
      <nav class="tabs compact" aria-label="Partes da ficha" data-k="abas">${abas.map(([ic, t, m, on]) => `<a href="#" class="tab ${on ? "on" : ""}"${on ? ' aria-current="page"' : ""}${t === "Plano" ? ' data-k="tab-plano"' : ""}>${I(ic, 16)}<span>${t}</span>${m ? `<span class="tab-m ${m}" title="${marca[m][1]}">${I(marca[m][0], 14)}<span class="sr">${marca[m][1]}</span></span>` : ""}</a>`).join("")}<a href="#" class="tab">${I("Ellipsis", 16)}<span>Mais</span>${I("ChevronDown", 14)}</a></nav>
      <div class="cols">
        <div class="col-main">
          <div class="alert warn" data-k="aviso">${I("TriangleAlert", 20)}<div><b>A revisão do plano venceu em 22/11.</b><p>Revise os objetivos para que o painel e o dossiê continuem em dia.</p></div>${btn("Revisar plano", { v: "quiet", s: "sm", icon: "Target" })}</div>
          <section class="box">
            <div class="box-h"><span class="box-t">Objetivos em acompanhamento</span><span class="count">2</span><span class="grow"></span><a href="#" class="lnk">Ver evolução ${I("ArrowRight", 14)}</a></div>
            <div class="obj">
              <div class="obj-t"><b>Lerá e escreverá palavras com sílabas simples do campo semântico do futebol</b>${st("doing", "Avançando")}</div>
              <div class="obj-d">${degraus(DG.ravi12, { cel: 14, gap: 3 })}<dl class="mini-dl"><div><dt>Meta</dt><dd>apoio verbal</dd></div><div><dt>Última aula</dt><dd>01/11 · participou de parte</dd></div><div><dt>Aulas</dt><dd>12 registradas</dd></div></dl></div>
            </div>
            <div class="obj">
              <div class="obj-t"><b>Contará até 20 objetos em situações do dia a dia</b>${st("done", "Na meta")}</div>
              <div class="obj-d">${degraus(DG.ravi12b, { cel: 14, gap: 3 })}<dl class="mini-dl"><div><dt>Meta</dt><dd>apoio verbal</dd></div><div><dt>Última aula</dt><dd>30/10 · participou de toda</dd></div><div><dt>Aulas</dt><dd>12 registradas</dd></div></dl></div>
            </div>
          </section>
        </div>
        <aside class="col-side props" data-k="dados">
          <section><div class="props-t">Dados</div><dl><div><dt>Nascimento</dt><dd>14/03/2017</dd></div><div><dt>Turma</dt><dd>4º ano C · Manhã</dd></div><div><dt>AEE</dt><dd>Terça e quinta, 8h–9h</dd></div></dl></section>
          <section><div class="props-t">Família</div><p class="who">${av("CA", "sage", "sm")}<span><b>Carla Almeida</b><small>Mãe · portal da família ativo</small></span></p></section>
          <section><div class="props-t">Equipe</div><p class="who">${av("B", "navy", "sm")}<span><b>Beatriz</b><small>Professora do AEE</small></span></p><p class="who">${av("M", "sky", "sm")}<span><b>Marcos</b><small>Professor da sala comum</small></span></p></section>
          <section><div class="props-t">Documentos</div><a href="#" class="doc">${I("FileText", 16)}<span>Relatório médico.pdf</span></a><a href="#" class="doc">${I("FileText", 16)}<span>Avaliação pedagógica.pdf</span></a></section>
        </aside>
      </div>`,
  });
}

function telaEstudo() {
  const passos = [["Identificação", "done", true], ["Histórico escolar", "done", true], ["Saúde e desenvolvimento", "cur", true], ["Comunicação", "", true], ["Interesses e potencialidades", ""], ["Barreiras na escola", ""], ["Síntese e encaminhamentos", "", true]];
  return tela({
    ativo: "Estudantes", caminho: ["Estudantes", "Lara Souza", "Estudo de caso"], h: 780,
    corpo: `${cab("Estudo de caso", "Lara Souza · 8 anos · 2º ano B · as partes essenciais bastam para declarar no Censo", `${btn("Imprimir", { v: "quiet", icon: "Printer" })}`)}
      <div class="wiz">
        <ol class="steps" data-k="passos">${passos.map(([t, s, ess], i) => `<li class="${s}">${s === "done" ? `<span class="sn done">${I("Check", 14)}</span>` : `<span class="sn ${s}">${i + 1}</span>`}<span><b>${t}</b><small>${s === "done" ? "Concluída" : s === "cur" ? "Em preenchimento" : ess ? "Essencial" : "Opcional"}</small></span></li>`).join("")}</ol>
        <form class="wiz-f" onsubmit="return false" data-k="parte">
          <div class="wiz-h"><span class="box-t">3. Saúde e desenvolvimento</span><span class="tag" data-k="essencial">Essencial</span></div>
          <label class="lbl" for="f1">O que a família conta sobre o desenvolvimento de Lara</label>
          <textarea id="f1" class="inp ta">Começou a falar frases curtas aos 4 anos. Gosta de música e de desenhar. Fica agitada em lugares com muito barulho.</textarea>
          <fieldset class="fs"><legend class="lbl">Laudo ou relatório de saúde <span class="req">(obrigatório)</span></legend>
            <div class="choices"><label class="choice on"><input type="radio" name="l" checked> Tem, anexado à ficha</label><label class="choice"><input type="radio" name="l"> Em avaliação</label><label class="choice"><input type="radio" name="l"> Não tem</label></div>
          </fieldset>
          <fieldset class="fs"><legend class="lbl">Acompanhamentos fora da escola</legend>
            <div class="checks"><label><input type="checkbox" checked> Fonoaudiologia</label><label><input type="checkbox"> Terapia ocupacional</label><label><input type="checkbox" checked> Psicologia</label><label><input type="checkbox"> Fisioterapia</label></div>
          </fieldset>
        </form>
      </div>
      <div class="actionbar" data-k="salvo"><span class="saved">${I("CircleCheck", 16)} Rascunho salvo às 14:32</span><span class="grow"></span>${btn("Passo anterior", { v: "quiet", icon: "ArrowLeft" })}${btn("Salvar rascunho", { v: "secondary", icon: "Save" })}${btn("Próximo: Comunicação", { fim: "ArrowRight", k: "barra" })}</div>`,
  });
}

function telaPessoas() {
  const contas = [
    ["AC", "navy", "Ana Costa", "ana.costa@educacao.gov.br", "Coordenação", "Toda a rede", st("ok", "Ativa"), "Hoje"],
    ["B", "sky", "Beatriz Nunes", "beatriz.aee@escola.edu.br", "Professora do AEE", "EMEF Maria Firmina dos Reis", st("ok", "Ativa"), "Hoje"],
    ["M", "teal", "Marcos Lima", "marcos@escola.edu.br", "Professor da sala comum", "EMEF Maria Firmina dos Reis", st("ok", "Ativa"), "02/12/2026"],
    ["H", "peach", "Dra. Helena Prado", "helena@clinica.com.br", "Terapeuta", "Dante Oliveira", st("soon", "Primeiro acesso pendente"), "—"],
    ["CA", "sage", "Carla Almeida", "carla.almeida@email.com", "Família", "Ravi Almeida", st("ok", "Ativa"), "10/11/2026"],
    ["JR", "rose", "João Ribeiro", "joao.ribeiro@email.com", "Família", "Davi Rocha", st("off", "Desativada"), "18/09/2026"],
  ];
  const menu = `<div class="menu in-td" role="menu" data-k="menu">
    <a href="#" role="menuitem">${I("Pencil", 16)} Editar conta</a><a href="#" role="menuitem">${I("KeyRound", 16)} Gerar senha temporária</a><a href="#" role="menuitem">${I("Send", 16)} Reenviar convite</a><hr><a href="#" role="menuitem" class="danger-i">${I("UserX", 16)} Desativar conta</a></div>`;
  return tela({
    perfil: "coord", ativo: "Pessoas e acessos", caminho: ["Gestão da rede", "Pessoas e acessos"], h: 820,
    corpo: `${cab("Pessoas e acessos", "Contas da rede e o que cada pessoa pode ver", `${btn("Exportar planilha", { v: "quiet", icon: "FileSpreadsheet" })}${btn("Nova conta", { icon: "UserPlus" })}`)}
      <div class="strip" data-k="faixa"><span>${I("Users", 18)}<b>5</b> contas ativas</span><span>${I("Clock", 18)}<b>1</b> com primeiro acesso pendente</span><span>${I("ShieldCheck", 18)}<b>0 de 5</b> com verificação em duas etapas</span><a href="#" class="lnk">Como ativar ${I("ArrowRight", 14)}</a></div>
      <div class="toolbar">
        <label class="field search-f">${I("Search", 16)}<input type="text" placeholder="Nome ou e-mail" aria-label="Nome ou e-mail"></label>
        <label class="select"><span class="sr">Perfil</span><span>Todos os perfis</span>${I("ChevronDown", 16)}</label>
        <label class="select"><span class="sr">Situação</span><span>Todas as situações</span>${I("ChevronDown", 16)}</label>
      </div>
      <table class="tbl"><thead><tr><th>Pessoa</th><th>Perfil</th><th>Vínculo</th><th>Situação</th><th>Último acesso</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
      ${contas.map(([ini, tom, n, e, p, vin, s, u], i) => `<tr class="${i === 3 ? "sel" : ""}"><td><span class="who">${av(ini, tom)}<span><a href="#" class="who-n">${n}</a><small>${e}</small></span></span></td><td>${p}</td><td>${vin}</td><td${i === 3 ? ' data-k="sit-conta"' : ""}>${s}</td><td class="num">${u}</td><td class="acts rel"><button type="button" class="btn ghost sm icon ${i === 3 ? "pressed" : ""}" aria-label="Ações de ${n}"${i === 3 ? ' aria-expanded="true"' : ""}>${I("Ellipsis", 16)}</button>${i === 3 ? menu : ""}</td></tr>`).join("")}
      </tbody></table>`,
  });
}

function telaPainel() {
  const cel = (ic, rot, val, de, delta, tom) => `<div class="sc"><span class="sc-r">${I(ic, 16)} ${rot}</span><span class="sc-v"><b>${val}</b> de ${de}</span><span class="sc-d ${tom}">${I(tom === "down" ? "ArrowDown" : tom === "up" ? "ArrowUp" : "Minus", 14)} ${delta}</span></div>`;
  const barra = (rot, n) => `<div class="cov"><span>${rot}</span><span class="cov-b"><i style="width:${n * 10}%"></i></span><span class="num"><b>${n}</b> de 10</span></div>`;
  return tela({
    perfil: "coord", ativo: "Painel de indicadores", caminho: ["Acompanhamento", "Painel de indicadores"], h: 820,
    corpo: `${cab("Painel de indicadores", "Toda a rede · 10 estudantes · 2 escolas · atualizado em 02/12/2026, 23:51", `${btn("Exportar", { v: "quiet", icon: "Download", fim: "ChevronDown" })}`)}
      <div class="toolbar" data-k="filtros">
        <label class="select"><span class="sr">Escola</span>${I("School", 16)}<span>Toda a rede</span>${I("ChevronDown", 16)}</label>
        <span class="seg-c" role="group" aria-label="Período"><button type="button" aria-pressed="false"><span>30 dias</span></button><button type="button" class="on" aria-pressed="true"><span>Bimestre</span></button><button type="button" aria-pressed="false"><span>Ano</span></button></span>
      </div>
      <nav class="tabs" aria-label="Vistas do painel" data-k="abas">${[["LayoutGrid", "Visão geral", 1], ["Target", "Objetivos"], ["NotebookPen", "Aulas"], ["Puzzle", "Atividades"], ["Lightbulb", "Perfil"], ["Heart", "Família"], ["Users", "Equipe"]].map(([ic, t, on]) => `<a href="#" class="tab ${on ? "on" : ""}">${I(ic, 16)}<span>${t}</span></a>`).join("")}</nav>
      <div class="score" data-k="placar">${cel("ClipboardList", "Prontos para o Censo", 3, 10, "+1 no bimestre", "up")}${cel("FileSearch", "Com estudo de caso", 1, 10, "igual ao bimestre anterior", "eq")}${cel("NotebookPen", "Registro nos últimos 14 dias", 0, 10, "−2 no bimestre", "down")}${cel("Target", "Objetivos na meta", 2, 7, "+2 no bimestre", "up")}</div>
      <div class="cols wide">
        <section class="box col-main">
          <div class="box-h"><span class="box-t">Cobertura por etapa</span><span class="grow"></span><a href="#" class="lnk">${I("Info", 14)} Como ler</a></div>
          ${barra("Estudo de caso", 1)}${barra("Plano", 3)}${barra("Como aprende", 3)}${barra("Atividade", 1)}${barra("Registro nos últimos 14 dias", 0)}
        </section>
        <section class="box col-side" data-k="atencao">
          <div class="box-h"><span class="box-t">Precisam de atenção</span><span class="count">3</span></div>
          <ul class="rows tight">
            <li><span class="rows-t"><b>Ravi Almeida</b><small>Revisão do plano vencida · sem registro há 31 dias</small></span>${btn("Abrir ficha", { v: "ghost", s: "sm", icon: "ExternalLink" })}</li>
            <li><span class="rows-t"><b>Dante Oliveira</b><small>Sem registro há 22 dias</small></span>${btn("Abrir ficha", { v: "ghost", s: "sm", icon: "ExternalLink" })}</li>
            <li><span class="rows-t"><b>Lara Souza</b><small>Estudo de caso a fazer</small></span>${btn("Abrir ficha", { v: "ghost", s: "sm", icon: "ExternalLink" })}</li>
          </ul>
        </section>
      </div>
      <p class="demo">Dados de demonstração.</p>`,
  });
}

function telaConfig() {
  const itens = [["UserRound", "Minha conta"], ["ShieldCheck", "Segurança"], ["Palette", "Marca do município", 1], ["Bot", "Configuração da IA"], ["Bell", "Avisos e e-mails"]];
  return tela({
    perfil: "coord", ativo: "Configurações", caminho: ["Configurações", "Marca do município"], h: 820,
    corpo: `${cab("Configurações", "Conta, segurança, marca e inteligência artificial num só lugar")}
      <div class="set">
        <nav class="set-n" aria-label="Seções das configurações" data-k="secoes">${itens.map(([ic, t, on]) => `<a href="#" class="${on ? "on" : ""}"${on ? ' aria-current="page"' : ""}>${I(ic, 18)}<span>${t}</span></a>`).join("")}</nav>
        <form class="set-f" onsubmit="return false" data-k="marca-f">
          <div class="box-t">Marca do município</div>
          <p class="ph-l">A logo e as duas cores aparecem no menu, nos botões e nos documentos impressos.</p>
          <div class="set-row"><span class="lbl">Logo</span><span class="logo-up"><span class="logo-box">${I("ImageUp", 24)}</span><span>${btn("Enviar logo", { v: "quiet", s: "sm", icon: "Upload" })}<small>PNG ou SVG, fundo transparente, até 1 MB</small></span></span></div>
          <div class="set-row"><label class="lbl" for="c1">Cor principal</label><span class="color"><span class="sw" style="background:#0a6a9a"></span><input id="c1" class="inp" value="#0A6A9A"></span></div>
          <div class="set-row"><label class="lbl" for="c2">Cor do menu</label><span class="color"><span class="sw" style="background:#0b3550"></span><input id="c2" class="inp" value="#0B3550"></span></div>
          <div class="check-ok" data-k="contraste">${I("CircleCheck", 18)}<span><b>Contraste aprovado.</b> Textos e botões ficam legíveis com essas cores (AA).</span></div>
          <div class="set-pe">${btn("Restaurar padrão", { v: "ghost", icon: "Undo2" })}<span class="grow"></span>${btn("Salvar alterações", { icon: "Save" })}</div>
        </form>
        <div class="prev" data-k="previa"><div class="props-t">Prévia</div><div class="prev-s"><span class="prev-r"><i></i><i class="on"></i><i></i><i></i></span><span class="prev-m"><span class="prev-h"></span><span class="prev-b">Registrar aula</span><span class="prev-l"></span><span class="prev-l s"></span></span></div></div>
      </div>`,
  });
}

// ---------------------------------------------------------------- celular
function celular(titulo, corpo, { barra = "", sobre = "" } = {}) {
  return `<div class="phone"><div class="ph-top">${I("Sprout", 22)}<b>${titulo}</b><span class="grow"></span><button type="button" class="btn ghost sm icon" aria-label="Buscar">${I("Search", 18)}</button><button type="button" class="btn ghost sm icon" aria-label="Avisos">${I("Bell", 18)}</button></div>
    <div class="ph-body">${corpo}</div>${barra}
    <nav class="ph-nav" aria-label="Menu principal">${[["House", "Início"], ["Users", "Estudantes", 1], ["CalendarDays", "Calendário"], ["Sparkles", "Assistente"], ["Menu", "Mais"]].map(([ic, t, on]) => `<a href="#" class="${on ? "on" : ""}">${I(ic, 20)}<span>${t}</span></a>`).join("")}</nav>${sobre}</div>`;
}
function telasCelular() {
  const card = ([ini, tom, nome, meta, , , sit, , acao], i) => `<div class="m-card"${i === 0 ? ' data-k="cartao"' : ""}><span class="who">${av(ini, tom)}<span><b>${nome}</b><small>${meta}</small></span></span>${sit}<div class="m-card-a">${acao.replace('class="btn quiet sm', 'class="btn quiet full')}</div></div>`;
  const lista = celular("Estudantes", `<label class="field search-f">${I("Search", 16)}<input type="text" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"></label><div class="m-chips"><span class="chip">Com pendência<button type="button" aria-label="Tirar filtro">${I("X", 14)}</button></span><span class="chip ghost-chip">${I("ListFilter", 14)} Filtros</span></div>${ESTUDANTES.slice(0, 3).map(card).join("")}`);
  const ficha = celular("Ravi Almeida", `<div class="m-fh">${av("RA", "rose")}<span><b>Ravi Almeida</b><small>9 anos · 4º ano C</small></span></div>${st("late", "Sem registro há 31 dias")}<nav class="m-tabs">${[["LayoutGrid", "Resumo", 1], ["FileSearch", "Estudo"], ["Target", "Plano"], ["Lightbulb", "Perfil"]].map(([ic, t, on]) => `<a href="#" class="${on ? "on" : ""}">${I(ic, 16)}<span>${t}</span></a>`).join("")}</nav><div class="alert warn sm">${I("TriangleAlert", 18)}<div><b>Revisão do plano vencida.</b></div></div>`,
    { barra: `<div class="m-bar">${btn("Mais", { v: "quiet", so: true, icon: "Ellipsis" })}${btn("Registrar aula", { icon: "NotebookPen", extra: "full" })}</div>`,
      sobre: `<div class="m-scrim"></div><div class="sheet" data-k="folha"><span class="grab"></span><div class="box-t">Mais ações</div>${[["Target", "Abrir plano"], ["Printer", "Imprimir dossiê"], ["IdCard", "Carteirinha"], ["Route", "Linha do tempo"], ["FileText", "Relatórios"]].map(([ic, t]) => `<a href="#">${I(ic, 20)}<span>${t}</span></a>`).join("")}</div>` });
  const reg = celular("Registrar aula", `<div class="m-steps"><b>Ravi Almeida</b><small>Objetivo: ler e escrever palavras com sílabas simples</small></div><fieldset class="fs"><legend class="lbl">Como Ravi participou? <span class="req">(obrigatório)</span></legend><div class="choices col" data-k="alvos"><label class="choice on"><input type="radio" checked> Participou de toda a atividade</label><label class="choice"><input type="radio"> Participou de parte</label><label class="choice"><input type="radio"> Recusou participar</label></div></fieldset><label class="lbl">O que você observou</label><div class="inp ta m-ta">Leu “gol” e “bola” com apoio de imagens.</div>`,
    { barra: `<div class="m-bar" data-k="barra-m">${btn("Ditar", { v: "quiet", icon: "Mic" })}${btn("Salvar registro", { icon: "Save", extra: "full" })}</div>` });
  return `<div class="phones">${lista}${ficha}${reg}</div>`;
}

// ---------------------------------------------------------------- páginas do documento
let numPag = 0;
const TOTAL = 18;
function pagina(titulo, lede, conteudo, { classe = "" } = {}) {
  numPag++;
  return `<section class="page ${classe}"><div class="page-h"><span>${I("Sprout", 16)} IncluiEdu · Proposta visual da interface</span><span>${numPag} de ${TOTAL}</span></div>
    ${titulo ? `<h1>${titulo}</h1>` : ""}${lede ? `<p class="lede">${lede}</p>` : ""}${conteudo}</section>`;
}
const notas = (itens) => `<ol class="notes">${itens.map(([t, d]) => `<li><b>${t}</b> ${d}</li>`).join("")}</ol>`;
// Os números amarelos ficam presos aos elementos marcados com data-k: { chave: [número, posição] }.
const palco = (html, zoom = 0.76, pinos) => `<div class="stage"${pinos ? ` data-pins='${JSON.stringify(pinos)}'` : ""}><div class="zoom" style="zoom:${zoom}">${html}</div></div>`;
const telaComNotas = (titulo, lede, html, pinos, itens, zoom = 0.76) => pagina(titulo, lede, `<div class="split">${palco(html, zoom, pinos)}<aside>${notas(itens)}</aside></div>`);

const capa = (() => {
  numPag++;
  return `<section class="page cover">
    <div class="cover-l">
      <div class="cover-logo">${I("Sprout", 40)}<span>IncluiEdu</span></div>
      <h1 class="cover-t">Proposta visual da interface</h1>
      <p class="cover-s">Layout e elementos para uma plataforma mais profissional e mais intuitiva</p>
      <dl class="cover-m"><div><dt>Situação</dt><dd>Para aprovação</dd></div><div><dt>Data</dt><dd>3/12/2026</dd></div><div><dt>Versão</dt><dd>1.0</dd></div></dl>
    </div>
    <div class="cover-r">${palco(telaEstudantes(), 0.56)}</div>
    <div class="stripe big" aria-hidden="true"><i></i><i></i><i></i></div>
  </section>`;
})();

const resumo = pagina("Resumo da proposta", "A plataforma mantém a identidade e ganha um padrão único de botões, ícones e organização das telas.", `
  <div class="three">
    <div class="card-d"><div class="card-dt">${I("CircleCheck", 20)} Já decidido</div><ul>
      <li>Botões com cantos de 10 px; a pílula fica só para filtros e etiquetas.</li>
      <li>Personagens só no portal da família e na ajuda; nas telas da equipe, ícones.</li>
      <li>Antes de mexer nas telas reais, protótipo e aprovação deste documento.</li>
      <li>Os modelos do Astryx (Meta) servem só para organizar as telas; o visual continua o do IncluiEdu.</li></ul></div>
    <div class="card-d"><div class="card-dt">${I("RefreshCw", 20)} O que muda</div><ul>
      <li>Menu lateral em grupos, mais compacto e recolhível.</li>
      <li>Barra do topo com o caminho da página e a busca rápida (Ctrl+K).</li>
      <li>Cada ação e cada situação com um ícone fixo em toda a plataforma.</li>
      <li>Listas em tabela, com filtros, ordenação e ação em cada linha.</li>
      <li>Ficha do estudante com uma ação principal e uma coluna de dados.</li>
      <li>Formulários longos em passos, com barra de ações fixa.</li></ul></div>
    <div class="card-d"><div class="card-dt">${I("Lock", 20)} O que fica</div><ul>
      <li>A marca do município: logo e duas cores.</li>
      <li>O menu azul-marinho e a faixa de três cores.</li>
      <li>Os degraus de apoio como desenho próprio da plataforma.</li>
      <li>A fonte Noto Sans e a paleta atual.</li>
      <li>VLibras, leitura em voz alta, ditado e tamanho de texto.</li>
      <li>O tom acolhedor do portal da família.</li></ul></div>
  </div>
  <div class="index"><div class="card-dt">${I("BookOpen", 20)} Como ler este documento</div>
    <p>As páginas 3 e 4 comparam a tela de hoje com a proposta. As páginas 5 a 8 mostram os elementos: botões, ícones, situações, campos e avisos. As páginas 9 a 16 mostram as telas; os números amarelos nas telas correspondem às explicações da coluna da direita. A página 17 mostra o celular e a 18, as fases e o que precisa de aprovação.</p>
    <p class="muted">Todos os nomes de estudantes, famílias e profissionais são de demonstração.</p></div>`);

const antes = (img, novo, titulo, lede, pontos) => pagina(titulo, lede, `
  <div class="ba">
    <figure><figcaption>${I("History", 16)} Hoje</figcaption><div class="ba-img"><img src="fonte/antes/${img}" alt="Tela atual"></div></figure>
    <figure><figcaption class="new">${I("Sparkles", 16)} Proposta</figcaption><div class="ba-new">${palco(novo, 0.5)}</div></figure>
  </div>
  <ul class="ba-pts">${pontos.map((p) => `<li>${I("ArrowRight", 16)}<span>${p}</span></li>`).join("")}</ul>`);

const pgAntes1 = antes("aee_estudantes.png", telaEstudantes(), "Antes e depois: lista de estudantes", "Hoje, 9 estudantes ocupam três telas de cartões. Na proposta, cabem numa tela só, com a situação de cada um e o próximo passo à mão.", [
  "Uma linha por estudante, com etapa, degraus de apoio, situação e data do último registro.",
  "O botão de cada linha mostra o próximo passo daquele estudante, com ícone próprio.",
  "Filtros na mesma linha e lista ordenada pela situação mais urgente.",
  "Sem o bloco azul com personagem: o título e as ações ficam no topo.",
]);
const pgAntes2 = antes("aee_estudante.png", telaFicha(), "Antes e depois: ficha do estudante", "Hoje, a mesma ação aparece quatro vezes e a barra de etapas repete as abas. Na proposta, cada coisa aparece uma vez.", [
  "Uma ação principal no cabeçalho (Registrar aula); as outras no botão Mais.",
  "Abas com ícone e marca de situação: feito, revisão vencida, atrasado.",
  "Coluna da direita com dados, família, equipe e documentos, sempre no mesmo lugar.",
  "Os avisos explicam o motivo e trazem um único botão para resolver.",
]);

// Elementos: botões
const VARS = [["primary", "Principal", "A ação mais importante da área. Uma por área."], ["secondary", "Secundária", "Ações frequentes ao lado da principal."], ["quiet", "Discreta", "Ações de apoio: imprimir, exportar, filtrar."], ["ghost", "Fantasma", "Ações em linhas de tabela e barras de ferramentas."], ["danger", "Perigo", "Excluir, desativar, revogar. Sempre pede confirmação."]];
const pgBotoes = pagina("Elementos: botões", "Uma só base para todos os botões. Cantos de 10 px, ícone à esquerda do texto e seta só para avançar.", `
  <div class="els">
    <div class="els-l">
      <table class="spec"><thead><tr><th></th><th>Pequeno · 36 px<small>tabelas e barras</small></th><th>Médio · 44 px<small>padrão</small></th><th>Grande · 52 px<small>ação única da tela</small></th></tr></thead><tbody>
      ${VARS.map(([v, n, d]) => `<tr><th><b>${n}</b><small>${d}</small></th><td>${btn(v === "danger" ? "Desativar" : "Salvar", { v, s: "sm", icon: v === "danger" ? "UserX" : "Save" })}</td><td>${btn(v === "danger" ? "Desativar" : "Salvar", { v, icon: v === "danger" ? "UserX" : "Save" })}</td><td>${btn(v === "danger" ? "Desativar" : "Salvar", { v, s: "lg", icon: v === "danger" ? "UserX" : "Save" })}</td></tr>`).join("")}
      <tr><th><b>Estados</b><small>desativado e salvando</small></th><td>${btn("Salvar", { s: "sm", icon: "Save", extra: "dis" })}</td><td>${btn("Salvando…", { icon: "LoaderCircle", extra: "busy" })}</td><td>${btn("Próximo passo", { s: "lg", fim: "ArrowRight" })}</td></tr>
      </tbody></table>
      <div class="row2">
        <div class="cmp"><span class="cmp-t">Formato</span><span class="cmp-i"><button type="button" class="btn primary pill">${I("Save", 18)}<span>Salvar registro</span></button><small>Hoje: pílula</small></span>${I("ArrowRight", 20)}<span class="cmp-i">${btn("Salvar registro", { icon: "Save" })}<small>Proposta: cantos de 10 px</small></span></div>
        <div class="el"><div class="el-t">Grupo de botões</div><div class="el-b"><span class="seg-c" role="group" aria-label="Ver como"><button type="button" class="on" aria-pressed="true">${I("List", 16)}<span>Lista</span></button><button type="button" aria-pressed="false">${I("LayoutGrid", 16)}<span>Cartões</span></button></span><span class="seg-c" role="group" aria-label="Período"><button type="button" aria-pressed="false"><span>30 dias</span></button><button type="button" class="on" aria-pressed="true"><span>Bimestre</span></button><button type="button" aria-pressed="false"><span>Ano</span></button></span></div></div>
      </div>
    </div>
    <div class="els-r">
      <div class="el"><div class="el-t">Botão só de ícone, com dica</div><div class="el-b tip-w">${btn("Imprimir", { v: "quiet", so: true, icon: "Printer" })}<span class="tip" role="tooltip">Imprimir</span>${btn("Baixar PDF", { v: "quiet", so: true, icon: "FileDown" })}${btn("Editar", { v: "quiet", so: true, icon: "Pencil" })}</div><p class="small">Todo botão só de ícone tem nome para leitores de tela e dica ao passar o mouse ou focar pelo teclado.</p></div>
      <div class="el"><div class="el-t">Menu “Mais ações”</div><div class="el-b menu-w">${btn("Mais", { v: "quiet", icon: "Ellipsis", fim: "ChevronDown", extra: "pressed" })}<div class="menu static" role="menu"><a href="#">${I("Printer", 16)} Imprimir dossiê</a><a href="#">${I("IdCard", 16)} Carteirinha</a><a href="#">${I("Route", 16)} Linha do tempo</a><hr><a href="#" class="danger-i">${I("Archive", 16)} Arquivar estudante</a></div></div></div>
      <div class="el"><div class="el-t">Confirmação antes de excluir</div><div class="dialog" role="alertdialog" aria-label="Desativar conta"><div class="dialog-h"><span class="dialog-i">${I("TriangleAlert", 20)}</span><b>Desativar a conta de João Ribeiro?</b></div><p>Ele deixa de entrar na plataforma. O histórico fica guardado e a conta pode ser reativada.</p><div class="dialog-a">${btn("Cancelar", { v: "quiet" })}${btn("Desativar conta", { v: "danger-solid", icon: "UserX" })}</div></div></div>
    </div>
  </div>`);

// Elementos: ícones
const ICONES = [
  ["Áreas do menu", [["House", "Início"], ["Users", "Estudantes"], ["Layers", "Planejamento DUA"], ["CalendarDays", "Calendário"], ["Library", "Banco de recursos"], ["Shapes", "Jogos educativos"], ["ChartColumn", "Painel de indicadores"], ["FolderCheck", "Dossiê de evidências"], ["ClipboardList", "Censo Escolar"], ["School", "Escolas e turmas"], ["UserCog", "Pessoas e acessos"], ["Settings", "Configurações"], ["Sparkles", "Assistente"], ["Bot", "Configuração da IA"], ["Route", "Minha jornada"], ["CircleHelp", "Ajuda"], ["Heart", "Família"], ["Stethoscope", "Orientações"]]],
  ["Partes da ficha", [["LayoutGrid", "Resumo"], ["FileSearch", "Estudo de caso"], ["Target", "Plano (PPI)"], ["Lightbulb", "Como aprende"], ["Puzzle", "Atividade"], ["NotebookPen", "Registro de aula"], ["TrendingUp", "Evolução"], ["Route", "Linha do tempo"], ["FileText", "Relatórios"], ["IdCard", "Carteirinha"], ["BookOpen", "Materiais"]]],
  ["Ações", [["Save", "Salvar"], ["Plus", "Criar / novo"], ["UserPlus", "Nova pessoa"], ["Pencil", "Editar"], ["Trash2", "Excluir"], ["UserX", "Desativar conta"], ["Printer", "Imprimir"], ["FileDown", "Baixar PDF"], ["FileSpreadsheet", "Exportar planilha"], ["FileUp", "Importar arquivo"], ["Search", "Buscar"], ["ListFilter", "Filtrar"], ["ArrowUpDown", "Ordenar"], ["Ellipsis", "Mais ações"], ["ArrowLeft", "Voltar"], ["ArrowRight", "Avançar"], ["ExternalLink", "Abrir em outra aba"], ["Copy", "Copiar"], ["Undo2", "Desfazer"], ["Paperclip", "Anexar"], ["Send", "Enviar"], ["Mic", "Ditar texto"], ["Volume2", "Ouvir"], ["CalendarPlus", "Marcar data"], ["KeyRound", "Senha"], ["LogOut", "Sair"], ["PanelLeftClose", "Recolher menu"], ["Download", "Exportar"]]],
];
const pgIcones = pagina("Elementos: dicionário de ícones", "Cada conceito tem um único ícone em toda a plataforma: no menu, nas abas, nos botões e nos avisos. Todos são da biblioteca que o projeto já usa (Lucide), com o mesmo traço.", `
  <div class="icons">${ICONES.map(([g, itens]) => `<div class="ic-g"><div class="el-t">${g}</div><div class="ic-grid">${itens.map(([ic, t]) => `<span class="ic">${I(ic, 20)}<span>${t}</span></span>`).join("")}</div></div>`).join("")}</div>
  <p class="small">Regras: 16 px em botões e etiquetas, 20 px no menu, 24 px em estados vazios. Ícone ao lado de texto fica oculto para leitores de tela; ícone sozinho precisa de nome e dica.</p>`);

// Elementos: situações, abas, avisos
const pgSituacoes = pagina("Elementos: situações, abas e avisos", "Situação sempre com ícone, texto e cor juntos, nunca só a cor. As abas mostram a parte e a situação dela.", `
  <div class="el-grid g-sit">
    <div class="el a-sit"><div class="el-t">Situações</div><div class="el-b wrap">${["done", "doing", "todo", "soon", "late", "warn", "lock", "off", "info"].map((k) => st(k)).join("")}</div><p class="small">As etiquetas continuam em formato de pílula, para não serem confundidas com botões.</p></div>
    <div class="el a-abas"><div class="el-t">Abas com ícone e situação</div><nav class="tabs" aria-label="Exemplo de abas">${[["LayoutGrid", "Resumo", "", 1], ["FileSearch", "Estudo de caso", "done"], ["Target", "Plano", "warn"], ["NotebookPen", "Registro", "late"], ["TrendingUp", "Evolução", ""]].map(([ic, t, m, on]) => `<a href="#" class="tab ${on ? "on" : ""}">${I(ic, 16)}<span>${t}</span>${m ? `<span class="tab-m ${m}">${I({ done: "CircleCheck", warn: "TriangleAlert", late: "CircleAlert" }[m], 14)}</span>` : ""}</a>`).join("")}</nav>
      <ul class="legend"><li><span class="tab-m done">${I("CircleCheck", 14)}</span> parte feita</li><li><span class="tab-m warn">${I("TriangleAlert", 14)}</span> precisa de revisão</li><li><span class="tab-m late">${I("CircleAlert", 14)}</span> atrasada</li><li>sem marca: ainda não começou</li></ul></div>
    <div class="el a-av"><div class="el-t">Avisos</div><div class="alerts">
      <div class="alert info">${I("Info", 20)}<div><b>O Censo fecha em 15 de março.</b><p>3 de 10 estudantes já estão prontos para a declaração.</p></div>${btn("Ver pendências", { v: "quiet", s: "sm", icon: "ClipboardList" })}</div>
      <div class="alert warn">${I("TriangleAlert", 20)}<div><b>A revisão do plano venceu em 22/11.</b><p>Revise os objetivos para manter o acompanhamento em dia.</p></div>${btn("Revisar plano", { v: "quiet", s: "sm", icon: "Target" })}</div>
      <div class="alert err">${I("CircleAlert", 20)}<div><b>Não foi possível salvar o registro.</b><p>A conexão caiu. O texto continua aqui; tente de novo.</p></div>${btn("Tentar de novo", { v: "quiet", s: "sm", icon: "RefreshCw" })}</div>
      <div class="alert ok">${I("CircleCheck", 20)}<div><b>Registro salvo.</b><p>Ele já aparece na evolução de Ravi.</p></div>${btn("Desfazer", { v: "ghost", s: "sm", icon: "Undo2" })}</div>
    </div></div>
    <div class="el a-deg"><div class="el-t">Degraus de apoio (mantidos)</div><div class="el-b col">${degraus(DG.ravi12, { cel: 14, gap: 3 })}<p class="small">Cada aula é um quadrado. A altura é o nível de apoio; cheio, metade ou contorno é a participação; verde quando chega à meta (linha tracejada).</p></div></div>
    <div class="el a-et"><div class="el-t">Etapa do acompanhamento: em qual das seis partes o estudante está</div><div class="el-b">${etapa(0, "Estudo de caso", { total: true })}${etapa(2, "Como aprende", { total: true })}${etapa(4, "Registro", { total: true })}${etapa(6, "Evolução", { total: true })}</div></div>
  </div>`);

// Elementos: campos, filtros e estados vazios
const pgCampos = pagina("Elementos: cabeçalho, campos, filtros e estados vazios", "O mesmo cabeçalho em todas as telas da equipe. Campos com os mesmos cantos de 10 px dos botões, para que fiquem alinhados numa linha de filtros.", `
  <div class="el-grid">
    <div class="el span3"><div class="el-t">Cabeçalho padrão das telas da equipe: caminho, título, uma linha de contexto e as ações</div>
      <div class="hdr-s"><nav class="crumbs" aria-label="Exemplo de caminho"><a href="#">Estudantes</a>${I("ChevronRight", 14)}<a href="#">Ravi Almeida</a>${I("ChevronRight", 14)}<span aria-current="page">Registro</span></nav>
      ${cab("Registrar aula", "Ravi Almeida · objetivo: ler e escrever palavras com sílabas simples", `${btn("Mais ações", { v: "quiet", so: true, icon: "Ellipsis" })}${btn("Ver registros anteriores", { v: "quiet", icon: "History" })}${btn("Salvar registro", { icon: "Save" })}`)}</div></div>
    <div class="el"><div class="el-t">Campos</div>
      <label class="lbl" for="e1">Nome do estudante <span class="req">(obrigatório)</span></label><input id="e1" class="inp" value="Lara Souza">
      <label class="lbl" for="e2">Turma</label><span class="select full" id="e2"><span>2º ano B · Manhã</span>${I("ChevronDown", 16)}</span>
      <label class="lbl" for="e3">E-mail</label><input id="e3" class="inp invalid" value="carla.almeida@"><p class="err-t">${I("CircleAlert", 14)} Falta o fim do e-mail, por exemplo: @gmail.com</p>
    </div>
    <div class="el"><div class="el-t">Barra de filtros</div>
      <div class="toolbar wrap"><label class="field search-f">${I("Search", 16)}<input type="text" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome"></label><label class="select"><span>Todas as turmas</span>${I("ChevronDown", 16)}</label></div>
      <div class="el-b wrap"><span class="chip">Turma: 2º ano B<button type="button" aria-label="Tirar filtro">${I("X", 14)}</button></span><span class="chip">Situação: vencido<button type="button" aria-label="Tirar filtro">${I("X", 14)}</button></span>${btn("Limpar filtros", { v: "ghost", s: "sm", icon: "X" })}</div>
      <p class="small">Os filtros aplicam sozinhos, sem botão “Buscar” ou “Ver”.</p>
      <div class="el-t" style="margin-top:22px">Escolhas</div>
      <div class="choices"><label class="choice on"><input type="radio" name="x" checked> Participou de toda a atividade</label><label class="choice"><input type="radio" name="x"> Participou de parte</label><label class="choice"><input type="radio" name="x"> Recusou participar</label></div>
    </div>
    <div class="el"><div class="el-t">Estado vazio (telas da equipe)</div>
      <div class="empty"><span class="empty-i">${I("NotebookPen", 24)}</span><b>Nenhum registro ainda</b><p>Os registros de aula aparecem aqui depois de salvos.</p>${btn("Registrar aula", { v: "secondary", icon: "NotebookPen" })}</div>
      <div class="el-t" style="margin-top:22px">Atalho de teclado</div><div class="el-b">${kbd("Ctrl")}${kbd("K")}<span class="small">abre a busca rápida em qualquer tela</span></div>
    </div>
  </div>`);

const pgEstrutura = telaComNotas("Tela: estrutura geral e Início", "A moldura vale para todas as telas da equipe. O Início vira um painel de trabalho: o que está pendente e o que foi feito.", telaInicio(), { "grp-0": [1, "tr"], crumbs: [2, "r"], search: [3, "t"], assist: [4, "t"], user: [5, "t"], acoes: [6, "l"], pend: [7, "tl"], recolher: [8, "r"] }, [
  ["Menu em grupos.", "Dia a dia, Materiais e Acompanhamento; itens de 44 px numa linha só. O menu inteiro cabe numa tela de notebook."],
  ["Caminho da página.", "Mostra onde a pessoa está (Estudantes › Ravi › Registro) no lugar do slogan."],
  ["Busca rápida.", "Acha estudantes e ações de qualquer tela; também abre com Ctrl+K."],
  ["Assistente na barra.", "Sai do botão flutuante que cobria o conteúdo e abre um painel à direita."],
  ["Menu da pessoa.", "Nome, perfil, segurança da conta, tamanho do texto e sair."],
  ["Título e ações.", "Título sóbrio, uma linha de contexto e as ações à direita, com a principal por último."],
  ["Pendências.", "Cada linha diz a situação, de quem é e traz o botão que resolve."],
  ["Recolher menu.", "Deixa só os ícones (72 px) para ganhar espaço; a escolha fica guardada."],
]);
const pgBusca = telaComNotas("Tela: menu recolhido e busca rápida", "Com o menu recolhido, a tela ganha espaço. A busca rápida acha estudantes, ações e páginas sem trocar de tela.", telaBusca(), { rail: [1, "tr"], "busca-in": [2, "tl"], "busca-acoes": [3, "tl"], "busca-teclas": [4, "tl"] }, [
  ["Menu recolhido.", "Só os ícones, com o nome numa dica ao passar o mouse."],
  ["Digite parte do nome.", "A busca respeita o que cada perfil pode ver."],
  ["Ações diretas.", "Registrar aula, abrir o plano ou imprimir o dossiê daquele estudante, sem passar pela ficha."],
  ["Tudo pelo teclado.", "Setas para escolher, Enter para abrir, Esc para fechar."],
]);
const pgEstudantes = telaComNotas("Tela: lista de estudantes", "Referência de organização: modelo “tabela com filtros” do Astryx, com o visual do IncluiEdu.", telaEstudantes(), { acoes: [1, "l"], filtros: [2, "tl"], vista: [3, "tr"], "th-etapa": [4, "tl"], "th-degraus": [5, "tl"], "th-sit": [6, "tl"], "acao-linha": [7, "l"] }, [
  ["Ações da página.", "Novo estudante como principal; importar e as raras no botão de três pontos."],
  ["Filtros numa linha.", "Busca, turma e etapa aplicam sozinhos; o filtro ativo aparece como etiqueta removível."],
  ["Lista ou cartões.", "A lista é o padrão no computador; os cartões continuam disponíveis e são o padrão no celular."],
  ["Etapa.", "Em qual das seis partes do acompanhamento o estudante está."],
  ["Degraus de apoio.", "O desenho próprio da plataforma, em miniatura, para quem já tem aulas registradas."],
  ["Situação ordenável.", "A lista começa pela situação mais urgente."],
  ["Próximo passo.", "Um botão por linha, com o ícone da ação; as outras ações ficam nos três pontos."],
]);
const pgFicha = telaComNotas("Tela: ficha do estudante", "Referência de organização: modelo “detalhe de item” do Astryx, com coluna principal e coluna de dados.", telaFicha(), { fh: [1, "tl"], acoes: [2, "l"], abas: [3, "tl"], "tab-plano": [4, "b"], aviso: [5, "tl"], dados: [6, "tl"] }, [
  ["Cabeçalho do estudante.", "Nome, situação mais urgente e dados da turma, fixo ao rolar."],
  ["Uma ação principal.", "Registrar aula; abrir plano ao lado; o resto no botão Mais (dossiê, carteirinha, linha do tempo, relatórios)."],
  ["Abas com ícone.", "Cada parte com o ícone do dicionário."],
  ["Marca de situação.", "Visto quando a parte está feita; alerta quando vencida ou atrasada. Substitui a barra de etapas repetida."],
  ["Aviso com um botão.", "Explica o motivo e traz uma ação, sem repetir links iguais."],
  ["Coluna de dados.", "Dados, família, equipe e documentos sempre no mesmo lugar; no celular, desce para o fim."],
], 0.72);
const pgEstudo = telaComNotas("Tela: estudo de caso em passos", "Referência de organização: modelo “assistente vertical” do Astryx. Vale também para o plano (PPI).", telaEstudo(), { passos: [1, "tl"], parte: [2, "tl"], essencial: [3, "r"], salvo: [4, "tl"], barra: [5, "tr"] }, [
  ["Passos à esquerda.", "Cada parte com a situação: concluída, em preenchimento, essencial ou opcional."],
  ["Uma parte por vez.", "Menos rolagem e menos chance de perder o que foi escrito."],
  ["Essencial em destaque.", "Mostra o que basta para declarar no Censo."],
  ["Rascunho salvo.", "A plataforma salva sozinha e mostra a hora."],
  ["Barra de ações fixa.", "Voltar, salvar rascunho e avançar sempre visíveis, no rodapé da tela."],
], 0.72);
const pgPessoas = telaComNotas("Tela: pessoas e acessos (coordenação)", "Mesma tabela das outras listas, com as ações de cada conta num menu.", telaPessoas(), { "grp-2": [1, "tr"], faixa: [2, "tl"], "sit-conta": [3, "tl"], menu: [4, "tr"] }, [
  ["Gestão da rede.", "Grupo próprio no menu da coordenação: Censo, escolas e turmas, pessoas e acessos, configurações."],
  ["Faixa de números.", "Os três números de hoje numa faixa só, com o atalho para ativar a verificação em duas etapas."],
  ["Situação da conta.", "Ativa, primeiro acesso pendente ou desativada, com ícone."],
  ["Ações da conta.", "Editar, gerar senha temporária, reenviar convite e desativar (em vermelho, com confirmação)."],
]);
const pgPainel = telaComNotas("Tela: painel de indicadores", "Referência de organização: modelo “painel com placar” do Astryx. As vistas atuais continuam, agora com ícones.", telaPainel(), { acoes: [1, "l"], filtros: [2, "tl"], abas: [3, "tl"], placar: [4, "tl"], atencao: [5, "tl"] }, [
  ["Exportar.", "Um menu com imprimir, PDF e planilha."],
  ["Filtros automáticos.", "Escola e período aplicam ao escolher, sem o botão “Ver”."],
  ["Vistas com ícone.", "Visão geral, objetivos, aulas, atividades, perfil, família e equipe."],
  ["Placar.", "Os quatro números principais, com a comparação com o período anterior."],
  ["Precisam de atenção.", "Quem precisa de ajuda agora, com o botão para abrir a ficha."],
], 0.72);
const pgConfig = telaComNotas("Tela: configurações", "Referência de organização: modelo “configurações com painéis” do Astryx. Conta, segurança, marca e IA ficam numa tela só.", telaConfig(), { secoes: [1, "tl"], "marca-f": [2, "tl"], contraste: [3, "tl"], previa: [4, "tl"] }, [
  ["Seções à esquerda.", "Minha conta, segurança, marca do município, configuração da IA e avisos."],
  ["Marca do município.", "Logo e duas cores, com botões que dizem o que fazem."],
  ["Conferência automática.", "Avisa se as cores escolhidas deixam algum texto difícil de ler."],
  ["Prévia ao lado.", "Mostra o menu e um botão com as cores antes de salvar."],
]);
const pgCelular = pagina("Telas no celular", "A barra de baixo continua. As ações da página ficam numa barra fixa logo acima dela, e “Mais ações” abre de baixo para cima.", `
  <div class="split">${palco(telasCelular(), 0.74, { cartao: [1, "tl"], folha: [2, "tl"], "barra-m": [3, "tl"], alvos: [4, "tr"] })}<aside>${notas([
    ["Lista em cartões.", "No celular, cada estudante vira um cartão com a situação e o próximo passo."],
    ["Mais ações por baixo.", "Abre como uma folha que sobe da parte de baixo da tela, com botões grandes."],
    ["Barra de ações fixa.", "Salvar registro sempre à mão, acima do menu de baixo."],
    ["Alvos grandes.", "Todos os botões e opções com pelo menos 44 px de altura."],
  ])}</aside></div>`);

const pgFases = pagina("Fases e aprovação", "Cada fase só começa com aprovação. Ao fim de cada uma: prints de antes e depois, testes e verificação em produção local.", `
  <div class="phases">
    <table class="spec fases"><thead><tr><th>Fase</th><th>O que muda</th><th>Páginas deste documento</th></tr></thead><tbody>
      <tr><th>0. Protótipo</th><td>Lista de estudantes e ficha no novo padrão, numa página de demonstração</td><td>3, 4, 11 e 12</td></tr>
      <tr><th>1. Botões e ícones</th><td>Base única de botões, dicionário de ícones, situações e avisos</td><td>5 a 8</td></tr>
      <tr><th>2. Estrutura</th><td>Menu em grupos e recolhível, caminho da página, busca rápida, Assistente na barra</td><td>9 e 10</td></tr>
      <tr><th>3. Listas</th><td>Estudantes, pessoas e acessos, dossiê, Censo, escolas e turmas em tabela</td><td>11 e 14</td></tr>
      <tr><th>4. Ficha do estudante</th><td>Uma ação principal, abas com ícone e situação, coluna de dados</td><td>12</td></tr>
      <tr><th>5. Início e painel</th><td>Pendências, placar, filtros automáticos, exportar</td><td>9 e 15</td></tr>
      <tr><th>6. Formulários e configurações</th><td>Passos, barra de ações fixa, configurações numa tela</td><td>13 e 16</td></tr>
      <tr><th>7. Tom e acabamento</th><td>Títulos sóbrios, personagens só na família e na ajuda, celular, acessibilidade, testes</td><td>17</td></tr>
    </tbody></table>
    <div class="approve"><div class="card-dt">${I("SquareCheck", 20)} Para aprovar</div><ul class="checklist">
      <li>${I("Square", 18)} Botões e ícones (páginas 5 a 8)</li>
      <li>${I("Square", 18)} Estrutura: menu, caminho e busca (9 e 10)</li>
      <li>${I("Square", 18)} Listas em tabela (11 e 14)</li>
      <li>${I("Square", 18)} Ficha do estudante (12)</li>
      <li>${I("Square", 18)} Estudo de caso em passos (13)</li>
      <li>${I("Square", 18)} Painel e configurações (15 e 16)</li>
      <li>${I("Square", 18)} Celular (17)</li></ul>
      <div class="card-dt" style="margin-top:20px">${I("CircleHelp", 20)} Em aberto</div>
      <ul><li>“Minha jornada” mantém os personagens, como parte dos primeiros passos?</li><li>As colunas das tabelas servem, ou faltam informações?</li></ul></div>
  </div>`);

const paginas = [capa, resumo, pgAntes1, pgAntes2, pgBotoes, pgIcones, pgSituacoes, pgCampos, pgEstrutura, pgBusca, pgEstudantes, pgFicha, pgEstudo, pgPessoas, pgPainel, pgConfig, pgCelular, pgFases];

// ---------------------------------------------------------------- estilo
const CSS = `
@font-face{font-family:"Noto Sans";font-weight:100 900;src:url("fonte/fonts/noto-sans-latin.woff2") format("woff2");unicode-range:U+00-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:"Noto Sans";font-weight:100 900;src:url("fonte/fonts/noto-sans-latin-ext.woff2") format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
:root{--canvas:#dce6eb;--paper:#f3f6f8;--raised:#fff;--ink:#0b3550;--ink-soft:#4a6577;--ink-strong:#06243a;--line:#cddbe2;--line-soft:#e3ecef;--navy:#0b3550;--on-navy:#fff;--on-navy-soft:#c3d7e3;--brand:#0a6a9a;--brand-strong:#08547a;--brand-soft:#e2f1f8;--brand-line:#b9d9ea;--sky:#4fb3e3;--amber:#7a4d00;--amber-soft:#fff4cc;--coral:#923f48;--coral-soft:#f7dee0;--green:#23703f;--green-soft:#e4f2d8;--muted:#e6eef1;--lime:#7cb93a;--yellow:#f5be0b;--r:10px}
@page{size:1440px 1018px;margin:0}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#8a9aa4;font-family:"Noto Sans",system-ui,sans-serif;color:var(--ink);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
::selection{background:var(--brand-soft);color:var(--ink-strong)}
svg{flex-shrink:0;display:block}
button,input,textarea{font-family:inherit}
a{color:inherit;text-decoration:none}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.grow{flex:1}
.muted{color:var(--ink-soft)}
.small{font-size:13px;line-height:1.5;color:var(--ink-soft);margin:8px 0 0}
.num{font-variant-numeric:tabular-nums;white-space:nowrap}

/* páginas */
.page{width:1440px;height:1018px;margin:0 auto 24px;background:#fff;padding:32px 48px 36px;display:flex;flex-direction:column;overflow:hidden;position:relative;break-after:page}
@media print{body{background:#fff}.page{margin:0}}
.page-h{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--ink-soft);padding-bottom:12px;border-bottom:1px solid var(--line);margin-bottom:22px}
.page-h span:first-child{display:flex;align-items:center;gap:8px}
.page-h svg{color:var(--brand)}
.page h1{font-size:30px;line-height:1.2;font-weight:650;letter-spacing:-0.015em;margin:0 0 6px;color:var(--ink-strong)}
.lede{font-size:16px;line-height:1.5;color:var(--ink-soft);margin:0 0 20px;max-width:110ch}
.split{flex:1;min-height:0;display:grid;grid-template-columns:1fr 300px;gap:28px;align-items:start}
.stage{background:var(--canvas);border-radius:16px;padding:14px;display:flex;justify-content:center;align-items:center;overflow:hidden;min-height:0}
.zoom{position:relative}
.notes{list-style:none;counter-reset:n;margin:0;padding:0;display:flex;flex-direction:column;gap:14px;font-size:14px;line-height:1.5;color:var(--ink-soft)}
.notes li{counter-increment:n;position:relative;padding-left:40px}
.notes li::before{content:counter(n);position:absolute;left:0;top:-2px;width:28px;height:28px;border-radius:50%;background:var(--yellow);color:var(--ink-strong);font-weight:700;font-size:14px;display:flex;align-items:center;justify-content:center}
.notes b{color:var(--ink-strong);font-weight:650}
.pin{position:absolute;z-index:60;width:30px;height:30px;border-radius:50%;background:var(--yellow);color:var(--ink-strong);font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px #fff,0 4px 10px rgb(11 53 80/.3)}

/* capa */
.cover{padding:0;display:grid;grid-template-columns:520px 1fr;gap:0}
.cover-l{padding:72px 56px 96px 64px;display:flex;flex-direction:column;background:var(--navy);color:var(--on-navy)}
.cover-logo{display:flex;align-items:center;gap:12px;font-size:28px;font-weight:650;letter-spacing:-0.01em}
.cover-logo svg{color:var(--sky)}
.cover-t{font-size:50px!important;line-height:1.08!important;color:#fff!important;margin:auto 0 18px!important;letter-spacing:-0.025em!important;font-weight:700!important;text-wrap:balance}
.cover-s{font-size:19px;line-height:1.5;color:var(--on-navy-soft);margin:0 0 48px;text-wrap:pretty}
.cover-m{display:flex;gap:36px;margin:0}
.cover-m dt{font-size:13px;color:var(--on-navy-soft)}
.cover-m dd{margin:4px 0 0;font-size:16px;font-weight:600;white-space:nowrap}
.cover-r{padding:56px 40px 70px;display:flex;align-items:center;background:var(--canvas)}
.cover-r .stage{padding:0;background:none}
.cover .stripe.big{position:absolute;left:0;right:0;bottom:0;height:14px}

/* resumo */
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.card-d{border:1px solid var(--line);border-radius:14px;padding:22px 24px;background:var(--paper)}
.card-dt{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:650;color:var(--ink-strong);margin-bottom:12px}
.card-dt svg{color:var(--brand)}
.card-d ul,.approve ul{margin:0;padding-left:20px;font-size:15px;line-height:1.55;color:var(--ink)}
.card-d li+li,.approve li+li{margin-top:8px}
.index{margin-top:20px;border-top:1px solid var(--line);padding-top:20px;max-width:120ch}
.index p{font-size:15px;line-height:1.6;margin:0 0 8px}

/* antes e depois */
.ba{display:grid;grid-template-columns:1fr 1fr;gap:24px;flex:1;min-height:0}
.ba figure{margin:0;display:flex;flex-direction:column;min-height:0}
.ba figcaption{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:650;color:var(--ink-soft);margin-bottom:10px}
.ba figcaption.new{color:var(--brand-strong)}
.ba-img{flex:1;min-height:0;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:var(--canvas)}
.ba-img img{width:100%;display:block}
.ba-new{flex:1;min-height:0;border-radius:14px;overflow:hidden;border:1px solid var(--line)}
.ba-new .stage{height:100%;border-radius:0;padding:16px 12px;align-items:flex-start}
.ba-pts{list-style:none;margin:18px 0 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:10px 28px;font-size:14.5px;line-height:1.5}
.ba-pts li{display:flex;gap:10px}
.ba-pts svg{color:var(--brand);margin-top:3px}

/* elementos */
.els{display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:32px}
.els-r{display:flex;flex-direction:column;gap:16px}
.el{border:1px solid var(--line);border-radius:14px;padding:16px 18px;background:#fff}
.el-t{font-size:13px;font-weight:650;color:var(--ink-soft);margin-bottom:10px}
.el-b{display:flex;align-items:center;gap:10px;flex-wrap:nowrap}
.el-b.wrap{flex-wrap:wrap}
.el-b.col{flex-direction:column;align-items:flex-start}
.el-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px;align-content:start}
.el-grid .span2{grid-column:span 2}
.el-grid .span3{grid-column:span 3}
.g-sit{grid-template-columns:1fr 1fr 1fr;grid-template-areas:'sit abas abas' 'av av deg' 'et et deg'}
.a-sit{grid-area:sit}.a-abas{grid-area:abas}.a-av{grid-area:av}.a-deg{grid-area:deg}.a-et{grid-area:et}
.a-et .el-b{gap:48px}
.legend{list-style:none;margin:16px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:8px 22px;font-size:13.5px;color:var(--ink-soft)}
.legend li{display:flex;align-items:center;gap:6px}
.hdr-s{padding:14px 16px;background:var(--paper);border-radius:12px;display:flex;flex-direction:column;gap:10px}
.spec{width:100%;border-collapse:collapse;font-size:14px}
.spec th,.spec td{padding:12px 14px;border-bottom:1px solid var(--line-soft);text-align:left;vertical-align:middle}
.spec thead th{font-size:13px;color:var(--ink-strong);font-weight:650;border-bottom:1px solid var(--line)}
.spec small{display:block;font-weight:400;color:var(--ink-soft);font-size:12.5px;margin-top:2px;line-height:1.4}
.spec tbody th{width:230px;font-weight:400}
.spec tbody th b{color:var(--ink-strong)}
.row2{display:grid;grid-template-columns:auto 1fr;gap:16px;margin-top:22px}
.row2 .el-b{flex-wrap:wrap}
.cmp{display:flex;align-items:center;gap:18px;padding:16px 18px;border:1px solid var(--line);border-radius:14px}
.cmp-t{font-size:13px;font-weight:650;color:var(--ink-soft)}
.cmp-i{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.cmp-i small{font-size:12.5px;color:var(--ink-soft)}
.cmp>svg{color:var(--ink-soft)}
.tip-w{position:relative;padding-top:38px}
.tip{position:absolute;left:0;top:0;background:var(--ink-strong);color:#fff;font-size:12.5px;padding:5px 9px;border-radius:6px;white-space:nowrap}
.tip::after{content:"";position:absolute;left:16px;bottom:-4px;width:8px;height:8px;background:var(--ink-strong);transform:rotate(45deg)}
.menu-w{position:relative;align-items:flex-start;height:236px}
.dialog{border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:0 12px 32px rgb(11 53 80/.14);background:#fff}
.dialog-h{display:flex;align-items:center;gap:12px;font-size:16px;color:var(--ink-strong)}
.dialog-i{width:36px;height:36px;border-radius:50%;background:var(--coral-soft);color:var(--coral);display:flex;align-items:center;justify-content:center}
.dialog p{font-size:14px;line-height:1.5;color:var(--ink-soft);margin:10px 0 14px}
.dialog-a{display:flex;justify-content:flex-end;gap:10px}
.icons{display:flex;flex-direction:column;gap:14px}
.ic-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.ic{display:flex;align-items:center;gap:10px;min-height:48px;font-size:13.5px;padding:7px 10px;border:1px solid var(--line-soft);border-radius:10px;color:var(--ink);background:#fff}
.ic svg{color:var(--brand-strong)}
.alerts{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:22px 16px;border:1px dashed var(--line);border-radius:14px;background:var(--paper)}
.empty-i{width:52px;height:52px;border-radius:50%;background:var(--brand-soft);color:var(--brand-strong);display:flex;align-items:center;justify-content:center;margin-bottom:10px}
.empty b{font-size:15px;color:var(--ink-strong)}
.empty p{font-size:13.5px;color:var(--ink-soft);margin:6px 0 14px}
.err-t{display:flex;align-items:center;gap:6px;color:var(--coral);font-size:13px;margin:6px 0 0}
.phases{display:grid;grid-template-columns:1fr 400px;gap:32px}
.fases tbody th{width:240px;font-weight:650;color:var(--ink-strong)}
.approve{border:1px solid var(--line);border-radius:14px;padding:22px 24px;background:var(--paper)}
.checklist{list-style:none;padding:0!important}
.checklist li{display:flex;align-items:center;gap:10px}
.checklist svg{color:var(--brand)}

/* ---------- interface proposta ---------- */
.app{position:relative;width:1280px;background:var(--canvas);padding:14px;font-size:14.5px;line-height:1.45;color:var(--ink);overflow:hidden}
.frame{position:relative;height:100%;display:flex;gap:24px;background:var(--paper);border-radius:26px;padding:14px 24px 14px 14px;overflow:hidden}
.stripe{position:absolute;left:28px;right:28px;bottom:14px;height:5px;display:flex;border-radius:0 0 26px 26px;overflow:hidden}
.stripe i{flex:1}.stripe i:nth-child(1){background:var(--sky)}.stripe i:nth-child(2){background:var(--yellow)}.stripe i:nth-child(3){background:var(--lime)}
.cover .stripe{left:0;right:0;border-radius:0}
.rail{width:232px;flex-shrink:0;background:var(--navy);border-radius:20px;padding:18px 10px 12px;display:flex;flex-direction:column;color:var(--on-navy-soft)}
.rail.mini{width:64px;padding:18px 8px 12px;align-items:center}
.logo{display:flex;align-items:center;gap:10px;color:#fff;font-size:21px;font-weight:650;letter-spacing:-0.01em;padding:0 8px 16px}
.logo svg{color:var(--sky)}
.rail.mini .logo{padding:0 0 12px}
.grp{display:flex;flex-direction:column;gap:2px;margin-bottom:10px;width:100%}
.grp-t{font-size:12px;font-weight:600;color:var(--on-navy-soft);padding:6px 10px 4px;letter-spacing:.01em}
.grp-sep{height:1px;background:rgb(255 255 255/.16);margin:6px 8px 8px}
.nav-i{display:flex;align-items:center;gap:12px;height:40px;padding:0 10px;border-radius:var(--r);font-size:14.5px;color:var(--on-navy-soft);white-space:nowrap}
.rail.mini .nav-i{width:44px;height:44px;justify-content:center;padding:0}
.nav-i.on{background:var(--sky);color:var(--ink-strong);font-weight:600}
.rail-pe{margin-top:auto;border-top:1px solid rgb(255 255 255/.16);padding-top:8px;display:flex;flex-direction:column;gap:2px;width:100%}
.rail.mini .rail-pe{align-items:center}
.main{flex:1;min-width:0;display:flex;flex-direction:column}
.top{height:56px;display:flex;align-items:center;gap:16px;flex-shrink:0}
.crumbs{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--ink-soft);min-width:0;white-space:nowrap;overflow:hidden}
.crumbs a{color:var(--ink-soft)}
.crumbs [aria-current]{color:var(--ink-strong);font-weight:600}
.crumbs svg{color:#8aa0ad}
.top-r{margin-left:auto;display:flex;align-items:center;gap:10px;flex-shrink:0}
.search{display:flex;align-items:center;gap:8px;height:38px;width:270px;padding:0 6px 0 12px;border:1px solid var(--line);border-radius:var(--r);background:#fff;color:var(--ink-soft);font-size:14px;text-align:left}
.search span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13.5px}
kbd{display:inline-flex;align-items:center;height:22px;padding:0 6px;border:1px solid var(--line);border-bottom-width:2px;border-radius:6px;font-family:inherit;font-size:12px;color:var(--ink-soft);background:var(--paper);margin-right:3px}
.bell{position:relative}
.bell .dot{position:absolute;top:7px;right:8px;width:8px;height:8px;border-radius:50%;background:var(--coral);box-shadow:0 0 0 2px #fff}
.user{display:flex;align-items:center;gap:8px;height:40px;padding:0 8px 0 4px;border:0;border-radius:var(--r);background:transparent;color:var(--ink);text-align:left}
.user-t{display:flex;flex-direction:column;line-height:1.2}
.user-t b{font-size:13.5px;font-weight:600}
.user-t small{font-size:12px;color:var(--ink-soft)}
.content{flex:1;min-height:0;padding:10px 0 20px;display:flex;flex-direction:column;gap:16px;position:relative}
.ph{display:flex;align-items:flex-start;gap:20px}
.ph-t{font-size:28px;line-height:1.2;font-weight:650;letter-spacing:-0.015em;color:var(--ink-strong)}
.ph-l{margin:4px 0 0;color:var(--ink-soft);font-size:14.5px}
.ph-a{margin-left:auto;display:flex;align-items:center;gap:10px;flex-shrink:0}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 16px;border-radius:var(--r);font-size:14.5px;font-weight:600;border:1px solid transparent;white-space:nowrap;cursor:pointer;line-height:1}
.btn.sm{height:36px;padding:0 12px;font-size:13.5px;gap:6px}
.btn.lg{height:52px;padding:0 22px;font-size:16px;gap:10px}
.btn.primary{background:var(--brand);color:#fff}
.btn.secondary{background:var(--brand-soft);color:var(--brand-strong);border-color:var(--brand-line)}
.btn.quiet{background:#fff;color:var(--ink);border-color:var(--line)}
.btn.quiet svg{color:var(--brand-strong)}
.btn.ghost{background:transparent;color:var(--brand-strong)}
.btn.danger{background:#fff;color:var(--coral);border-color:#e3b9bd}
.btn.danger-solid{background:var(--coral);color:#fff}
.btn.icon{width:44px;padding:0}
.btn.sm.icon{width:36px}
.btn.pill{border-radius:999px}
.btn.dis{opacity:.5}
.btn.busy{background:var(--brand-strong);color:#fff}
.btn.pressed{background:var(--muted);border-color:var(--line)}
.btn.full{flex:1;width:100%}

.toolbar{display:flex;align-items:center;gap:10px}
.toolbar.wrap{flex-wrap:wrap;margin-bottom:12px}
.field{display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border:1px solid var(--line);border-radius:var(--r);background:#fff;color:var(--ink-soft)}
.field input{border:0;outline:0;font-size:14px;color:var(--ink);background:transparent;width:180px}
.field input::placeholder{color:#5f7684}
.select{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 10px 0 12px;border:1px solid var(--line);border-radius:var(--r);background:#fff;font-size:14px;color:var(--ink);white-space:nowrap}
.select svg:last-child{color:var(--brand-strong)}
.select.full{display:flex;justify-content:space-between;width:100%}
.chip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 6px 0 12px;border-radius:999px;background:var(--brand-soft);color:var(--brand-strong);font-size:13.5px;font-weight:600;border:1px solid var(--brand-line)}
.chip button{display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;border:0;background:transparent;color:var(--brand-strong);padding:0}
.ghost-chip{background:#fff;color:var(--ink);border-color:var(--line);padding-right:12px}
.seg-c{display:inline-flex;padding:3px;border-radius:12px;background:var(--muted);gap:2px}
.seg-c button{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border:0;border-radius:8px;background:transparent;font-size:13.5px;font-weight:600;color:var(--ink-soft);white-space:nowrap}
.seg-c button.on{background:#fff;color:var(--ink-strong);box-shadow:0 1px 3px rgb(11 53 80/.15)}
.seg-c.sm button{height:28px;padding:0 10px;font-size:13px}

.tbl{width:100%;border-collapse:separate;border-spacing:0;background:#fff;border:1px solid var(--line);border-radius:14px;font-size:14px}
.tbl.fixed{table-layout:fixed}
.tbl thead th:first-child{border-top-left-radius:13px}.tbl thead th:last-child{border-top-right-radius:13px}
.tbl th{display:table-cell;text-align:left;font-size:12.5px;font-weight:600;color:var(--ink-soft);background:#f7fafb;padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
.tbl th svg{display:inline;vertical-align:-2px;margin-left:2px}
.tbl td{padding:9px 12px;border-bottom:1px solid var(--line-soft);vertical-align:middle}
.sit{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.sit small{font-size:12px;color:var(--ink-soft)}
.acts.rel{position:relative}
.tbl tr:last-child td{border-bottom:0}
.tbl tr.sel td{background:#f4f9fc}
.acts{text-align:right;white-space:nowrap}
.acts .btn{vertical-align:middle}
.acts .btn+.btn{margin-left:4px}
.tbl-pe{display:flex;justify-content:space-between;font-size:13.5px;color:var(--ink-soft);padding:0 4px}
.tbl-pe a,.lnk{display:inline-flex;align-items:center;gap:6px;color:var(--brand-strong);font-weight:600;font-size:13.5px}
.who{display:flex;align-items:center;gap:12px;margin:0}
.who>span{display:flex;flex-direction:column;line-height:1.3;min-width:0}
.who-n,.who b{font-weight:600;color:var(--ink-strong)}
.who small{font-size:12.5px;color:var(--ink-soft);white-space:nowrap}
.who-n{white-space:nowrap}
.av{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:36px;height:36px;border-radius:50%;font-size:13px;font-weight:700}
.av.sm{width:30px;height:30px;font-size:12px}
.av.lg{width:56px;height:56px;font-size:19px}
.av.sky{background:#d3e9f5;color:#08547a}.av.rose{background:#f5e0eb;color:#8a3363}.av.teal{background:#d3ede8;color:#1a6159}.av.peach{background:#fbe3d3;color:#8a4418}.av.sage{background:#e2edd6;color:#3e5d28}.av.navy{background:var(--navy);color:#fff}
.st{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px 0 8px;border-radius:999px;font-size:12.5px;font-weight:600;white-space:nowrap}
.st.done,.st.ok{background:var(--green-soft);color:var(--green)}
.st.doing,.st.info{background:var(--brand-soft);color:var(--brand-strong)}
.st.todo,.st.lock,.st.off{background:var(--muted);color:var(--ink-soft)}
.st.soon,.st.warn{background:var(--amber-soft);color:var(--amber)}
.st.late{background:var(--coral-soft);color:var(--coral)}
.etapa{display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--ink-soft);white-space:nowrap}
.etapa b{color:var(--ink-strong);font-weight:600}
.etapa .seg{display:flex;gap:3px}
.etapa .seg i{width:16px;height:6px;border-radius:3px;background:var(--line)}
.etapa .seg i.on{background:var(--brand)}
.etapa .seg i.cur{background:#fff;box-shadow:inset 0 0 0 1.5px var(--brand)}

.cols{display:grid;grid-template-columns:1fr 300px;gap:18px;align-items:start}
.cols.wide{grid-template-columns:1fr 350px}
.col-main{display:flex;flex-direction:column;gap:16px;min-width:0}
.col-side{display:flex;flex-direction:column;gap:16px}
.box{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.quiet-box{background:var(--paper)}
.box-h{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.box-t{font-size:16px;font-weight:650;color:var(--ink-strong)}
.count{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 7px;border-radius:999px;background:var(--muted);font-size:12.5px;font-weight:700;color:var(--ink)}
.rows{list-style:none;margin:0;padding:0}
.rows li{display:flex;align-items:center;gap:14px;padding:10px 0;border-top:1px solid var(--line-soft)}
.rows li:first-child{border-top:0}
.rows li>.st{width:190px;justify-content:flex-start}
.rows.tight li>.st{width:auto}
.rows-t{flex:1;display:flex;flex-direction:column;line-height:1.35;min-width:0}
.rows-t b{font-weight:600;color:var(--ink-strong)}
.rows-t small{font-size:12.5px;color:var(--ink-soft)}
.dates{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:10px}
.dates li{display:flex;gap:12px;align-items:center;line-height:1.35;font-size:13.5px}
.dates li>span:last-child{display:flex;flex-direction:column}
.dates small{color:var(--ink-soft);font-size:12.5px}
.dates b{font-weight:600}
.date-b{display:flex;flex-direction:column;align-items:center;justify-content:center;width:44px;height:48px;border-radius:var(--r);background:var(--brand-soft);color:var(--brand-strong);flex-shrink:0;line-height:1.1}
.date-b b{font-size:17px}
.bar{height:8px;border-radius:4px;background:var(--line-soft);overflow:hidden;margin:4px 0 8px}
.bar i{display:block;height:100%;background:var(--brand);border-radius:4px}

.fh{display:flex;align-items:center;gap:16px}
.fh-av{display:flex}
.fh-t{min-width:0}
.fh-n{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:650;letter-spacing:-0.015em;color:var(--ink-strong)}
.tabs{display:flex;gap:2px;border-bottom:1px solid var(--line)}
.tab{display:flex;align-items:center;gap:7px;height:44px;padding:0 12px;font-size:14px;color:var(--ink-soft);border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.tab.on{color:var(--ink-strong);font-weight:600;border-color:var(--brand)}
.tabs.compact .tab{padding:0 9px;gap:6px}
.tab.on svg{color:var(--brand)}
.tab-m{display:flex}
.tab-m.done{color:var(--green)}.tab-m.warn{color:var(--amber)}.tab-m.late{color:var(--coral)}
.alert{display:flex;align-items:flex-start;gap:12px;padding:12px 14px;border-radius:12px;border:1px solid}
.alert>svg{margin-top:1px}
.alert>div{flex:1}
.alert b{font-weight:650;color:var(--ink-strong)}
.alert p{margin:2px 0 0;font-size:13.5px;color:var(--ink-soft)}
.alert .btn{align-self:center}
.alert.warn{background:var(--amber-soft);border-color:#f0dc9a}.alert.warn>svg{color:var(--amber)}
.alert.info{background:var(--brand-soft);border-color:var(--brand-line)}.alert.info>svg{color:var(--brand-strong)}
.alert.err{background:var(--coral-soft);border-color:#e9bfc3}.alert.err>svg{color:var(--coral)}
.alert.ok{background:var(--green-soft);border-color:#c6dfb3}.alert.ok>svg{color:var(--green)}
.alert.sm{padding:10px 12px;font-size:13.5px}
.obj{padding:12px 0;border-top:1px solid var(--line-soft)}
.obj:first-of-type{border-top:0}
.obj-t{display:flex;justify-content:space-between;gap:14px;align-items:flex-start;margin-bottom:10px}
.obj-t b{font-weight:600;color:var(--ink-strong);max-width:46ch}
.obj-d{display:flex;gap:26px;align-items:flex-end}
.mini-dl{display:flex;flex-direction:column;gap:4px;margin:0;font-size:12.5px}
.mini-dl div{display:flex;gap:8px}
.mini-dl dt{color:var(--ink-soft);width:74px}
.mini-dl dd{margin:0;color:var(--ink)}
.props{background:#fff;border:1px solid var(--line);border-radius:14px;padding:4px 16px;gap:0}
.props section{padding:12px 0;border-top:1px solid var(--line-soft);display:flex;flex-direction:column;gap:8px}
.props section:first-child{border-top:0}
.props-t{font-size:12.5px;font-weight:650;color:var(--ink-soft)}
.props dl{margin:0;display:flex;flex-direction:column;gap:5px;font-size:13.5px}
.props dl div{display:flex;justify-content:space-between;gap:10px}
.props dt{color:var(--ink-soft)}
.props dd{margin:0;font-weight:600;text-align:right}
.doc{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--brand-strong);font-weight:600}

.wiz{display:grid;grid-template-columns:260px 1fr;gap:20px;align-items:start}
.steps{list-style:none;margin:0;padding:8px;background:#fff;border:1px solid var(--line);border-radius:14px}
.steps li{display:flex;align-items:center;gap:12px;padding:9px 8px;border-radius:var(--r);line-height:1.3}
.steps li span:last-child{display:flex;flex-direction:column}
.steps b{font-weight:600;font-size:14px;color:var(--ink)}
.steps small{font-size:12px;color:var(--ink-soft)}
.steps li.cur{background:var(--brand-soft)}
.steps li.cur b{color:var(--ink-strong)}
.sn{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;border:1.5px solid var(--line);font-size:13px;font-weight:700;color:var(--ink-soft);background:#fff;flex-shrink:0}
.sn.done{background:var(--green);border-color:var(--green);color:#fff}
.sn.cur{border-color:var(--brand);color:var(--brand-strong)}
.wiz-f{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;display:flex;flex-direction:column}
.wiz-h{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.tag{font-size:12px;font-weight:650;padding:3px 9px;border-radius:999px;background:var(--brand-soft);color:var(--brand-strong)}
.lbl{display:block;font-size:14px;font-weight:600;color:var(--ink);margin:12px 0 6px;padding:0}
.req{font-weight:400;color:var(--ink-soft)}
.inp{display:block;width:100%;height:42px;padding:0 12px;border:1px solid var(--line);border-radius:var(--r);background:#fff;font-size:14px;color:var(--ink)}
.inp.ta{height:84px;padding:10px 12px;line-height:1.5;resize:none}
.inp.invalid{border-color:var(--coral);box-shadow:0 0 0 3px var(--coral-soft)}
.fs{border:0;margin:6px 0 0;padding:0}
.choices{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.choices.col{grid-template-columns:1fr}
.el .choices{grid-template-columns:1fr}
.choice{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:var(--r);font-size:14px;background:#fff}
.choice.on{border-color:var(--brand);background:var(--brand-soft);font-weight:600}
.choice input,.checks input{accent-color:var(--brand);width:18px;height:18px;margin:0}
.checks{display:grid;grid-template-columns:repeat(4,auto);justify-content:start;gap:8px 22px;font-size:14px}
.checks label{display:flex;align-items:center;gap:8px;min-height:36px}
.actionbar{position:absolute;left:0;right:0;bottom:6px;display:flex;align-items:center;gap:10px;padding:12px 16px;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 -6px 20px rgb(11 53 80/.08)}
.saved{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--green);font-weight:600}

.strip{display:flex;align-items:center;gap:28px;padding:12px 16px;border:1px solid var(--line);border-radius:14px;background:#fff;font-size:14px;color:var(--ink-soft)}
.strip span{display:flex;align-items:center;gap:8px}
.strip svg{color:var(--brand-strong)}
.strip b{color:var(--ink-strong);font-size:16px}
.strip .lnk{margin-left:auto}
.menu{position:absolute;z-index:40;width:250px;padding:6px;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 32px rgb(11 53 80/.16)}
.menu.static{top:52px;left:0}
.menu.in-td{top:calc(100% - 8px);right:10px;width:260px;text-align:left}
.menu a{display:flex;align-items:center;gap:10px;height:40px;padding:0 10px;border-radius:8px;font-size:14px;color:var(--ink)}
.menu a:first-child{background:var(--paper)}
.menu a svg{color:var(--brand-strong)}
.menu hr{border:0;border-top:1px solid var(--line-soft);margin:6px 4px}
.menu .danger-i,.menu .danger-i svg{color:var(--coral)}
.scrim{position:absolute;inset:0;background:rgb(6 36 58/.36);z-index:30}
.palette{position:absolute;z-index:31;left:330px;top:90px;width:620px;background:#fff;border-radius:16px;box-shadow:0 24px 60px rgb(6 36 58/.35);overflow:hidden}
.pal-in{display:flex;align-items:center;gap:12px;height:60px;padding:0 18px;border-bottom:1px solid var(--line);font-size:18px;color:var(--ink-strong)}
.pal-in svg{color:var(--brand-strong)}
.typed{font-weight:500}
.caret{width:2px;height:24px;background:var(--brand);margin-left:-10px;flex:1;max-width:2px}
.pal-in kbd{margin-left:auto}
.pal-g{padding:8px}
.pal-g+.pal-g{border-top:1px solid var(--line-soft)}
.pal-gt{font-size:12px;font-weight:650;color:var(--ink-soft);padding:6px 10px}
.pal-i{display:flex;align-items:center;gap:12px;height:44px;padding:0 10px;border-radius:var(--r);font-size:14.5px}
.pal-i svg{color:var(--brand-strong)}
.pal-i small{margin-left:auto;font-size:12.5px;color:var(--ink-soft)}
.pal-i.on{background:var(--brand-soft);font-weight:600;color:var(--ink-strong)}
.pal-k{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:400;color:var(--ink-soft)}
.pal-pe{display:flex;gap:20px;padding:12px 18px;border-top:1px solid var(--line);background:var(--paper);font-size:12.5px;color:var(--ink-soft)}

.score{display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border:1px solid var(--line);border-radius:14px}
.sc{display:flex;flex-direction:column;gap:4px;padding:14px 16px}
.sc+.sc{border-left:1px solid var(--line-soft)}
.sc-r{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-soft)}
.sc-r svg{color:var(--brand-strong)}
.sc-v{font-size:14px;color:var(--ink-soft)}
.sc-v b{font-size:26px;color:var(--ink-strong);font-weight:650;margin-right:2px}
.sc-d{display:flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600}
.sc-d.up{color:var(--green)}.sc-d.down{color:var(--coral)}.sc-d.eq{color:var(--ink-soft)}
.cov{display:grid;grid-template-columns:200px 1fr 70px;gap:14px;align-items:center;padding:8px 0;font-size:14px}
.cov-b{height:10px;background:var(--line-soft);border-radius:5px;overflow:hidden}
.cov-b i{display:block;height:100%;background:var(--brand);border-radius:5px}
.cov .num{text-align:right;color:var(--ink-soft)}
.cov .num b{color:var(--ink-strong)}
.demo{font-size:12px;color:var(--ink-soft);margin:0}

.set{display:grid;grid-template-columns:220px 1fr 260px;gap:18px;align-items:start}
.set-n{display:flex;flex-direction:column;gap:2px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:6px}
.set-n a{display:flex;align-items:center;gap:10px;height:42px;padding:0 10px;border-radius:var(--r);font-size:14px}
.set-n a svg{color:var(--brand-strong)}
.set-n a.on{background:var(--brand-soft);font-weight:600;color:var(--ink-strong)}
.set-f{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px}
.set-row{display:grid;grid-template-columns:130px 1fr;align-items:center;gap:14px;padding:12px 0;border-top:1px solid var(--line-soft)}
.set-row .lbl{margin:0}
.set-f .ph-l{margin-bottom:8px}
.logo-up{display:flex;align-items:center;gap:14px}
.logo-up>span:last-child{display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.logo-up small{font-size:12px;color:var(--ink-soft)}
.logo-box{width:64px;height:64px;border-radius:12px;border:1px dashed var(--line);display:flex;align-items:center;justify-content:center;color:var(--ink-soft);background:var(--paper)}
.color{display:flex;align-items:center;gap:10px}
.color .inp{width:150px}
.sw{width:42px;height:42px;border-radius:var(--r);border:1px solid var(--line);flex-shrink:0}
.check-ok{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;margin:8px 0 4px;border-radius:12px;background:var(--green-soft);font-size:13.5px;color:var(--ink)}
.check-ok svg{color:var(--green)}
.set-pe{display:flex;align-items:center;gap:10px;margin-top:14px;padding-top:14px;border-top:1px solid var(--line-soft)}
.prev{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px}
.prev-s{display:flex;gap:8px;margin-top:10px;height:160px;padding:8px;background:var(--paper);border-radius:12px}
.prev-r{width:60px;background:#0b3550;border-radius:10px;padding:10px 8px;display:flex;flex-direction:column;gap:6px}
.prev-r i{height:10px;border-radius:4px;background:rgb(255 255 255/.25)}
.prev-r i.on{background:var(--sky)}
.prev-m{flex:1;display:flex;flex-direction:column;gap:8px;padding:6px}
.prev-h{height:12px;width:70%;border-radius:4px;background:var(--line)}
.prev-b{align-self:flex-start;background:#0a6a9a;color:#fff;font-size:11px;font-weight:600;padding:6px 9px;border-radius:7px}
.prev-l{height:8px;border-radius:4px;background:var(--line-soft)}
.prev-l.s{width:60%}

/* celular */
.phones-stage{align-items:center}
.phones{display:flex;gap:26px}
.phone{position:relative;width:390px;height:844px;background:var(--paper);border-radius:36px;border:10px solid #0f2a3d;overflow:hidden;display:flex;flex-direction:column}
.ph-top{display:flex;align-items:center;gap:8px;height:58px;padding:0 10px 0 16px;background:var(--paper);border-bottom:1px solid var(--line);flex-shrink:0}
.ph-top>svg{color:var(--brand)}
.ph-top b{font-size:17px;font-weight:650;color:var(--ink-strong)}
.ph-body{flex:1;overflow:hidden;padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.ph-body .field{width:100%}
.ph-body .field input{width:100%}
.m-chips{display:flex;gap:8px}
.m-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.m-card-a{width:100%;display:flex}
.m-fh{display:flex;gap:12px;align-items:center}
.m-fh>span{display:flex;flex-direction:column}
.m-fh b{font-size:19px;font-weight:650;color:var(--ink-strong)}
.m-fh small{font-size:13px;color:var(--ink-soft)}
.m-tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:0 -16px;padding:0 10px}
.m-tabs a{display:flex;align-items:center;gap:6px;height:44px;padding:0 8px;font-size:13.5px;color:var(--ink-soft);border-bottom:2px solid transparent;margin-bottom:-1px}
.m-tabs a.on{color:var(--ink-strong);font-weight:600;border-color:var(--brand)}
.m-steps{display:flex;flex-direction:column;gap:2px;padding:10px 12px;background:#fff;border:1px solid var(--line);border-radius:12px}
.m-steps b{font-weight:650;color:var(--ink-strong)}
.m-steps small{font-size:13px;color:var(--ink-soft)}
.m-ta{height:90px}
.m-bar{display:flex;gap:10px;padding:10px 14px;background:#fff;border-top:1px solid var(--line);flex-shrink:0}
.ph-nav{display:flex;margin:0 10px 10px;padding:5px;background:var(--navy);border-radius:20px;flex-shrink:0}
.ph-nav a{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 0;border-radius:14px;font-size:11.5px;color:var(--on-navy-soft)}
.ph-nav a.on{background:var(--sky);color:var(--ink-strong);font-weight:600}
.m-scrim{position:absolute;inset:0;background:rgb(6 36 58/.4);z-index:5}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:6;background:#fff;border-radius:22px 22px 0 0;padding:10px 16px 20px;display:flex;flex-direction:column;gap:2px}
.grab{width:40px;height:5px;border-radius:3px;background:var(--line);align-self:center;margin-bottom:10px}
.sheet .box-t{margin:0 0 6px 4px}
.sheet a{display:flex;align-items:center;gap:14px;height:52px;padding:0 6px;font-size:15.5px;border-top:1px solid var(--line-soft)}
.sheet a svg{color:var(--brand-strong)}
`;

const PINOS = `for (const palco of document.querySelectorAll("[data-pins]")) {
  const caixa = palco.querySelector(".zoom"), z = parseFloat(caixa.style.zoom) || 1, cr = caixa.getBoundingClientRect();
  for (const [k, v] of Object.entries(JSON.parse(palco.dataset.pins))) {
    const [n, pos = "tl", dx = 0, dy = 0] = Array.isArray(v) ? v : [v];
    const el = caixa.querySelector('[data-k="' + k + '"]');
    if (!el) { document.documentElement.dataset.erro = (document.documentElement.dataset.erro || "") + " " + k; continue; }
    const r = el.getBoundingClientRect(), x = (r.left - cr.left) / z, y = (r.top - cr.top) / z, w = r.width / z, h = r.height / z;
    const P = { tl: [x - 20, y - 20], tr: [x + w - 10, y - 20], bl: [x - 20, y + h - 10], br: [x + w - 10, y + h - 10], l: [x - 36, y + h / 2 - 15], r: [x + w + 6, y + h / 2 - 15], t: [x + w / 2 - 15, y - 34], b: [x + w / 2 - 15, y + h + 4] }[pos];
    const pino = document.createElement("span");
    pino.className = "pin"; pino.setAttribute("aria-hidden", "true"); pino.textContent = n;
    pino.style.left = P[0] + dx + "px"; pino.style.top = P[1] + dy + "px";
    caixa.appendChild(pino);
  }
}`;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>IncluiEdu · Proposta visual da interface</title><style>${CSS}</style></head><body>${paginas.join("\n")}<script>document.fonts.ready.then(() => { ${PINOS}; document.documentElement.dataset.pronto = "1"; });</script></body></html>`;
if (paginas.length !== TOTAL) throw new Error(`${paginas.length} páginas, mas TOTAL=${TOTAL}`);
const ARQ = join(PASTA, "proposta-visual.html");
writeFileSync(ARQ, html);

// ---------------------------------------------------------------- PDF e prévias
const puppeteer = require("puppeteer-core");
const navegador = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--allow-file-access-from-files"] });
try {
  const pg = await navegador.newPage();
  await pg.setViewport({ width: 1440, height: 1018, deviceScaleFactor: 1 });
  await pg.goto(pathToFileURL(ARQ).href, { waitUntil: "load" });
  await pg.waitForSelector("html[data-pronto]");
  const erro = await pg.evaluate(() => document.documentElement.dataset.erro);
  if (erro) throw new Error(`números sem elemento: ${erro}`);
  await pg.pdf({ path: join(PASTA, "Proposta_Visual_IncluiEdu.pdf"), width: "1440px", height: "1018px", printBackground: true, preferCSSPageSize: true });
  const previas = process.argv[2];
  if (previas) {
    mkdirSync(previas, { recursive: true });
    await pg.emulateMediaType("print");
    const secoes = await pg.$$("section.page");
    for (let i = 0; i < secoes.length; i++) await secoes[i].screenshot({ path: join(previas, `p${String(i + 1).padStart(2, "0")}.png`) });
  }
  console.log(`${paginas.length} páginas · ${ARQ}`);
} finally {
  await navegador.close();
}
