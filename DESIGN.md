---
name: IncluiEdu
description: Plataforma municipal de educação inclusiva; menos apoio, mais autonomia.
colors:
  navy: "#0b3550"
  ink: "#0b3550"
  ink-strong: "#06243a"
  ink-soft: "#4a6577"
  on-navy: "#ffffff"
  on-navy-soft: "#c3d7e3"
  navy-line: "rgb(255 255 255 / 0.16)"
  navy-hover: "rgb(255 255 255 / 0.1)"
  brand: "#0a6a9a"
  brand-strong: "#08547a"
  brand-soft: "#e2f1f8"
  lilac: "#cfe5f1"
  accent-sky: "#4fb3e3"
  canvas: "#dce6eb"
  paper: "#f3f6f8"
  paper-raised: "#ffffff"
  surface-muted: "#e6eef1"
  line: "#cddbe2"
  green: "#23703f"
  green-soft: "#e4f2d8"
  amber: "#7a4d00"
  amber-soft: "#fff4cc"
  coral: "#923f48"
  coral-soft: "#f7dee0"
  signal-lime: "#7cb93a"
  signal-yellow: "#f5be0b"
  signal-orange: "#f4693a"
  signal-track: "#e3ecef"
  sky-soft: "#e2f1f8"
  sky-ink: "#0a6a9a"
  teal-soft: "#d3ede8"
  teal-ink: "#1a6159"
  peach-soft: "#fbe3d3"
  peach-ink: "#8a4418"
  sage-soft: "#e2edd6"
  sage-ink: "#3e5d28"
  rose-soft: "#f5e0eb"
  rose-ink: "#8a3363"
typography:
  display:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.015em"
  headline-page:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  headline-mobile:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.4
  body-reading:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Noto Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
rounded:
  control: "10px"
  card: "22px"
  frame: "30px"
  shell: "32px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "14px"
  md: "20px"
  card: "22px"
  lg: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.paper-raised}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.brand-strong}"
  button-primary-sm:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.paper-raised}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "36px"
  button-primary-lg:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.paper-raised}"
    typography: "{typography.body-reading}"
    rounded: "{rounded.control}"
    padding: "12px 24px"
    height: "52px"
  button-primary-on-navy:
    backgroundColor: "{colors.accent-sky}"
    textColor: "{colors.ink-strong}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.lilac}"
  button-quiet:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-ghost:
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.brand-soft}"
  button-danger:
    textColor: "{colors.coral}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-danger-hover:
    backgroundColor: "{colors.coral-soft}"
  icon-button:
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.control}"
    size: "44px"
  icon-button-sm:
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.control}"
    size: "36px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
    height: "44px"
  card:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  board:
    backgroundColor: "{colors.surface-muted}"
    rounded: "{rounded.frame}"
    padding: "14px"
  hero-navy:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    rounded: "{rounded.frame}"
    padding: "32px"
  nav-link:
    textColor: "{colors.on-navy-soft}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    height: "42px"
  nav-link-active:
    backgroundColor: "{colors.accent-sky}"
    textColor: "{colors.ink-strong}"
  page-tab:
    textColor: "{colors.ink-soft}"
    typography: "{typography.body}"
    padding: "0 12px"
    height: "44px"
  page-tab-active:
    textColor: "{colors.brand-strong}"
  data-table:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "12px"
  data-table-header:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-soft}"
    padding: "10px 12px"
  filter-chip:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.pill}"
    padding: "0 10px 0 12px"
    height: "32px"
  segmented:
    backgroundColor: "{colors.surface-muted}"
    rounded: "{rounded.control}"
    padding: "4px"
  segmented-active:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    height: "44px"
  empty-state-icon:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.pill}"
    size: "48px"
  status-pill-good:
    backgroundColor: "{colors.signal-lime}"
    textColor: "{colors.ink-strong}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  status-pill-info:
    backgroundColor: "{colors.accent-sky}"
    textColor: "{colors.ink-strong}"
  status-pill-mid:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.ink-strong}"
  status-pill-alert:
    backgroundColor: "{colors.signal-orange}"
    textColor: "{colors.ink-strong}"
  status-pill-neutral:
    backgroundColor: "{colors.signal-track}"
    textColor: "{colors.ink-soft}"
  badge-neutral:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-alert:
    backgroundColor: "{colors.coral-soft}"
    textColor: "{colors.coral}"
  status-badge-done:
    backgroundColor: "{colors.green-soft}"
    textColor: "{colors.green}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  status-badge-soon:
    backgroundColor: "{colors.amber-soft}"
    textColor: "{colors.amber}"
  status-badge-late:
    backgroundColor: "{colors.coral-soft}"
    textColor: "{colors.coral}"
  status-badge-doing:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
  support-steps-square:
    backgroundColor: "{colors.ink-strong}"
    rounded: "3px"
    size: "14px"
  support-steps-square-mini:
    backgroundColor: "{colors.ink-strong}"
    rounded: "2px"
    size: "8px"
  support-steps-square-goal:
    backgroundColor: "{colors.green}"
---

# Design System: IncluiEdu

## Overview

**Creative North Star: "Menos apoio, mais autonomia"**

O IncluiEdu gira em torno da trajetória do estudante. A linha do apoio liga o registro de aula, a ficha, o Painel e o portal da família: cada tela responde, de um jeito ou de outro, se o estudante está precisando de menos ajuda do que antes. O sistema visual existe para tornar essa resposta legível num relance, no intervalo entre aulas e no celular. A assinatura do produto, os **Degraus de apoio**, é a forma gráfica dessa ideia: quadrados que sobem conforme o estudante ganha autonomia. Ela aparece no cabeçalho da ficha, nos cartões do Resumo, na Evolução, no cartão depois de salvar uma aula, no portal da família e no Painel, sempre com o mesmo desenho.

O tom é **calmo, preciso e profissional**. O marinho segura a moldura (menu lateral e barra do celular); o conteúdo fica em cartões e tabelas brancos sobre um papel cinza-azulado. As telas da equipe abrem com um cabeçalho sóbrio (título, uma linha de contexto e as ações à direita), não com um herói marinho. A cor de estado (verde, âmbar, laranja, coral) só aparece quando um limite é cruzado, e sempre acompanhada de palavras e ícone; rótulos (gostos, barreiras, serviços) nunca usam cor de estado. Cada conceito tem um ícone só, tirado do dicionário de ícones. Os personagens em azul-claro ficam onde o acolhimento é a função: portal da família, telas da terapeuta, Ajuda, Minha jornada, jogos e telas de aviso. A densidade é de ferramenta de trabalho (modo Operate): varredura e consistência valem mais que expressão. O tom é pedagógico, nunca clínico.

