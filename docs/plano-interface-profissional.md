# Plataforma mais profissional e intuitiva: sugestões de alteração

**Situação:** proposta para aprovação, 02/12/2026. Nada foi implementado.
**Base:** 94 telas capturadas em produção local (1280 px), código atual dos botões, ícones e menus, e os modelos de página do Astryx, usados só como referência de estrutura.
**Versão visual:** [proposta-visual/Proposta_Visual_IncluiEdu.pdf](proposta-visual/Proposta_Visual_IncluiEdu.pdf) (18 páginas com telas e elementos desenhados). Para gerar de novo: `node docs/proposta-visual/fonte/gerar.mjs`.

---

## 1. Objetivo e decisões tomadas

**Objetivo:** deixar a plataforma mais profissional e mais intuitiva, com botões e ícones mais completos.

| Decisão | Escolha |
|---|---|
| Formato dos botões | Cantos de 10 px no lugar da pílula. A pílula fica só para filtros e etiquetas. |
| Personagens e ilustrações | Só no portal da família e na ajuda/primeiros passos. As telas da equipe passam a usar ícones. |
| Primeira etapa | Protótipo de duas telas (fase 0) antes de mexer nas telas reais. |
| Astryx (Meta) | Só como referência de estrutura: nada é instalado e o visual continua o do IncluiEdu. *Confirmar: esta pergunta ficou sem resposta direta.* |

**O que não muda:**
- a marca do município (logo e duas cores);
- o menu lateral azul-marinho;
- os degraus de apoio;
- as fontes e a paleta;
- o tom acolhedor do portal da família;
- os recursos de acessibilidade (VLibras, leitura em voz alta, ditado, tamanho de texto);
- as áreas de toque de pelo menos 44 px.

---

## 2. Diagnóstico

1. **O menu lateral não cabe em notebooks.**
   - Os itens têm 52 px de altura, e "Planejamento com DUA" e "Ajuda e primeiros passos" quebram em duas linhas.
   - Numa tela de 900 px de altura, o menu da coordenação corta "Escolas e turmas", que só aparece rolando dentro do menu ([globals.css:231](../src/app/globals.css)).
2. **A barra do topo não orienta.** Ela mostra o slogan "Cada pessoa, uma possibilidade." e não tem o caminho de navegação (onde estou) nem uma busca.
3. **O botão flutuante "Assistente" cobre conteúdo** na ficha, nas listas e no painel.
4. **As listas são grades de cartões.**
   - Em Estudantes, 9 estudantes ocupam cerca de 3.000 px, e o botão "Fazer o estudo de caso" se repete 8 vezes.
   - Em Pessoas e acessos, as contas aparecem empilhadas, sem ações visíveis.
5. **A ficha do estudante repete a mesma ação.**
   - "Fazer estudo de caso" aparece 4 vezes na mesma tela.
   - A barra de etapas repete as abas.
   - As abas não têm ícone nem mostram a situação de cada parte.
6. **Os botões não seguem um sistema.**
   - 137 dos 186 botões padrão têm ícone; 49 não têm.
   - 18 botões têm estilo improvisado, fora de [`BUTTON_CLS`](../src/components/form-styles.ts).
   - Todos são pílulas com a mesma altura.
   - Não há tamanho menor para tabelas, botão só de ícone com dica, nem menu "Mais ações".
7. **Os ícones não seguem um padrão.**
   - São 165 ícones diferentes, mas sem dicionário.
   - "Salvar" aparece com 4 ícones (disquete, visto, visto em círculo, seta) e 9 vezes sem ícone.
   - "Estudo de caso" usa 5 ícones diferentes e, em 47 lugares, nenhum.
8. **O tom é informal nas telas da equipe.**
   - Títulos como "O que vamos fazer hoje?", "O que vamos descobrir hoje?" e "Vamos por partes."
   - Personagens em cabeçalhos e em 24 estados vazios.

---

## 3. Sugestões por área

### 3.1 Botões

Uma só base para todos os botões e links com cara de botão. O ícone fica à esquerda do texto; a seta só aparece em "continuar/avançar".

| Variante | Uso | Aparência |
|---|---|---|
| Principal | A ação mais importante da tela, **uma por área** | Fundo na cor de ação do município, texto claro |
| Secundária | Ações frequentes ao lado da principal | Fundo suave da cor de ação, borda fina |
| Discreta | Ações de apoio (Imprimir, Exportar, Filtrar) | Fundo do papel, borda cinza |
| Fantasma | Ações em linhas de tabela e barras de ferramentas | Sem fundo; fundo suave ao passar o mouse |
| Perigo | Excluir, desativar, revogar | Texto coral; **sempre pede confirmação** |

