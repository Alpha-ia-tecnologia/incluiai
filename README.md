# IncluiEdu — Sistema Municipal de Inteligência para a Educação Inclusiva

Plataforma de acompanhamento do Atendimento Educacional Especializado (AEE) e gestão da política municipal de educação inclusiva, implementada a partir da proposta em [`plataforma-educacao-inclusiva-proposta-completa.md`](./plataforma-educacao-inclusiva-proposta-completa.md).

> **Quem é este estudante, quais barreiras ele enfrenta, o que já foi realizado, o que funcionou e qual deve ser o próximo passo?**

## Stack

- **Next.js 16** (App Router, Server Components e Server Actions) + TypeScript
- **Tailwind CSS 4** com o **tema visual IncluiEdu**, no padrão da apresentação da plataforma (azul-marinho nos textos, azul para marca e ações, superfícies azul-claras, a faixa azul-claro, amarelo e verde, cores semânticas para estado — verde, âmbar, coral — e cinco cores suaves para categorias — céu, verde-água, pêssego, sálvia, rosa —, todas com contraste ≥ 4.5:1; tipografia Noto Sans + JetBrains Mono, navegação lateral compacta e adaptação para celular) — tokens em `src/app/globals.css`
- **Prisma 6**: SQLite no desenvolvimento e nos testes, PostgreSQL em produção (veja [Banco de dados em produção](#banco-de-dados-em-produção-postgresql))
- **Autenticação** própria: sessão guardada no servidor (o cookie httpOnly leva só um código aleatório; vale 8 h, cai após 2 h sem uso (no celular que a família pediu para lembrar, 30 dias) e é apagada ao sair), senha com scrypt e limite de 5 tentativas erradas por e-mail em 15 minutos, e verificação em duas etapas por aplicativo autenticador (TOTP, RFC 6238, com códigos de recuperação), obrigatória para a equipe com `REQUIRE_2FA=1`
- **Agentes de IA opcionais** orquestrados com **LangGraph** (`@langchain/langgraph`), chamando o Claude pelo SDK oficial (`@anthropic-ai/sdk`) com saída estruturada (Zod) — geram propostas de plano (PPI) e atividades. Sem chave, o motor de regras determinísticas + templates assume

## Como rodar

```bash
npm install
npm run db:setup         # banco SQLite (prisma/dev.db) + 6 usuários de demonstração (senha: demo123)
npm run dev              # http://localhost:3000
npm run demo:recriar     # volta prisma/dev.db à demonstração limpa (apaga tudo; datas relativas a hoje)
```

Testes: `npm run test:unit` (regras puras), `e2e-test.mjs` (jornadas no navegador), `e2e-playwright/` e `visual-check.mjs [pasta]` (todas as telas: acessibilidade com axe, sem rolagem horizontal a 320 px, um único h1 e sem erro de cliente; `TEXT_SCALE=3` repete tudo com o texto no tamanho maior). Os de navegador rodam contra um build e sempre num banco à parte, para a demonstração não acumular sobras: depois de `npm run build`, `npm run test:isolado -- e2e` (ou `playwright`, `visual`, `todos`) cria um banco de demonstração novo numa pasta temporária, sobe o `next start` na porta 3214 apontando para ele, roda a suíte e desliga o servidor.

Opcional — IA (todas as chaves no `.env`, comentadas como exemplo; a aplicação lê cada variável de ambiente num lugar só, `src/lib/env-config.ts`):
- `ANTHROPIC_API_KEY` liga os agentes de IA (modelo padrão `claude-opus-5-5`; troque com `ANTHROPIC_MODEL`; o assistente usa o mesmo modelo, ou o de `ASSISTANT_MODEL`).
- **Autorizações da família** (`/familia/[id]`, cartão Autorizações): a IA só recebe dados de um estudante cuja família autorizou o uso (sem isso, plano, atividades, materiais e apoios do DUA saem pelas regras da plataforma e o assistente não consulta o estudante), e o terapeuta só vê o estudante e envia orientações com a conexão autorizada (os objetivos do plano dependem de mais uma autorização, só no portal). A família pode retirar as autorizações a qualquer momento; cada decisão fica no histórico de acessos.
- **Central de privacidade** (`/privacidade`, coordenação, gestão e Secretaria): os pedidos das famílias sobre os dados (cópia, correção ou eliminação) com prazo e resposta registrada, o relatório de acessos justificados (tela, impressão e planilha) e a guarda dos dados de quem saiu. A família pede em **Privacidade e acessos**; o pedido feito na escola é registrado em `/estudantes/[id]/autorizacao`. Atendida a cópia, a família abre por 30 dias tudo o que está na ficha. A Secretaria informa o **encarregado de dados**, o prazo das respostas e os anos de guarda em `/privacidade/aviso`; o **aviso de privacidade** (`/aviso-de-privacidade`) abre sem entrar. Sem prazo de guarda definido, nada é eliminado; depois dele, a coordenação ou a gestão elimina ficha por ficha, escrevendo o nome do estudante. A eliminação não alcança os arquivos do Censo já importados nem as cópias de segurança do banco. Regras em `src/lib/privacy-core.ts`.
- `SESSION_COOKIE_SECURE`: em produção o cookie da sessão só trafega por HTTPS. Para testar o build de produção em `http://` fora do `localhost`/`127.0.0.1`, use `SESSION_COOKIE_SECURE=0`.
- `NETWORK_NAME` (ex.: `NETWORK_NAME="Secretaria Municipal de Educação de …"`): nome da rede no cabeçalho das atividades impressas do banco de recursos (plano de atividade, registro da aplicação e folhas de material). Sem a variável, o cabeçalho traz a linha "Rede de ensino" em branco; escola, turma, data, estudante e professor(a) são sempre preenchidos à mão.
- `REQUIRE_2FA=1` (recomendado em produção): a equipe da escola e a da rede só entram com a verificação em duas etapas; quem ainda não ligou liga logo depois da senha, em `/login/duas-etapas`. Sem a variável, cada pessoa liga quando quiser em **Segurança da conta** (`/conta/seguranca`, no menu com o nome). Família e terapeuta podem ligar, sem obrigação.
- `DEEPSEEK_API_KEY` **com** `DEEPSEEK_ENABLED=1` liga o DeepSeek como fallback quando o Claude falha (sem a ligação explícita, a chave sozinha não basta) (modelo padrão `deepseek-flash`; troque com `DEEPSEEK_MODEL`; `DEEPSEEK_BASE_URL` troca o endereço da API). **LGPD:** a DeepSeek processa e armazena dados na China; cada uso fica registrado no histórico de acessos visto pela família.
- `OPENAI_API_KEY` liga as imagens de apoio das atividades (pictogramas), pela OpenAI (modelo padrão `gpt-image-2.5-flare`; troque com `OPENAI_IMAGE_MODEL`; `OPENAI_BASE_URL` troca o endereço da API).
- `SMTP_URL` (ex.: `smtps://usuario:senha@smtp.prefeitura.gov.br`) **com** `EMAIL_FROM` ligam o e-mail dos avisos, para quem escolher recebê-lo. `APP_URL` é o endereço da plataforma que vai no link do e-mail e no QR da carteirinha (sem ele, vale o endereço pelo qual a pessoa acessou).
- `PAINEL_CACHE_SEGUNDOS` (padrão `300`): por quanto tempo os números do Painel ficam guardados, por município, perfil, escola e período. Só vale em redes com 50 estudantes ou mais; quem acabou de salvar algo vê os números novos, e o botão **Atualizar os números** refaz a conta na hora. `0` desliga.

### Contas de demonstração (senha `demo123`)

Só o seed cria estas contas, marcadas no banco (`User.demo`). A tela de entrada lista as que existem; num banco real não há nenhuma, e a tela explica como funciona o primeiro acesso.

| Perfil | E-mail | O que vê |
|---|---|---|
| Secretaria | `secretaria@municipio.gov.br` | Rede inteira + painel de indicadores |
| Coordenação | `coordenacao@escola.edu.br` | Estudantes + painel |
| Professor(a) sala comum | `professor@escola.edu.br` | Estudantes da sua escola |
| Professor(a) do AEE | `aee@escola.edu.br` | Estudantes da sua escola |
| Terapeuta | `terapeuta@clinica.com.br` | Apenas perfil funcional + articulação do seu paciente |
| Família | `familia@email.com` | Apenas o próprio filho(a) |

## Banco de dados em produção (PostgreSQL)

O desenvolvimento e os testes usam SQLite; a produção, PostgreSQL. O schema de referência continua em `prisma/schema.prisma`. O do PostgreSQL (`prisma/postgresql/schema.prisma`) é gerado a partir dele, porque o Prisma não troca o tipo de banco por variável de ambiente, e as migrações ficam em `prisma/postgresql/migrations`.

1. No `.env`, preencha `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER` e `POSTGRES_PASSWORD`. A senha vai **entre aspas**: sem elas, o que vem depois de um `#` é lido como comentário. `POSTGRES_SSL=sim` exige conexão criptografada; use `nao` só com o banco na mesma máquina. Quem já tem o endereço completo pode colá-lo no `DATABASE_URL` (`postgresql://usuario:senha@host:5432/banco`) e deixar os campos vazios.
2. `npm run db:configurar` testa a conexão, troca o `DATABASE_URL` do `.env` pelo do PostgreSQL (o do SQLite fica comentado, para voltar), cria as tabelas e carrega o catálogo de atividades e recursos, com o uso zerado: os números crescem com cada aplicação registrada na plataforma (`npm run db:resources` atualiza o catálogo e corrige bancos carregados com os números da demonstração). Avisa quando a conexão com um servidor de fora vai sem criptografia (`sslmode=disable`).
3. `npm run db:admin -- --nome "Seu nome" --email voce@municipio.gov.br` cria a primeira conta da Secretaria. A senha temporária aparece uma vez só e é trocada no primeiro acesso; as outras contas se criam na plataforma, em Pessoas e acessos.
4. `npm run build && npm start`.

- **Mudou o schema?** Edite `prisma/schema.prisma`, gere a migração com `npm run db:migracao -- nome-da-mudanca` (compara com a última, sem precisar de banco) e aplique em cada servidor com `npm run db:tabelas`.
- **Contas de teste:** `npm run db:contas-teste` cria uma conta por perfil (`@incluiedu.test`, domínio que não entrega e-mail) numa escola de teste com um estudante de teste, todas com uma senha mostrada uma vez. Antes do uso real, `npm run db:contas-teste -- --apagar` remove as contas, a escola e tudo o que foi registrado nela.
- `node prisma/seed.mjs` apaga todos os dados. Num PostgreSQL, só roda com `SEED_DEMO_OK=1`, para um banco de testes.
- O cliente do Prisma é gerado para o banco do `DATABASE_URL` antes de `npm run dev`, `npm run build` e depois do `npm install`. O `DATABASE_URL` da linha de comando vence o do `.env`: é assim que os testes usam o SQLite.
- No PostgreSQL, a busca de texto vai com `mode: "insensitive"` (`src/lib/db-text.ts`), para não diferenciar maiúsculas, como no SQLite.


## Implantação no EasyPanel

O `Dockerfile` monta a imagem com Node 24 e o cliente do Prisma para PostgreSQL. O build não conecta ao banco. A cada subida, o contêiner aplica as migrações pendentes (`db:tabelas`) e só então inicia a plataforma.

1. No mesmo projeto do serviço Postgres, crie um serviço **App** com a fonte no GitHub (`Alpha-ia-tecnologia/incluiai`, branch `main`) e o build por **Dockerfile**.
2. Em **Environment**:
   - `DATABASE_URL="postgresql://incluiedu:SENHA@HOST_INTERNO:5432/incluiai?sslmode=require"`. O host interno está na aba Credentials do Postgres. O banco exige SSL em toda conexão que não vem da própria máquina dele, inclusive na rede interna do EasyPanel.
   - `APP_URL`: o endereço público, que vai nos links dos e-mails.
   - Recomendado: `REQUIRE_2FA=1`.
   - Opcionais: as chaves de IA e o `SMTP_URL`.
3. Em **Domains**, aponte o domínio para a porta 3000. O EasyPanel emite o certificado HTTPS, e o cookie da sessão só trafega por HTTPS.
4. Clique em **Deploy**. No log, `No pending migrations to apply` e depois `Ready` indicam que a plataforma subiu.

Os comandos `db:*`, como `npm run db:admin`, também rodam no **Console** do serviço, com o banco do ambiente.

## Vários municípios

A mesma implantação pode atender vários municípios: cada um com o **próprio endereço** (`<municipio>.incluiedu.com.br`), o **próprio banco de dados** e a **própria marca** (logo e duas cores; o resto da paleta é derivado com contraste AA garantido). Um painel da plataforma, em `admin.<domínio>`, cadastra os municípios. Sem `PLATFORM_DOMAIN`, nada disso existe: a plataforma funciona como sempre, com um município só.

**Variáveis de ambiente**

- `PLATFORM_DOMAIN`: o domínio da plataforma (ex.: `incluiedu.com.br`; no desenvolvimento, `localhost`). Liga o modo de vários municípios.
- `DATABASE_URL`: passa a ser o **banco da plataforma**, que guarda só o cadastro dos municípios, o histórico do painel e as contas da administração da plataforma (nenhum dado de estudante).
- `MUNICIPIO_DATABASE_URL`: o endereço dos bancos dos municípios, com `{banco}` no lugar do nome (ex.: `postgresql://incluiedu:SENHA@HOST_INTERNO:5432/{banco}?sslmode=require`). O cadastro guarda só o nome do banco, nunca usuário e senha. Precisa ser do mesmo tipo do `DATABASE_URL` (PostgreSQL com PostgreSQL, SQLite com SQLite) e, no PostgreSQL, do mesmo servidor: o banco de cada município novo (`incluiedu_<subdomínio>`) é criado pela conexão da plataforma.
- `APP_URL` e `NETWORK_NAME` deixam de valer: os links dos e-mails e o QR da carteirinha usam o endereço do município, e o cabeçalho dos documentos usa o nome da rede do cadastro.

**Como funciona**

- O endereço decide o banco. O `src/proxy.ts` lê o host do pedido e passa adiante o município (`x-municipio`), sempre apagando o que vier do navegador; o servidor só aceita o cabeçalho quando ele bate com o host. `admin.<domínio>` abre só o painel e o login; o endereço de um município não abre o painel; o domínio puro, `www` e endereços desconhecidos mostram uma página que pede o endereço do município, sem abrir banco nenhum.
- Município suspenso ou ainda em preparação: o endereço mostra o aviso, as rotas de arquivos e da API respondem 503 (404 para endereço não cadastrado) e nenhum banco é aberto.
- A sessão fica no banco de cada município e o cookie vale só no próprio endereço: a sessão de um município não serve em outro, nem no painel.
- A conta da administração da plataforma (perfil "Administração da plataforma") existe só no banco da plataforma, entra só por `admin.<domínio>` e segue o `REQUIRE_2FA`: com a variável, só entra com a verificação em duas etapas, ligada logo depois da senha. Nenhuma tela ou regra dos municípios a reconhece.
- Cadastrar um município (**Novo município**) cria o banco, aplica as tabelas, carrega o catálogo de atividades e recursos e cria a primeira conta da Secretaria, com senha temporária mostrada uma vez. A marca: o logo (PNG, JPG, WebP ou SVG, até 2 MB) e as cores, sugeridas pelos pixels do logo e escolhidas pela IA (sem `ANTHROPIC_API_KEY`, por regras), sempre com prévia e ajuste à mão. Se a preparação falhar, o motivo fica na página do município, com **Tentar preparar de novo**. Na mesma página: editar nome, rede, logo e cores; suspender e reativar o acesso; o histórico do que foi feito.
- **Consumo** (`/plataforma/consumo`): por município, as contas ativas, quem entrou no mês e o uso da IA, com o custo estimado (em reais, com a cotação do dólar cadastrada). Cada chamada de IA soma os tokens no banco do próprio município, por mês e por modelo, sem texto nem nome de estudante. Os preços por milhão de tokens e a cotação do dólar se ajustam na mesma tela; o valor é uma estimativa, e a conta que vale é a do provedor.
- **Plano com ou sem IA**: na página de cada município. Sem IA, o endereço funciona como uma implantação sem as chaves: planos, atividades e materiais saem pelas regras da plataforma, e o assistente e as imagens não aparecem. Vale em poucos segundos.
- **Novo acesso da Secretaria**: na página do município, cria uma conta da Secretaria ou dá nova senha temporária a uma que já existe (para quando quem cuidava do município saiu ou perdeu o acesso). A senha aparece uma vez, as sessões antigas caem e o histórico guarda quem fez.
- A conta da plataforma troca a própria senha e cuida das duas etapas em **Minha conta** (`/plataforma/conta`).
- O monitor do Censo roda em cada município ativo.

**Implantação no EasyPanel**

1. DNS: aponte o domínio e o curinga (`incluiedu.com.br` e `*.incluiedu.com.br`) para o servidor do EasyPanel.
2. HTTPS: em **Domains**, aponte `*.incluiedu.com.br` (ou `admin.incluiedu.com.br` e cada endereço de município, à medida que forem criados) para a porta 3000. Um certificado curinga exige a validação por DNS do Let's Encrypt (desafio DNS-01), configurada no Traefik do EasyPanel com o provedor de DNS; sem ela, cadastre cada endereço em **Domains** e o EasyPanel emite o certificado de cada um.
3. PostgreSQL: crie o banco da plataforma (ex.: `CREATE DATABASE incluiedu_plataforma;`) e dê ao usuário a permissão de criar bancos (`ALTER ROLE incluiedu CREATEDB;`).
4. Em **Environment**: `PLATFORM_DOMAIN`, `DATABASE_URL` (o banco da plataforma) e `MUNICIPIO_DATABASE_URL`. Recomendado: `REQUIRE_2FA=1`. Com mais de uma instância, um `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` fixo.
5. **Deploy**. A cada subida, o contêiner aplica as migrações no banco da plataforma (`db:tabelas`) e em cada município cadastrado (`db:tabelas-municipios`; um município com erro fica avisado no log e não impede os outros de subir).
6. No **Console**: `npm run db:plataforma-admin -- --nome "Seu nome" --email voce@dominio` cria a primeira conta da plataforma, com senha temporária mostrada uma vez. Entre em `admin.<domínio>`: a primeira entrada pede a senha nova (e, com `REQUIRE_2FA=1`, liga as duas etapas).

**Trazer a implantação atual como primeiro município.** Com o banco atual (ex.: `incluiai`) intacto: siga os passos acima com um banco novo para a plataforma e, no painel, em **Novo município**, abra **Opção avançada: usar um banco já existente** e informe o nome do banco atual. O banco não é criado, as tabelas são atualizadas e, como ele já tem contas, nenhuma conta nova é criada: as pessoas entram no endereço novo com as senhas de sempre.

**Experimentar no computador** (SQLite; Chrome e Firefox resolvem `*.localhost` para a própria máquina):

```bash
npm run db:setup        # prisma/dev.db com os dados de demonstração: o banco do município "demo"
export PLATFORM_DOMAIN=localhost DATABASE_URL="file:./plataforma.db" MUNICIPIO_DATABASE_URL="file:./{banco}.db"
npm run db:plataforma   # prisma/plataforma.db: a conta plataforma@incluiedu.test e o município "demo" (banco "dev")
npm run dev
```

- `http://admin.localhost:3000`: `plataforma@incluiedu.test`, senha `demo123`. `npm run db:plataforma` de novo volta a senha da conta para `demo123`.
- `http://demo.localhost:3000`: os dados e as contas de demonstração de sempre.
- Os municípios cadastrados no painel ganham o banco `prisma/incluiedu_<subdomínio>.db`. Com `MUNICIPIO_DATABASE_URL="file:./municipios/{banco}.db"`, os bancos ficam em `prisma/municipios/` (o do demo também: copie o `dev.db` para lá).

**Testes:** `npm run test:unit` cobre as regras puras (`src/lib/tenancy-core.ts`: host, subdomínio, nomes reservados, nome e endereço do banco). `node e2e-multimunicipio.mjs` percorre o painel e os endereços num build (`next build` + `next start -p 3214`) com `PLATFORM_DOMAIN=localhost`, `SESSION_COOKIE_SECURE=0`, um banco de plataforma novo preparado por `npm run db:plataforma` e o demo: entrada na plataforma com as duas etapas, cadastro de um município com logo (`e2e-fixtures/logo-municipio.png`), primeira entrada da Secretaria, marca aplicada, isolamento entre endereços, acessibilidade das telas novas e suspensão.

## Mapa de funcionalidades → proposta

| Rota | Funcionalidade | Item |
|---|---|---|
| `/login` | Autenticação por e-mail e senha | 14 |
| `/` | Painel da escola (escopo por perfil) + perguntas para reunião | 10, 9 |
| `/estudantes` · `/novo` | Prontuário + **geração em lote por turma** | 2, 17.8 |
| `/estudantes/[id]` | Visão geral: evolução, estratégias, **perguntas para reunião**, articulação intersetorial | 6, 9 |
| `/estudantes/[id]/estudo-de-caso` | **Estudo de caso** (diagnóstico pedagógico): motivo, entrevista com a família, escuta do estudante, observação (com os impedimentos de longo prazo observados na escola e as cinco barreiras do INEP), avaliação pedagógica e síntese; rascunho, conclusão e relatório imprimível. Só conclui com o professor do AEE entre os participantes, como descreve o INEP. A edição tem dois níveis: **Essencial** (os 8 itens exigidos para concluir, agrupados como o INEP descreve o estudo de caso: impedimentos, potencialidades e demandas de apoio; barreiras do contexto escolar; estratégias e recursos de acessibilidade; e a conclusão, com participantes, público da educação especial e síntese) e **Aprofundar**, opcional e recolhido. Na ficha, as abas são fixas e seguem a trilha: Resumo e os seis passos (Estudo de caso, Plano, Como aprende, Atividade, Registro e Evolução), com os mesmos nomes no Resumo, em Minha jornada, na Ajuda e no Painel; as outras seções ficam no menu **Mais**. O próximo passo segue essa ordem, e o Resumo mostra se o estudante do AEE já tem registro de referência para o Censo. Não exige laudo | — |
| `/estudantes/[id]/estudo-de-caso/laudos` | **Laudos e relatórios de saúde** (opcionais): o AEE e a coordenação anexam o laudo; a IA lê o texto anonimizado e sugere orientações e campos do estudo de caso, que a equipe revisa antes de juntar | — |
| `/estudantes/[id]/carteirinha` | **Carteirinha digital** (com a autorização da família): foto, nome, escola e turma; no verso, o que a família escolher (como ajudar e contato de emergência) e o QR, que só abre a ficha para quem entra na plataforma com permissão | — |
| `/jogos` e `/jogar/[jogo]` | **Jogos educativos do AEE**: 19 jogos com fotografias numa só página, com filtro por habilidade e uma prancha de comunicação. Com o estudante escolhido, o nível vem do "Como aprende" e o professor registra a aula no fim de qualquer jogo | — |
| `/estudantes/[id]/perfil` | Perfil funcional codificado (escala 0–5, interesses âncora) | 3, 17.2 |
| `/estudantes/[id]/ppi` | Plano individual + gerador de objetivo observável. Só com o **estudo de caso concluído**, também na proposta da IA ou das regras. **Revisão do plano** (decisão da equipe, próxima data e se saiu no prazo), **encerramento com motivo** e **planos anteriores**; um plano ativo por vez | 4, 6, 17.3-B, 17.9 |
| `/estudantes/[id]/atividades` | Motor de 3 cartões + **versão imprimível** | 17.3–17.8 |
| `/estudantes/[id]/materiais` | **Rotinas visuais, histórias sociais e pranchas de CAA** (imprimíveis) | 17.10 |
| `/estudantes/[id]/diario` | Registro em 3 toques + **entrada por voz** | 5, 17.6 |
| `/estudantes/[id]/atividades/dua` | Passo **Atividade**, vista **Planejar com DUA**: planejar a participação numa atividade, apoios, evidências e próximos passos (o endereço antigo `/estudantes/[id]/dua` redireciona para cá) | DUA |
| `/estudantes/[id]/atendimentos-aee` | **Atendimentos AEE**: frequência (realizado, falta, cancelamento), separada da aprendizagem | DUA |
| `/estudantes/[id]/linha-do-tempo` | Linha do tempo do estudante | 6 |
| `/estudantes/[id]/reunioes` | **Reuniões e combinados**: quem participou, o que foi combinado e o próximo passo com responsável e prazo, que vira pendência no Início, entra na linha do tempo e, se a escola quiser, aparece no portal da família. Um convite que já passou abre o registro preenchido | 5 |
| `/terapeuta` e `/estudantes/[id]/terapeuta` | **Relatório de Articulação Intersetorial**, nos dois sentidos: a escola pede uma orientação e marca, em cada uma, "Testamos", "Ajudou" ou "Não ajudou"; o terapeuta responde em grupos recolhidos, pode começar da última orientação e vê o resultado. Os objetivos do plano só aparecem para ele com a autorização da família | 8 |
| `/assistente` (+ popup em todas as telas) | **Assistente com agente**: tira dúvidas sobre a plataforma e o acompanhamento, consulta estudantes, propõe planos e atividades (agentes), traz os próximos passos das atividades com DUA, cria materiais, registra aulas, decide atividades, marca objetivos, consulta recursos, painel e calendário; família conta conquistas e terapeuta envia orientações. Tudo o que altera o acompanhamento passa por um **cartão de confirmação**. Os dados chegam ao modelo com pseudônimos ([ESTUDANTE 1], [ESCOLA 1]) e os nomes voltam só na tela | 17.9 |
| `/planejamento` · `/planejamento/[id]` | **Planejamento com DUA**: atividade da turma em quatro etapas (objetivo e evidência, contexto e barreiras, opções e apoios, revisão para aplicação), com salvamento automático, sugestões para revisão (IA ou regras), validação para aplicação, versões, apoios individuais, aplicação e evidências, materiais e histórico. Detalhes em [`docs/dua.md`](./docs/dua.md) | DUA |
| `/jornada` | **Minha jornada**: a história de cada perfil em capítulos (professora: a história de um estudante; coordenação e gestão: a da escola; Secretaria: a da rede; família e terapeuta: a própria contribuição), marcados a partir dos dados reais, com evidências, próximo passo, impacto e conquistas com data. Boas-vindas no primeiro acesso | HU01–HU10 |
| `/painel` | **Painel de indicadores**, uma vista por aba (`?vista=`). A **Visão geral** responde três perguntas, cada uma com um número, um visual e a lista para agir: **Cobertura** (registro de referência para o Censo e os passos da trilha, com quem falta), **O que funciona** (os objetivos em degraus de apoio, agrupados pela tendência, os que chegaram à meta e as estratégias que funcionaram) e **quem precisa de ajuda** (estudantes com aviso; para a Secretaria, sem nomes, as escolas em que 1 em cada 5 estudantes ou mais tem aviso). As outras vistas: objetivos, aulas (registros, participação, meses com registro), atividades (adesão, uso da IA, recursos mais usados e **uso e documentação do planejamento com DUA**, sem nota), perfil agregado com o **banco de práticas por perfil**, família e, para a rede, equipe e acessos (LGPD). Filtros de período (nas vistas que o usam) e de escola; os endereços antigos `/painel#aulas` e `/painel-municipal` levam à vista certa | 10, 11, 17.6, 17.9 |
| `/configuracao-ia` | **Configuração da IA** (só a Secretaria): que serviços de IA estão ligados nesta instalação, para quê e com qual modelo; a troca é feita no servidor | — |
| `/recursos` | Banco municipal com 24 recursos e 72 atividades, das cinco etapas de ensino e dos três contextos (sala comum, AEE e casa). Cada recurso tem fotografia dos materiais, preparação, modelo de apoio, três níveis de apoio à participação e continuidade (`src/lib/resource-bank.ts`; imagens em `docs/activity-images.md`), além de filtros e evidências de aplicação | 13 |
| `/ajuda/videos` | **Vídeos tutoriais** com narração e legenda, por perfil (ver [Vídeos tutoriais](#vídeos-tutoriais)) | — |
| `/calendario` | **Calendário inclusivo**: datas comemorativas do público do AEE (autismo, Libras, braille…), com referência legal e ideia de atividade para a turma | — |
| `/familia/[id]` | Portal da família + **atividades de casa** + log de acessos | 12, 14 |

## Planejamento com DUA

Planejamento da atividade **da turma** com o Desenho Universal para a Aprendizagem (engajamento, representação e ação e expressão). Não exige estudo de caso, diagnóstico nem laudo; os apoios individuais entram depois, com acesso restrito ao recorte do estudante.

- Quem planeja: professores, profissional de apoio (não valida), coordenação e gestão. A secretaria vê só os indicadores. Família e terapeuta não acessam.
- A versão validada não muda: editar abre a versão seguinte. Aceitar uma sugestão não valida o planejamento.
- Sugestões com IA (Claude e DeepSeek) saem com o contexto anonimizado e conferido de novo; sem chave, as regras da plataforma sugerem, com a mesma revisão por bloco.
- Banco existente: `npm run db:tabelas` (só tabelas novas) e reinicie o `npm run dev`.
- Testes: `npm run test:unit` (regras puras) e `npm run test:e2e` (seção 8).

O que foi feito, onde está e como cada requisito é conferido: [`docs/dua.md`](./docs/dua.md).

## Laudos no estudo de caso

O AEE não depende de laudo, mas, quando a família entrega um, a equipe pode anexá-lo ao estudo de caso (**Estudo de caso › Anexar laudo**):

1. **Anexar:** PDF, JPG ou PNG de até 10 MB, com a confirmação de que a família entregou o documento à escola. O tipo é conferido pelos bytes do arquivo, não pela extensão.
2. **Ler:** a plataforma extrai o texto do PDF (`unpdf`) e o anonimiza antes do envio. Saem os nomes conhecidos pela plataforma e as linhas de identificação ("Paciente:", "Mãe:"...). Também saem os nomes depois de "Dr."/"Dra.", CRM e outros registros, CPF, RG, cartão do SUS, telefones, datas e endereços. O Claude devolve um resumo pedagógico, orientações para a escola e sugestões para os campos diagnóstico, saúde, acompanhamentos, público do AEE, necessidades, recursos e encaminhamentos, cada uma com o trecho do laudo que a sustenta.
3. **Revisar:** cada sugestão aparece ao lado do que já está registrado. Nada muda sem a equipe marcar e confirmar. Nos campos de várias respostas, o que é aceito se soma ao que existe. Nos de uma resposta, a troca vem desmarcada.
4. **Usar:** as orientações aceitas aparecem no Resumo do estudante e entram no contexto da proposta de plano, sem termos clínicos (diagnóstico, CID, remédio).

**Salvaguardas:**
- Laudo é dado clínico: só o AEE e a coordenação com acesso ao estudante veem os laudos e abrem o arquivo. Para os demais, a rota do arquivo responde 404.
- A IA só lê o laudo com a autorização da família para IA, e só o Claude lê laudos (o DeepSeek, de reserva nos outros agentes, não recebe dados de saúde). A IA não recebe o arquivo, só o texto anonimizado.
- Foto e PDF escaneado ficam guardados, sem leitura (não há OCR). A equipe registra o que for útil à mão.
- Anexar, enviar à IA, abrir o arquivo, juntar ao estudo de caso e excluir entram no histórico de acessos que a família vê.
- Excluir o laudo apaga o arquivo e a leitura. O que já foi juntado ao estudo de caso continua.
- Limite da anonimização: um nome que a plataforma não conhece e que aparece solto no texto, fora das linhas de identificação e sem "Dr."/"Dra.", pode chegar à IA.

## Carteirinha digital

Cartão do estudante no tamanho de um cartão de crédito, para imprimir (frente e verso lado a lado: recorta-se e dobra-se ao meio) e para a família mostrar no celular.

- **Autorização:** só existe com o sim da família, em **Autorizações** no portal dela (`Consent.card`). Retirar apaga a foto, o contato e o código.
- **Frente:** foto, nome, ano, turma, turno e escola. Sem diagnóstico.
- **Verso, por escolha da família:** "Como me ajudar" (como se comunica, o que acalma e o que incomoda, do "Como aprende") e o contato de emergência (nome, parentesco e telefone; o formulário começa com o responsável do cadastro).
- **QR:** leva a `/c/<código>`, um código aleatório de 24 caracteres. Sem login, vai para a entrada sem dizer de quem é a carteirinha (o código fica num cookie de 10 minutos e o Início volta para ele depois do login). Com login, cada perfil cai no que já pode ver: a equipe na ficha (o motivo da Secretaria e os dados clínicos só para o AEE e a coordenação continuam valendo), a família no portal e o terapeuta nas orientações. Quem não tem acesso vê só um aviso. Cada leitura entra no histórico de acessos da família.
- **Carteirinha perdida:** a escola ou a família gera um código novo, e a anterior deixa de abrir.
- **Foto:** enviada pela equipe, reduzida no navegador e guardada sem metadados (o servidor tira o Exif, com a localização do GPS, de JPG e PNG). Só a família e a equipe que faz a carteirinha a veem.
- Regras puras em `src/lib/student-card-core.ts`, com testes; o restante em `src/lib/student-card.ts`.

## Jogos educativos

Para jogar com o estudante durante a aula, no tablet ou no computador, com o professor ao lado (**Jogos educativos**, no menu da equipe).

Todos os jogos ficam numa só página, `/jogos`, com filtro por habilidade (comunicação, memória, alfabetização, matemática e autonomia).

1. **Escolher:** o estudante (opcional) e o nível. Com um estudante, o nível (fácil, médio ou desafio) vem sugerido pelo apoio registrado no "Como aprende", e o tema das figuras, pelo primeiro interesse dele que combina com um tema. O professor pode trocar os dois. Sem estudante, os jogos funcionam igual, só sem o registro.
2. **Jogar:** 19 jogos com fotografias.
   - **Na própria página** (`src/lib/games/objects.ts`): memória em pares, encontre a imagem, vamos contar, o que vem depois, cores, rotina em passos, primeira letra, imagem e palavra, juntar para contar, para que serve, classificar, comparar grupos, monte a palavra, quantos ficaram e número que falta. Têm dois níveis: o fácil vira "com mais apoio"; o médio e o desafio, "mais desafios".
   - **Em tela cheia** (`/jogar/[jogo]`, sem o menu da plataforma), com tema ou rotina à escolha:
     - **Memória por temas:** de 2 a 6 pares.
     - **Sequência da rotina:** lavar as mãos, chegar na sala, hora do lanche, ir ao banheiro. São 3 etapas no fácil, 4 no médio e a rotina inteira no desafio.
     - **Associação:** figura e palavra, ou quantidade e número. São 5 rodadas, com 2 a 4 opções.
     - **Emoções:** como você se sentiria numa situação da escola ou de casa. As opções vão de feliz e triste até bravo e com medo.
   - **Prancha de comunicação:** montar frases com fotografias e ouvir.
3. **Registrar:** com um estudante escolhido, o fim de qualquer jogo traz uma nota já preenchida, com o jogo, o nível e quantas dicas e tentativas houve, e a sugestão de participação, apoio e resultado. O professor confere e registra, e o registro vira um registro de aula como os outros: aparece em Registrar aula e na Evolução.

**Cuidados:**
- Sem tempo limite e sem pontuação que compare estudantes.
- Errar não pune: a opção errada só pede outra tentativa.
- A **Dica** é do professor e conta no registro.
- A instrução é falada pela voz do aparelho (a mesma escolha de voz do botão Ouvir, `src/components/speech.ts`) e não traz dado pessoal.
- Nada sai da plataforma.
- As figuras são imagens geradas e guardadas na plataforma (`public/images/games/`, ver `docs/game-assets.md`): nenhuma é foto de pessoa real.
- Cada jogo é uma entrada em `src/lib/games/registry.ts` (título, categorias, motor, tela, como conta no registro, dica e prévia), que a página e a lib leem; as rodadas ficam em `objects.ts` (fotografias da página) e `themes.ts` (temas, rotinas e emoções da tela cheia), sobre o mesmo `mechanics.ts` (embaralhar, pares de cartas, opções com distratores). Regras puras, com testes.

## Adaptar a atividade ou a prova da turma

Na aba **Atividades** do estudante, **Adaptar a atividade da turma**:

1. **Enviar:** o professor envia a foto ou o PDF da folha (até 10 MB) ou cola o texto, e diz se é atividade ou prova.
2. **Ler o arquivo:** a IA transcreve o texto (o Claude lê imagem e PDF; nomes de pessoas viram [nome]). O professor confere o texto antes de seguir.
3. **Adaptar:** a plataforma adapta a apresentação ao perfil "Como aprende" do estudante. As opções são linguagem simples, uma ordem por linha, comando em destaque, ícone da forma de responder, resposta por escolha, menos questões por página e letra ampliada.
4. **Revisar:** o original e a versão adaptada aparecem lado a lado. O professor ajusta cada questão e aprova.
5. **Usar:** a folha sai para imprimir ou salvar em PDF, sem o apoio do professor, ou em **Word** (.docx).

**Regra da prova:** adaptar a forma, não o que é avaliado. A habilidade da BNCC do objetivo acompanha a versão adaptada.

**Salvaguardas:**
- Ler foto ou PDF e adaptar com IA só acontece com a autorização da família. Sem ela, o professor cola o texto e a plataforma aplica as regras que não precisam de IA: questões separadas, uma ordem por linha, comando em destaque e a forma de responder de cada questão.
- O arquivo não é guardado.
- Cada envio à IA entra no histórico de acessos que a família vê.

## A mesma atividade em três níveis (DUA)

No planejamento com DUA, a aba **Níveis** gera, a partir da atividade da turma (texto, foto ou PDF), três versões: **com mais apoio**, **padrão** e **com desafio**.

- As três têm o mesmo tema, o mesmo objetivo e a mesma habilidade da BNCC.
- Sem IA, a plataforma gera os níveis por regras: o padrão é a atividade organizada; com mais apoio, uma ordem por linha e o apoio de cada questão; com desafio, explicar ou criar uma pergunta parecida.
- Cada nível é ajustado, aprovado e impresso à parte, e a folha não diz o nível.
- Regras puras em `src/lib/adapted-tasks-core.ts`, com testes.

## Sondagem com linha de base e reavaliação

Na aba **Sondagem** do estudante, a equipe registra 51 itens observáveis em seis áreas:

- comunicação e linguagem;
- leitura e escrita;
- matemática;
- autonomia e autocuidado;
- interação e autorregulação;
- motor e sensorial.

Cada item recebe o nível de apoio da escala única da plataforma, de 0 (independente) a 5 (apoio físico total), ou fica como não observado. Avançar é precisar de menos apoio no mesmo item.

- **Quando:** a primeira aplicação é a linha de base. A reavaliação acontece a cada revisão do plano (12 semanas) e começa com as respostas anteriores.
- **Resultado:**
    - o apoio médio por área, na linha de base e agora;
    - em leitura, escrita e matemática, o ano de referência na BNCC para planejar: o maior ano em que todos os itens observados até ele saem com até instrução verbal;
    - sugestões de objetivo, com os itens que ainda pedem modelo ou mais apoio, com a habilidade da BNCC.
- **O que não faz:** não classifica o estudante por diagnóstico.
- **Relatório e painel:** o relatório do período mostra a sondagem do período. O painel mostra quantos estudantes têm a sondagem em dia e, por área, quantos precisam de menos apoio que na linha de base, com "menos de 5" para números pequenos.
- **Instrumento:** a versão 1 (`src/lib/assessment.ts`, com testes que conferem os códigos da BNCC na base oficial) é um rascunho para a equipe pedagógica revisar. Os itens são próprios, e nenhum foi copiado de instrumentos com direitos autorais.

## Relatório do período (devolutiva à família)

A Portaria MEC nº 421/2026 (art. 11, IV) pede que o PEI registre as devolutivas às famílias. Na aba **Relatórios** do estudante:

1. **Montar:** a equipe escolhe o período (o semestre atual por padrão). A plataforma junta os registros do período:
    - os objetivos do plano, com o apoio no começo e no fim do período e a habilidade da BNCC;
    - os atendimentos do AEE (realizados, faltas e cancelamentos);
    - o que mais funcionou, as atividades registradas em aula e os materiais aprovados;
    - as observações da família e as orientações do terapeuta, estas só com a conexão autorizada.
2. **Rascunho do parecer:** a plataforma escreve um rascunho por regras, sem IA. Do estudo de caso entra só a parte pedagógica (síntese e apoios necessários); diagnóstico, saúde e dados da família ficam de fora.
3. **Validar:** a equipe revisa e completa o parecer. Quem valida é o professor do AEE ou a coordenação, e só com o trecho entre colchetes completado.
4. **Depois de validado:** o relatório não muda mais, porque guarda os registros como estavam. Ele aparece no portal da família, entra na linha do tempo e no histórico de acessos, e tem versão para imprimir ou salvar em PDF.

O painel conta os estudantes com relatório validado nos últimos 6 meses. Regras puras em `src/lib/period-report.ts`, com testes.

## Contato ativo com a família

O sino no topo de cada tela leva a **Avisos** e mostra quantos avisos são novos. Abrir a página marca os avisos como lidos.

- **A família é avisada quando:**
    - um material de apoio é aprovado;
    - o plano de ensino é revisado;
    - o relatório do período é validado.
- **A equipe (AEE e coordenação da escola) é avisada quando:**
    - a família responde a pergunta da semana;
    - o terapeuta envia uma orientação.
- **Lembretes no sino, para a equipe:**
    - revisão do plano 14 dias antes (até faltarem 4), 3 dias antes e no dia;
    - 3 faltas seguidas no AEE e 14 dias sem atendimento no AEE;
    - sondagem vencida e perfil (Como aprende) sem revisão há 90 dias.
    - No máximo um lembrete por estudante a cada 7 dias (o do dia da revisão passa sempre), e a mesma situação não se repete. Saem todo dia às 7h de Brasília e, num banco novo, logo que o servidor sobe. A terceira falta seguida avisa na hora; quem a registrou fica com o lembrete já lido.
    - O agendador sobe com o servidor (`src/instrumentation.ts`) e usa uma trava no banco (`ScheduledJob`), para duas instâncias não fazerem o mesmo trabalho. `LEMBRETES=0` desliga os lembretes e o resumo semanal. Regras puras em `src/lib/reminders-core.ts`, com testes.
- **Resumo semanal por e-mail, opcional, para a equipe:** às segundas às 7h, quem marcou em **Avisos** recebe quantas pendências há na sua lista e quantas venceram, sem nomes de estudantes. Os lembretes não vão um a um por e-mail. O link do e-mail usa `APP_URL` (com vários municípios, o endereço do município); sem ele, o e-mail sai sem link.
- **Recado da escola:** na seção **Família** da ficha, a equipe manda um recado ou o convite para uma reunião (dia, hora e lugar); a família responde com um toque: **Ciente**, **Vou** ou **Não posso ir**. Cancelar a reunião avisa a família. Não é uma conversa: cada lado fala uma vez (`src/lib/school-family-core.ts`).
- **Visto pela escola:** o que a família conta aparece na mesma seção; a equipe marca como visto ou manda uma resposta curta, que a família lê no portal.
- **Aberto pela família:** nos relatórios e nos materiais, a escola vê quando a família abriu pela primeira vez.
- **Pergunta da semana:** no portal, a família marca como foi a semana em casa (dormiu bem, teve uma conquista, teve um dia difícil…) e pode escrever mais. A resposta entra na linha do tempo e aparece no diário, para quem vai registrar a aula. Até domingo, a família pode mudar a resposta. Em **Avisos**, a família pode desligar a pergunta.
- **E-mail, opcional:** só sai com `SMTP_URL` e `EMAIL_FROM` configurados e para quem escolheu recebê-lo em **Avisos**. O e-mail diz apenas que há novidade e leva o link: nunca o nome, a escola ou o assunto do estudante. O aviso no portal vale mesmo quando o e-mail falha.
- **WhatsApp:** fica para depois, quando houver conta oficial da rede.

Regras puras em `src/lib/family-contact.ts`, com testes.

## PAEE e PEI (orientação do Governo Federal)

O **Plano de ensino** é o documento único que reúne o PAEE e o PEI, como a Portaria MEC nº 421/2026 permite (art. 7º, § 2º). Ele segue a orientação do INEP sobre os registros para declarar o público da educação especial no Censo Escolar ([página do INEP](https://www.gov.br/inep/pt-br/acesso-a-informacao/perguntas-frequentes/censo-escolar/educacao-especial/quais-sao-os-registros-administrativos), publicada em 31/08/2026). As telas que aplicam essas regras mostram o selo **Orientação do Governo Federal**, com as normas e o link para o gov.br (`src/components/federal-guidance.tsx`).

- **PAEE** (Portaria, art. 10): elaborado pelo professor do AEE, com o da classe comum, a família e, quando possível, o estudante. Registra:
    - materiais e recursos (I);
    - tecnologia assistiva e CAA (II);
    - profissional de apoio, intérprete de Libras e guia-intérprete (III);
    - formação e rede de proteção social (IV).
  "Avaliado: não há necessidade" também conta como registro, porque a Portaria pede a avaliação.
- **PEI** (Portaria, art. 11): elaborado pelo professor da classe comum, com o apoio do AEE e da equipe escolar. Registra:
    - os atendimentos do AEE, com os 11 tipos do Educacenso (registro 60), e as atividades no AEE e na classe comum (I);
    - a acessibilidade no currículo e na avaliação (II). Na avaliação, os 13 recursos do Educacenso para a sala de aula e o Saeb (registro 30, campos 36 a 48) vêm primeiro;
    - como o plano será acompanhado (III);
    - a devolutiva à família (IV).
- **De onde vem:** o plano só nasce do estudo de caso concluído, e o formulário já sugere o que o estudo registrou: recursos, encaminhamentos, participantes, os atendimentos do AEE (a partir das necessidades que são tipo de AEE no Censo) e os intérpretes. A equipe confere antes de salvar.
- **Proposta dos agentes de IA:** além dos objetivos, a proposta sugere os quatro itens do PAEE e os seis do PEI, inclusive acompanhamento e devolutiva. Os atendimentos do AEE e os profissionais de apoio só entram com os nomes das listas (Censo Escolar); o que o caso não permite avaliar fica em branco para a equipe. No formulário, a proposta se soma ao que o estudo de caso registrou, sem apagar nada. Sem IA, acompanhamento e devolutiva não vêm prontos.
- **Igual ao Censo:** com o arquivo do Educacenso aplicado, o PEI mostra quando os atendimentos do AEE ou os recursos na avaliação diferem do que a escola declarou, e o dossiê aponta o mesmo.
- **Planos anteriores:** em **Completar o PAEE e o PEI**, a equipe registra a autoria e o conteúdo que faltava. A Portaria dá três anos, a partir de 18/05/2026, para as redes adequarem os documentos que já tinham (art. 37).
- **Revisão anual:** continua como antes (art. 7º, § 3º).

Regras puras em `src/lib/plan-documents.ts` e `src/lib/federal-guidance.ts`, com testes.

## Dossiê de evidências

A aba **Dossiê** do estudante mostra, item por item, o que o Decreto nº 12.686/2025 (com a redação do Decreto nº 12.773/2025), a Portaria MEC nº 421/2026 e a orientação do INEP para o Censo Escolar pedem. Para cada item, diz se o registro está na plataforma e leva até ele. Cada item recebe uma situação:

- **Em dia:** o registro existe.
- **Para conferir:** o registro está incompleto ou o prazo venceu.
- **Pendente:** o registro ainda não existe.

Os itens são agrupados assim:

- **Estudo de caso** (Decreto, art. 11):
    - estudo concluído;
    - as quatro etapas do § 1º;
    - os impedimentos observados na escola e a condução pelo professor do AEE, com o da sala comum (INEP);
    - a participação da família e a do estudante (§ 3º);
    - a nota de que nenhuma etapa exige laudo (§ 7º).
- **Plano: PAEE e PEI.** O plano de ensino é o documento único que a Portaria permite (art. 7º, § 2º). Os itens são:
    - o plano a partir do estudo de caso;
    - quem elaborou o PAEE e o PEI e a participação da família (INEP);
    - a revisão anual (art. 7º, § 3º);
    - o conteúdo mínimo do PAEE (art. 10) e do PEI (art. 11);
    - a devolutiva à família, que é o relatório do período validado.
- **Atendimento e acompanhamento:**
    - os atendimentos do AEE nos últimos 30 dias;
    - a sondagem em dia;
    - as autorizações da família.
- **Censo Escolar** (orientação do INEP): o registro de referência para declarar o estudante. Estudo de caso concluído ou PAEE bastam. Como a orientação diz que os registros não são obrigatórios para declarar, a falta aparece como "para conferir", e não como pendência. Também compara o PEI com o último arquivo do Censo aplicado: atendimentos do AEE (registro 60) e recursos (registro 30).

Há também uma versão para imprimir ou salvar em PDF. Cada impressão fica no histórico de acessos que a família vê.

Em **Dossiê de evidências**, no menu:

- **Coordenação e AEE:** veem os estudantes da escola e o que falta em cada um. Podem filtrar só os que têm pendências.
- **Secretaria:** vê a rede em números por escola, sem nomes, com "menos de 5" para números pequenos.

O dossiê aponta onde está o registro e não substitui a análise da equipe nem um parecer jurídico. Regras puras em `src/lib/evidence.ts`, com testes.

## Formação em pílulas

Seis textos curtos, de até 2 minutos:

- estudo de caso em quatro etapas;
- comunicação alternativa no dia a dia;
- objetivo observável ligado à BNCC;
- DUA;
- adaptar a prova sem mudar o que ela avalia;
- sondagem.

Cada pílula tem:

- por que importa;
- como fazer;
- um exemplo;
- o que evitar;
- onde fazer na plataforma.

As pílulas ficam em **Ajuda** e no **Saiba mais** ao lado do passo correspondente: estudo de caso, Como aprende, plano de ensino, planejamento com DUA, adaptação e sondagem. Também podem ser ouvidas. São para a equipe da escola e da rede.

A versão 1 (`src/lib/learning-pills.ts`) é um rascunho para a equipe pedagógica revisar. Os textos são próprios.

## Censo Escolar (Educacenso)

O INEP não tem API pública. A troca oficial é o **arquivo de migração** (TXT com campos separados por `|`, em ISO-8859-1), que a escola exporta do Educacenso ou do sistema de gestão. Em **Censo Escolar**, no menu:

- **Importação:**
    - A coordenação ou a gestão da escola envia o arquivo. A plataforma lê os registros 00 (escola), 20 (turma), 30 (pessoa física) e 60 (matrícula).
    - O leiaute é o de 2025 ou o de 2026, reconhecido pelo número de campos de cada registro. As posições foram conferidas nas planilhas oficiais do INEP ("Layout de Importação e Exportação do Educacenso" 2025, versão 2, e 2026) e ficam em `LAYOUT`, em `src/lib/educacenso.ts`.
- **Prévia e conciliação:**
    - Cada aluno do público da educação especial ou com matrícula no AEE é conciliado com o cadastro da escola. A ordem é: ID INEP, CPF, nome com nascimento e, por fim, nome único.
    - A prévia mostra quem será cadastrado, o que muda (nome, nascimento, ID INEP, CPF, AEE) e quem está com AEE na plataforma mas fora do arquivo.
    - Homônimos, nascimento inválido e alguém igual em outra escola da rede (possível transferência) vão para revisão. A equipe escolhe vincular, cadastrar ou ignorar com motivo.
    - Se o nome da escola no arquivo difere do destino, a prévia avisa, sem contar siglas e grafias ("EMEF", "Prof.ª"). Antes do primeiro código INEP, esse nome é o único sinal de arquivo trocado.
    - Nada é gravado até **Aplicar**. A aplicação roda numa transação e entra no histórico de acessos. Quem é cadastrado pelo arquivo entra com a etapa estimada pela idade e com ano, turno e responsável "A informar".
- **Dupla matrícula:** para cada estudante com AEE na plataforma, a referência da escola diz se ele está no Censo:
    - com classe comum e AEE (a dupla matrícula que conta no Fundeb);
    - sem matrícula no AEE;
    - só no AEE, sem classe comum (classe especial não conta como comum);
    - sem a marcação de educação especial;
    - fora do arquivo.
  Na tela da escola, uma tabela reúne quem tem pendência, com o ID INEP editável em cada linha e um **Salvar tudo**; com um número errado, nada é salvo e a tela aponta o campo.
- **Conferências do vínculo de AEE**, na prévia e na verificação:
    - vínculo sem nenhum tipo de atendimento marcado, que faz o Educacenso recusar o arquivo da escola;
    - mais de 4 vínculos em AEE ou atividade complementar, caso em que a pessoa não é importada;
    - AEE no mesmo horário da classe comum, comparando os dias e horários das turmas (registro 20, campos 7 a 13). É só alerta: desde 2025, a NT Conjunta nº 12/2025 conta a dupla matrícula mesmo assim, mas o Educacenso pode recusar horários coincidentes;
    - mais de um vínculo no AEE, que conta uma vez só;
    - classe comum semipresencial ou a distância, que não vale para a dupla matrícula.
- **Escola pública:** a dependência administrativa (registro 00, campo 21) e o convênio com a Secretaria Municipal (campo 34) dizem o que conta no Fundeb:
    - escola municipal: o AEE conta para a rede municipal;
    - escola estadual: o AEE conta para o estado;
    - escola federal ou privada sem convênio: nada conta;
    - instituição conveniada: o AEE conta se ela atuar só em educação especial.
- **Registro de referência (orientação do INEP):** todo estudante cadastrado é tratado como atendido pela educação especial, sem distinção: o cadastro não pergunta mais se ele recebe AEE, e a conferência vale para todos. Para cada estudante, a plataforma diz se há estudo de caso concluído ou PAEE, que bastam para respaldar a declaração no Censo. O estudo só conta quando conclui que o estudante é público da educação especial; "em avaliação" e "não é público" não respaldam, e a tela diz por quê. Na escola, quem não tem aparece com o atalho para o estudo de caso. A Secretaria vê só os números. O laudo fica de fora de propósito: é dado clínico e não pode ser exigido (Portaria, art. 7º, § 4º). O registro não muda a conferência da dupla matrícula, porque o INEP não o torna obrigatório para declarar.
- **Plano e arquivo:** ao aplicar o arquivo, a ficha do estudante guarda os tipos de AEE (registro 60) e os recursos para a sala de aula e o Saeb (registro 30, campos 36 a 48, nas mesmas posições em 2025 e 2026). O PEI e o dossiê mostram quando o plano registra outra coisa. O tipo de deficiência (campos 18 a 28) continua sem ser guardado.
- **Dupla matrícula entre escolas:** a classe comum presencial pode estar no arquivo de outra escola pública da rede, e a verificação procura lá.
- **Conciliação das contagens:**
    - Por escola e na rede: educação especial no Censo, matrículas no AEE, dupla matrícula (por etapa agregada), AEE sem classe comum, educação especial sem AEE e estudantes com AEE na plataforma.
    - A estimativa do AEE que o FNDE deve considerar segue as regras da NT Conjunta nº 12/2025:
        - aluno com deficiência, TEA ou altas habilidades;
        - vínculo aceito pelo Educacenso em escola municipal;
        - classe comum presencial em escola pública;
        - cada aluno contado uma vez.
      A tela mostra quantos ficam de fora e por quê: sem classe comum nos arquivos da rede, vínculo recusado, repetido, AEE estadual ou AEE em conveniada.
    - A Secretaria informa quantas matrículas de AEE o FNDE considerou no Fundeb, e a plataforma compara com essa estimativa, em barras. A diferença pede conferência e não comprova perda.
- **Verificação na janela do Censo:**
    - O monitor confere todas as escolas nos horários configurados, por padrão às 8h e às 16h de Brasília, dentro da janela. A janela padrão vai de 26/05/2027 a 31/08/2027, e a Secretaria a ajusta.
    - O agendador sobe com o servidor (`src/instrumentation.ts`) e usa uma trava no banco, para duas instâncias não verificarem juntas. Se o servidor estava parado no horário, ele verifica ao voltar. `CENSUS_MONITOR=0` desliga.
    - Quando a pendência de uma escola muda, a coordenação e a gestão recebem um aviso.
- **Quem vê o quê:** a coordenação e a gestão veem os nomes da própria escola. A Secretaria vê só números (com "menos de 5" nas pendências) e configura a janela e o número do FNDE.
- **Dados:**
    - O arquivo não fica guardado. A referência da escola guarda só os alunos do público do AEE (nome, ID INEP, CPF, nascimento, matrículas e etapa).
    - Os tipos de deficiência não são guardados: a plataforma não precisa deles.
    - Ao aplicar ou descartar, a prévia perde os dados das pessoas.

Regras puras em `src/lib/educacenso.ts`, `src/lib/census-core.ts` e `src/lib/student-identity.ts` (quem é o mesmo estudante), com testes; a verificação e o agendador ficam em `src/lib/census-monitor.ts`.

## Habilidades da BNCC

O objetivo do Plano de ensino e o planejamento com DUA ligam-se a habilidades da BNCC escolhidas na base oficial (`prisma/data/bncc.json`, 1.580 códigos de educação infantil, fundamental e médio), e não digitadas à mão:

- **Busca:** por código (EF01LP) ou palavra (letras, contar). As habilidades do ano do estudante aparecem primeiro: no infantil, pela faixa etária; no fundamental, pelo ano.
- **Sugestão pelo texto do objetivo:** por palavras em comum, pesando mais as raras e o componente da área escolhida (leitura e escrita → Língua Portuguesa; matemática → Matemática). É feita por regras, sem IA, e nada sai da plataforma.
- **Conferência:** código que não existe na base não é gravado, nem quando vem de uma proposta da IA.
- **Onde aparece:** o plano mostra o código com o componente e o texto oficial, e o painel de indicadores conta os objetivos por componente.
- **Fonte:** o texto é o do PDF homologado pelo MEC, conferido código a código. A estrutura dos dados vem do projeto [bncc-dados](https://github.com/bncc-dev/bncc-dados) (CC BY 4.0). Detalhes em `prisma/data/README.md`.

## Acessibilidade de leitura

- **Ouvir:** os materiais de apoio e o portal da família têm um botão que lê o conteúdo em voz alta, com três velocidades. Usa a voz do próprio navegador e prefere uma que roda no aparelho; se só houver voz pela internet (o texto iria ao serviço do navegador), pede confirmação antes, como no ditado. Regras puras em `src/lib/speech-text.ts`; a voz é escolhida em `src/components/speech.ts`, o mesmo módulo dos jogos.
- **Tamanho do texto:** padrão, grande (112,5%) ou maior (125%), no menu com o nome e no portal da família (`src/lib/text-scale.ts`, de onde sai também o script que aplica o tamanho antes da primeira pintura). Fica guardado no navegador e vale na tela e na impressão; com o texto ampliado, palavras longas quebram para nada passar da largura do celular. As cores e os tokens não mudam.

## Tradução para Libras (VLibras)

Todas as telas têm o botão de Libras do VLibras, o tradutor do governo federal, de código aberto (LGPL-3.0). O botão fica no meio da lateral direita e, com um clique num texto, o avatar traduz.

- **Endereço oficial:** o widget vem de `vlibras.gov.br/app`. O avatar roda numa página HTML que só o servidor do governo entrega como página: o jsDelivr a entrega como texto, e o avatar não abre. A versão conferida é a 7.12.2, e o E2E avisa quando o governo trocar a versão, para conferir de novo como o texto é enviado.
- **Dados pessoais trocados antes do envio:**
    - O widget manda o texto ao tradutor (`traducao2.vlibras.gov.br`) com um `fetch`. A plataforma intercepta esse pedido (`src/components/vlibras.tsx`).
    - O texto passa por `/api/libras/anonimizar`, que troca nomes, documentos, datas e contatos por termos como "o estudante" e "um familiar". São as regras do anonimizador da IA.
    - Só o texto trocado segue para o governo. Se a troca falhar, nada é enviado.
- **Cada pessoa, os seus nomes:** a troca usa só os nomes que a pessoa já pode ver:
    - família e terapeuta: os estudantes vinculados;
    - equipe: a própria escola;
    - rede: todos.

  Assim a troca não revela quem está cadastrado. Sem sessão, como na tela de entrada, troca só documentos, datas e contatos.
- **Fechado por padrão:** qualquer envio de dados (POST, PUT) para fora da plataforma que não seja o pedido de tradução é bloqueado. Isso inclui a estatística de uso do widget (PostHog, nos Estados Unidos) e a revisão de tradução. Uma mudança no widget não abre caminho sem a troca. A plataforma envia `Referrer-Policy: strict-origin-when-cross-origin`: outros sites recebem só o domínio, nunca o caminho da página.
- **Limite:** nomes que a plataforma não conhece em texto livre (um vizinho, um médico citado à mão) podem passar. Por isso o portal da família avisa, no cartão "Autorizações", o que vai para o governo ao traduzir.
- **Instalação sem internet:** `NEXT_PUBLIC_VLIBRAS=0` desliga o botão.

## Controle de acesso (necessidade de saber — item 7)

`src/lib/auth.ts` centraliza sessão e permissões (as regras puras da sessão ficam em `src/lib/session-core.ts`). Cada rota valida o perfil: a família e o terapeuta só alcançam os estudantes vinculados à conta (`canAccessStudent`; tabela `StudentLink`, com mais de um estudante por conta: irmãos, ou um terapeuta com vários pacientes, que trocam de estudante no próprio portal) e não abrem a ficha da equipe (`/estudantes/[id]`): cada um usa o seu portal (`/familia/[id]` e `/terapeuta`), a **Secretaria vê a rede em números** (painel com avisos por escola, sem nomes; a lista de estudantes só mostra resultados a partir de uma busca de 3 letras) e abre a ficha de um estudante **só para leitura, informando o motivo** (`/acesso-nominal/[id]`: vale 8 horas e aparece no histórico que a família consulta), os **dados clínicos** do estudo de caso (diagnóstico informado, saúde, acompanhamentos externos e com quem mora) ficam com o AEE e a coordenação, o painel de indicadores mostra a rede inteira só a perfis de rede (a equipe escolar vê a própria escola, e as listas com nomes trazem apenas estudantes que a pessoa já acessa), e o terapeuta não vê diário pedagógico nem dados administrativos. O `AccessLog` (exposto à família, com nome, papel, ação e data) registra cada aba da ficha aberta (uma vez a cada 30 minutos por pessoa e aba, `src/lib/audit.ts`), os registros de aula, as decisões sobre atividades (que também guardam quem decidiu), as mudanças de objetivo, as revisões e o encerramento do plano, além das ações do assistente. O diário guarda o autor real (da sessão) além do papel declarado.

## Pessoas e acessos (gestão de contas)

Em **Pessoas e acessos** (`/usuarios`), a gestão cuida das contas sem depender de quem administra o banco:

- **Quem gerencia quem** (`src/lib/accounts-core.ts`, com testes): a Secretaria cuida da equipe das escolas e da rede (não das famílias: ela vê a rede em números); a gestão e a coordenação cuidam da equipe da própria escola, das famílias e dos terapeutas dos estudantes dela. Ninguém altera a própria conta por aqui.
- **Criar:** nome, e-mail, perfil e escola (equipe) ou estudantes vinculados (família e terapeuta, um ou mais). A plataforma gera uma **senha temporária**, mostrada uma vez para a gestão entregar; no primeiro acesso, a pessoa cria a própria senha (`/login/nova-senha`) antes de entrar.
- **Alterar:** perfil, escola e vínculos (a escola só mexe nos vínculos com estudantes dela). Mudou o acesso, as sessões da pessoa são encerradas.
- **Senha esquecida:** com `SMTP_URL` e `EMAIL_FROM`, a pessoa pede em **Esqueci a senha**, na entrada, e recebe um endereço de uso único, que vale por 1 hora (`PasswordReset`; o banco guarda só o resumo do código). A resposta é a mesma, exista a conta ou não; são no máximo 3 pedidos por hora por conta. Para o endereço não vir do cabeçalho do pedido, fora da própria máquina a instalação precisa de `APP_URL` ou de `PLATFORM_DOMAIN`. Sem e-mail, a gestão gera nova senha temporária, com as sessões encerradas. **Celular perdido:** a gestão desliga as duas etapas, e a pessoa liga de novo no próximo acesso.
- **Lembrar neste celular:** só na conta da família, por escolha dela, na entrada ou no portal: 30 dias sem digitar a senha. A pessoa desfaz em **Esquecer este aparelho**; trocar a senha ou mudar o acesso também encerra.
- **Ícone na tela inicial:** o manifesto (`/marca/manifesto`) e o ícone (`/marca/icone/<lado>`) saem com o nome, a cor e o logo do município (`src/lib/branding/app-icon.ts`).
- **Sem conexão:** quando o servidor não responde, um aviso no alto diz que a tela continua ali e some quando a conexão volta (`src/lib/connection-watch.ts`). Enquanto isso, links e envios ficam segurados, para o navegador não trocar a tela pela página de erro dele. Nada é guardado no aparelho.
- **Desativar:** a pessoa deixa de entrar na hora; o histórico dos registros fica, e a conta pode ser reativada.
- **Histórico da conta** (`AccountEvent`): quem criou, alterou, redefiniu, desativou; a própria pessoa vê as mudanças na conta dela em **Segurança da conta**, onde também troca a senha (mínimo de 10 caracteres, sem nome nem e-mail; as outras sessões são encerradas).

### Importar estudantes por planilha

Em **Estudantes › Importar planilha** (`/estudantes/importar`), a gestão e a coordenação da escola (e a Secretaria, escolhendo a escola) cadastram uma turma inteira a partir de um CSV salvo pelo Excel ou pelo LibreOffice (ponto e vírgula ou vírgula, UTF-8 ou Windows-1252). As colunas são reconhecidas pelo nome, em qualquer ordem (há um modelo para baixar). A importação tem duas fases: **conferir**, que não grava nada e mostra as linhas prontas, as já cadastradas (mesmo nome e nascimento na escola), as com problema (com o motivo) e os nomes iguais com outro nascimento (para conferir); e **importar**, que lê a planilha de novo no servidor e grava só as linhas prontas, com o registro na linha do tempo e no histórico de acessos. Até 500 estudantes por vez. Regras puras em `src/lib/student-import.ts` (a planilha) e `src/lib/student-record.ts` (os dados do estudante, as mesmas do cadastro individual), com testes; a gravação, para o formulário, a planilha e o arquivo do Censo, fica em `src/lib/students.ts`. O cadastro individual também fica restrito à escola de quem cadastra.

## Vídeos tutoriais

Vídeos curtos, com narração e legenda, de cada tarefa da plataforma. Ficam em **Ajuda › Vídeos** (`/ajuda/videos`), e cada perfil vê os vídeos feitos para ele.

Os vídeos são gravados na própria plataforma, com os dados de demonstração, por `scripts/tutoriais/gravar.mjs`. Cada roteiro, em `scripts/tutoriais/roteiros/`, faz a tarefa num Chrome automatizado, como uma pessoa faria. O gravador desenha cursor, destaque e legenda por cima da tela e narra cada passo com a Kokoro (voz `pf_dora`, licença Apache 2.0), uma voz neural que roda no computador: nenhum texto sai da máquina. O resultado é um MP4 em 1080p com a capa, em `public/tutoriais/`, e a lista `tutoriais.json`, que a Ajuda lê. Sem a lista, a seção não aparece.

**Quando regravar:** quando uma tela mudar. Um roteiro que não acha um botão para com o erro e uma captura da tela.

1. Ferramentas: um `ffmpeg` com libx264 e AAC, a [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (baixa o modelo sozinha na primeira vez) e o Whisper, que revisa a narração. Tudo num Python 3.11 ou 3.12, com uns 6 GB por causa do PyTorch. Com placa NVIDIA, voz e revisão rodam nela, bem mais rápido:
   ```bash
   uv venv --python 3.11 tutoriais-venv && uv pip install --python tutoriais-venv/bin/python kokoro "misaki[en]" faster-whisper num2words imageio-ffmpeg
   ```
2. Um banco de demonstração só para a gravação e um build servido com ele, **sem as chaves de IA** (as sugestões saem pelas regras, sem custo):
   ```bash
   DATABASE_URL="file:/tmp/tutoriais.db" npm run db:setup
   npm run build
   DATABASE_URL="file:/tmp/tutoriais.db" ANTHROPIC_API_KEY= DEEPSEEK_API_KEY= OPENAI_API_KEY= npx next start -p 3217
   ```
3. Revisar a narração. A voz varia um pouco a pronúncia a cada vez; `revisar.py` gera cada fala, ouve com o Whisper e compara com o roteiro, gera de novo quando não bate, e deixa no cache a versão mais clara. No fim, lista as falas que ainda divergem:
   ```bash
   export BASE=http://localhost:3217 TUTORIAL_DB="file:/tmp/tutoriais.db" \
     FFMPEG=$(tutoriais-venv/bin/python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())") \
     VOZ_PYTHON=tutoriais-venv/bin/python
   node scripts/tutoriais/gravar.mjs --falas > /tmp/falas.jsonl
   tutoriais-venv/bin/python scripts/tutoriais/revisar.py /tmp/falas.jsonl
   ```
   Quando uma fala continua confusa, reescreva a frase (nome de botão no fim da frase, sem sigla colada em artigo) ou ajuste a pronúncia em `scripts/tutoriais/fala.mjs`, e rode de novo: só as falas novas são revisadas.
4. Gravar. `TUTORIAL_DB` faz o gravador rodar o seed antes de cada vídeo (o seed apaga tudo; use só o banco da gravação):
   ```bash
   node scripts/tutoriais/gravar.mjs --listar          # os roteiros
   node scripts/tutoriais/gravar.mjs --ensaio 07       # confere o roteiro, rápido e sem gravar
   node scripts/tutoriais/gravar.mjs 07 10             # grava estes; sem número, grava todos
   ```
5. Rode `npm run build` de novo: o Next só serve os arquivos que já estavam em `public/` no build.

Os roteiros usam uma linguagem própria e curta: `t.say(fala, ação)` narra enquanto a ação acontece, `t.click`, `t.type`, `t.choose`, `t.point` e `t.ring` acham o elemento pelo texto visível, pelo rótulo do campo (`{ field }`) ou por seletor, e `t.poster()` marca a capa. A legenda mostra o texto do roteiro; o que a voz fala de outro jeito (siglas, nomes, palavras que ela embola) fica em `scripts/tutoriais/fala.mjs`. A voz e a velocidade ficam em `VOZ` (padrão `pf_dora`) e `VOZ_VELOCIDADE` (1 = normal, 1.1 = mais rápida).

A trilha sonora de fundo é `scripts/tutoriais/trilha.flac`. Ela entra uns 16 dB abaixo da voz (`TRILHA_VOLUME`, padrão -8 dB), abaixa sozinha enquanto a narração fala, tem fade no começo e no fim e se repete com emenda cruzada nos vídeos mais longos que ela. Com `TRILHA=` (vazio), os vídeos saem sem trilha. Para trocar a trilha ou o volume sem regravar a tela, rode `node scripts/tutoriais/mixar.mjs`: ele refaz o som dos vídeos com a narração que o gravador guardou em `WORK`.

## Arquitetura de domínio (`src/lib`)

- `scale.ts` — escala única de apoio (0 IND → 5 FIS-T), canais, dimensões, barreiras
- `rules.ts` — motor de regras determinísticas versionado; cada adaptação aponta para a regra que a originou
- `objective.ts` — gerador da frase de objetivo observável
- `activity-engine.ts` — geração dos 3 cartões pelo motor de regras (usada sem IA ou quando a IA falha)
- `assistant/` — assistente com agente (laço de ferramentas do SDK da Anthropic, com transmissão): `prompt.ts` (instruções estáveis por perfil), `tools.ts` (ferramentas com permissão conferida no servidor), `privacy.ts` (pseudônimos por conversa, restaurados só na tela), `agent.ts` (um turno: histórico só com acréscimos, para os blocos de raciocínio continuarem válidos), `store.ts` (conversas e execução das ações confirmadas). Rotas em `app/api/assistente/`
- `user-journey.ts` — jornada por perfil: capítulos calculados dos dados (estudo de caso, perfil, plano, atividade, registro, revisão; painel, planos, revisões, registros, família e saúde; atividades de casa e conquistas; orientações e leitura pela escola) e marcos de visita em `JourneyMark`
- `dashboard.ts` — indicadores do painel: escopo por perfil, períodos (30 e 90 dias, ano, histórico) e contagens a partir dos registros, sem inferência sobre o estudante; os gráficos ficam em `components/viz/` (o kit: barras, colunas, roscas, anéis, linha e cartões; a escala de apoio em `viz/student-viz.tsx`) e os que só o painel usa (cobertura em barras, degraus agregados por tendência e grade de meses) em `app/(app)/painel/charts.tsx`, sem biblioteca, com os sinais lima, amarelo e laranja definidos em `globals.css`
- `agents/` — agentes de IA orquestrados com LangGraph:
  - `plan-graph.ts` — **plano (PAEE, PEI e objetivos)**: Analista do caso → em paralelo, Agente do PAEE (art. 10), Agente do PEI (art. 11, com os nomes do Censo) e Planejador do PPI (objetivos) → Revisor pedagógico, que devolve só a parte reprovada (uma correção) → finalização determinística, que confere os nomes com as listas do formulário. Testado sem chamar a API em `plan-agents.test.mjs`. Do estudo de caso, "Público da educação especial" segue para a IA só como sim, em avaliação ou não, sem a categoria. A proposta fica em `PlanDraft` até o professor revisar, escolher os objetivos e ativar
  - `activity-graph.ts` — **atividades**: agentes da sala comum, do AEE e da família em paralelo → Revisor (Claude + checagens das regras) → refaz só as reprovadas (1 rodada); pendências restantes aparecem no cartão
  - `model.ts` — cadeia de provedores: `claude.ts` (SDK oficial, saída estruturada, raciocínio adaptativo, fallback de recusa `fallbacks: "default"`) → `deepseek.ts` (opcional, modo JSON validado com o mesmo Zod) → erro, que leva ao motor de regras. Os grafos recebem o modelo por parâmetro e podem ser testados sem a API
  - `context.ts` — monta o contexto com minimização de dados: sem nome, nascimento, responsável, escola, diagnóstico ou saúde
  - `anonymize.ts` — **anonimização** de tudo o que vai para Claude, DeepSeek e OpenAI: nomes do estudante, de colegas, familiares, profissionais e da escola citados nos textos livres viram papéis ([ESTUDANTE], [COLEGA]…); e-mail, telefone, CPF, CEP, datas e links viram marcadores. Os marcadores que voltarem nas respostas viram linguagem natural, e a trilha da proposta informa o que foi substituído. Limite: nomes que não estão cadastrados na plataforma não são reconhecidos
  - `plan-rules.ts` — proposta de plano pelo motor de regras (sem IA)
- `images/` — imagens de apoio das atividades pela OpenAI (sequência visual dos passos, ilustração ou cartões de escolha), geradas sob pedido ou junto com as atividades. O pedido não leva nome nem dados pessoais; a imagem fica no banco e é servida por `/api/atividades/[id]/imagem` só para quem tem acesso ao estudante
- `dua/` — planejamento com DUA: `domain.ts` (modelo, validação, evidências, próximos passos, materiais), `access.ts` (quem lê, edita, valida e compartilha), `checks.ts` (preparação do contexto, sugestões por regras e verificações), `suggestion-agents.ts` (os agentes das sugestões em grafo: analista das barreiras, um especialista por princípio do DUA e revisor), e a camada de dados (`plannings.ts`, `suggestions.ts`, `supports.ts`, `applications.ts`, `materials.ts`, `indicators.ts`). Testes com `node --test` ao lado (`*.test.mjs`). A ficha do estudante tem também testes de ponta a ponta com Playwright (`e2e-playwright/`, `BASE=http://localhost:3213 npm run test:e2e:playwright`, com o Chrome do sistema e a plataforma já no ar): cadastro, abas, trilha, estudo de caso, registro de referência do Censo, plano, Como aprende, impressão do banco de recursos e telas de gestão, sem chamar os agentes de IA
- `meeting-questions.ts` — perguntas para reunião
- `material-content.ts` (puro, com testes) — os 6 tipos de material de apoio, o conteúdo (cartões com descrição do pictograma, como preparar e usar, atividades para aplicar com o que registrar depois, porquê de cada adaptação), as verificações e o motor de regras; `material-generate.ts` — geração pela IA (`agents/material-agent.ts`) ou pelas regras, aprovação, imagens por cartão (`images/material-images.ts`) e "levar para Atividades"
- `agents/material-agent.ts` — os agentes do material de apoio, em grafo: o Criador de materiais faz os cartões; os agentes da sala comum, do AEE e da família criam, em paralelo, a atividade que aplica os cartões em cada contexto; o Revisor do material confere a aderência ao pedido, ao objetivo do plano, ao perfil e às regras de adaptação e devolve só a parte reprovada (uma correção; o que sobrar vira ponto para o professor conferir). Testado sem chamar a API em `material-agent.test.mjs`
- `insights.ts` — tendências por objetivo, alertas, estratégias que funcionaram
- `games/registry.ts`, `games/mechanics.ts`, `games/objects.ts`, `games/themes.ts` (puros, com testes) — jogos educativos: o registro dos 19 jogos com níveis e a nota do registro, as mecânicas comuns, as rodadas de fotografias e as de tela cheia (temas, rotinas, emoções, nível sugerido pelo apoio)
- `student-card-core.ts` (puro, com testes) e `student-card.ts` — carteirinha digital: código do QR, foto sem metadados, telefone, "Como me ajudar" e quem vê ou faz a carteirinha
- `health-reports-core.ts` (puro) e `health-reports.ts` — laudos do estudo de caso: arquivos aceitos, campos que a leitura pode sugerir, revisão e junção ao estudo de caso; `agents/health-report-reader.ts` — extração do texto do PDF, anonimização própria de laudo e leitura pelo Claude
- `auth.ts` — sessão, hash e controle de acesso por perfil
- `bncc-core.ts` (puro, com testes) e `bncc.ts` — base da BNCC: recorte pelo estudante, busca e sugestão de habilidades
- `accounts-core.ts` (puro, com testes) e `accounts.ts` — gestão de contas: escopo de quem gerencia, vínculos, senha temporária e histórico
- `totp.ts` (puro, com testes dos vetores da RFC 6238) e `two-factor.ts` — verificação em duas etapas: código do aplicativo, QR code desenhado no servidor (biblioteca `qrcode`, nada sai para serviço externo) e códigos de recuperação

## Salvaguardas (itens 14 e 17.7)

- Nenhuma atividade/material é aplicado sem decisão humana (fluxo sugerida → aceita → aplicada / rejeitada com motivo)
- Aviso obrigatório em toda sugestão da IA
- Regra antissegregação nos cartões de sala comum
- Log de auditoria exibido à família; painel de indicadores e banco de práticas com dados agregados; nomes só para quem já tem acesso ao estudante
- Autenticação por e-mail e senha, verificação em duas etapas e acesso por necessidade de saber. Na segunda etapa, a sessão fica pendente (10 minutos, só abre `/login/duas-etapas`); o código certo troca a sessão por uma nova. O mesmo código do aplicativo não entra duas vezes, cada código de recuperação vale uma vez (o banco guarda só o resumo SHA-256), e os códigos errados contam no mesmo limite do login. Ligar as duas etapas encerra as outras sessões da conta, e **Segurança da conta** mostra onde a conta está aberta e encerra as outras sessões

## Próximos passos para produção

- Provedor de identidade gerenciado e criptografia em repouso
- Transcrição de voz por IA no servidor (hoje via Web Speech API do navegador)
- Hospedagem segura, RIPD e DPO
- Integração com o sistema de gestão escolar e o Educacenso