`docs/visual.md` é o caderno de regras detalhado do projeto (tokens, escala, cantos, kit de formulário, moldura no celular, "Menos texto", assinatura, personagens, movimento); este DESIGN.md é o resumo legível por máquina. `docs/plano-interface-profissional.md` registra a reforma de interface (botões, ícones, estrutura, listas, ficha, Início, Painel, formulários, configurações e tom) que este arquivo descreve como ela ficou no código.

**Key Characteristics:**
- Marinho como moldura: menu lateral em grupos e barra do celular; no conteúdo, só nas telas da família, da terapeuta, de aviso, nas boas-vindas da jornada e no painel das contas de demonstração do login, com troca de papéis de cor (`surface-navy`).
- Cabeçalho comum nas telas da equipe: título, data ou contexto numa linha, ações à direita (a principal por último).
- Cartões e tabelas brancos com borda fina sobre papel cinza-azulado; profundidade por tom, não por sombra.
- Uma família tipográfica (Noto Sans), títulos e números em negrito; 12 px só em selo e gráfico.
- Quatro cantos: 10 (botões, campos, blocos internos), 22, 30 e pílula (só selos, filtros e chips); a moldura da tela, 32, é a única exceção.
- Um ícone por conceito, do dicionário em `src/components/icons.ts`; situação sempre com ícone, palavra e cor.
- Cor de estado só quando um limite é cruzado; o nível de apoio e os rótulos são neutros.
- Os Degraus de apoio, com o mesmo desenho em toda tela que mostra nível de apoio: por aula, por área ou em média.
- Menos texto: dizer uma vez, rótulo no lugar de frase, seção vazia some.

## Colors

Uma paleta fria e contida: marinho e azul estruturam tudo, o azul-claro marca ação e item ativo sobre o marinho, e os sinais quentes ficam guardados para quando os dados pedem.

### Primary
- **Marinho Âncora** (`navy`): superfície do menu lateral, da barra do celular, do herói das telas da família, da terapeuta e de aviso, das boas-vindas da jornada e do painel das contas de demonstração do login. Também é a cor do texto (`ink`, mesmo valor) em todo o papel claro.
- **Marinho Profundo** (`ink-strong`): texto sobre os preenchimentos claros (azul-claro, lima, amarelo, laranja), fundo da dica dos botões só de ícone e cor dos quadrados dos Degraus de apoio.
- **Azul Ação** (`brand`): botões primários, links, foco do teclado, barra de carregamento, traço da aba atual e toda quantidade sem juízo nos gráficos (barras, colunas, anéis, medidores, nível de apoio).
- **Azul Ação Firme** (`brand-strong`): hover do botão primário, texto de link, de aba atual, do botão secundário e do botão fantasma.

### Secondary
- **Azul Brisa** (`brand-soft`, com `lilac` no hover): fundo do botão secundário, hover do botão fantasma, filtro aplicado (chip removível), círculo do ícone no estado vazio, opção escolhida na busca rápida, passo atual, selo informativo (serviços, gostos, "em andamento"); destaque pontual, nunca o fundo de uma faixa inteira. Os nomes `lilac-*` ficaram dos tokens antigos e hoje são tons de azul-claro.
- **Azul-Céu da Apresentação** (`accent-sky`): ação e item ativo sobre o marinho (com texto `ink-strong`), foco do teclado dentro do marinho, estado informativo nos gráficos e no selo "Estável". Só preenchimento: sobre branco não chega a 4.5:1.

### Tertiary (estado)
- **Verde Alcançado** (`green` / `green-soft`): objetivo alcançado, confirmação, situação "concluído", meta atingida nos Degraus de apoio, marca alcançada na Jornada (≥ 3:1 sobre branco).
- **Âmbar Atenção** (`amber` / `amber-soft`): aviso em texto e selo (pendência, "vence em breve", "atenção", nota de acessibilidade a seguir); também a faixa de "sugestão da IA para análise".
- **Coral Alerta** (`coral` / `coral-soft`): erro, exclusão, situação vencida ou atrasada, alerta em texto.
- **Sinais do Painel** (`signal-lime`, `signal-yellow`, `signal-orange`, trilho `signal-track`): estado nos dados (bom, intermediário, atenção), sempre como preenchimento com texto `ink-strong` por cima e o valor também em texto. As três cores da apresentação também formam a faixa de 6 px na base da moldura e da carteirinha.
- **Categorias** (pares `sky`, `teal`, `peach`, `sage`, `rose`, cada um `*-soft` de fundo com `*-ink` de texto, ≥ 4.5:1): tipos de tarefa, temas do calendário (também o marcador de data nas Próximas datas do Início), capítulos da jornada (nos cartões da Jornada; a barra de progresso é em Azul Ação), onde a atividade acontece (sala comum céu, AEE verde-água, casa sálvia) e o tipo "Recurso" da linha do tempo (verde-água). Nos gráficos, a categoria entra pela tinta do par (`*-ink`). Nunca estado.

### Neutral
- **Papel** (`paper`): fundo da área de conteúdo dentro da moldura e dos campos de formulário.
- **Branco Cartão** (`paper-raised`): cartões, tabelas, caixas do Início, placar do Painel e painéis flutuantes.
- **Névoa** (`canvas`): fundo da página atrás da moldura.
- **Quadro Cinza** (`surface-muted`): quadros que agrupam cartões (Painel, Resumo, jornada), cabeçalho e linha de grupo das tabelas, fundo do grupo segmentado, hover de abas e de linhas.
- **Linha** (`line`): bordas de cartão, tabela, campo e divisórias; pontos vazios da grade dos Degraus de apoio; selo neutro.
- **Texto de Apoio** (`ink-soft`): dicas, metadados, legendas, cabeçalho de tabela, caminho da página, abas não escolhidas, placeholder.
- **Sobre o Marinho** (`on-navy` títulos, 12,8:1; `on-navy-soft` apoio e títulos dos grupos do menu, 8,6:1; `navy-line` linhas; `navy-hover` realce).

### Named Rules
**The Cor pela Tendência Rule.** A cor fala da tendência, não do rótulo. O nível de apoio é neutro (marinho e azul); só o selo de tendência (`TrendChip`) carrega cor de estado ("Avançando" e "Meta alcançada" lima, "Estável" azul-céu, "Pede atenção" laranja, "Poucos registros" neutro), sempre com palavra e ícone. "Pede atenção" só quando um limite é cruzado (o apoio subiu um nível, em média, nas aulas recentes, ou 2 recusas nas 4 últimas); "sem avanço por algumas aulas" é Estável, com uma dica pedagógica. Precisar de apoio físico não é alerta: nada de âmbar, laranja ou coral para nível de apoio.