| Tamanho | Altura visual | Área de toque | Onde |
|---|---|---|---|
| Pequeno | 36 px | 44 px (área ampliada invisível) | Linhas de tabela, barras de ferramentas |
| Médio (padrão) | 44 px | 44 px | Formulários e cabeçalhos |
| Grande | 52 px | 52 px | Ação única de uma tela (login, salvar registro no celular) |

**Peças novas:**
- **Botão só de ícone:** sempre com nome acessível (`aria-label`) e dica ao passar o mouse e ao focar pelo teclado.
- **Menu "Mais ações" (⋯):** junta as ações raras, como Imprimir, Carteirinha, Dossiê e Desativar.
- **Grupo de botões:** por exemplo, a alternância Lista | Cartões e o período 7 dias | 30 dias | Ano.
- **Estado "salvando":** continua o `PendingButton` atual, com o ícone trocado por um indicador de progresso.

**Cantos:** botões com 10 px. Para o botão não destoar do campo ao lado numa linha de filtros, os campos também passam de 12 para 10 px. O DESIGN.md é atualizado com a nova escala de cantos.

**Arquivos:**
- `src/components/form-styles.ts`;
- `src/components/ui.tsx` (`ButtonLink`);
- `src/components/pending-button.tsx`, `print-button.tsx` e `pill-link.tsx`;
- os 18 botões improvisados (4 no calendário, 2 em atividades, 1 cada em dossiê, família, jornada, painel e formulários).

### 3.2 Dicionário de ícones

Cada conceito passa a ter **um** ícone em toda a plataforma: menu, abas, botões, etiquetas e estados vazios. Todos os ícones são do lucide-react, a biblioteca que o projeto já usa.

**Áreas do menu:**

| Conceito | Ícone | Conceito | Ícone |
|---|---|---|---|
| Início | `House` | Painel de indicadores | `ChartColumn` |
| Estudantes | `Users` | Dossiê de evidências | `FolderCheck` |
| Planejamento com DUA | `Layers` | Censo Escolar | `ClipboardList` |
| Minha jornada | `Route` | Escolas e turmas | `School` |
| Assistente | `Sparkles` | Pessoas e acessos | `UserCog` |
| Banco de recursos | `Library` | Configuração da IA | `Bot` |
| Jogos educativos | `Shapes` | Ajuda | `CircleHelp` |
| Calendário inclusivo | `CalendarDays` | Família | `Heart` |
| Orientações (terapeuta) | `Stethoscope` | Segurança da conta | `ShieldCheck` |

**Partes da ficha do estudante:**

| Parte | Ícone |
|---|---|
| Resumo | `LayoutGrid` |
| Estudo de caso | `FileSearch` |
| Plano (PPI) | `Target` |
| Como aprende | `Lightbulb` |
| Atividade | `Puzzle` |
| Registro de aula | `NotebookPen` |
| Evolução | `TrendingUp` |
| Linha do tempo | `Route` |
| Relatórios | `FileText` |
| Carteirinha | `IdCard` |
| Materiais | `BookOpen` |

**Ações:**

| Ação | Ícone | Ação | Ícone |
|---|---|---|---|
| Salvar | `Save` | Buscar | `Search` |
| Criar / Novo | `Plus` | Filtrar | `ListFilter` |
| Nova pessoa | `UserPlus` | Ordenar | `ArrowUpDown` |
| Editar | `Pencil` | Mais ações | `Ellipsis` |
| Excluir | `Trash2` | Voltar | `ArrowLeft` |
| Desativar conta | `UserX` | Abrir em outra aba | `ExternalLink` |
| Imprimir | `Printer` | Copiar | `Copy` |
| Baixar PDF | `FileDown` | Atualizar | `RefreshCw` |
| Exportar planilha | `FileSpreadsheet` | Desfazer | `Undo2` |
| Importar arquivo | `FileUp` | Anexar | `Paperclip` |
| Enviar / Comunicar | `Send` | Ditar texto | `Mic` |
| Ouvir | `Volume2` | Marcar data | `CalendarPlus` |
| Configurações | `Settings` | Sair | `LogOut` |
| Senha | `KeyRound` | Recolher/abrir menu | `PanelLeftClose` / `PanelLeftOpen` |

**Situações:** ícone, texto e cor sempre juntos, nunca só a cor.

| Situação | Ícone | Cor |
|---|---|---|
| Concluído | `CircleCheck` | verde |
| Em andamento | `CircleDot` | azul de ação |
| A fazer | `CircleDashed` | cinza |
| Vence em breve | `Clock` | âmbar |
| Vencido / atrasado | `CircleAlert` | coral |
| Atenção | `TriangleAlert` | âmbar |
| Bloqueado / restrito | `Lock` | cinza |
| Desativado | `Ban` | cinza |
| Informação | `Info` | azul |

**Regras de uso:**
- **Tamanho:** 16 px em botões e etiquetas, 20 px no menu, 24 px em estados vazios.
- **Ícone com texto:** fica oculto para leitores de tela (`aria-hidden`).
- **Ícone sozinho:** precisa de nome acessível e dica.
- **Onde fica o dicionário:** num arquivo só, ampliando `src/components/nav-icons.ts` para ações e situações, para que nenhuma tela escolha ícone por conta própria.

### 3.3 Estrutura da tela (menu lateral e barra do topo)

Referência no Astryx: `shell-nav` (menu de cima, menu lateral e busca rápida).

```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ [logo mun.]  │ Estudantes › Aluna Nova › Registro     [🔍 Buscar  Ctrl K] 🔔 ⓘ [B Beatriz ▾] │
│              ├──────────────────────────────────────────────────────────┤
│ DIA A DIA    │                                                          │
│ ⌂ Início     │   (conteúdo da página)                                   │
│ 👥 Estudantes │                                                          │
│ ▤ Planejam.  │                                                          │
│ ✦ Assistente │                                                          │
│ ACOMPANHAM.  │                                                          │
│ 📚 Recursos   │                                                          │
│ ◇ Jogos      │                                                          │
│ 📅 Calendário │                                                          │
│ GESTÃO       │                                                          │
│ 📊 Painel     │                                                          │
│ 📁 Dossiê     │                                                          │
│ …            │                                                          │
│ ─────────    │                                                          │
│ ⓘ Ajuda      │                                                          │
│ « Recolher   │                                                          │
└──────────────┴──────────────────────────────────────────────────────────┘
```

**Menu lateral:**
- **Itens:** 44 px de altura, nome numa linha só ("Planejamento", "Ajuda"; o nome completo vai na dica).
- **Grupos com título discreto:** Dia a dia · Materiais · Acompanhamento · Gestão da rede (este último só para a coordenação).
- **Recolher:** o menu pode ficar com 72 px, só com os ícones. A escolha fica guardada.
- **Telas baixas:** com 768 px de altura, o menu inteiro da coordenação cabe sem rolar.
- **Rodapé:** Ajuda e "Recolher" ficam no rodapé; Segurança da conta vai para o menu da pessoa.

**Barra do topo:**
- **Caminho de navegação** no lugar do slogan: Estudantes › Nome do estudante › Parte atual.
- **Busca rápida (Ctrl+K):** acha um estudante pelo nome e dá atalhos de ação, como "Registrar aula de…", "Novo estudante" e "Imprimir dossiê de…". Respeita as permissões de cada perfil.
- **Menu da pessoa:** nome, perfil e escola, Segurança da conta, Tamanho do texto e Sair.

**Assistente e VLibras:**
- O Assistente sai do botão flutuante e vai para um botão na barra do topo (`Sparkles` + "Assistente"), que abre um painel lateral à direita.
- O VLibras fica fixo no canto inferior direito, sem cobrir botões. No celular, fica acima da barra inferior.

**Celular:** a barra inferior continua. As ações da página vão para uma barra fixa logo acima dela, e "Mais ações" abre como folha de baixo para cima.

**Arquivos:**
- `src/components/shell.tsx` e `shell-bars.tsx`;
- `src/components/mobile-navigation.tsx`;
- `src/lib/navigation.ts`;
- `src/components/nav-icons.ts`;
- `src/app/globals.css` (`.nav-rail`, `.mobile-nav`).

### 3.4 Cabeçalho de página padrão

Um só padrão para as telas da equipe, ampliando o `PageHeader` atual, que já está em 48 telas:

```
Título da página                                   [⋯] [🖨 Imprimir] [＋ Ação principal]
Uma linha dizendo para que serve a tela.
```