**The Rótulo Não É Estado Rule.** Gostos, barreiras, serviços (AEE, profissional de apoio), tipos e contextos são rótulos: selo azul-brisa ou neutro, ou um par de categoria; as barras de barreiras e de motivos de recusa no Painel são em Azul Ação. Verde, âmbar e coral ficam para a situação que pede ação ou confirma algo (vencido, pendente, validado, alcançado). O mesmo fato tem uma cor só em todas as telas: **vencido é sempre coral** (selo, marca da aba, cabeçalho) e **pendente é sempre âmbar** (o Dossiê conta pendências em âmbar, nunca em coral). Atividade "Sugerida" é neutra: ainda não foi decidida. Um registro sozinho não cruza limite: os selos de participação e resultado de cada aula são neutros, e a comparação do placar do Painel é neutra (a seta diz a direção). Uma lista em que todas as linhas têm aviso não pinta todas de coral: a contagem fica neutra. O anel de prazo só aparece enquanto está no prazo; vencido, o cartão mostra "N dias de atraso" e o selo coral, sem anel.

**The Um Marinho Rule.** No máximo um bloco marinho por tela, além do menu, e as telas da equipe não têm nenhum: abrem com o cabeçalho comum (`PageHeader`). O marinho no conteúdo fica para o herói da família, da terapeuta e das telas de aviso, para as boas-vindas da jornada e para o painel das contas de demonstração do login. Dentro dele, texto só em `on-navy`/`on-navy-soft` e ação em azul-céu; nunca `ink`, `ink-soft` ou `brand` sobre o marinho. Os componentes leem os papéis (`action`, `surface-ink`…) que `surface-navy` troca, e não fixam cor dentro dele (na impressão, o marinho vira papel claro).

**The Nenhum Hex Novo Rule.** Só os tokens de `src/app/globals.css`; nada de hex novo nem de cor da paleta padrão do Tailwind nos componentes. O tema do município troca os tokens, não os componentes.

## Typography

**Display Font:** Noto Sans (com system-ui, sans-serif)
**Body Font:** Noto Sans (com system-ui, sans-serif)
**Label/Mono Font:** JetBrains Mono, só em código

**Character:** Uma família só, humanista e legível em qualquer tamanho; a hierarquia vem do peso (títulos e números em negrito, com leve aperto de -0,015em) e do tamanho, nunca de uma segunda fonte.

### Hierarchy
- **Display** (700, 56 px, 1): número em destaque (hoje, só nos jogos).
- **Headline** (700, 40 px, 1,12): título do herói marinho (família, terapeuta, telas de aviso, boas-vindas).
- **Headline de página** (700, 32 px, 1,25): título de página comum (`PageHeader`, h1) no computador; 24 px no celular, onde palavras longas como "Acompanhamento" não cabem. Também o número do placar do Painel.
- **Title** (500, 20 px): títulos de seção, fora de cartão (`SectionHeading`); o título de cartão fica em 16 px (`SectionTitle`). 24 px para título de aba, subtítulo de página (`PageHeader` nível 2, 600) e número em anel, 32 px para número de cartão.
- **Body Reading** (400, 16 px, 1,5): leitura corrida, títulos de cartão e de caixa (Pendências, Próximas datas, Dados), botão grande; até ~65ch.
- **Body** (400, 14 px, 1,5): texto de interface, campos, botões (500), tabelas, caminho da página, abas, rótulos e dicas de campo, metadados (autor · data), frases sob gráficos, mensagens de vazio.
- **Label** (500, 12 px): só selos e texto de gráfico (eixos, legendas, centro de anel, rótulos, bordas e datas dos Degraus de apoio), a dica do botão só de ícone, as teclas da busca rápida, a contagem "3/5" dos passos de formulário e o rótulo sob o ícone na barra do celular. Nada abaixo de 12 px.

### Named Rules
**The Escala Única Rule.** Só os oito degraus 12, 14, 16, 20, 24, 32, 40, 56. Sem `text-lg` (18) e sem tamanhos arbitrários; as únicas exceções são a letra ampliada da atividade adaptada e o "A" maior do controle de tamanho do texto, onde o tamanho é o conteúdo. Números sempre com algarismos tabulares.

**The Doze É Selo Rule.** 12 px é de selo e de gráfico. Frase, dica, rótulo, metadado e título pequeno ficam em 14 px, também em `ink-soft`; a hierarquia vem do peso e da cor. Sem rótulo em caixa alta e sem rótulo pequeno acima de título (o tipo de um item vira selo; nenhum herói tem sobretítulo).

**The Quebra Calma Rule.** Títulos com `text-wrap: balance`, parágrafos e itens de lista com `text-wrap: pretty` (regra global): nenhuma última palavra sozinha, nenhum título com uma linha longa e outra curta.

**The Texto Que Cresce Rule.** Todo tamanho em rem: o controle de tamanho do texto e a impressão escalam a interface inteira; com o texto ampliado, palavra longa quebra em vez de empurrar a tela para o lado.

## Layout

No computador, a tela é uma moldura arredondada (máx. 1680 px) sobre a névoa, com o menu marinho preso à esquerda (248 px, ou 72 px recolhido, só com os ícones; a escolha fica guardada) e o conteúdo à direita (32 px de respiro lateral, 40 px no fim). Acima do conteúdo, a barra de cima (52 px): o caminho da página à esquerda; à direita a busca rápida (Ctrl K), o botão do Assistente, os avisos e o menu da pessoa. Nada flutua sobre o conteúdo.