- **Ações:** a principal fica à direita; as secundárias, à esquerda dela; as raras, no ⋯.
- **Fim do bloco azul com personagem nas telas da equipe:** o `PageHero` (bloco azul-marinho com personagem) sai de Estudantes, Planejamento e Assistente. Continua nas telas da família, da terapeuta e na ajuda.
- **Painel de indicadores:** pode manter o cabeçalho azul, que é o único bloco azul da tela, mas sem ilustração.

### 3.5 Listas em tabela

Referências no Astryx: `table-filter` (tabela com filtros) e `table-inbox` (lista com prévia ao lado).

**Estudantes:**

```
Estudantes                                                   [⇩ Importar] [＋ Novo estudante]
[🔍 Nome do estudante      ] [Turma ▾] [Etapa ▾] [Pendência ▾]      [≣ Lista | ▦ Cartões]
┌───────────────────────┬──────────────┬───────────────┬──────────────────┬────────────┬──────┐
│ Estudante             │ Turma/Escola │ Etapa         │ Pendência        │ Últ. regis.│      │
├───────────────────────┼──────────────┼───────────────┼──────────────────┼────────────┼──────┤
│ (A) Aluna Nova        │ 2º B · EMEF  │ ▮▯▯▯▯ Estudo  │ ⓘ Estudo de caso │ —          │ [▶ Fazer] ⋯ │
│ (D) Dante Oliveira    │ 2º B · EMEF  │ ▮▮▮▮▮ Rotina  │ ⏱ Sem registro 22d│ 10/11      │ [✎ Registrar] ⋯ │
└───────────────────────┴──────────────┴───────────────┴──────────────────┴────────────┴──────┘
9 estudantes · ordenado por pendência
```

- **Etapa:** a coluna usa os degraus de apoio em miniatura, que são a assinatura visual do IncluiEdu.
- **Ação na linha:** um botão pequeno com o próximo passo; o resto vai para o ⋯ (Abrir ficha, Imprimir, Carteirinha).
- **Ordenação e filtros:** começa ordenada por pendência mais urgente. Os filtros aplicam sozinhos, sem botão "Buscar".
- **Cartões:** a visão em cartões continua como opção e é a padrão abaixo de 768 px.
- **"Preparar atividades para uma turma inteira":** vira um botão no cabeçalho.

**Outras listas no mesmo padrão:**

| Tela | Colunas | Ação na linha |
|---|---|---|
| Pessoas e acessos | Nome e e-mail · Perfil · Escola/estudantes · Situação · Último acesso | Editar, Redefinir senha, Desativar (com confirmação) |
| Dossiê pendente | Estudante · Evidência faltante · Prazo · Responsável | Anexar evidência |
| Censo (prévia e escolas) | Escola · Estudantes · Prontos · Pendentes | Ver pendências |
| Escolas e turmas | Escola · Turmas · Estudantes · Professores | Editar |

Os indicadores de Pessoas e acessos (contas ativas, primeiro acesso, duas etapas) viram uma faixa menor, acima da tabela.

### 3.6 Ficha do estudante

Referência no Astryx: `work-item-detail` (coluna principal e coluna de propriedades).

```
← Estudantes
(A) Aluna Nova do Censo  ▮▯▯▯▯ Estudo de caso        [✎ Registrar aula] [⋯] [▶ Fazer estudo de caso]
8 anos · 2º ano B · Anos Iniciais · EMEF Maria Firmina dos Reis
┌─────────────────────────────────────────────────────────────────────────────────────┐
│ ▦ Resumo │ 🔍 Estudo de caso ○ │ ◎ Plano ○ │ 💡 Como aprende ○ │ 🧩 Atividade │ 📓 Registro │ 📈 Evolução │ ⋯ │
└─────────────────────────────────────────────────────────────────────────────────────┘
┌───────────────────────────────────────────────┬─────────────────────────────┐
│ conteúdo da parte escolhida                   │ Dados                        │
│                                               │  Nascimento, turno, NIS…    │
│                                               │ Família                      │
│                                               │  Carla (mãe) · contato       │
│                                               │ Equipe                       │
│                                               │  Prof.ª Beatriz (AEE)…       │
│                                               │ Laudos e documentos (2)      │
│                                               │ Próximas datas               │
└───────────────────────────────────────────────┴─────────────────────────────┘
```