Cada tela da equipe abre com o cabeçalho comum (`PageHeader`): título, uma linha de contexto e as ações à direita, a principal por último e as raras num menu "Mais" (⋯). O **Início** é o título "Início" com a data e a escola, os dois botões do dia no cabeçalho ("Registrar aula" e "Preparar atividade"; na coordenação, "Acompanhar a escola" e "Consultar um estudante") e duas colunas: na principal, a caixa "Pendências" (filtro segmentado no cabeçalho da caixa, só com os tipos que há na fila e só quando há mais de um, em colunas iguais no celular, sem item sozinho numa linha; linhas com situação, estudante e ação; "Mostrar mais" quando passa do limite) e a caixa "Desde ontem"; na lateral (320 px; 280 px abaixo de 1200 px), Próximas datas e Primeiros passos em caixas brancas, sem quadro cinza. Abaixo de 1280 px a lateral desce, em duas colunas, e no celular em uma; um bloco sozinho na linha ocupa a linha toda (as Próximas datas, então, lado a lado). As boas-vindas da jornada aparecem só no primeiro dia de uso e ocupam a largura toda acima das duas colunas; somem sozinhas no dia seguinte, ou antes com "Agora não", ao começar ou com a jornada concluída, e daí em diante a jornada fica em Primeiros passos. No celular, vêm curtas (sem o parágrafo), para as Pendências ficarem na primeira tela. O **Painel** usa o mesmo cabeçalho, sem ações, e logo abaixo uma barra só, igual em todas as abas: o recorte de escola que aplica sozinho (na rede), o período e, no fim, "Exportar" (imprimir, PDF e planilha CSV). Depois vêm as vistas em abas sublinhadas com ícone (Visão geral, Objetivos, Aulas, Atividades, Perfil, Família, Equipe, uma por vez) e, na Visão geral, um placar de quatro números "N de total" (prontos para o Censo, com estudo de caso, com plano ativo, com registro nos últimos 14 dias), cada um comparado com o início do período. **Configurações** é uma tela só: as seções à esquerda (232 px; em cima, no celular) e a seção aberta à direita, cada uma no próprio endereço. O portal da família é uma coluna só de leitura (até 768 px): esta semana, contar para a escola, o que está aprendendo; privacidade e acessos numa página própria.

**Listas** (Estudantes, Pessoas e acessos, Dossiê, Censo, Escolas e turmas) são tabelas: avatar e nome na primeira coluna, situação com `StatusBadge`, uma ação visível por linha (botão pequeno) e as demais no menu ⋯. Os filtros aplicam sozinhos (`AutoFilterForm`), sem botão "Filtrar"; cada filtro aplicado vira um chip removível, com "Limpar filtros" ao lado. Abaixo de 1280 px a tabela vira cartões, sem rolagem lateral.

Abaixo de 1024 px o menu vira a barra marinha flutuante no pé da tela (72 px de faixa, VLibras na ponta direita), o caminho dá lugar ao "← Voltar" das páginas internas e a barra de cima (56 px, com busca, Assistente, avisos e conta) sai ao rolar para baixo e volta ao rolar para cima; num formulário em uso, a barra de salvar fica no lugar da navegação de baixo. Abaixo de 768 px, a moldura encosta nas bordas (8 px), os cartões apertam o respiro (18 px) e a busca rápida aberta ocupa a tela. Nenhuma tela rola de lado a 320 px. Em telas baixas (até 860 px de altura) os itens do menu encolhem para 36 px e o menu inteiro da coordenação cabe sem rolar.

O ritmo é de ferramenta: cartões de 20 a 22 px de respiro interno, grades com 20 a 24 px de intervalo, um próximo passo por tela. Na **ficha do estudante**, o cabeçalho fica preso no topo: avatar com as iniciais, nome com a situação urgente ao lado (só vencido, atenção ou desativado), Degraus de apoio `mini` e, à direita, uma ação principal (o próximo passo da trilha, com o ícone da parte), "Abrir plano" e o menu "Mais". Ao rolar, encolhe para nome e ações numa linha (~108 px no celular). No celular o cabeçalho fica em ~200 px: nome, situação urgente, o selo de tendência no lugar dos degraus e o botão do próximo passo; a linha de dados e a nota de cuidado descem para o alto do Resumo, logo abaixo das abas, com "Dados e contatos" fechado (no tablet, só "Dados e contatos", sem repetir a linha), e "Abrir plano" sai. As abas são fixas e seguem a trilha (Resumo | Estudo de caso · Plano · Como aprende · Atividade · Registro · Evolução | Mais), cada uma com o ícone da parte e, nas da trilha, a marca de situação; numa linha a partir de 58 rem de largura e em grade de quatro (três no celular estreito) abaixo disso, sem rolar de lado e sem quebrar nome de aba ("Estudo de caso" numa linha no tablet). A barra numerada de etapas saiu: as abas carregam a situação. O Resumo tem duas colunas com nome: na principal, o trabalho (Censo, atenção, objetivos, aulas, como aprende, estudo de caso e perguntas para a reunião); na lateral, só dados (com família e terapeutas), o que a família observou e as orientações dos laudos e da saúde. Objetivo ainda sem aula é uma linha (o objetivo e a meta, levando ao Plano), não um cartão de degraus vazio, no Resumo e na Evolução (`ObjectivesWithoutLessons`). Cada aba tem uma largura só: Resumo, Como aprende e Estudo de caso usam a largura toda; as outras, uma coluna de leitura de 48 rem (768 px), onde o formulário com passos põe os passos ao lado. O estudo de caso, formulário longo, tem os passos à esquerda (`FormSteps`); abaixo de 1280 px, os passos ficam fechados no alto do formulário (`FormStepsMenu`), ali e nos formulários do Plano. Os registros anteriores e o Dossiê são listas compactas: uma linha por item (registro: degraus, data, autor, objetivo e apoio, que abre o resto; exigência: situação, nome como link, detalhe e norma).

**The Um Próximo Passo Rule.** Cada tela tem uma só ação principal visível: na ficha, o botão do próximo passo no cabeçalho; no Início, o botão do dia; numa linha de tabela, uma ação, e o resto no menu ⋯.

**The Um Nome por Passo Rule.** Cada coisa tem um nome em todas as telas: os passos da trilha vêm de `TRAIL_STEPS` (abas, Minha jornada, Ajuda, Painel); o planejamento da turma é "Planejamento com DUA" (no menu, "Planejamento DUA"; a vista do passo Atividade é "Planejar com DUA"); o que o terapeuta envia é "orientação". Botão pode usar o verbo; o passo se chama pelo substantivo.

## Elevation & Depth

O sistema é plano e por tons: profundidade vem do contraste entre névoa, papel, quadro cinza e cartão branco com borda fina, e do marinho como plano de ancoragem. Sombras são sopros de marinho, quase invisíveis, e servem a quatro casos: o realce de um cartão-link no hover, o que flutua (barra do celular, menus), a borda do que fica preso no topo ao rolar e a moldura das telas de entrada. O foco dos campos é um halo azul-céu.

### Shadow Vocabulary
- **Repouso** (`box-shadow: 0 2px 8px rgb(11 53 80 / 0.03)`): marcas pequenas sobre gráficos e trilhas, itens soltos sem borda (sugestões, materiais), opção escolhida no grupo segmentado (período, Lista | Cartões, filtro das Pendências).
- **Flutuante** (`box-shadow: 0 8px 24px rgb(11 53 80 / 0.08)`): cartão-link no hover (subindo 3 px), barra do celular, menus (conta, "Mais", Exportar, ⋯ das linhas, celular).
- **Borda Presa** (`box-shadow: 0 10px 18px -16px rgb(11 53 80 / 0.3)`): a barra de cima do celular e o cabeçalho compacto da ficha, só enquanto a página está rolada.
- **Halo de Foco** (`box-shadow: 0 0 0 4px rgb(79 179 227 / 0.35)`): campo com foco, junto da borda azul.
- **Moldura** (`box-shadow: 0 24px 80px -36px rgb(11 53 80 / 0.24)`): telas de entrada (o login e as etapas logo depois dele).

### Named Rules
**The Plano em Repouso Rule.** Cartões e tabelas ficam planos e com borda em repouso; a sombra Flutuante é só para o que flutua ou responde ao hover. Nenhuma sombra dura deslocada.

**The Exceções da Moldura Rule.** Só estas peças têm sombra própria: a moldura da aplicação sobre a névoa (`0 20px 70px`, 8%), o que abre por cima de todo o conteúdo (o painel do Assistente e a busca rápida: `0 24px 70px`, 22%) e a barra de salvar presa no rodapé (a Flutuante mais uma sombra curta para cima). Nenhum componente novo copia esses valores.

## Shapes

Quatro cantos, macios e consistentes, em toda largura: 10 px (`rounded-control`) para botões, campos, itens do menu, grupo segmentado, busca e blocos dentro de cartões; 22 px para cartões e caixas (Pendências, placar, Próximas datas); 30 px para quadros e heróis (no celular o quadro aperta o respiro para 8 px e continua concêntrico com o cartão); pílula só para selos, filtros aplicados, chips e avatares. Botão não é pílula. A moldura da aplicação é a borda da tela e fica fora da escala (32 px no computador, 24 px no celular). Bordas de 1 px na cor `line`; tracejado só para estado vazio e para a linha de meta. Marcas de gráfico (barras, quadrados dos degraus, legendas, traço da aba ativa) ficam fora da regra de cantos. As texturas listradas (`hatch`, 120°) marcam preenchimentos de gráfico e medidores, para a leitura não depender só da cor.

## Components

### Buttons
Retângulos de cantos macios, firmes e calmos (`buttonCls(variante, tamanho)` e `BUTTON_CLS` em `src/components/form-styles.ts`; `ButtonLink`, `IconButton` e `IconLink` em `src/components/ui.tsx`; não crie estilo local).
- **Shape:** canto de 10 px, texto 14 px peso 500, ícone à esquerda (16 px; 18 px no grande) com 8 px de intervalo; a seta só em "continuar/avançar".
- **Tamanhos:** pequeno (36 px de altura, com área de toque invisível de 44 px; linhas de tabela e barras de ferramentas), médio (44 px, o padrão de formulários e cabeçalhos) e grande (52 px, texto 16 px; a ação única de uma tela, como entrar).
- **Primary:** Azul Ação com texto branco (16 px de respiro lateral); a ação mais importante, uma por área. Dentro do marinho, vira azul-céu com texto Marinho Profundo, sem nenhuma opção.
- **Hover / Focus:** hover escurece para Azul Ação Firme (160 ms); foco com contorno de 2 px em `brand` a 4 px de distância (azul-céu dentro do marinho). Desabilitado: 60% de opacidade.
- **Secondary:** Azul Brisa com texto Azul Ação Firme, para ações frequentes ao lado da principal. **Quiet:** branco com borda `line` (hover escurece a borda), para Imprimir, Exportar, "Abrir plano", cancelar e navegar. **Ghost:** sem fundo, texto Azul Ação Firme, fundo azul-brisa no hover; ações em linhas de tabela e barras de ferramentas, "Limpar filtros". **Danger:** texto coral, fundo coral suave no hover (há também a versão com borda coral); sempre com confirmação.
- **Enviando** (`PendingButton`, em `src/components/pending-button.tsx`): todo botão que salva ou envia trava durante o envio, troca o ícone pelo que gira e diz o que está fazendo ("Salvando o rascunho…"), em texto e para o leitor de tela. Com dois botões no formulário ("Salvar rascunho" e "Concluir"), travam os dois e só o apertado gira.
- **Só ícone** (`IconButton`, `IconLink`): quadrado de 36, 44 ou 52 px, fantasma por padrão, sempre com nome acessível (`aria-label`) e uma dica Marinho Profundo de 12 px que aparece ao passar o mouse e no foco do teclado.
- **Mais ações** (`MoreMenu`, ícone ⋯ ou o texto "Mais"/"Exportar"): junta as ações raras num menu branco com sombra Flutuante; itens de 44 px com ícone, o de perigo em coral.

### Icons
Um ícone por conceito em toda a plataforma (lucide-react), num dicionário só, `src/components/icons.ts`: `AREA_ICONS` (áreas do menu), `PART_ICONS` e `TAB_ICONS` (partes da ficha), `ACTION_ICONS` (salvar, criar, editar, excluir, imprimir, baixar PDF, exportar planilha, buscar, filtrar, mais…), `STATUS_ICONS` (situações) e `EMPTY_ICON` (vazio sem ícone próprio). Nenhuma tela escolhe ícone por conta própria. Tamanhos: 16 px em botões, abas e selos (14 px dentro do selo de situação e na marca da aba), 20 px no menu, 24 px no estado vazio. Ícone ao lado de texto leva `aria-hidden`; ícone sozinho precisa de nome e dica.

### Chips
- **Selo de leitura** (`StatusPill`, `TrendChip`): pílula de 12 px, cor cheia dos sinais com texto Marinho Profundo, para o estado de um dado: tendência, indicadores do Painel, recebido pela escola, serviço ativo. As cinco situações têm o mesmo peso. Sempre com a palavra; a tendência sempre com ícone.
- **Situação** (`StatusBadge`): pílula suave de 12 px com o ícone da situação, a palavra e a cor juntos: concluído (verde), em andamento (azul), a fazer, bloqueado e desativado (neutros), vence em breve e atenção (âmbar), vencido (coral), informação (azul). Usado nas Pendências, nas tabelas e ao lado do nome na ficha.
- **Selo suave** (`Badge`): fundo `*-soft` com texto do mesmo tom, para rótulos e contagens. Rótulo usa azul-brisa, neutro ou um par de categoria (The Rótulo Não É Estado Rule).
- **Filtro aplicado** (`.filter-chip`): pílula azul-brisa com borda fina, nome do filtro e um X; tocar tira o filtro (área de toque ampliada para 44 px).
- **Grupo segmentado** (`Segmented`): opções de 44 px num trilho cinza de canto 10 px; a escolhida fica branca, em peso 500, com sombra de Repouso. Troca a vista (Lista | Cartões, 7 dias | 30 dias | Ano, filtro das Pendências). Com `even`, as opções ficam em colunas iguais (o filtro das Pendências no celular: 3 numa linha, ou 2 × 2 com 4).
- **Etapas** (`Steps`): chips de 36 px com ícone e 2 a 6 palavras, no lugar de parágrafos.
- **Garantias** (`Assurances`): frase de 14 px com o ícone verde, sem borda nem fundo, para não parecer botão; no máximo duas à vista por tela. Dica não é garantia: vai em texto corrido.