- **Cabeçalho:** a mesma ação aparece uma vez só, no botão principal do cabeçalho. Os avisos (como o do Censo) explicam o motivo e apontam para esse botão, sem repetir um link igual.
- **Abas:** cada aba tem ícone e marca de situação: ○ a fazer, ◐ em andamento, ✓ feito.
- **Barra de etapas:** a barra numerada de 1 a 6, que repete as abas, sai. O progresso fica nos degraus em miniatura do cabeçalho.
- **Coluna lateral:** 320 px, com os dados que hoje estão espalhados. Abaixo de 1024 px, desce para depois do conteúdo.
- **Menu ⋯:** Imprimir dossiê, Carteirinha, Linha do tempo, Relatórios e Materiais.

**Arquivos:**
- `src/components/student-head.tsx` e `student-head-parts.ts`;
- `src/lib/student-journey.ts` (`TRAIL_STEPS`);
- as páginas em `src/app/(app)/estudantes/[id]/`.

### 3.7 Início (equipe)

- **Título:** "Início", com a data e a escola, no lugar de "O que vamos fazer hoje?".
- **Atalhos:** viram botões com ícone ("✎ Registrar aula", "🧩 Preparar atividade").
- **"Vence em breve" passa a se chamar "Pendências":** cada linha ganha a situação com ícone, o estudante, o prazo e a ação.
- **Coluna da direita:** fica "Próximas datas". "Sua história com…" vira um item discreto de "Primeiros passos", que some quando concluído.

### 3.8 Painel de indicadores

Referência no Astryx: `dashboard-scorecard`.

- **Números no topo:** uma faixa com os números principais (estudantes, com estudo de caso, com plano ativo, com registro nos últimos 14 dias), cada um com a comparação com o período anterior (↑ ↓).
- **Filtros:** Escola e Período aplicam sozinhos, sem o botão "Ver".
- **Exportar:** um menu com Imprimir, PDF e Planilha.
- **Abas:** as abas atuais (Visão geral, Objetivos, Aulas, Atividades, Perfil, Família, Equipe) ganham ícones.
- **Links das linhas:** as setas ↗ dão lugar a "Abrir" com ícone `ExternalLink` ou a uma linha inteira clicável.

### 3.9 Formulários

Referências no Astryx: `form-wizard-vertical` (passos com progresso ao lado) e `form-two-column`.

- **Barra fixa de ações no rodapé**, em todos os formulários longos: [Cancelar] … [💾 Salvar rascunho] [✓ Salvar].
- **Estudo de caso e plano (PPI):** passos numerados à esquerda, com a situação de cada um. O passo atual fica à direita.
- **Novo estudante, nova conta, escolas e turmas:** duas colunas acima de 1024 px.
- **Erros:** um resumo no topo, com links para os campos.
- **Campos obrigatórios:** marcados de um jeito só, com "(obrigatório)" no rótulo, como já é feito no registro de aula.

### 3.10 Configurações

Referência no Astryx: `settings-sidebar`.

- **Uma só tela "Configurações":** Segurança da conta, Marca do município (`brand-editor`) e Configuração da IA ficam juntas, com a lista de seções à esquerda.
- **Botões da marca:** os 5 botões sem ícone no editor da marca ganham ícone.

### 3.11 Tom e ilustrações

**Personagens:**
- **Mantidos:** portal da família, telas da terapeuta, Ajuda e Minha jornada (primeiros passos), e os jogos educativos, que são conteúdo para o estudante.
- **Retirados:**
  - login;
  - cabeçalho de Estudantes, Planejamento e Assistente;
  - estudo de caso;
  - editor DUA;
  - conversa guiada;
  - calendário;
  - banco de recursos;
  - estados vazios das telas da equipe.
- **No lugar deles:** o login fica com a marca do município em destaque. Nos estados vazios, entra um ícone de 24 px em círculo suave, título e ação.

**Títulos:**

| Hoje | Proposta |
|---|---|
| O que vamos fazer hoje? | Início |
| O que vamos descobrir hoje? | Estudo de caso |
| Vamos escolher o que trabalhar? | Nenhum objetivo definido |
| Vamos por partes. | (sai; os passos já dizem isso) |
| Como você quer começar? | Escolha como começar |
| Cada pessoa, uma possibilidade. (barra do topo) | (sai; dá lugar ao caminho de navegação) |
| O primeiro registro começa aqui | Nenhum registro ainda |

Os textos explicativos continuam claros e diretos, sem perguntas retóricas nem primeira pessoa do plural.

### 3.12 Acessibilidade e telas pequenas