### Cards / Containers
- **Corner Style:** 22 px; quadros em 30 px.
- **Background:** Branco Cartão sobre Papel; quadros em Quadro Cinza agrupando cartões brancos (Painel, Resumo, jornada).
- **Shadow Strategy:** plano em repouso; ver Elevation & Depth.
- **Border:** 1 px `line` (o cartão do Painel dispensa a borda dentro do quadro).
- **Internal Padding:** 22 px (20 px no Painel e nas caixas do Início, 16 a 18 px no celular). Entram subindo 8 px em 260 ms, sem opacidade, só na tela.
- **Caixa com cabeçalho** (Pendências, Desde ontem): cartão branco com o título (16 px) e a contagem numa faixa de cima, linhas separadas por `line` e "Mostrar mais" no pé.
- **Placar do Painel** (`ScoreStrip`): quatro cartões baixos, 2 × 2 no celular, cada número em "N de total" (sem percentual) e comparado com o início do período, com seta e sem cor ("+2 desde 01/01", "igual desde 01/01"); com todo o histórico, só o número. Rótulo que quebra em duas linhas não desalinha o número dos vizinhos. A Cobertura abre sem número próprio (o placar já diz quantos estão prontos) e mostra a trilha passo a passo.
- **Herói** (`PageHero`): faixa marinha com o personagem, título e ações; sem sobretítulo. Só no portal da família, nas telas da terapeuta e nas telas de aviso (`standalone`: erro, "não encontrado", carteirinha, endereço do município). As telas da equipe, inclusive Calendário e Banco de recursos, usam o cabeçalho comum.
- **Estado vazio** (`EmptyState`): borda tracejada, ícone de 24 px num círculo azul-brisa de 48 px, título, dica e ação. O personagem entra no lugar do ícone só quando a tela pede acolhimento (família, terapeuta, jornada).

### Lists / Tables
- **Tabela** (`.data-table`): fundo branco, borda 1 px `line`, texto 14 px; cabeçalho em Quadro Cinza com texto `ink-soft` peso 500; linhas com 12 px de respiro e divisória suave; linha de grupo (por escola ou turma) em Quadro Cinza; hover realça a linha. Sem rolagem lateral, para o menu ⋯ não ficar cortado.
- **Linha:** avatar com iniciais (`Avatar`, círculo de 32 a 48 px, decorativo) e o nome, situação em `StatusBadge`, uma ação visível (botão pequeno) e o menu ⋯ fantasma.
- **Abaixo de 1280 px:** a tabela vira cartões, com a mesma ação principal em botão secundário pequeno.

### Inputs / Fields
- **Style:** fundo Papel, borda 1 px `line`, canto 10 px, 44 px de altura, texto 14 px; rótulo 14 px peso 500 acima, dica 14 px em `ink-soft`, ligados por `Field`.
- **Placeholder:** `ink-soft` (5,7:1), por regra global; só exemplo ("Ex.: …") ou o rótulo repetido. Formato e regra ficam no rótulo ou na dica, que não somem ao digitar.
- **Focus:** borda azul mais o Halo de Foco (160 ms).
- **Select:** o `<select>` nativo, com a seta azul da plataforma (`--select-arrow`). **Escolhas** (rádio e caixa): linhas de 48 px que ficam azul-brisa com borda azul quando marcadas.
- **Filtros de lista e do Painel** (`AutoFilterForm`): aplicam sozinhos ao mudar, sem botão "Filtrar".
- **Barra do Painel**: uma só, igual em todas as abas: escola (só para a rede), período e, no fim, Exportar o que está na tela. O cabeçalho do Painel fica sem ações.
- **Error / Disabled:** em formulário longo, todos os problemas de uma vez: `FormResult` no topo com links para os campos (o foco vai para ele) e a mensagem também no campo; desabilitado a 60%.
- **Passos do formulário** (`FormSteps`): no estudo de caso, a lista de passos à esquerda, cada um com número (círculo de 24 px), nome e quantas perguntas têm resposta ("3/5"); completo vira ✓ em azul cheio, começado fica azul-brisa. Abaixo de 1280 px, a mesma lista fecha num bloco no alto do formulário (`FormStepsMenu`: "Passos do estudo · 2 de 7 completos").
- **Barra de salvar** (`save-bar`): a fileira de ações de um formulário longo, presa no rodapé enquanto o formulário está na tela.

### Navigation
- **Menu lateral:** marinho, canto 22 px, com o logo do município no alto e o botão Recolher ao lado. Itens de 42 px (36 px em telas baixas) com ícone de 20 px e o nome numa linha (o nome completo vai na dica), texto em `on-navy-soft`; hover com `navy-hover`; ativo em azul-céu com texto Marinho Profundo e peso 500. Agrupado em Dia a dia, Materiais, Acompanhamento e Gestão da rede (só para a coordenação), com o título do grupo discreto em `on-navy-soft`; Minha jornada e Ajuda no rodapé, depois de uma linha. Recolhido (72 px), só os ícones, com o nome na dica e para o leitor de tela; os títulos dos grupos viram linhas.
- **Barra de cima:** o caminho da página (separado por ›, a página atual em `ink` peso 500, o resto em `ink-soft` como link; completo até a página, passando pelo lugar a que o "← Voltar" do celular leva), a busca rápida (campo de 10 px com "Ctrl K"; no celular, só a lupa), o Assistente (botão azul-brisa de 10 px, que abre o painel logo abaixo da barra, dentro da moldura), os avisos e o menu da pessoa (Segurança da conta, Ajuda, tamanho do texto e Sair). Os menus da barra e o "Mais" (⋯) fecham com Esc (o foco volta ao botão), com clique fora e ao escolher um item; o tamanho do texto deixa o menu aberto para comparar.
- **Busca rápida:** diálogo branco de até 640 px (tela inteira no celular) que acha estudante, ação e página sem trocar de tela; opções de 44 px agrupadas, a escolhida em azul-brisa.
- **Celular:** a mesma linguagem numa barra marinha flutuante no pé (itens de 56 px, texto 12 px), e a barra de cima de 56 px que sai e volta com a rolagem.
- **Abas da ficha:** texto 14 px com o ícone da parte (o ícone some quando a grade aperta), 44 px de altura (48 px na grade, onde o rótulo pode ir em duas linhas); ativa em Azul Ação Firme, em peso 500, com um traço de 3 px em azul embaixo; nas abas da trilha, uma marca de situação de 14 px (feito verde, próximo passo azul, revisão vencida e registro atrasado coral) que o leitor de tela ouve como descrição da aba; numa seção do Mais, o próprio Mais fica marcado.
- **Abas de página** (vistas do Painel, `.page-tabs`): o mesmo desenho sublinhado das abas da ficha, com ícone, sobre uma linha `line`; quebram linha e nunca rolam de lado.
- **Seções das Configurações:** lista à esquerda, itens de 44 px com ícone; a atual em branco com borda fina.
- **Carregando:** barra azul de 3 px no topo a cada troca de tela e a cada envio; aos 3 s, pílula branca no topo com "a conexão está lenta"; aos 20 s, "Tentar de novo".
- **Teclado:** "Pular para o conteúdo" é o primeiro Tab de toda tela, também logo depois de entrar.