- **Áreas de toque:** pelo menos 44 px, inclusive no botão pequeno.
- **Leitura:** contraste AA nas cores de cada município, o que já é verificado na marca.
- **Tamanho de texto:** a preferência atual continua funcionando.
- **Telas estreitas:** em 320 px, a tabela vira cartões, a coluna lateral da ficha desce e a busca rápida abre em tela cheia.
- **Teclado:** foco visível, Ctrl+K, Esc fecha menus e painéis, e setas nas abas.

---

## 4. Fases

Cada fase vira um commit, com prints de antes e depois e verificação em produção local, sobre a cópia do banco. Nada é enviado ao GitHub sem pedido. Cada fase só começa com aprovação.

| Fase | Conteúdo | Pronto quando |
|---|---|---|
| **0. Protótipo** | Lista de Estudantes e ficha no novo padrão, como página de demonstração (sem trocar as telas reais) | Você aprova o visual |
| **1. Botões e ícones** | 3.1 e 3.2 | Nenhum botão fora do padrão; mesmo conceito, mesmo ícone em toda a plataforma |
| **2. Estrutura** | 3.3 e 3.4 | Menu cabe em 768 px; caminho de navegação em todas as telas; Assistente sem cobrir conteúdo |
| **3. Listas** | 3.5 | Estudantes, Pessoas e acessos, Dossiê, Censo e Escolas em tabela, com cartões no celular |
| **4. Ficha do estudante** | 3.6 | Uma ação principal por tela; abas com ícone e situação; coluna de dados |
| **5. Início e Painel** | 3.7 e 3.8 | Pendências em lista; números com comparação; filtros automáticos; exportar |
| **6. Formulários e configurações** | 3.9 e 3.10 | Barra de ações fixa; estudo de caso e PPI em passos; configurações numa tela só |
| **7. Tom e acabamento** | 3.11, 3.12 e DESIGN.md | Telas da equipe sem personagens; títulos revisados; testes e verificação visual passando |

---

## 5. Cuidados

- **Testes que dependem de textos:**
  - `e2e-test.mjs`;
  - `e2e-multimunicipio.mjs`;
  - `e2e-playwright/ficha-do-estudante.spec.mjs`.

  Eles procuram títulos e botões como "O que vamos fazer hoje?" e "Fazer o estudo de caso", e serão atualizados junto com cada fase.
- **Vídeos tutoriais:** os roteiros em `scripts/tutoriais/roteiros/` seguem a interface atual. Depois das fases 2 a 4, os vídeos precisam ser regravados.
- **Impressão:** o CSS de impressão (`globals.css`) esconde menu e barra do topo; o mesmo vale para o novo cabeçalho e a busca rápida.
- **Vários municípios:** os botões usam as cores de ação da marca de cada município; o protótipo será conferido com pelo menos duas marcas.
- **Documentação do design:** o DESIGN.md e o arquivo `.impeccable/design.json`, que está desatualizado, são refeitos no fim, a partir do que for implementado.

---

## 6. Pendências de decisão

1. Confirmar o Astryx só como referência de estrutura (seção 1).
2. Confirmar se Minha jornada mantém os personagens, como primeiros passos.
3. Ajustar as colunas das tabelas da seção 3.5, se quiser outras informações.

---

## Anexo: modelos do Astryx usados como referência

Os modelos servem para organizar a tela. Cores, fontes e componentes continuam os do IncluiEdu.

| Tela do IncluiEdu | Modelo do Astryx | O que se aproveita |
|---|---|---|
| Estrutura geral | `shell-nav` | Menu de cima com busca, menu lateral em grupos e busca rápida (Ctrl+K) |
| Estudantes, Pessoas e acessos, Dossiê | `table-filter` | Barra de filtros acima da tabela, colunas ordenáveis, ação por linha |
| Pendências do dossiê, avisos | `table-inbox` | Lista à esquerda, prévia à direita, sem sair da lista |
| Ficha do estudante | `work-item-detail` | Coluna principal e coluna de propriedades; uma ação principal no cabeçalho |
| Painel de indicadores | `dashboard-scorecard` | Faixa de números com comparação; comentário ao lado dos gráficos |
| Estudo de caso, PPI | `form-wizard-vertical` | Passos à esquerda com situação de cada um |
| Cadastros | `form-two-column` | Formulário em duas colunas em telas largas |
| Configurações | `settings-sidebar` | Seções à esquerda, conteúdo à direita |