### Degraus de apoio (Signature Component)
A assinatura do produto (componente `SupportSteps`, `src/components/viz/support-steps.tsx`; dados em `src/lib/support-steps.ts` e tendência em `src/lib/support-trend.ts`). Cada aula é um quadrado: a altura mostra o nível de apoio, o preenchimento mostra a participação. Uma marca carrega as duas informações, cabe pequena num cabeçalho e não parece um gráfico genérico.
- **Grade:** colunas = aulas em ordem de data (a mais recente à direita, e as colunas vazias à direita marcam o lugar das próximas); linhas = os seis níveis, **Independente no topo, Físico total embaixo**, então a figura sobe quando o estudante precisa de menos apoio. Pontos vazios da grade são pontinhos na cor `line`.
- **Preenchimento sem depender da cor:** participou de toda a atividade = cheio; em parte = metade de baixo; recusou = só contorno.
- **Cor:** quadrados em Marinho Profundo (o nível é neutro); quadrados na linha da meta ou acima dela ficam em Verde Alcançado: a marca "acende" quando a meta é atingida. Nada de âmbar, laranja ou coral.
- **Meta:** linha tracejada na altura da meta, com a palavra "meta" (equipe) ou "objetivo" (família).
- **Tamanhos:** `mini` (células de 8 px, 8 aulas, sem rótulos, tamanho fixo: cabeçalho da ficha, ao lado do nome, com o objetivo da aula mais recente, que some no cabeçalho compacto, e a lista de objetivos na meta do Painel); `regular` (14 px, 12 aulas, "meta", bordas "mais autonomia" e "mais apoio" e legenda só do que aparece: cartões do Resumo, Registrar aula, cartão depois de salvar, portal da família); `full` (14 px, 24 aulas, níveis por extenso e datas da primeira e da última aula: Evolução, um por objetivo). `regular` e `full` tiram as aulas mais antigas quando falta espaço no contêiner: cabem a 320 px. O Plano usa o `regular`, o mesmo do Resumo.
- **Colunas soltas** (`StepColumns`): a mesma grade, fora da linha do tempo, para um nível só ou para antes e agora. `mini` sem rótulos, com o nível em palavras ao lado: um registro de aula (com "na meta" ou "meta: …"), cada área do perfil no Resumo e cada área da Sondagem (linha de base e agora). `regular` com bordas, "meta" e o nome de cada coluna: o nível de apoio médio no Painel ("No início" e "Agora"). Médias entram arredondadas; o valor com casa decimal fica no texto.
- **Na lista de Estudantes:** o `mini` do objetivo em foco, com a tendência em palavras embaixo, sem cor (a cor da linha fica na Situação).
- **Palavras, não códigos:** "Independente", "Supervisão", "Instrução verbal", "Modelo", "Físico parcial", "Físico total". Códigos como VERB ou FIS-T nunca aparecem na assinatura.
- **Família** (`audience="familia"`): sem nome de nível; "mais autonomia" no alto e "mais ajuda" embaixo; "objetivo" no lugar de "meta"; ao lado, uma frase em palavras do dia a dia ("na última aula, fez com uma dica falada ou visual").
- **Tendência ao lado:** o `TrendChip`, pela regra única (8 aulas mais recentes; menos de 3 = "Poucos registros"), e uma dica pedagógica em uma linha.
- **Acessível:** `role="img"` com uma frase gerada por função pura testada (`stepsSentence`: "8 aulas: de Modelo para Supervisão; meta Supervisão alcançada nas 2 últimas; …") e uma tabela só para leitor de tela (data, nível, participação).
- **Movimento:** uma entrada curta (quadrados da esquerda para a direita, ≤ 300 ms no total), só na tela e desligada com `prefers-reduced-motion`. Nada em laço. Na impressão, os quadrados saem inteiros.
- **Vazio:** sem aulas, a grade pontilhada com "Ainda sem registro" dentro dela; com 1 ou 2 aulas, os quadrados sem tendência.

**The Subir É Autonomia Rule.** Em toda marca de apoio, para cima é menos apoio, e os rótulos dos eixos dizem isso sozinhos; nenhuma legenda precisa explicar ("Subir é precisar de menos apoio" deixou de existir).

**The Mesmo Desenho Rule.** Onde houver nível de apoio, a marca é `SupportSteps` (por aula), `StepColumns` (um nível, ou antes e agora) ou `StepSquare` num quadro agregado do Painel; nunca um gráfico de linha, uma régua ou uma fileira de pontos próprios. O mesmo objetivo tem o mesmo selo de tendência em toda tela: no Plano, ao lado da situação ("Ativo"); com a última aula na meta, o Plano sugere marcar o objetivo como alcançado.

**The Um Ícone por Conceito Rule.** Ícone vem de `src/components/icons.ts`. Se um conceito novo precisa de ícone, ele entra no dicionário primeiro; nenhum "Salvar" com quatro ícones diferentes.

## Do's and Don'ts

### Do:
- **Do** usar só os tokens de `src/app/globals.css` e os papéis de cor (`action`, `surface-ink`…), para que o marinho e o tema do município funcionem sem opção.
- **Do** mostrar o nível de apoio em marinho e azul, e dar cor de estado só ao selo de tendência e à situação, sempre com palavra e ícone (The Cor pela Tendência Rule).
- **Do** usar os Degraus de apoio onde houver nível de apoio: cabeçalho da ficha, lista de Estudantes, Resumo (objetivos e perfil), Plano, Registrar aula, cartão depois de salvar, registros anteriores, Evolução, Sondagem, portal da família, Painel.
- **Do** abrir as telas da equipe com o cabeçalho comum (`PageHeader`): título, uma linha de contexto e as ações à direita, a principal por último e as raras no "Mais".
- **Do** usar `buttonCls`/`BUTTON_CLS`, `ButtonLink`, `IconButton` e `IconLink` para todo botão: canto de 10 px, uma ação principal por área, tamanho pequeno em tabelas e barras de ferramentas.
- **Do** pegar todo ícone do dicionário (`AREA_ICONS`, `PART_ICONS`, `TAB_ICONS`, `ACTION_ICONS`, `STATUS_ICONS`, `EMPTY_ICON`) e mostrar situação com `StatusBadge` (ícone, texto e cor juntos).
- **Do** mostrar listas em tabela (`.data-table`) com uma ação visível por linha e o resto no menu ⋯, filtros que aplicam sozinhos e chips removíveis; abaixo de 1280 px, cartões.
- **Do** usar o azul da marca para quantidade sem juízo nos gráficos e os sinais (lima, amarelo, laranja) só para estado, sempre com o valor também em texto.
- **Do** usar `StatusPill` para o estado de um dado, `StatusBadge` para a situação de um registro ou tarefa e `Badge` para rótulos e contagens.
- **Do** comparar o placar do Painel com o início do período escolhido, em "N de total", e manter escola, período e Exportar numa barra só em todas as abas.
- **Do** garantir 44 px nos alvos de toque (botões, inclusive o pequeno pela área ampliada, links soltos ou em lista, chips que agem, abas, `summary`, botões de ícone; link dentro de frase fica de fora), contraste de 4.5:1 no texto e no placeholder (3:1 em gráficos), foco visível (nunca escondido sob o cabeçalho preso nem sob a barra de salvar presa no rodapé) e nenhuma rolagem lateral a 320 px.
- **Do** dizer uma vez: rótulo no lugar de frase, seção vazia some, explicação de leitura atrás de "Como ler" (no máximo dois por tela; as definições de um grupo de cartões ficam num só); um nome por coisa em todas as telas; a mesma ação, o mesmo número e o mesmo total aparecem uma vez por tela (o botão do cabeçalho não volta no alerta nem em cada cartão).
- **Do** escrever para a família em palavras do dia a dia ("com uma dica falada ou visual"), nunca com a escala de 0 a 5 nem com códigos.
- **Do** usar personagens só no portal da família, nas telas da terapeuta, na Ajuda, em Minha jornada (com as boas-vindas da jornada no Início), nos jogos e nas telas de aviso, sempre decorativos (`aria-hidden`); nas telas da equipe, o estado vazio usa o ícone.
- **Do** deixar as boas-vindas só para o primeiro dia (no Início e na terapeuta): quem já usa a plataforma abre direto no trabalho.
- **Do** dar a cada tela o próprio título de aba, do mais específico ao mais geral ("Plano · Dante Oliveira · IncluiEdu"; o login fica com o da marca): é por ele que o leitor de tela anuncia a troca de tela.
- **Do** mostrar a espera e confirmar todo salvamento: o botão que envia é um `PendingButton` (trava contra o segundo clique, gira o ícone e anuncia "Salvando o plano…"); depois, a frase verde do formulário ("Turma salva.") ou, quando a tela muda, o aviso `CreatedNotice`, que recebe o foco para o leitor de tela lê-lo.
- **Do** deixar um caminho de volta por tela: no computador, o caminho completo no topo; no celular e no tablet, o "← Voltar" (`BackLink`), que leva ao passo anterior do caminho e tem o nome do lugar ("Sondagem"), não "Voltar para…".
- **Do** manter o login de produto: a marca (do município, quando há), "Entrar", e-mail, senha com olho e uma frase de ajuda para o primeiro acesso; sem slogans. O painel marinho das contas de demonstração só existe no ambiente de demonstração; fora dele, o login é um cartão só.

### Don't:
- **Don't** pintar nível de apoio de âmbar, laranja ou coral: precisar de apoio físico não é alerta.
- **Don't** dar cor de estado a rótulo (gosto, barreira, serviço, tipo).
- **Don't** chamar de "Pede atenção" a falta de avanço por algumas aulas; isso é Estável, com uma dica pedagógica.
- **Don't** criar hex novo, fonte nova, `text-lg` ou tamanho arbitrário, nem texto abaixo de 12 px; nem pôr frase, dica ou metadado em 12 px.
- **Don't** fazer botão em pílula nem criar estilo de botão local; a pílula é de selo, filtro e chip.
- **Don't** escolher ícone por conta própria, usar dois ícones para o mesmo conceito nem informar situação só pela cor.
- **Don't** pôr herói marinho nas telas da equipe, `ink`, `ink-soft` ou `brand` sobre o marinho, nem empilhar dois blocos marinhos.
- **Don't** pôr personagem em cabeçalho ou estado vazio das telas da equipe.
- **Don't** fazer nada flutuar sobre o conteúdo (o Assistente mora na barra de cima).
- **Don't** usar azul-céu, amarelo ou lima como cor de texto sobre branco.
- **Don't** pôr rótulo pequeno acima de título (nem no herói) nem introdução que repete o título.
- **Don't** mostrar códigos da escala de apoio (VERB, FIS-T) em nenhuma tela, nem nas da equipe: o apoio vem sempre em palavras (`withoutSupportCodes` limpa o texto já gravado). O código da BNCC fica só para a equipe; a família lê a área ("Ligado ao que a turma aprende em Língua Portuguesa").
- **Don't** mostrar fornecedor de IA, modelo, chave ou "nesta instalação" fora de "Para a equipe técnica": o serviço aparece pelo que faz, e o que está desligado "ainda não foi ligado pela Secretaria". As sugestões sem IA vêm das "regras da plataforma".
- **Don't** repetir a mesma ação na tela (o próximo passo aparece uma vez) nem fazer lista em grade de cartões no computador.
- **Don't** criar sombra nova nem copiar as sombras da moldura em componente.
- **Don't** partir palavras para caber: onde o rótulo não cabe, mostre menos (no calendário, pontos coloridos no lugar do nome curto; no seletor de versão, número e data, sem o nome de quem validou).
- **Don't** mostrar gráfico que não compara nada: no tempo, a série começa no primeiro mês (ou semana) com registro e só aparece com dois ou mais; partes de um todo (anel, rosca, barra dividida), só com duas partes ou mais. Com um tipo só, uma frase ("Participou de toda a atividade em todos os 3 registros.") ou o número com a situação em palavras ("2 objetivos", "No plano, todos ativos.").
- **Don't** dar a Imprimir ou Exportar outro estilo que não o discreto (`quiet`), em nenhuma aba.
- **Don't** animar com opacidade na entrada, em laço ou piscando, nem na impressão; com `prefers-reduced-motion`, nada se move.
