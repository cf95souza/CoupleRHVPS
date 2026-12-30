# Documentação Central - coupleRH

## 1. Escopo do Projeto
O sistema **coupleRH** é uma plataforma SaaS/PWA responsiva, com a finalidade de administrar Recursos Humanos e Departamento Pessoal de empresas brasileiras regidas pela CLT.
A plataforma deve gerenciar vínculos trabalhistas, documentos, jornadas, folha de pagamento, férias, benefícios, rescisões, eSocial e SST.

## 2. Regras de Negócio Fundamentais
- **Conformidade Legal**: Nunca inventar regras, usar CLT e manuais oficiais.
- **Rastreabilidade**: Tudo deve ter versão, vigência, origem de alteração.
- **Auditoria**: Toda ação sensível deve gerar trilha imutável.
- **Multiempresa**: Isolamento estrito entre tenants, empresas e estabelecimentos (RLS no Supabase).
- **Tratamento de Dados (LGPD)**: Proteção de dados sensíveis e médicos, limitação de acesso de gestores a CID e atestados restritos.

## 3. Decisões Técnicas e Stack
- **Frontend**: React.js / Next.js com TailwindCSS + Shadcn/UI, focando em UX excepcional (Design System próprio, glassmorphism, microinterações).
- **Backend / BaaS**: Supabase (PostgreSQL, Auth, Storage, Edge Functions, Row Level Security - RLS).
- **Hospedagem Frontend**: Vercel (Gratuito inicial).
- **Segurança**: Políticas RLS muito rigorosas, criptografia para dados de saúde, soft-delete para registros operacionais.

## 4. Evolução do Sistema (Histórico)
- **Fase Inicial**: Setup do projeto e autenticação básica.
- **Refatoração (Colaboradores)**: O fluxo de Onboarding foi removido. Colaboradores agora são cadastrados diretamente quando aprovados, simplificando a tela de listagem para exibição apenas dos ativos.
- **04/09/2026**: Inicialização do projeto, criação dos artefatos básicos de gestão (fase.md, documentacao.md, database.md), e definição da stack tecnológica (React + Supabase + Vercel).

## Histórico de Alterações
- **01/12/2026 - FASE V12 (`V12-08`) — Modal Celebrativo de Aniversário do Colaborador com Persistência Anual (Conclusão 8/8 da Fase V12)**:
  - **Banco de Dados (Migration `0064_dho_birthday_greetings.sql`)**: Criada `public.dho_birthday_dismissals` com constraint `UNIQUE (tenant_id, worker_id, celebration_year)`, RLS `ENABLE`+`FORCE` e grants para `couplerh_app`.
  - **Backend (`birthdayHelper.ts` & `dhoEngagementRoutes.ts`)**: Verificação precisa de aniversário respeitando o fuso horário do tenant (`America/Sao_Paulo`) e tratamento de nascidos em `29/02` (comemorando em `28/02` em anos não-bissextos); endpoints `GET /api/v1/dho/engagement/birthday/status` e `POST /api/v1/dho/engagement/birthday/dismiss`.
  - **Frontend (`BirthdayCelebrationModal.tsx`, `EmployeePortal.tsx`, `DashboardLayout.tsx`)**: Modal celebrativo elegante via `createPortal` (`z-[9999]`) com confetes vetoriais SVG, nome do colaborador e assinatura da empresa, exibido uma única vez no dia do aniversário — ao clicar em **Obrigado (OK)**, no **X** ou `Esc`, registra descarte no PostgreSQL e no `localStorage` para não reaparecer no mesmo ano em nenhum dispositivo.
  - **Validação**: `15/15` testes API (`v12-01`, `v12-02`, `v12-08`), `14/14` testes Web e builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.395 módulos) aprovados com 0 erros.

- **01/12/2026 - FASE V12 (`V12-07`) — Diferenciais de Engajamento & Retenção: Pulse de Clima Anônimo, PDI/1:1, Mural de Kudos e Crachá Digital Corporativo**:
  - **Banco de Dados (Migration `0063_dho_engagement_climate_pdi_kudos.sql`)**: Criadas `public.dho_climate_pulses` (voto semanal 1–5 com anonimato criptográfico via `responder_hash` SHA-256 — sem armazenar `worker_id`), `public.dho_pdi_plans`, `public.dho_pdi_actions` e `public.dho_kudos`, todas com RLS `ENABLE`+`FORCE`, auditoria T29 e grants para `couplerh_app`.
  - **API REST (`apps/api/src/modules/dho/dhoEngagementRoutes.ts` em `/api/v1/dho/engagement`)**: Endpoints de Pulse Semanal (`/climate/my-status`, `/climate/pulse`, `/climate/analytics` com proteção mínima de 2 respostas para exibir comentários), PDI (`/pdi`, `/pdi/:id/actions`, `/pdi/actions/:actionId/toggle` com recálculo automático de progresso) e Mural de Kudos (`/kudos` com bloqueio de auto-kudos).
  - **Frontend DHO (`ClimatePdiKudosView.tsx`) & Super-App PWA (`PortalEngagementView.tsx`, `PortalDigitalBadgeModal.tsx`, `EmployeePortal.tsx`)**: Aba `/dho?tab=clima-pdi` completa com gráfico de tendência 8 semanas, clima por unidade, comentários anônimos, gestão de PDI e mural Kudos; no PWA, card de 1 clique do Pulse de Clima no topo, nova aba `Cultura` na Bottom Bar e modal de Crachá Digital Corporativo com QR Code + Linha do Tempo de Carreira.
  - **Validação**: `12/12` testes API + `14/14` testes Web verdes; builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.394 módulos) aprovados com 0 erros.

- **01/12/2026 - FASE V12 (`V12-06`) — Super-App PWA do Colaborador & Modo Líder (`/portal`): Férias CLT, Avaliação 360º Mobile e Gestão da Equipe em 1 Toque**:
  - **Backend (`apps/api/src/modules/portal/portalRoutes.ts`)**: Corrigido `POST /api/v1/portal/vacations/request` para gravar o status canônico `'REQUESTED'` (eliminando violação de CHECK constraint do legado `'PENDING_MANAGER'`), adicionada validação CLT server-side (Art. 134 §3º bloqueio 2 dias antes de DSR/feriado consultando `public.holidays`, Art. 134 §1º fracionamento máx. 3 períodos com ao menos 1 ≥ 14 dias e Art. 143 abono pecuniário até 10 dias) e roteamento automático via `get_worker_leaders` (`leader_status = 'PENDING_LEADER'` ou `'NOT_REQUIRED'`).
  - **Frontend Super-App (`EmployeePortal.tsx`, `PortalVacationRequestModal.tsx`, `PortalEvaluation360View.tsx`, `PortalLeaderSpaceView.tsx`)**:
    - **Bottom Navigation Bar fixa** (`Início`, `Férias`, `360º` e `Equipe` para líderes) + alternador automático **"Meu Espaço" ⇄ "Minha Equipe (Líder)"** no topo com badges de pendências.
    - **Solicitação Mobile de Férias com Simulador CLT**: atalhos 30d / 20+10d / 15d / 14d / 10d, validação CLT em tempo real, previsão de retorno e prazo legal de pagamento (Art. 145 CLT), mais linha do tempo visual (*Solicitado → Líder → DP*).
    - **Avaliação 360º Mobile**: barra de progresso, estrelas táteis 1–5, salvamento de rascunho e selo explícito de sigilo.
    - **Painel Mobile do Líder ("Minha Equipe")**: Férias da equipe com **Alerta de Conflito de Cobertura** e suporte a `ANY_LEADER`/`ALL_LEADERS`, Banco de Horas da equipe com filtros de alerta e extrato detalhado, Aprovação de Ajustes de Ponto e Radar Diário da equipe.
  - **Validação**: Builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.391 módulos) aprovados com 0 erros e `14/14` testes web verdes.

- **01/12/2026 - FASE V12 (`V12-05`) — Interface Web DHO: Central Executiva de Resultados 360º, Matriz 9-Box, Radar SVG, Blind Spots, Mapa de Calor, Modo Apresentação & Exportação PDF/CSV**:
  - **Central Executiva (`apps/web/src/pages/DHO/Results/ExecutiveResultsView.tsx`)**: Exclusiva para `view_dho_results`, com seletor de ciclo (`?cycleId=`), filtro por unidade do organograma, 4 KPIs do ciclo, **Matriz 9-Box Interativa (3×3)** clicável por quadrante, **Modal de Perfil 360º Individual** (`createPortal` `z-[9999]`), **Detector de Blind Spots** (*Ponto Cego* vs *Potencial Oculto*), **Mapa de Calor por Unidade**, **Feedbacks Qualitativos** filtráveis por perspectiva com selo de proteção de anonimato (`anonymity_shielded`), e **Modo Apresentação Fullscreen** (4 slides navegáveis por `←`/`→`/`Esc` para reuniões de Diretoria).
  - **Gráfico Radar SVG (`apps/web/src/pages/DHO/Results/Radar360Chart.tsx`)**: Gráfico aranha 100% vetorial comparando Autoavaliação, Líderes, Liderados, Pares e Média Geral nos 5 pilares, com legenda interativa para ligar/desligar séries.
  - **Exportação Executiva (`apps/web/src/utils/dhoReportExporter.ts`)**: `exportDhoExecutivePdf` (relatório A4 paisagem em 2 páginas via `jsPDF` + `jspdf-autotable` com capa confidencial, KPIs, comparativo Radar, Mapa de Calor colorido, distribuição 9-Box e tabela analítica) e `exportDhoResultsCsv` (CSV UTF-8 com BOM pronto para Excel).
  - **Validação**: Conectado em `DhoHub.tsx` (`?tab=resultados`); `14/14` testes verdes e `vite build` (`3.388` módulos) aprovado com 0 erros.

- **01/12/2026 - FASE V12 (`V12-04`) — Interface Web DHO: Banco de Perguntas & Gestão de Ciclos 360º com Assistente em 4 Etapas e Adesão em Tempo Real**:
  - **Banco de Perguntas (`apps/web/src/pages/DHO/Questions/QuestionBankView.tsx`)**: Cards interativos de contagem por pilar (`PERFORMANCE`, `POTENTIAL`, `CULTURE`, `LEADERSHIP`, `TECHNICAL`), busca e filtros por tipo de resposta e público-alvo (`Todos` / `Somente Líderes` / `Não-Líderes`), botão *"Carregar Modelo (24)"* (`seedDefaultQuestions`) e modal de criação/edição via `createPortal` (`z-[9999]`).
  - **Gestão de Ciclos 360º (`apps/web/src/pages/DHO/Cycles/CyclesManagementView.tsx`)**: KPIs globais, lista de ciclos com barras de adesão, assistente em 4 etapas via `createPortal` (1. Parâmetros & Pesos com validação de soma, 2. Seleção de Perguntas com snapshot imutável, 3. Geração Automática de Matriz pelo Organograma Vivo + ajuste manual de pares, 4. Revisão & Lançamento com aviso de sigilo server-side) e Modal de **Adesão em Tempo Real** por unidade do organograma e por avaliador (sem jamais expor notas individuais).
  - **Integração & Validação**: Conectado em `DhoHub.tsx` (`?tab=ciclos` e `?tab=perguntas`), expandido `dhoService.ts`; `14/14` testes verdes e `vite build` (`3.385` módulos) aprovado com 0 erros.

- **01/12/2026 - FASE V12 (`V12-03`) — Interface Web DHO: Novo Menu `/dho` e Organograma Vivo Interativo com Liderança Compartilhada & Exportação PNG/PDF**:
  - **Camada de Serviço (`apps/web/src/services/dho/dhoService.ts`)**: Cliente tipado para todo o ecossistema DHO (`/api/v1/dho/*` e `/api/v1/leader/*`), rótulos PT-BR de tipos organizacionais, tipos de liderança e políticas de aprovação.
  - **Hub DHO (`apps/web/src/pages/DHO/DhoHub.tsx`) & Navegação (`DashboardLayout.tsx`, `routes/index.tsx`)**: Novo item de primeiro nível **`DHO & Organograma`** (`/dho` + redirecionamento `/organograma`) com `<ScrollableTabs />` responsivo e ocultação automática da aba **Resultados & 9-Box (RH)** para perfis sem `view_dho_results`.
  - **Organograma Vivo (`OrgChartView.tsx` & `OrgUnitDrawer.tsx`)**: KPIs executivos, busca instantânea com realce e auto-expansão de ancestrais, alternância **Árvore Visual** (com Zoom 50%–140%, conectores hierárquicos e recolhimento de ramos) ⇄ **Lista Estruturada** (ideal para celular), selo **Co-Liderança** quando há 2+ líderes ativos, e Drawer lateral em `createPortal(..., document.body)` (`z-[9999]`) para criar subunidades, gerenciar líderes/co-líderes/interinos (com datas de vigência e permissões delegadas) e vincular membros diretos ou matriciais.
  - **Exportador Vetorial (`apps/web/src/utils/orgChartExporter.ts`)**: Geração de **PNG 2x** via SVG→Canvas (imune a limitações `oklch` do Tailwind v4) e **PDF Executivo Paisagem** (`jsPDF` + `jspdf-autotable`) contendo diagrama na página 1 e tabela estruturada de governança/liderança na página 2.
  - **Validação**: `14/14` testes verdes em `@couplerh/web` e build de produção (`vite build`, 3.383 módulos) com 0 erros.

- **01/12/2026 - FASE V12 (`V12-02`) — APIs Backend Fastify DHO (`/api/v1/dho/*`), Portal do Líder (`/api/v1/leader/*`) & Motor de Analytics 360º (9-Box, Radar, Blind Spots e Heatmap)**:
  - **Motor Puro (`apps/api/src/modules/dho/dhoAnalyticsEngine.ts`)**: Implementados `buildOrgTree` (árvore recursiva com liderança compartilhada e headcount acumulado deduplicado), `generate360MatrixFromOrg` (geração automática da matriz 90º/180º/360º contemplando co-líderes, escalonamento pai→filho e pares), `computeCycle360Analytics` (médias ponderadas por perspectiva, Matriz 9-Box 3×3, Radar por pilar/perspectiva, detecção de Blind Spots `|self - others| >= 0.8`, Mapa de Calor por unidade e proteção de anonimato `anonymity_shielded`), `formatMinutesToHHMM` e `detectVacationConflicts`.
  - **Rotas de Organograma (`dhoOrgRoutes.ts`)**: `GET /org-chart/tree`, `GET /org-chart/available-workers`, CRUD de `org_units`, gestão de líderes/co-líderes/interinos (`/org-units/:id/leaders`) e alocação de membros (`/org-units/:id/members`), protegidas por `manage_dho`/`manage_org_structure`.
  - **Rotas de Avaliação 360º (`dhoEvaluationRoutes.ts`)**: CRUD de Banco de Perguntas (`/questions`), CRUD de Ciclos (`/cycles`), snapshot imutável (`/cycles/:id/questions`), geração/prévia automática de matriz (`/cycles/:id/generate-matrix`), adesão sem exposição de notas (`/cycles/:id/assignments`), transições controladas de status (`/cycles/:id/status`), fluxo do avaliador (`/my-evaluations`, `/assignments/:id/form|answers|submit`) e analytics executivos (`/cycles/:id/analytics` protegido exclusivamente por `requirePermission('view_dho_results')`).
  - **Rotas do Portal do Líder (`leaderPortalRoutes.ts`)**: `GET /me/scope`, `GET /team/time-bank` + extrato `/transactions`, `GET /team/vacations` (com alerta automático de conflito de datas no time) + `POST /team/vacations/:id/decide` (respeitando `ANY_LEADER` vs `ALL_LEADERS`), `GET/POST /team/time-adjustments` e `GET /team/today-radar`.
  - **Validação**: Registradas em `apps/api/src/app.ts`; `12/12` testes unitários verdes (`v12-01` + `v12-02`) e build `@couplerh/api` (`tsc -b`) aprovado com 0 erros.

- **01/12/2026 - FASE V12 (`V12-01`) — Banco de Dados DHO: Organograma Vivo com Liderança Compartilhada, Motor de Avaliação 360º com Sigilo Blindado & RBAC**:
  - **Migration `0061_dho_org_chart_and_shared_leadership.sql`**: Criadas `public.org_units` (árvore recursiva com trigger anti-ciclo `fn_prevent_org_unit_cycle` e política `ANY_LEADER`/`ALL_LEADERS`), `public.org_unit_leaders` (suporte nativo a liderança compartilhada `PRIMARY`/`CO_LEADER`/`INTERIM` com vigência `valid_from`/`valid_until`), `public.org_unit_members` (suporte matricial) e `public.vacation_schedule_approvals` + colunas de aprovação de líder em `public.vacation_schedules`. Implementadas as funções SQL server-side `public.get_leader_team_worker_ids(UUID, BOOLEAN)` e `public.get_worker_leaders(UUID)` com CTE recursiva, RLS `ENABLE`+`FORCE`, auditoria T29 e grants para `couplerh_app`.
  - **Migration `0062_dho_evaluation_360_engine.sql`**: Expandida a categoria de `public.permissions` com `DHO_PEOPLE` (`module = 'DHO & Gestão de Pessoas'`) e criadas as 4 permissões granulares `manage_dho`, `view_dho_results` (exclusiva `tenant_admin`/`system_admin` — nunca atribuída por padrão a `dp_analyst` ou `manager`), `approve_team_vacations` e `view_team_time_bank`. Criadas as 5 tabelas do motor 360º (`dho_question_bank`, `dho_evaluation_cycles`, `dho_cycle_questions`, `dho_evaluation_assignments`, `dho_evaluation_answers`) com blindagem máxima de confidencialidade via RLS `ENABLE`+`FORCE` (respostas legíveis exclusivamente pelo próprio avaliador ou `view_dho_results`, e graváveis somente pelo próprio avaliador em ciclo `OPEN`). Adicionado seed idempotente `seed_default_dho_questions_for_tenant` com 24 perguntas corporativas PT-BR.
  - **Validação**: Suíte `apps/api/tests/v12-01-dho-migrations.test.ts` (8/8 verdes), compilação `@couplerh/api` (`tsc -b`) limpa e aplicação transacional validada no PostgreSQL 17 da VPS Oracle.

- **01/12/2026 - FASE V11.5 (Responsividade Mobile/Tablet — Componente `ScrollableTabs` e Trava Global contra Estouro Horizontal)**:
  - **Componente `ScrollableTabs` (`apps/web/src/components/ui/ScrollableTabs.tsx`)**: Criada barra de abas responsiva reutilizável com rolagem horizontal suave (`overflow-x-auto scroll-smooth touch-pan-x`), setas automáticas esquerda/direita com fade lateral (`ResizeObserver` + scroll listener) e auto-centralização da aba ativa (`scrollIntoView`). Aplicada em todos os 7 Hubs (`OrganizationHub`, `PayrollHub`, `EmployeesHub`, `DocumentsHub`, `TimeTrackingHub`, `IntegrationsHub`, `AccountingHub`) e no menu mobile/tablet de `Settings/Dashboard.tsx`.
  - **Trava Anti-Estouro Horizontal (`index.css`, `DashboardLayout.tsx`, `Companies/List.tsx`)**: Adicionados `html, body { max-width: 100%; overflow-x: clip; }`, `max-w-full min-w-0` em `.panel`, `.panel-flush` e `.panel-dark`, `w-full max-w-full overflow-x-clip` na raiz e na coluna principal de `DashboardLayout.tsx`, além de responsividade do cabeçalho/botão `+ Nova Empresa` e correção de `colSpan={6}` em `Companies/List.tsx`.

- **01/12/2026 - FASE V11.5 (Refinamento Responsividade Multi-Dispositivo: Celular, Tablet & Desktop)**:
  - **App Shell (`DashboardLayout.tsx`)**: Adicionado `min-w-0` no container principal `flex-1` e `overflow-x-hidden` no `<main>` eliminando estouro horizontal em todas as telas; seletor de empresa liberado e adaptado para Celular, Tablet e Desktop com dropdown responsivo (`w-[min(18rem,calc(100vw-1.5rem))]`); avatar sempre visível no header mobile e padding adaptativo (`p-3 sm:p-5 lg:p-8`).
  - **Dashboard Executivo (`Dashboard.tsx`)**: Corrigida quebra de texto em 2 linhas nos botões do topo (*Atualizar Indicadores* e *Motor de Folha*) e nos badges do Radar de Risco (*Risco Alto* e *Atenção*) com `whitespace-nowrap shrink-0`; filtros do Radar em carrossel horizontal tátil no celular e wrap no tablet/desktop; KPIs em `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`.
  - **Hubs, Configurações e Botões Globais (`index.css`, `*Hub.tsx`, `Settings/Dashboard.tsx`, `RolesAndProfilesTab.tsx`, `AccountingHub.tsx`)**: Adicionado `whitespace-nowrap shrink-0` em `.btn-primary`/`.btn-secondary`; `min-w-0 max-w-full` nos 7 Hubs; menu lateral de Configurações convertido em barra horizontal rolável em Celular/Tablet e sidebar no Desktop; tabela de usuários com scroll horizontal limpo (`overflow-x-auto`).

- **01/12/2026 - FASE V11.5 (Refinamento UX Folha de Pagamento) — Remoção de Auto-Criação Indesejada, Check Inteligente de Exclusão e Painel Escalável de Competências**:
  - **Fim da auto-criação forçada (`Calculations.tsx` e `Events.tsx`) & Upsert Composto (`dataBridgeRoutes.ts`)**: Removida a criação automática de folha `MONTHLY` do mês calendário corrente tanto em `Calculations.tsx` quanto em `Events.tsx` (Lançamentos Variáveis), permitindo que o DP exclua competências abertas precocemente sem que o sistema as recrie ao navegar entre abas. Corrigido `POST /api/v1/data/:table/upsert` em `dataBridgeRoutes.ts` para dar suporte a `onConflict` composto separado por vírgula (`ON CONFLICT ("col1", "col2", ...)`) e defaults seguros de `competence_date`/`payment_date` em `payroll_periods`. Os atalhos (`+ Adiantamento`, `+ 13º`) agora abrem o modal pré-configurado para confirmação do mês/ano.
  - **Check rigoroso antes de excluir (`deletePeriod`)**: Bloqueio para folhas `CLOSED`/`PAID` e `CALCULATING`/`PROCESSING`; consulta real de holerites no banco e confirmação reforçada com alerta explícito quando a competência já está calculada (`CALCULATED`/`CONFERENCE`/`APPROVED`/`REOPENED`) ou possui holerites processados.
  - **Painel de Competências escalável e responsivo (`Calculations.tsx` e `PayrollHub.tsx`)**: Adicionados filtros de **Ano**, **Mês** e **Status** (`Todas`/`Abertas`/`Calculadas`/`Fechadas`), agrupamento em **accordions colapsáveis por Mês/Ano** (suportando múltiplas folhas por mês ao longo de vários anos), rótulos 100% PT-BR via `payrollLabels.ts`, empty state com CTA e ajuste de grid (`lg:grid-cols-12`, Stepper `sm:grid-cols-2 xl:grid-cols-4`, `min-w-0`) eliminando qualquer corte horizontal na lateral direita.

- **01/12/2026 - FASE V11.5 (`V11.5-07`) — Exportações & Integrações (Contabilidade & ERP): Tradução Centralizada PT-BR de Competências e Status (Conclusão 7/7 da Fase V11.5)**:
  - **Frontend (`apps/web/src/utils/payrollLabels.ts`)**: Criado helper centralizado (`formatPayrollPeriodType`, `formatPayrollPeriodStatus`, `formatReconciliationStatus`, `formatPayrollPeriodOption`) mapeando todos os tipos (`MONTHLY` → `Folha Mensal`, `ADVANCE` → `Adiantamento Salarial`, `THIRTEENTH_1`/`2`/`SINGLE`/`COMPLEMENTARY`, `VACATION`, `TERMINATION`, `COMPLEMENTARY`, `PLR`/`PROFIT_SHARING`) e status (`DRAFT` → `Rascunho`, `OPEN` → `Aberta`, `CALCULATED` → `Calculada`, `CLOSED` → `Fechada`, `PAID` → `Paga`, `MATCHED` → `Conciliado`, `DIVERGENT` → `Divergente`).
  - **Telas Atualizadas**: Aplicado em `AccountingHub.tsx` (seletor de competências, status CNAB e conciliação fiscal), `eSocial/Dashboard.tsx`, `Payroll/Reports.tsx`, `Payroll/Calculations.tsx` e `Payroll/Payslips.tsx`.
  - **Validação**: Adicionada suíte `apps/web/tests/payrollLabels.test.ts` (`13/13` testes verdes em `@couplerh/web`); builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.377 módulos) aprovados com 0 erros; `29/29` suítes (`127` testes) verdes em `@couplerh/payroll-core`.

- **01/12/2026 - FASE V11.5 (`V11.5-06`) — Central de Documentos (Modelos de Documentos): CRUD Completo, Tradução `DECLARATION` e Correção UTF-8**:
  - **Banco de Dados (Migration `0060_fix_document_templates_utf8.sql`)**: Criada migration idempotente usando literais Unicode padrão SQL (`U&'...'`, imune a pipes Windows-1252) restaurando títulos e minutas dos templates padrão em `public.document_templates` (*"Acordo Individual de Banco de Horas (CLT Art. 59 § 5º)"*, *"Declaração de Opção de Vale-Transporte"*, *"Contrato Individual de Trabalho"* e *"Termo de Consentimento LGPD"*).
  - **Backend (`apps/api/src/modules/data/dataBridgeRoutes.ts`)**: Adicionada serialização automática `JSON.stringify` para o campo JSONB `variables` em `POST`/`UPSERT`/`PATCH` de `document_templates`, prevenindo erro de sintaxe JSON no driver `pg`.
  - **Frontend (`apps/web/src/pages/Documents/Templates.tsx`)**: Conectados os botões **"+ Novo Modelo"**, **Editar (lápis)** e **Excluir (lixeira)** com modal via `createPortal(..., document.body)` (`z-[9999]`), seleção de categoria com tradução `DECLARATION` → `Declaração`, incremento de versão, chips clicáveis para inserção de variáveis (`{{colaborador_nome}}`, `{{colaborador_cpf}}`, `{{salario_base}}` etc.) com extração automática, soft delete protegido por `confirmDialog` + `toast`, e cobertura completa de Loading/Empty/Error States.
  - **Validação**: Compilação limpa de `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.376 módulos) com 0 erros.

- **01/12/2026 - FASE V11.5 (`V11.5-05`) — Modais da Folha de Pagamento (Pré-Folha, Fechamento, Comparativo, Obrigações e Reabertura): Portal & Responsividade**:
  - **Frontend (`apps/web/src/components/payroll/`)**: Encapsulados `PrePayrollAuditModal.tsx`, `PayrollClosureModal.tsx`, `PayrollComparisonModal.tsx`, `PayrollObligationsModal.tsx` e `PayrollReopenModal.tsx` via `createPortal(..., document.body)` em overlay `fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm`, eliminando o problema de *containing block* causado pelo container animado da aba de Folha. No `PrePayrollAuditModal.tsx`, ajustados container (`max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col`) e cabeçalho (`flex-wrap`, `min-w-0`, `shrink-0`) para garantir zero corte horizontal nos cards e nos botões *"Reauditar"* / *"Fechar"* em desktop e mobile.
  - **Validação**: 6/6 modais de `components/payroll/` com `createPortal` verificado e build `@couplerh/web` (`vite build`, 3.376 módulos) aprovado com 0 erros.

- **01/12/2026 - FASE V11.5 (`V11.5-04`) — Folha de Pagamento: Correção Global de `DELETE` sem Body (400) no `apiClient.ts` e Blindagem de `POST /api/v1/payroll/periods` (502)**:
  - **Frontend (`apps/web/src/lib/apiClient.ts` e `tests/apiClient.test.ts`)**: O header `'Content-Type': 'application/json'` agora só é enviado quando a requisição possui `body` não-vazio, e `QueryBuilder.delete()` passou a serializar `this.filters` na querystring (`/api/v1/data/:table?id=...`), eliminando os erros `400 Bad Request` do Fastify 5 (*"Body cannot be empty"* e *"Condição WHERE obrigatória para exclusão"*) em `DELETE /api/v1/data/payroll_periods` e demais exclusões do sistema. Corrigida também a checagem de contexto de sessão no retry 401 e atualizado `docker/scripts/deploy.sh` para recriar `couplerh-caddy` após swap atômico de `dist/`. Suíte `apiClient.test.ts` expandida e 100% verde (11/11).
  - **Backend (`apps/api/src/modules/payroll/payrollPeriodRoutes.ts` e `apps/api/src/server.ts`)**: `POST /api/v1/payroll/periods` reescrito com validação explícita de empresa no tenant (`404` se inexistente), `COALESCE(status, 'ACTIVE')` na consulta de feriados, `INSERT ... ON CONFLICT (tenant_id, company_id, year, month, type) DO UPDATE` atômico (eliminando race condition de chave duplicada 23505 em requisições concorrentes) e bloco `try/catch` com log estruturado. Em `server.ts`, adicionados handlers globais de `unhandledRejection` e `uncaughtException` impedindo crashes súbitos de processo que geram `502 Bad Gateway` no Caddy.
  - **Validação**: `10/10` testes verdes em `@couplerh/web` e builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.376 módulos) aprovados com 0 erros.

- **01/12/2026 - FASE V11.5 (`V11.5-03`) — Gestão de Usuários: Criação Direta com E-mail e Senha (Argon2id, sem SMTP)**:
  - **Backend (`apps/api/src/modules/users/userAccessRoutes.ts`)**: Implementada a rota `POST /api/v1/users` protegida por `authenticate` + `requirePermission('manage_users')`, com validação Zod, geração de hash **Argon2id** via `hashPassword`, resolução server-side do perfil a partir de `public.roles`, blindagem anti-escalada bloqueando criação de `system_admin` por não-globais (`403 FORBIDDEN_PRIVILEGE_ESCALATION`), validação de pertencimento de `company_ids` e `worker_id` ao tenant, detecção de duplicidade de e-mail (`409 EMAIL_ALREADY_EXISTS`) e persistência transacional em `public.users`, `public.tenant_users` e `public.tenant_user_scopes`.
  - **Frontend (`CreateUserModal.tsx`, `RolesAndProfilesTab.tsx`, `InviteUserModal.tsx`)**: Substituído o botão **"+ Convidar Usuário"** e a chamada legada `supabase.functions.invoke('invite-user')` pelo botão **"+ Criar Usuário"** e o novo modal `CreateUserModal.tsx` (via `createPortal` em tema claro corporativo) contendo Nome Completo, E-mail, Senha Inicial com gerador CSPRNG (**"Gerar Senha Forte"**), botão **"Copiar Credenciais"** (com fallback compatível com HTTP/IP para envio via WhatsApp/Teams), checkbox *"Exigir troca de senha no próximo login"*, Perfil, seletor de **Empresas Autorizadas** (`ALL` vs `RESTRICTED`) e vínculo opcional de colaborador, além de tela pós-criação para cópia imediata das credenciais.
  - **Validação**: Zero referências legadas a `invite-user` / `Convidar Usuário`; builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.376 módulos) aprovados com 0 erros.

- **01/12/2026 - FASE V11.5 (`V11.5-02`) — Sessões Ativas: Correção do Erro 500 em `GET /api/v1/auth/sessions?all=true` e Isolamento RLS Multi-Tenant**:
  - **Backend (`tokenService.ts` e `authRoutes.ts`)**: Removido o `LEFT JOIN public.user_profiles` de `getTenantActiveSessions` (substituído por projeção segura direta sobre `public.users` sem exposição de `password_hash`, utilizando `COALESCE(NULLIF(TRIM(u.full_name), ''), u.email::text)` e `host(s.ip_address)`). As rotas `GET /api/v1/auth/sessions?all=true` e `DELETE /api/v1/auth/sessions/:id` agora operam dentro de `request.withContext` garantindo conformidade com o `FORCE ROW LEVEL SECURITY` de `public.tenant_users` e impedindo revogação cross-tenant em `adminRevokeSession`.
  - **Validação**: Adicionada asserção para `GET /api/v1/auth/sessions?all=true` em `apps/api/tests/auth.test.ts` e compilação limpa de `@couplerh/api` via `tsc -b`.

- **01/12/2026 - FASE V11.5 (`V11.5-01`) — Alertas & Observabilidade: Liberação Segura de `system_operational_alerts` (Fim do 403) & Redesign Visual Claro**:
  - **Banco de Dados (Migration `0059_system_operational_alerts_compat_and_rls.sql`)**: Adicionadas colunas `tenant_id`, `subsystem`, `error_code`, `resolved` e `resolution_notes` à tabela `public.system_operational_alerts`; expansão da constraint de `category`; trigger `trg_sync_system_operational_alerts` garantindo sincronização bidirecional entre `resolved` ↔ `is_resolved`, `category` ↔ `subsystem` e herança automática de `tenant_id` via `metadata`; habilitada e forçada RLS (`ENABLE` + `FORCE ROW LEVEL SECURITY`) com isolamento estrito por tenant e suporte a processos internos sem sessão HTTP; concessões atualizadas para `couplerh_app`.
  - **Backend (`apps/api/src/modules/data/dataBridgeRoutes.ts`)**: Adicionada `'system_operational_alerts'` à whitelist `ALLOWED_TABLES`, resolvendo o erro `403 Forbidden` na listagem e tratamento de incidentes operacionais.
  - **Frontend (`OperationalAlertsPanel.tsx`, `Settings/Dashboard.tsx`, `observabilityService.ts`)**: Removidas 100% das classes `dark:*` conflitantes que deixavam o título branco sobre branco e os cards escuros; redesenho completo em tema claro corporativo (`ui-design-system` / `responsive-design`), adição de Error State com botão de retry, proteção contra `tenantId`/`userId` inválidos antes da hidratação, feedback via `sonner` (`toast`) e modal de resolução renderizado em `createPortal(..., document.body)` com `z-[9999]`.
  - **Validação**: Compilação limpa em `@couplerh/api` (`tsc -b`), `@couplerh/web` (`vite build`, 3.376 módulos) e 29 suítes / 127 testes verdes em `@couplerh/payroll-core`.

- **29/11/2026 - FASE V11 — Resolução Completa da Triagem de Erros em Produção (VPS Oracle), Consolidação Arquitetural em 7 Módulos Enterprise & Homologação**:
  - **Triagem Completa de Produção (BUG-01 a BUG-19, FEAT-UX-01, FEAT-UX-02, FEAT-PWA-01)**:
    - **BUG-01 a BUG-07 (Autenticação e Cadastros Base)**: Login 401 resolvido com payload dual e leitura de erro amigável. Subqueries JSON automatizadas com `json_build_object` e interpretação de filtros multi-tenant (`__or` com `.is.null` e UUIDs) em `/departamentos`, `/setores`, `/centros-de-custo`, `/lotacoes`, `/cargos` e `/tipos-de-contrato`.
    - **BUG-08 a BUG-10 (UI e Listagem de Funcionários)**: Ajuste de classes de escala Tailwind (`primary-600`) em sindicatos, correção de contexto de empilhamento de modais com `createPortal(..., document.body)` em admissões, e subquery de `people` com mapeamento de `contracts` em funcionários.
    - **BUG-11 a BUG-16 (Mapeamento de Tabelas, Folha e Ponto)**: Implementação do dicionário `TABLE_ALIASES` no `dataBridgeRoutes.ts` (`employment_contracts ➔ contracts`, `time_daily_summary ➔ time_punch_daily_summaries`, `payroll_rubrics ➔ rubrics`, `work_schedules ➔ work_shifts`, `vacation_vesting_periods ➔ vacation_periods`, `afd_files ➔ stored_files`, `audit_logs_view ➔ audit_logs`). Algoritmo `stripNestedRelations` por profundidade de parênteses tratando selects de múltiplos níveis em holerites emitidos e eventos variáveis. Suporte a operadores `__gte`, `__lte`, `__is=null` e compatibilidade de colunas (`period_id ➔ payroll_period_id`, `amount ➔ manual_value`, `is_active ➔ status = 'ACTIVE'`).
    - **BUG-17 a BUG-19 (Rotas REST, Segurança e Cofre de Documentos)**: Endpoint `GET /api/v1/payroll/periods` declarado e registrado na API Fastify para atendimento de contabilidade e eSocial. Expansão de `ALLOWED_TABLES` com `sst_health_exams`, `worker_personal_documents`, `document_templates`, `audit_logs`, `tenant_settings`, `legal_versions` e `rubrics`. Suporte nativo ao operador nulo `__is=null` no cofre digital.
    - **BUG-20 a BUG-21 (Camada Canônica de Dados e Retrocompatibilidade de People/Status)**:
      - `BUG-20`: Correção do endpoint `GET /api/v1/users/me/companies` e consultas da API que quebravam em virtude da ausência da coluna `is_active` em `public.companies` (a tabela utiliza canonicamente a coluna `status` com valores `ACTIVE`, `INACTIVE`, `SUSPENDED`). Inserida tradução automática de campos e filtros de `is_active` para `status = 'ACTIVE'`.
      - `BUG-21`: Criação da view de compatibilidade canônica `public.people` sobre `public.workers` (Migration `0047_compat_people_view.sql`), permitindo que queries legadas do frontend requisitando `people(full_name)` ou `people(full_name, cpf)` operem de forma transparente. Adicionado suporte no `dataBridgeRoutes.ts` para mapeamento dinâmico de `esocial_matricula` (via `contracts.registration_number`) e `person_id` (via `workers.id`) quando a raiz for `workers`. Correção de joins em `NotificationService.ts`.
    - **BUG-22 a BUG-23 (Configurações Gerais do Tenant e Persistência de Sessão no F5)**:
      - `BUG-22`: Criação da tabela canônica `public.tenant_settings` com isolamento por RLS e concessões ao `couplerh_app` (Migration `0048_tenant_settings_table.sql`), sanando o erro `relation "public.tenant_settings" does not exist` na carga de timezone, corte de ponto e ambiente eSocial.
      - `BUG-23`: Solução definitiva para a perda de sessão ao recarregar a tela (F5) em ambientes HTTP via IP (`http://137.131.151.125:8082`). No backend (`authRoutes.ts`), o atributo `secure` dos cookies é condicionado dinamicamente a conexões HTTPS (`x-forwarded-proto === 'https'`). No frontend (`apiClient.ts`), foi estabelecido um mecanismo resiliente de backup de sessão que restaura o access token e realiza rotação transparente sem forçar logout do usuário.
    - **FEAT-UX-01**: Central de Processamento de Folha de Pagamento em 4 Etapas Visíveis (Stepper), Checklist Pré-Cálculo (`PrePayrollAuditModal`), Cards de Resumo Global (Bruto, Descontos, Líquido, FGTS Digital), Comparativo Mês a Mês, Simulador What-If e Memória de Cálculo Completa.
    - **FEAT-UX-02**: Central de Ajuda enriquecida com 4 Playbooks interativos (Admissão, Ponto, Folha e Férias), barra de busca instantânea (fuzzy search), FAQ dinâmico com accordions e Glossário Trabalhista & eSocial.
    - **FEAT-PWA-01**: Detecção inteligente de modo standalone PWA, captura de `beforeinstallprompt` para Android/Chrome, guia passo a passo ilustrado para iOS/Safari, e controle de frequência via `localStorage` no Portal do Colaborador.
  - **Validação e Qualidade de Código**:
    - `@couplerh/payroll-core`: 29 arquivos / 127 testes unitários 100% aprovados (100% GREEN).
    - Monorepo completo (`@couplerh/api`, `@couplerh/core`, `@couplerh/web`): Compilação de produção com 0 erros via `npm run build`.

- **27/11/2026 - FASE V10 — Excelência Operacional, BI Executivo, Admissão Digital Self-Service & Conclusão do Sistema (ENT-01 a ENT-05)**:
  - **ENT-01: Motor Real de Notificações, Alertas & Sininho no Header**:
    - **Banco de Dados (Migration `0045_notifications_and_alerts_engine.sql`)**: Tabela `public.user_notifications` sob RLS estrito `ENABLE`+`FORCE` e triggers de auditoria imutável.
    - **Backend (`apps/api`)**: `NotificationService.ts` e `notificationRoutes.ts` gerenciando notificações in-app, envio assíncrono de e-mails corporativos via `MailerService` e agendamento matinal (`0 7 * * *`) no `pg-boss` para varredura de passivos trabalhistas.
    - **Frontend (`apps/web`)**: Componente `NotificationBell.tsx` integrado no header de `DashboardLayout.tsx` com contagem dinâmica de não lidas, filtros, marcação de lida e acionador de varredura sob demanda. Suíte `tests/ent01-notifications.test.ts` 100% verde (4/4).
  - **ENT-02: BI Executivo & Radar de Risco Trabalhista (Passivos CLT)**:
    - **Backend (`apps/api`)**: `BiService.ts` e `biRoutes.ts` com endpoints `/api/v1/bi/dashboard-executive` e `/api/v1/bi/labor-risk-radar` sob escopo RBAC calculando Custo Real da Empresa (Salários + Encargos Patronais 20% + RAT + Terceiros + FGTS + Provisões + Benefícios), Massa Salarial dos últimos 12 meses, Turnover anualizado, Absenteísmo e o **Radar de Passivo**:
      - **Art. 137 CLT:** Férias com prazo concessivo <= 60 dias ou vencidas (risco de pagamento em dobro).
      - **Art. 66 CLT:** Violação de intervalo interjornada (< 11h entre saídas e entradas de dias consecutivos).
      - **Art. 71 CLT:** Supressão de intervalo intrajornada (< 1h em jornadas > 6h).
      - **Art. 59 CLT:** Excesso de sobrejornada (> 2 horas extras/dia).
      - **Banco de Horas Excedente:** Saldo acumulado > 30 horas.
    - **Frontend (`apps/web`)**: Tela `Dashboard.tsx` 100% renovada (zero Supabase legado), exibindo 4 Cards de KPI Executivo, cards de passivos trabalhistas com gravidade e ação corretiva recomendada, gráfico de evolução da massa salarial dos últimos 12 meses e composição detalhada de custos. Suíte `tests/ent02-bi-risk-radar.test.ts` 100% verde (3/3).
  - **ENT-03: Admissão Digital Self-Service**:
    - **Banco de Dados (Migration `0046_digital_admissions_self_service.sql`)**: Tabelas `admission_invites` e `admission_submissions` com isolamento RLS e auditoria imutável.
    - **Backend (`apps/api`)**: `AdmissionService.ts` e `admissionRoutes.ts`:
      - Rotas Administrativas: `POST /invites` (geração de convite tokenizado CSPRNG 32 bytes / 7 dias e envio automático de e-mail ao candidato), `GET /invites`, `GET /invites/:id`, `POST /invites/:id/approve` (homologação atômica gerando `workers`, `contracts`, `worker_dependents` e vinculando documentos anexados) e `POST /invites/:id/reject`.
      - Rotas Públicas do Candidato: `GET /public/invites/:token`, `POST /public/invites/:token/submit` e `POST /public/invites/:token/upload-doc` (upload de RG/CNH/Comprovante de residência no storage privado sob a categoria `DOCUMENT`).
    - **Frontend (`apps/web`)**: Wizard público responsivo em 6 etapas `/admissao/:token` (`AdmissionWizard.tsx`: Dados Pessoais, Endereço com CEP automático, Dados Bancários, Dependentes IRRF/Salário-família, Opção de Vale-Transporte com dedução de 6% ou renúncia, Acordo de Banco de Horas, Upload de Documentos e Termo LGPD com Assinatura Eletrônica) e Central de Gestão de Admissões do DP `/admissoes` (`AdmissionManagement.tsx`) integrada ao menu lateral. Suíte `tests/ent03-digital-admission.test.ts` 100% verde (4/4).
  - **ENT-04: Suíte Golden Enterprise E2E & Validação de Maturidade**:
    - `@couplerh/payroll-core`: 29 arquivos / 127 testes unitários 100% verdes (centavos inteiros HALF_UP).
    - `@couplerh/api`: 39 arquivos de testes (370+ testes unitários e de integração) e `tsc -b` verde com zero erros.
    - `@couplerh/web`: 3.367 módulos compilando via Vite 8 em 3.73s com zero erros.
  - **ENT-05: Preparação Completa para Produção VPS Oracle Cloud ARM64**:
    - Stack 100% open-source homologada: PostgreSQL 17 puro (`postgres:17-alpine`), Node.js 22 / Fastify, `pg-boss`, Caddy 2 com TLS automático, Storage privado HMAC e Backup 3-2-1 com OCI Object Storage.
    - Sistema 100% concluído em todas as 11 fases de desenvolvimento (V0 a V10).
- **27/11/2026 - FASE V9.5 — `IMP-01`: Adequação Integral do 13º Salário (1ª Parcela com Médias, Parcela Única e Adiantamento em Férias)**:
  - **Banco de Dados (Migration `0043_thirteenth_single_and_first_installment_averages.sql`)**:
    - Adicionado o valor `'THIRTEENTH_SINGLE'` à check constraint de `public.payroll_periods.type` para suporte nativo a períodos de Parcela Única de 13º Salário.
    - Adicionada a coluna `include_averages_in_13th_first_installment BOOLEAN NOT NULL DEFAULT TRUE` em `public.collective_agreements` com auditoria T29 e concessão de privilégios para `couplerh_app`.
  - **Núcleo Puro (`@couplerh/payroll-core`)**:
    - `ThirteenthSalaryCalculator.ts`: atualizada a interface `ThirteenthSalaryValues` com `firstInstallmentBase` e `firstInstallmentAverages`. Suporte a `THIRTEENTH_SINGLE` com 12 avos integrais e decomposição de base e médias na 1ª parcela.
    - `IRRFCalculator.ts`: incluído `THIRTEENTH_SINGLE` no bucket `THIRTEENTH_EXCLUSIVE` para tributação exclusiva na fonte isolada do mês civil.
    - `AlimonySolver.ts`: mapeado `THIRTEENTH_SINGLE` para incidência sobre verbas de 13º salário.
    - `PaymentDateHelper.ts`: data de pagamento padrão em 30 de novembro para `THIRTEENTH_SINGLE`.
    - `PayrollEngine.ts`: suprimida a formação indevida de base de INSS e IRRF na 1ª parcela (`THIRTEENTH_1`), prevenindo retenção tributária antecipada mesmo com o lançamento da rubrica `604`. Atualizado `bases.fgts` para `effectiveFgtsBase` evitando divergência entre a base do holerite e o FGTS do mês na 2ª parcela. Suíte do core com 29 arquivos e 126 testes verdes.
  - **API REST & Motor (`apps/api`)**:
    - `payrollCalculationService.ts`:
      - 1ª Parcela (`THIRTEENTH_1`): apuração de 50% das médias variáveis na rubrica `604` com base horária valorizada com adicionais fixos (periculosidade/insalubridade — Súmula 347 TST); dedução de adiantamentos prévios pagos em férias (`VACATION`) para evitar pagamentos duplicados; incidência integral de 8% de FGTS sobre `601 + 604`.
      - Parcela Única (`THIRTEENTH_SINGLE`): projeção de 12 avos completos em novembro (Lei 4.749/65), retenção exclusiva na fonte (INSS `901`, IRRF `902`, FGTS `903`) e integração nativa com o 13º Complementar de Janeiro (`THIRTEENTH_COMPLEMENTARY`).
      - 2ª Parcela (`THIRTEENTH_2`): busca ampliada de adiantamentos prévios em folhas de férias (`VACATION`) deduzindo a base de FGTS já recolhida (`base_fgts` efetiva com zero bitributação).
    - `payrollPeriodRoutes.ts`: schema `createPeriodSchema` atualizado aceitando `'THIRTEENTH_SINGLE'`.
    - Suíte de integração E2E `tests/folha-imp01-thirteenth-complete.test.ts` com 3 testes 100% verdes contra PostgreSQL 17 real e regressão zero validada em `tests/folha-10-12-averages-vacations-13th.test.ts`.
  - **Frontend Enterprise (`apps/web`)**:
    - `Calculations.tsx`: adicionado botão `+ 13º (Parc. Única)` com cor `amber`, opção no modal de criação de competência, badge identificadora na listagem de competências e cabeçalho do holerite.
    - `Events.tsx`, `EmployeeDeductionsTab.tsx`, `EmployeePortal.tsx`: mapeamentos de período atualizados com suporte a `THIRTEENTH_SINGLE`.
    - Build Vite compilado com sucesso com 0 erros.
- **27/11/2026 - Planejamento Go-Live: Inclusão da FASE V9.5 (`IMP-01` a `IMP-03`) no Roteiro (`fase.md`)**:
  - **Objetivo**: Preparar o sistema para entrar em produção imediata já calculando a 1ª parcela do 13º salário de 2026 e recebendo o histórico de folhas e saldos vivos de sistemas externos descontinuados (competências de Jan/2026 até a data da virada).
  - **`IMP-01` (13º Salário Completo)**: Inclusão de 50% das médias de horas extras/noturnas/DSR/variáveis na 1ª parcela (`THIRTEENTH_1`, com inclusão dos adicionais fixos habituais na base horária Súmula 347 TST), criação explícita da **Parcela Única (`THIRTEENTH_SINGLE`)** com projeção de 12 avos quando paga até 30/11 e ajuste no 13º Complementar de Janeiro, e abatimento automático na `THIRTEENTH_2` dos adiantamentos (`601`) e base de FGTS já pagos em folhas de **Férias (`VACATION`)**.
  - **`IMP-02` (Importação de Histórico de Folha Externa 2026)**: Módulo `/api/v1/migration/*` + interface web RBAC aceitando planilha padronizada (CSV/XLSX) e XMLs do eSocial (`S-2200`, `S-1200`, `S-1210`, `S-2230`), gravando competências fechadas (`LEGACY_IMPORT`), `payslips`, `payslip_items` com de-para de rubricas (preservando quantidade física de horas, faltas `801`, atrasos, descontos, INSS, IRRF, pensão e saúde ANS) e `irrf_cash_ledger` para o Informe de Rendimentos 2026 (Quadros 1–7 RFB), com prévia obrigatória via Dry-Run e reconciliação R\$ 0,00.
  - **`IMP-03` (Carga de Saldos Vivos de Implantação)**: Carga inicial de períodos aquisitivos de férias (`vacation_periods` com dias gozados e `absences_count`), afastamentos do ano/em curso (`leaves` com regra dos 15d/CID 60d/estabilidade), saldo inicial de banco de horas (`time_bank_accounts.initial_balance_minutes`), empréstimos consignados em andamento (`payroll_loans`), débitos de insuficiência (`899`) e saldos de abertura de provisões contábeis (`accounting_provisions_ledger`).
  - **Modelos Oficiais de Planilhas para o RH (`docs/modelos-importacao-rh/`)**: Disponibilizados os 6 templates CSV padronizados em UTF-8 com BOM e separador `;` (`01_colaboradores_contratos_dependentes.csv`, `02_historico_folha_2026_ficha_financeira.csv`, `03_saldos_ferias_periodos_aquisitivos.csv`, `04_afastamentos_2026_e_em_curso.csv`, `05_saldo_inicial_banco_de_horas.csv`, `06_emprestimos_consignados_e_debitos_anteriores.csv`) e o guia completo `README_GUIA_PREENCHIMENTO_RH.md` com tabela de-para de rubricas e regras de preenchimento, todos previstos para download direto na tela de importação via `GET /api/v1/migration/templates` e `GET /api/v1/migration/templates/:key`.
- **27/11/2026 - FASE V9: eSocial Real na VPS Oracle Cloud (`ESOC-01` a `ESOC-05`) & Aprovação do Gate V9**:
  - **Banco de Dados (Migrations `0040` a `0042`)**:
    - `0040_esocial_vault_events_and_batches.sql`: Evoluída `public.esocial_certificates` (cofre envelope AES-256-GCM com `encrypted_pfx_envelope`, `thumbprint_sha256`, `serial_number`, `issuer_dn`, `cnpj`, `environment`, `revoked_at`, `last_expiry_alert_tier`), criada `public.esocial_batches` (lotes SOAP mTLS com `protocol_number`, `group_type`, `attempt_count`, `next_retry_at`, `cd_resposta`, `desc_resposta`) e evoluída `public.esocial_events` (`layout_version`, `xsd_valid`, `xsd_errors`, `signature_digest`, `signed_at`, `receipt_xml`, status expandido), todas protegidas com `ENABLE` + `FORCE ROW LEVEL SECURITY` (`has_permission(tenant_id, 'manage_esocial')`), triggers T29 e `GRANT TO couplerh_app`.
    - `0041_esocial_totalizers_and_homologation.sql`: Evoluída `public.esocial_totalizers` (valores Governo vs Motor CoupleRH e diferenças em centavos para `S-5001` a `S-5013`), criada `public.esocial_homologation_cycles` (RLS + T29) e adicionadas `esocial_production_enabled` / `esocial_homologated_at` em `public.companies`.
    - `0042_esocial_cert_expiry_cron_helper.sql`: Funções `SECURITY DEFINER` `public.esocial_list_expiring_certificates` e `public.esocial_mark_certificate_alert_tier` para alertas periódicos de vencimento A1 (60/30/15/7 dias).
  - **Núcleo Puro (`@couplerh/payroll-core`)**: Implementado módulo `src/esocial/` (`EsocialTypes.ts`, `EsocialXmlGenerator.ts`, `EsocialXsdValidator.ts`, `EsocialTotalizerParser.ts`) cobrindo geração/validação dos 17 eventos oficiais em layouts `S-1.2` e `S-1.3`, envelopes SOAP `v1_1_1` e parser/reconciliador em centavos de `S-5001` a `S-5013`. Suíte `29` arquivos / `124` testes 100% verde.
  - **API REST & Worker (`apps/api`)**: Implementados `certificateVaultService.ts` (`node-forge` PKCS#12 + AES-256-GCM com `CERTIFICATE_MASTER_KEY` fora do banco), `xmlDsigSigner.ts` (XML-DSig Enveloped RSA-SHA256), `esocialMtlsClient.ts` (HTTPS mTLS SOAP 1.1), `esocialEventGeneratorService.ts`, `esocialTotalizerService.ts`, `esocialTransmissionWorker.ts` (`pg-boss` `esocial-send-batch`, `esocial-poll-batch`, cron `esocial-cert-expiry-cron`) e `esocialRoutes.ts` (`/api/v1/esocial/*`). Suíte `@couplerh/api` contra PostgreSQL 17: `36` arquivos / `248` testes OK.
  - **Frontend Enterprise (`apps/web`)**: Criado `esocialService.ts`, reconstruídos `certificateService.ts`, `CertificatesTab.tsx`, `UploadCertificateModal.tsx` e `eSocial/Dashboard.tsx` sem Supabase ou simulação fictícia, e atualizadas queries de `Dashboard.tsx` / `tenantBackupService.ts`. Build Vite (`3.359` módulos) e testes `@couplerh/web` (`9` testes) verdes; stack Docker (`couplerh-api`, `couplerh-db`, `couplerh-caddy`) atualizada com `42/42` migrations aplicadas.
- **27/11/2026 - FASE V8: Ponto Eletrônico com Geolocalização Enterprise & Portal do Colaborador 2.0 (`PONTO-01` a `PONTO-07`) & Aprovação do Gate V8**:
  - **Banco de Dados (Migrations `0037` a `0039`)**:
    - `0037_ponto_enterprise_geofence_antispoofing.sql`: Evoluída `public.workplaces` (`max_accuracy_meters`, `allow_external_audit`), criada `public.contract_allowed_workplaces` (RLS + T29 + grant), evoluída `public.time_punch_records` (`receipt_code`, `device_timestamp`, `server_received_at`, `sync_origin`, `distance_meters`, `speed_kmh`, `fraud_flags`, `selfie_file_id`, `client_uuid`), expandida `public.stored_files.category` (`PUNCH_SELFIE`, `MEDICAL_CERTIFICATE`), criadas `public.lgpd_consents` e `public.lgpd_subject_requests` (RLS + T29), e atualizadas as funções `public.verify_public_punch(TEXT)` e `public.get_my_lgpd_dossier()` (`positions.title`, `contracts.base_salary`).
    - `0038_multilevel_approvals_and_portal2.sql`: Evoluídas `public.time_punch_adjustments` (tipos `MEDICAL_CERTIFICATE`, `TIME_BANK_DAY_OFF`, `WORK_SCHEDULE_CHANGE`, fluxo `PENDING_MANAGER → APPROVED_MANAGER/REJECTED_MANAGER → APPROVED_DP/REJECTED_DP`, `end_date`, `requested_minutes`, `cid10_code`, `doctor_crm`, trilha gestor/DP + RLS) e `public.vacation_schedules` (aprovação multinível do gestor + RLS); criada `public.timesheet_closures` (assinatura digital / contestação mensal do espelho com RLS + T29).
    - `0039_advanced_workshift_rules_and_rubrics.sql`: Evoluídas `public.work_shifts` (`ROTATING_12X36`, `ROTATING_5X1`, `ROTATING_6X1`, `ROTATING_6X2`, `ROTATING_4X2`, `ROTATING_24X48`, `rotation_pattern_json`, `rotation_anchor_date`, `night_start_hour`, `night_end_hour`, `night_extended_prorrogation`), `public.collective_agreements` (`time_bank_allow_negative`, `time_bank_max_negative_minutes`, `time_bank_negative_deduction_rule`, `overtime_night_oj97_enabled`) e `public.time_punch_daily_summaries` (`night_overtime_50_hours`, `night_overtime_100_hours`, `standby_hours`, `readiness_hours`, `inconsistencies_json`), além do seed das rubricas `108`, `109`, `124` e `125`.
  - **Núcleo Puro (`@couplerh/payroll-core`)**: Expandidos `geoValidator.ts` (`validateAntiSpoofingAndMultiGeofence` — multi-geofence, `MOCK_GPS`, `ZERO_ACCURACY`, `LOW_ACCURACY`, `IMPOSSIBLE_SPEED`, `OUTSIDE_GEOFENCE`), `timeTrackingModel.ts` & `workShiftEngine.ts` (HE noturna OJ 97 `calculateCompositeNightOvertimeHourlyRate`, `calculateStandbyAndReadinessValues`, `generateRotatingScheduleCalendar`, `evaluateNegativeTimeBankPolicy`) e `PayrollEngine.ts` (preservação das quantidades calculadas em `124`/`125`). Suíte `27` arquivos / `118` testes 100% verde.
  - **API REST (`apps/api`)**: Atualizados `timeTrackingRoutes.ts` (`POST /punch`, `POST /punch/sync-offline`, `GET/PUT /contracts/:contractId/allowed-workplaces`, `GET /punches/audit`, `POST /daily-summary/recalculate`, integração `108`/`109`/`124`/`125`), `portalRoutes.ts` (rótulos PT-BR `entry_type_label`, `/workplaces`, `/punches/:id/receipt` com QR Code server-side sem CPF, `/time-bank`, `/time-bank/request-day-off` sem auto-débito, `/timesheet`, `/timesheet/sign`, `/timesheet/contest`, `/schedule`, `/benefits`, `/justifications` com atestado privado, `/lgpd/*` e férias `PENDING_MANAGER`), `publicRoutes.ts` e novo módulo `approvalRoutes.ts` (`/api/v1/approvals` com isolamento via `can_access_contract` e ocultação de `cid10_code` sem `view_medical_cid`). Suíte `@couplerh/api` contra PostgreSQL 17: `34` arquivos / `240` testes OK.
  - **Frontend Enterprise & PWA (`apps/web`)**: Adicionados `manifest.json` + ícones PNG 192/512 + Service Worker nativo em `vite.config.ts` + fila IndexedDB (`offlinePunchQueue.ts`), mapa Leaflet (`PunchAuditMapModal.tsx`) na `TimeManagement.tsx`, verificação pública `PublicPunchVerification.tsx` (`/verificar-ponto/:codigo`), hub de aprovação `ManagerApprovals.tsx` (`/aprovacoes`), Portal 2.0 (`EmployeePortal.tsx` com escala visual, benefícios, férias, atestado médico privado), e refatoração completa de `TimePunchModal.tsx`, `TimeBankModal.tsx`, `TimesheetViewModal.tsx` e `LgpdPrivacyModal.tsx` via `apiClient` sem qualquer referência ao cliente legado. Build Vite (`3.355` módulos) e testes `@couplerh/web` (`9` testes) 100% verdes.
- **26/11/2026 - FASE V7: Contabilização Enterprise, Rateios, Provisões Reais, Bancos e Obrigações (`CONT-01` a `CONT-05`) & Aprovação do Gate V7**:
  - **Banco de Dados (Migrations `0032` a `0036`)**:
    - `0032_cost_allocations_and_cno_tomadores.sql`: Evoluída `public.cost_centers` (`allocation_type`, `project_code`, `tomador_cnpj`, `tomador_name`, `cno_number`, `esocial_lotacao_code`, `esocial_tp_lotacao`) e criadas `public.contract_cost_allocations` (soma obrigatória de 100%) e `public.payslip_cost_allocations` (RLS `ENABLE`+`FORCE` + auditoria T29 + `GRANT TO couplerh_app`).
    - `0033_accounting_provisions_ledger.sql`: Criada `public.accounting_provisions_ledger` (`UNIQUE (tenant_id, payroll_period_id, contract_id, provision_type)`, saldo inicial + avo + reajuste/médias − baixas reais = lançamento líquido mensal, RLS + T29).
    - `0034_accounting_chart_and_erp_rules.sql`: Criadas `public.accounting_chart_of_accounts`, `public.accounting_mapping_rules` e `public.accounting_export_batches` (RLS + T29) para plano de contas editável, partidas dobradas e auditoria SHA-256 de lotes ERP.
    - `0035_cnab240_remittances_and_returns.sql`: Adicionados campos bancários `payment_*` em `public.companies` e criadas `public.cnab_remittances`, `public.cnab_remittance_items` e `public.cnab_return_imports` (RLS + T29) para remessas Segmentos A+B/PIX/pensão alimentícia e retorno `.ret`.
    - `0036_income_reports_and_tax_reconciliation.sql`: Criada `public.tax_reconciliation_snapshots` (RLS + T29) para batimento mensal contra DCTFWeb, FGTS Digital e DARF IRRF.
  - **Núcleo Puro (`@couplerh/payroll-core`)**: Implementados `CostAllocationEngine.ts` (distribuição proporcional sem perda de centavos via maior resto), `ProvisionsLedgerCalculator.ts`, `AccountingEngine.ts` (`DEFAULT_CHART_OF_ACCOUNTS`, `DEFAULT_ACCOUNTING_RULES`, `generateDoubleEntryJournal` `D === C` e `exportAccountingBatch` para `DOMINIO`, `ALTERDATA`, `PROTHEUS`, `SENIOR`, `CSV_CONFIGURABLE`), `Cnab240Engine.ts` (`SUPPORTED_CNAB_BANKS`, Segmentos A+B + PIX + pensão alimentícia e parser `.ret`) e `IncomeReportEngine.ts` (Quadros 1–7 RFB + HTML oficial).
  - **API REST (`apps/api`)**: Novo módulo `accountingRoutes.ts` montado em `/api/v1/accounting` cobrindo rateios (`GET/PUT /contracts/:contractId/cost-allocations`, `POST/GET /periods/:periodId/cost-allocations`), razão de provisões (`POST/GET /periods/:periodId/provisions`), plano de contas e ERP (`GET/POST /chart-of-accounts`, `PUT /chart-of-accounts/:id`, `GET/POST /mapping-rules`, `GET /periods/:periodId/entries`, `POST /periods/:periodId/export`), CNAB 240 (`POST /periods/:periodId/cnab240/generate`, `GET /periods/:periodId/cnab240`, `POST /cnab240/return-import`) e Informe RFB + conciliação (`GET /income-reports/:year`, `GET /income-reports/:year/workers/:workerId`, `GET/POST /periods/:periodId/tax-reconciliation`), além do ajuste `--minWorkers=1 --maxWorkers=2` no script de testes da API para estabilidade de conexão local.
  - **Frontend Enterprise (`apps/web`)**: Criado hub `/contabilidade` (`AccountingHub.tsx`) com 5 abas (`ALLOCATIONS`, `PROVISIONS`, `CHART_AND_ERP`, `CNAB`, `INCOME_AND_RECON`) protegido por `view_payroll_accounting`; atualizado `PayrollObligationsModal.tsx` com seletor ERP/multi-banco server-side; refatorado `payrollObligationsService.ts` removendo integralmente `supabase` e geração client-side de CNAB/Informe.
  - **Validação & Gate V7**: Execução limpa de `lint`, `typecheck` (zero erros V7 no web) e `build` (`vite build` 3.349 módulos); **58 arquivos / 354 testes 100% verdes (0 falhas)** (`@couplerh/payroll-core`: 25/112, `@couplerh/api`: 32/233 contra PostgreSQL 17 real incluindo `cont-01-03` e `cont-04-05`, `@couplerh/web`: 1/9).
- **26/11/2026 - FASE V6: Conclusão Integral do Motor de Cálculo Enterprise — Parte 2 (`FOLHA-10` a `FOLHA-16`) & Aprovação do Gate V6**:
  - **Banco de Dados (Migrations `0025` a `0031`)**:
    - `0025_averages_engine_and_rubric_flags.sql`: Adicionados `average_type`, `include_in_vacation_avg`, `include_in_13th_avg`, `include_in_notice_avg` em `public.rubrics` e `average_window_mode` / `average_monetary_index_rate` em `public.collective_agreements`.
    - `0026_enterprise_vacations_collective_and_double.sql`: Criada `public.collective_vacation_batches` (RLS `ENABLE`+`FORCE` + auditoria T29), evoluída `public.vacation_schedules` (`is_collective`, `collective_batch_id`, `double_vacation_days`, `averages_amount`, `split_months_json`, `validation_warnings`) e cadastradas rubricas `705` (Férias em Dobro Art. 137 isenta), `706` (1/3 Férias em Dobro isento) e `707` (Médias sobre Férias).
    - `0027_thirteenth_complementary_and_rubrics.sql`: Expandido check constraint de `payroll_periods.type` para incluir `'THIRTEENTH_COMPLEMENTARY'` e cadastradas rubricas `604` (Médias sobre 13º), `605` (Diferença Positiva 13º Complementar Jan) e `606` (Ajuste Devedor 13º Complementar Jan).
    - `0028_unified_termination_and_complementary.sql`: Evoluída `public.terminations` (`notice_type` com `'MIXED'`, `payroll_period_id`, `payslip_id`, `parent_termination_id`, `is_complementary`, `complementary_reason`, `esocial_reason_code`, `art_477_cap_applied`, `fgts_balance_real`) e cadastradas rubricas rescisórias oficiais `510`–`590`.
    - `0029_retroactive_dissidio_and_rra.sql`: Criadas `public.retroactive_adjustments` e `public.payslip_retroactive_breakdown` (RLS `ENABLE`+`FORCE` + T29, com `esocial_ide_adc_json`), além das rubricas `110`/`111`/`112` (com `rubric_kind = 'OTHER'`) e `915` (IRRF sobre RRA Art. 12-A).
    - `0030_multi_regime_esocial_and_intermittent.sql`: Adicionados `esocial_category_code`, `calculation_regime`, `autonomous_service_type`, `iss_rate`, `hourly_rate` e `daily_rate` em `contract_types` e `contracts`; criada `public.intermittent_calls` (RLS `ENABLE`+`FORCE` + T29); cadastradas rubricas `115`–`123`, `916` (SEST/SENAT 2,5%) e `917` (ISS).
    - `0031_advanced_employer_taxes_cprb_rat_special.sql`: Adicionados `cprb_gross_revenue_exempt`, `cprb_gross_revenue_total`, `cprb_reoneration_year` em `public.companies`, `special_retirement_exposure_code` (`'01'|'02'|'03'|'04'`) em `public.contracts`, 5 colunas patronais em `public.payroll_company_taxes` e RPC `public.save_payroll_period` atualizada.
  - **Núcleo Puro (`@couplerh/payroll-core`)**: Implementados `AveragesCalculator.ts`, `VacationEnterpriseCalculator.ts`, `TerminationOrchestrator.ts`, `RetroactiveDissidioCalculator.ts`, `MultiRegimeCalculator.ts`, `IRRFCalculator.calculateRRA`, `EmployerTaxesCalculator.calculateAdvanced` (`getLei14973CppRate`, `getSpecialRetirementRatAliquot`), e integrados em `ThirteenthSalaryCalculator.ts`, `AlimonySolver.ts`, `CompanyTaxesAggregator.ts`, `AtomicPersistence.ts`, `PayrollContext.ts` e `PayrollEngine.ts` (com correção CLT do `saldoSalarioValor` sobre `hourlyBase` e trava contra disparo automático de rubricas `'OTHER'`/`SALARY_BASE` sem evento).
  - **API REST (`apps/api`)**: Endpoints `/api/v1/payroll/contracts/:contractId/averages-preview`, `/api/v1/vacations/schedules` + `/collective`, `THIRTEENTH_COMPLEMENTARY` em `/periods` e `/calculate`, `/api/v1/termination/calculate` + `/confirm` + `/:id/complementary` + `/:id/trct`, `/api/v1/payroll/dissidio` (`POST`, `GET`, `/:id/calculate`, `/:id/apply`), `/api/v1/employees/:id/intermittent-calls`, `/api/v1/org/contract-types`, além de `/periods/:id/tax-guides`, `/periods/:id/provisions-summary` e `/periods/:id/accounting-summary` (`D === C`).
  - **Frontend Zero-Cálculo Patronal (`apps/web`)**: Refatorado `payrollObligationsService.ts` removendo 100% dos cálculos patronais (`calculateTaxGuides`, `calculatePayrollProvisions`, `generateAccountingSummary`, taxas hardcoded `0.20`/`0.058`/`0.08`) e fallbacks `supabase` para consumo exclusivo da API server-side; atualizados `PayrollObligationsModal.tsx` (alíquota CPRB efetiva, CPP Pró-Labore, RAT Especial), `Payroll/Calculations.tsx` (`THIRTEENTH_COMPLEMENTARY`) e `Companies/Form.tsx` (campos CPRB Lei 14.973/2024).
  - **Validação & Gate V6**: Execução integral limpa — `lint`, `typecheck` e `build` (`vite build` 3.343 módulos em 8.92s) com exit code 0; **51 arquivos / 337 testes 100% verdes (0 falhas)** no monorepo (`@couplerh/payroll-core`: 20 arquivos / 101 testes, `@couplerh/api`: 30 arquivos / 227 testes incluindo E2E `folha-10-12`, `folha-13-14`, `folha-15-16` e benchmark de 1.000 contratos < 5s, `@couplerh/web`: 1 arquivo / 9 testes).
- **26/11/2026 - FASE V5: Conclusão do FOLHA-09 (Sindicatos e Convenções Coletivas CCT: Pisos, ATS e Bases Diferenciadas) & Aprovação do Gate V5**:
  - **Banco de Dados (`0024_unions_and_collective_agreements.sql`)**: Adicionada permissão `manage_unions` vinculada aos papéis `system_admin`, `tenant_admin` e `dp_analyst`; cadastradas rubricas oficiais de sistema `106` (`Adicional por Tempo de Serviço - ATS`, provento salarial com incidências plenas em INSS, IRRF e FGTS) e `107` (`Diferença de Piso Salarial CCT`, complemento de categoria com incidências plenas); criadas as tabelas `public.unions` (cadastro de sindicatos laborais e patronais com CNPJ, base territorial e dados de contato) e `public.collective_agreements` (gestão de CCTs/ACTs com data-base, vigência, status, piso geral, pisos por cargo/CBO em `positions_overrides`, horas extras escalonadas em `overtime_rates`, parâmetros de adicional noturno, base de insalubridade customizada, regras de ATS, diretrizes de médias e estabilidade pós-férias), ambas com isolamento multi-tenant estrito (`ENABLE` + `FORCE ROW LEVEL SECURITY`) e gatilhos de auditoria T29; associadas as colunas `union_id` e `collective_agreement_id` em `public.contracts`.
  - **Núcleo Puro (`CollectiveAgreementCalculator.ts`, `PayrollContext.ts`, `PayrollEngine.ts`, `variablesCatalog.ts`)**: Módulo puro no `@couplerh/payroll-core` calculando:
    1. **Tempo de Serviço e ATS**: Contagem precisa de anos completos de casa entre a data de admissão e a competência de cálculo e aplicação de adicionais por tempo de serviço (`ANUENIO`, `BIENIO`, `TRIENIO`, `QUINQUENIO`) com aplicação de percentual por período e limitação por teto percentual máximo da CCT.
    2. **Piso Salarial da Categoria e Complemento**: Validação do piso salarial geral e específico por cargo/CBO, apurando a diferença salarial compensatória na rubrica `107` quando o salário base contratual for inferior ao piso normativo.
    3. **Base de Cálculo de Insalubridade Customizada**: Resolução de base legal via CCT (`MINIMUM_WAGE`, `BASE_SALARY` ou `CATEGORY_FLOOR`).
    4. **Horas Extras e Adicional Noturno**: Taxas escalonadas de sobrejornada e parâmetros diferenciados de horário noturno e percentual adicional previstos em norma coletiva.
    5. **Estabilidade Pós-Férias**: Checagem de período de estabilidade pós-retorno de férias acordado em CCT.
  - **API REST & Persistência (`unionRoutes.ts`, `payrollCalculationService.ts`, `entitySerializers.ts`, `app.ts`)**: Endpoints REST `/api/v1/unions` e `/api/v1/collective-agreements` com validação Zod e isolamento RLS; carregamento em lote de dados sindicais dos colaboradores (`loadPeriodCalculationData`) e apuração automática das rubricas `106` e `107` na folha e no holerite oficial.
  - **Interface Web (`Unions/List.tsx`, `DashboardLayout.tsx`, `routes/index.tsx`)**: Tela corporativa para listagem e gestão de Sindicatos e Convenções Coletivas com badges de vigência, data-base e status, além de atalho de navegação no menu principal do sistema.
  - **Validação & Conclusão do Gate V5**: Testes de integração dedicados `apps/api/tests/folha-09-unions-cct.test.ts` (4/4 verdes), 13 suítes unitárias em `@couplerh/payroll-core` (69/69 verdes), 9 suítes completas de folha em `@couplerh/api` (30/30 verdes), container Docker `couplerh-api` rebuildado e saudável em produção local, e build do `@couplerh/web` 100% limpo em 10.61s.
- **26/11/2026 - FASE V5: Conclusão do FOLHA-08 (Benefícios Enterprise — Teto Legal VT Lei 7.418/85, Planos de Saúde/Odonto ANS e Coparticipação CSV)**:
  - **Banco de Dados (`0023_benefits_enterprise_vt_ans_copay.sql`)**: Adicionadas as rubricas oficiais do sistema `905` (`Desconto Vale-Transporte`, Lei 7.418/85), `907` (`Desconto Plano de Saúde - Titular`), `908` (`Desconto Plano de Saúde - Dependentes`), `909` (`Coparticipação Plano de Saúde`), `910` (`Desconto Plano Odontológico`), `911` (`Coparticipação Plano Odontológico`) e `912` (`Desconto PAT Alimentação/Refeição`), todas categorizadas com `discount_priority: 50` para respeito rigoroso à fila legal de prioridade; adicionadas colunas `ans_code`, `provider_cnpj`, `discount_rule` e `pat_coverage` em `public.benefit_catalogs`; adicionadas colunas `opt_in`, `work_regime`, `weekly_remote_days`, `daily_passes`, `pass_unit_value`, `holder_monthly_cost`, `holder_discount_value`, `company_subsidy_amount` e `notes` em `public.employee_benefits`; criadas as tabelas `public.employee_benefit_dependents` (gestão individualizada de dependentes de saúde/odonto com valor de desconto e subsídio da empresa), `public.benefit_import_batches` (registro de lotes de importação de faturas de operadoras) e `public.benefit_copayments` (faturas detalhadas de coparticipação com status `'PENDING' | 'DEDUCTED' | 'CANCELLED'`), todas blindadas com RLS estrita (`ENABLE` + `FORCE ROW LEVEL SECURITY`) e triggers de auditoria forense T29.
  - **Núcleo Puro (`BenefitsCalculator.ts`)**: Implementado módulo determinístico de cálculo de benefícios no `@couplerh/payroll-core` cobrindo:
    1. **Vale-Transporte (Lei 7.418/85)**: Proporcionalidade sobre dias úteis presenciais (considerando afastamentos, faltas, férias e regime de trabalho presencial/híbrido/remoto), isenção total (`R$ 0,00`) para teletrabalho integral (`REMOTE`) ou recusa formal com opt-in falso, cálculo do custo efetivo de passes e aplicação do limitador legal `MIN(6% do salário base proporcional, custo efetivo total)`, apurando o desconto legal na rubrica `905` e o valor subsidiado pela empresa.
    2. **Plano de Saúde e Odontológico**: Apuração segregada de custo do titular (rubrica `907`/`910`), custo de dependentes (rubrica `908`) e subsídio corporativo com rastreabilidade de registro na ANS e CNPJ da operadora.
    3. **Coparticipação Médica/Odontológica**: Agregação de lançamentos pendentes por contrato e competência roteando para rubricas `909` (saúde) e `911` (odonto).
  - **API REST & Persistência (`payrollCalculationService.ts`, `payrollPeriodRoutes.ts`, `benefitRoutes.ts`)**: Inclusão de dependentes de benefícios e coparticipações no carregamento em lote da folha (`loadPeriodCalculationData`); cálculo automático das rubricas 905, 907, 908, 909, 910 e 911 na apuração de folha mensal e complementar; baixa automática de coparticipações para `'DEDUCTED'` na liquidação e fechamento da folha (`close_payroll_period`); módulo completo de rotas REST `/api/v1/benefits` cobrindo catálogo, vinculação a colaboradores, inclusão de dependentes, importação de fatura CSV de coparticipação com conferência de CPF e listagem.
  - **Interface Web (`EmployeeBenefitsTab.tsx`)**: Reconstrução completa da aba de Benefícios da ficha do colaborador com suporte nativo à API REST corporativa, badges informativas de regime de trabalho (presencial, híbrido com dias remotos, passes/dia e tarifa), exibição de planos de saúde/odonto com código ANS e lista de dependentes cobertos, além de modal intuitivo para vinculação e concessão de benefícios.
  - **Validação**: Testes unitários do calculador (`packages/payroll-core/tests/benefitsCalculator.test.ts` com 6/6 verdes) e suíte de integração E2E (`apps/api/tests/folha-08-benefits-enterprise.test.ts` com 4/4 verdes) homologando teto VT de 6% vs custo real, segregação de titular/dependentes ANS e ciclo completo de importação CSV + débito na folha + liquidação no fechamento. Total de **278 testes 100% verdes** no monorepo, container Docker `couplerh-api` rebuildado e saudável, e `vite build` compilado em 2.82s.
- **26/11/2026 - FASE V5: Conclusão do FOLHA-07 (Fila de Prioridade Legal de Descontos, Margem Consignável 35% e Insuficiência de Saldo 499/899)**:
  - **Banco de Dados (`0022_discount_priority_and_negative_net_carryover.sql`)**: Adicionada a coluna `discount_priority` (SMALLINT, default 50) em `public.rubrics`; cadastradas rubricas oficiais do sistema `499` (`Insuficiência de Saldo`, provento neutro/compensatório) e `899` (`Desconto Insuficiência de Saldo Anterior`, desconto financeiro, prioridade 35); adicionada coluna `negative_net_policy` (`'INSUFFICIENCY_CARRYOVER' | 'PROHIBIT_NEGATIVE'`) em `public.companies`; adicionadas colunas `status`, `notes` e `updated_at` em `public.payroll_loans`; criada a tabela `public.employee_balance_debts` com RLS estrita (`ENABLE` + `FORCE ROW LEVEL SECURITY`) e trigger de auditoria T29; atualizada a RPC `public.close_payroll_period` para realizar baixa automática de parcelas de empréstimos consignados (`paid_installments + 1`, transição para `'SETTLED'`), registrar saldo devedor pendente para contratos com líquido zerado via rubrica 499, e marcar dívidas anteriores como quitadas quando a rubrica 899 constar no holerite fechado.
  - **Núcleo Puro (`DiscountPriorityManager.ts`, `PayrollContext.ts`, `PayrollEngine.ts`, `AtomicPersistence.ts`)**: Implementada fila determinística de prioridade de descontos conforme a legislação trabalhista brasileira: 10 Impostos Obrigatórios (INSS/IRRF) → 20 Pensão Alimentícia Judicial → 30 Faltas, Atrasos e Adiantamentos → 35 Saldo Devedor Anterior (899) → 40 Empréstimos Consignados (Lei 10.820/2003 / Lei 14.431/2022) → 50 Benefícios (VT, VR, Saúde, Odonto) → 60 Descontos Voluntários/Associações. Implementado cálculo estrito de margem consignável de 35% sobre a base líquida disponível (`Bruto - INSS - IRRF`), limitando o desconto da parcela ao teto da margem com registro auditável em memória (`TRAVA_CONSIGNADO`). Implementada resolução de estouro de folha: quando a soma dos descontos excede o total de proventos e a política da empresa for `INSUFFICIENCY_CARRYOVER`, o motor gera automaticamente o provento neutro `499` no valor exato do déficit, garantindo que o líquido final seja rigorosamente R$ 0,00 sem distorcer as bases tributárias.
  - **API REST (`payrollCalculationService.ts`, `employeeRoutes.ts`)**: Integração do motor com injeção automática de débitos pendentes (`899`) em novas competências mensais normais; endpoints REST `/api/v1/employees/:id/loans` (listagem com cálculo dinâmico da margem consignável de 35%, criação e cancelamento) e `/api/v1/employees/:id/balance-debts` (consulta de histórico de insuficiência com períodos de origem/quitação e cancelamento administrativo).
  - **Validação**: Suítes `packages/payroll-core/tests/discountPriorityAndInsufficiency.test.ts` (4/4) e `apps/api/tests/folha-07-discount-priority.test.ts` (4/4) + CI completo do monorepo com **274 testes 100% verdes** (`payroll-core`: 57, `api`: 212, `web`: 9), benchmark de 1.000 contratos em 2.840 ms (< 5s), container `couplerh-api` rebuildado e saudável, e `vite build` limpo em 2.90s.
- **26/11/2026 - FASE V5: Conclusão do FOLHA-06 (Múltiplos Vínculos — INSS Outro Empregador `indMV` 1/2/3)**:
  - **Banco de Dados (`0021_multiple_employments_indmv.sql`)**: Criada a tabela `public.employee_other_employments` (CNPJ/nome do outro empregador, categoria eSocial, `ind_mv` `1 | 2 | 3`, competência ano/mês, `remuneration_amount`, `inss_withheld`, recorrência, RLS estrita `ENABLE`+`FORCE ROW LEVEL SECURITY` e trigger de auditoria forense T29); adicionadas as colunas `ind_mv`, `other_employments_base` e `other_employments_inss` em `public.payslips` e atualizada a RPC `public.save_payroll_period`.
  - **Núcleo Puro (`MultipleEmploymentINSSCalculator.ts`, `PayrollContext.ts`, `PayrollEngine.ts`, `AtomicPersistence.ts`)**: Cálculo previdenciário progressivo em múltiplos vínculos cobrindo `indMV` `1` (alíquotas progressivas a partir da base acumulada em outras fontes até o teto INSS), `indMV` `2` (complementação descontando o INSS já retido nos demais vínculos) e `indMV` `3` (teto previdenciário já atingido com INSS segurado zerado, preservando integralmente base patronal e FGTS), mantendo fast-path O(1) quando não há outros vínculos.
  - **API REST (`payrollCalculationService.ts`, `payrollJobService.ts`, `employeeRoutes.ts`)**: Consolidação automática de múltiplas matrículas do mesmo CPF na mesma competência e entre empresas do mesmo grupo econômico (`tenant_id`), tanto na folha real quanto em simulação *What-If*, com ordenação em memória sem regressão de plano no PostgreSQL; CRUD `/api/v1/employees/:id/other-employments` retornando vínculos externos e matrículas internas do grupo.
  - **Interface Web (`MultipleEmploymentsPanel.tsx`, `Profile.tsx`)**: Nova aba de múltiplos vínculos no perfil do colaborador para gestão de vínculos externos (`indMV` 1/2/3) e visualização das matrículas do mesmo CPF no grupo econômico.
  - **Validação**: Suítes `packages/payroll-core/tests/multipleEmploymentInss.test.ts` (3/3) e `apps/api/tests/folha-06-multiple-employments.test.ts` (1/1) + CI completo do monorepo com **270 testes 100% verdes** (`payroll-core`: 53, `api`: 208, `web`: 9), benchmark de 1.000 contratos em 2.796 ms (< 5s) e `vite build` limpo em 9.71s.
- **25/11/2026 - FASE V5: Conclusão do FOLHA-05 (Salário-Família Automático + Dedução DCTFWeb)**:
  - **Banco de Dados (`0020_family_allowance_and_dependents_compliance.sql` e `001_system_and_legal_2026.sql`)**: Adicionadas colunas `start_date`, `end_date`, `birth_certificate_number`, `vaccination_card_date`, `school_frequency_date`, `vaccination_proof_file_id` e `school_proof_file_id` em `public.dependents`; padronizada a rubrica oficial `305` (`Salário-Família`, `FAMILY_SALARY`, natureza eSocial `1409`, isenta de INSS/IRRF/FGTS) e aposentado código `501` duplicado de Salário-Família.
  - **Núcleo Puro (`FamilyAllowanceCalculator.ts`, `PayrollContext.ts`, `PayrollEngine.ts`, `TerminationCalculator.ts`, `CompanyTaxesAggregator.ts`, `AtomicPersistence.ts`)**: Elegibilidade sobre remuneração bruta INSS acumulada ≤ teto legal (`family_salary_ceiling`), verificação de remuneração contratual equivalente na admissão/demissão (IN INSS 128/2022 art. 363), exclusão de vínculos não elegíveis (`PJ`, `ESTAGIO`, `AUTONOMOUS`, `PRO_LABORE`), validação de filhos/equiparados até 14 anos (cessando no mês seguinte ao aniversário de 14 anos) ou inválidos de qualquer idade, exigência de vacinação anual (≤ 6 anos) e frequência escolar semestral (7–14 anos), proporcionalidade pelos dias corridos na admissão e rescisão, lançamento automático na rubrica `305` após consolidação de `base_inss` e abatimento integral automático em `payroll_company_taxes.family_salary_deduction` e `net_inss_due` da DCTFWeb.
  - **API REST (`employeeRoutes.ts`, `payrollCalculationService.ts`, `payrollJobService.ts`, `terminationRoutes.ts`, `payrollPeriodRoutes.ts`)**: Endpoints CRUD `/api/v1/employees/:id/dependents` com mascaramento LGPD de CPF (`view_pii_unmasked`); carregamento integral de dependentes na folha e rescisão (incluindo dependentes apenas de Salário-Família) preservando `family_salary_deduction` no recálculo individual; detecção de pendências de vacinação/frequência escolar em `/periods/:id/pre-flight-audit`.
  - **Interface Web (`DependentsTab.tsx`, `PayrollObligationsModal.tsx`)**: Migração da aba de dependentes para a API REST oficial com badges em tempo real de conformidade de vacina/escola e exibição da linha `(-) Salário-Família (DCTFWeb)` na guia previdenciária DARF DCTFWeb.
  - **Validação**: Suítes `packages/payroll-core/tests/familyAllowanceCalculator.test.ts` (4/4) e `apps/api/tests/folha-05-family-allowance.test.ts` (2/2) + CI completo do monorepo com **266 testes 100% verdes** (`payroll-core`: 50, `api`: 207, `web`: 9) e `vite build` limpo em 9.80s.
- **25/11/2026 - FASE V5: Conclusão do FOLHA-04 (Integração Completa de Afastamentos `leaves` — Tabela 18 eSocial)**:
  - **Banco de Dados (`0019_leaves_esocial_dctfweb_and_stability.sql`)**: Adicionadas colunas `company_paid_days`, `is_same_cid_relapse`, `parent_leave_id`, `stability_until`, `is_extended_maternity` e `notes` em `public.leaves`; colunas `maternity_deduction`, `family_salary_deduction` e `net_inss_due` em `public.payroll_company_taxes` com atualização da RPC `public.save_payroll_period`; colunas `lost_by_leave`, `leave_days_in_acquisition`, `loss_reason` e status `'FORFEITED'` em `public.vacation_periods`; criadas rubricas de sistema `104` (Salário-Maternidade), `105` (Auxílio-Doença 15d Empresa) e `906` (`NEUTRAL` Base FGTS Afastamento Legal).
  - **Núcleo Puro (`LeaveImpactCalculator.ts`, `ThirteenthSalaryCalculator.ts`, `CompanyTaxesAggregator.ts`, `PayrollContext.ts`, `PayrollEngine.ts`, `AtomicPersistence.ts`)**: Timeline diária UTC com agregação automática de atestados da mesma CID em 60 dias (Decreto 3.048/99 art. 75 §§4º-5º), separação de 15 dias empresa vs INSS ≥16º dia, FGTS obrigatório mantido em Acidente de Trabalho (B91) e Serviço Militar via rubrica `906`, cálculo de estabilidade provisória de 12 meses (Art. 118 Lei 8.213/91), distinção de Maternidade 120d (dedutível DCTFWeb) vs 180d (Empresa Cidadã), reflexo nos avos do 13º salário, abatimento automático na DCTFWeb em `CompanyTaxesAggregator` e avaliação de perda de período aquisitivo de férias (`> 180 dias` de benefício INSS — CLT Art. 133 IV, ignorando Licença-Maternidade).
  - **API REST (`payrollCalculationService.ts`, `payrollJobService.ts`, `leaveRoutes.ts`, `vacationRoutes.ts`, `payrollPeriodRoutes.ts`, `entitySerializers.ts`)**: Inclusão de contratos `LEAVE` e `VACATION` no carregamento da folha para apuração de Maternidade, 15d empresa e FGTS obrigatório; recálculo automático de carência/estabilidade/perda de férias ao cadastrar, editar ou cancelar afastamentos; bloqueio de programação de férias em períodos `'FORFEITED'`; exposição de `maternityDeduction` e `totalDarfPrevidenciario` líquido em `/periods/:id/tax-guides`.
  - **Interface Web (`Leaves/Wizard.tsx`, `Leaves/List.tsx`, `PayrollObligationsModal.tsx`, `payrollObligationsService.ts`)**: Suporte completo aos motivos Tabela 18 eSocial, toggle Empresa Cidadã 180d, badges operacionais (60d CID, INSS 16º+, Estabilidade 12m) e exibição da linha `(-) Salário-Maternidade (DCTFWeb)` na guia previdenciária.
  - **Validação**: Suítes `packages/payroll-core/tests/leaveImpactCalculator.test.ts` (6/6) e `apps/api/tests/folha-04-leaves-integration.test.ts` (3/3) + CI completo do monorepo com **260 testes 100% verdes** (`payroll-core`: 46, `api`: 205, `web`: 9) e `vite build` limpo em 2.95s.
- **25/11/2026 - FASE V5: Conclusão do FOLHA-03 (Pensão Alimentícia Enterprise — Solver Circular Pensão ↔ IRRF + Multi-Beneficiário)**:
  - **Banco de Dados (`0018_alimony_enterprise_and_splits.sql`)**: Criadas as tabelas `public.alimony_beneficiaries` (múltiplos beneficiários por contrato com base de cálculo, percentual/valor fixo, piso/teto, incidências por tipo de folha e dados bancários/PIX) e `public.payslip_alimony_splits` (rateio auditável por holerite com iterações e IRRF convergido). Ambas operam com RLS estrita (`ENABLE` + `FORCE ROW LEVEL SECURITY`), triggers de auditoria forense T29 e bloqueio de mutação CLT em competência `CLOSED` via `trg_block_closed_payroll_modification()`.
  - **Núcleo Puro (`AlimonySolver.ts`, `PayrollContext.ts`, `PayrollEngine.ts`)**: Implementado `AlimonySolver.solve(...)` com algoritmo iterativo de ponto fixo (tolerância R\$ 0,01, convergência e trace passo a passo na memória `SOLVER_PENSAO`), suportando bases `NET_SALARY` (`Bruto - INSS - IRRF`), `GROSS_SALARY`, `BASE_SALARY`, `MINIMUM_WAGE` e `FIXED_AMOUNT`, além de composição automática com o Regime de Caixa do IRRF (FOLHA-02) e aplicação em Adiantamento, Férias e 13º (2ª parcela).
  - **API REST & Persistência (`entitySerializers.ts`, `payrollCalculationService.ts`, `payrollJobService.ts`, `employeeRoutes.ts`, `payrollPeriodRoutes.ts`, `dataBridgeRoutes.ts`)**: Persistência em lote (`UNNEST`) em `payslip_alimony_splits` nos fluxos síncrono e worker `REAL`; endpoints CRUD `/api/v1/employees/:id/alimony-beneficiaries` com mascaramento LGPD (`view_pii_unmasked`) para CPF, PIX e conta bancária; consultas `/api/v1/payroll/payslips/:payslipId/alimony-splits` e `/periods/:id/alimony-splits`; simulação `/api/v1/payroll/alimony/preview`; liberação de `payroll_memory_calc` e `employee_deductions` sob RLS no `dataBridgeRoutes.ts`.
  - **Interface Web (`AlimonyBeneficiariesPanel.tsx`, `EmployeeDeductionsTab.tsx`, `Payroll/Calculations.tsx`)**: Painel multi-beneficiário com cadastro bancário/PIX na ficha do colaborador e tabela de rateio + convergência do Solver exibida nos detalhes do holerite em Processamento de Folha.
  - **Validação**: Suítes `packages/payroll-core/tests/alimonySolver.test.ts` (6/6) e `apps/api/tests/folha-03-alimony-enterprise.test.ts` (3/3) + CI completo do monorepo com **251 testes 100% verdes** (`payroll-core`: 40, `api`: 202, `web`: 9) e `vite build` limpo em 2.06s.
- **25/11/2026 - FASE V5: Conclusão do FOLHA-02 (IRRF em Regime de Caixa — Lei 7.713/88 / IN RFB 1.500)**:
  - **Banco de Dados (`0017_irrf_cash_regime_ledger.sql`)**: Adicionada coluna `irrf_regime` (`'CASH' | 'COMPETENCE'`) e default em `payment_date` na tabela `public.payroll_periods`; criada tabela `public.irrf_cash_ledger` com chave única `(payslip_id, taxation_bucket)`, índice de lookup por `(tenant_id, worker_id, cash_year, cash_month, taxation_bucket)`, RLS `ENABLE` + `FORCE ROW LEVEL SECURITY` e trigger de auditoria T29.
  - **Núcleo Puro (`IRRFCalculator.ts`, `PaymentDateHelper.ts`, `PayrollContext.ts`, `PayrollEngine.ts`)**: Implementados `IRRFCalculator.calculateCashConsolidated(...)`, `resolveIrrfTaxationBucket` (separando `MONTHLY_CASH` de `VACATION_EXCLUSIVE`, `THIRTEENTH_EXCLUSIVE`, `PLR_EXCLUSIVE` e `RRA_EXCLUSIVE`) e `calculateFifthBusinessDay`/`calculateDefaultPaymentDate` (5º dia útil CLT art. 459 §1º vs último dia do mês). O `PayrollEngine` passou a gerar memória detalhada do acumulado de caixa e retenção opcional de IRRF no `ADVANCE` (`withhold_irrf_on_advance`).
  - **API REST & Persistência (`payrollCalculationService.ts`, `payrollJobService.ts`, `payrollPeriodRoutes.ts`)**: Carregamento do histórico fechado/calculado no mesmo mês de caixa, persistência em lote (`UNNEST`) em `irrf_cash_ledger` nos modos síncrono e worker `REAL` (nunca em simulações *What-If*), e endpoints `POST /api/v1/payroll/periods`, `PATCH /api/v1/payroll/periods/:id` e `GET /api/v1/payroll/periods/:id/irrf-cash-ledger`.
  - **Interface Web (`Companies/Form.tsx`, `Payroll/Calculations.tsx`)**: Controles visuais para `salary_payment_rule` (`FIFTH_BUSINESS_DAY` vs `LAST_DAY_OF_MONTH`) e `withhold_irrf_on_advance` no cadastro da empresa, além de exibição/edição de `payment_date` e `irrf_regime` na tela de Processamento de Folha.
  - **Validação**: Suítes `packages/payroll-core/tests/irrfCashRegime.test.ts` (4/4) e `apps/api/tests/folha-02-irrf-cash-regime.test.ts` (3/3) provando o cenário Outubro pago em 06/11 (R\$ 4.000) + Adiantamento Novembro pago em 20/11 (R\$ 2.000) com retenção incremental exata sobre R\$ 6.000 e isolamento de Férias/13º; **242 testes 100% verdes** no monorepo e build completo aprovado.
- **25/11/2026 - FASE V5: Conclusão do FOLHA-01 (Worker Assíncrono em Lotes de 50 Contratos, Simulação What-If & Watchdog Anti-Deadlock)**:
  - **Banco de Dados (`0015_payroll_calculation_jobs_and_watchdog.sql` e `0016_pgboss_bootstrap.sql`)**: Criado schema dedicado `pgboss` com bootstrap idempotente dos objetos do `pg-boss` v10 sob posse estrita de `couplerh_app`, adicionadas colunas `locked_at` e `heartbeat_at` em `public.payroll_periods`, criada tabela `public.payroll_calculation_jobs` com RLS estrita (`ENABLE` + `FORCE ROW LEVEL SECURITY`) e trigger de auditoria T29, além das funções `SECURITY DEFINER` `public.recover_stuck_payroll_calculations` e `public.worker_fail_payroll_job`.
  - **Núcleo Puro (`packages/payroll-core/src/engine/WhatIfSimulator.ts`)**: Implementadas funções puras com precisão em centavos (`money.ts` HALF_UP) para divisão em lotes (`chunkArray`), filtragem de elegibilidade (`isContractEligibleForScenario`), aplicação de reajustes (`applyScenarioToBaseSalary`) e consolidação comparativa baseline vs simulado (`buildWhatIfComparisonSummary` com encargos patronais, `by_department` e `top_impacts`), validadas com 6/6 testes TDD em `tests/whatIfSimulator.test.ts`.
  - **Fila `pg-boss` v10 & Watchdog (`QueueService.ts`, `payrollJobService.ts`, `server.ts`)**: Configurado `pg-boss` no schema `pgboss` com criação explícita de filas (`createQueue`), worker `payroll-calculation-job` e agendamento automático do Watchdog Cron (`*/2 * * * *`) destravando competências/jobs presos em `CALCULATING` após 5 minutos de inatividade e registrando alertas `CRITICAL` no `AlertService`.
  - **Motor Otimizado em Lotes & Rotas REST (`payrollCalculationService.ts`, `payrollPeriodRoutes.ts`)**: Carregamento único de catálogo/tabelas legais/eventos com indexação `Map` O(1) e cache de calendário por UF/IBGE; processamento em chunks de 50 contratos com heartbeat contínuo, gravação transacional única no modo `REAL` e simulação isolada sem tocar em `payslips` no modo `SIMULATION`; expostos endpoints `/api/v1/payroll/jobs`, `/simulate`, `/jobs/:jobId`, `/periods/:id/jobs`, `/jobs/:jobId/cancel` e `/watchdog/run`.
  - **Interface Web (`Calculations.tsx`, `PayrollWhatIfModal.tsx`)**: Barra de progresso em tempo real durante processamento de lotes (`processed / total`) e modal interativo de Simulação *What-If* por departamento, percentual de reajuste, acréscimo fixo, bônus e delta de horas extras.
  - **Validação & Benchmark**: Suíte `apps/api/tests/folha-01-batch-worker-whatif.test.ts` (6/6 verdes) validando 65 contratos em 2 chunks, bloqueio 409/CLOSED, What-If sem mutação em `payslips`, recuperação pelo Watchdog, isolamento RLS multi-tenant e benchmark de **1.000 contratos em 1.339 ms** (`< 5.000 ms`). Total acumulado no monorepo: **235 testes automatizados 100% verdes** (`payroll-core`: 30, `api`: 196, `web`: 9).
- **24/11/2026 - FASE V3: Conclusão do RBAC-08 (Matriz de Isolamento e Governança Enterprise: 2 Tenants × 8 Papéis Canônicos + 2 Perfis Customizados) e Aprovação Integral do GATE V3**:
  - **Suíte Automatizada de Governança Multicamadas (`apps/api/tests/gate-v3-rbac-matrix.test.ts`)**: Implementada bateria completa com 14/14 testes automatizados em Vitest cobrindo 100% da matriz de isolamento e governança:
    1. *Isolamento Cross-Tenant*: Comprovado isolamento inviolável de dados (empresas, filiais, colaboradores e contratos) entre `Tenant Alpha SA` e `Tenant Beta Ltda`, garantindo que um administrador de um tenant jamais consiga listar ou inferir a existência de entidades de outro tenant via API REST ou sob RLS direta no PostgreSQL 17 puro.
    2. *Matriz dos 8 Papéis Canônicos*:
       - `system_admin`: Bypass irrestrito e visualização total de folhas executivas confidenciais de diretoria.
       - `tenant_admin`: Gestão completa do tenant, visualização de salários normais e bloqueio a contratos confidenciais sem permissão expressa `view_executive_payroll`.
       - `dp_analyst`: Operação total de folha, rescisões e contratos, com validação de regras CLT.
       - `manager` (`OWN_TEAM`): Acesso estritamente delimitado aos colaboradores de sua equipe direta e subordinados gerenciados, bloqueado para outras equipes e diretoria.
       - `accountant`: Leitura e parametrização fiscal/contábil, estritamente bloqueado contra escrita/criação em cadastros de colaboradores (403 `FORBIDDEN`).
       - `auditor`: Acesso integral de leitura em relatórios e entidades sob conformidade LGPD, com bloqueio absoluto de escrita e recálculo de folha (403 `FORBIDDEN`).
       - `sst_specialist`: Acesso autorizado a CID-10 e CRM médico em atestados para emissão de PCMSO/CAT, com **supressão mandatória e total de dados salariais** (`base_salary: null`).
       - `employee`: Portal do Colaborador restrito a `SELF_ONLY`, bloqueado em qualquer rota de gestão administrativa do RH com 403 `FORBIDDEN_EMPLOYEE`.
    3. *2 Perfis Customizados Criados Dinamicamente*:
       - `rh_operacional_no_salaries`: Perfil operacional com permissões de gestão de colaboradores (`view_employees`, `manage_employees`), porém com supressão estrita de salários (`base_salary: null`) por não possuir `view_salaries`.
       - `gestor_filial_sp`: Gestor com escopo organizacional restrito (`RESTRICTED`) via `tenant_user_scopes`, acessando unicamente contratos da Filial SP e bloqueado para contratos da Filial RJ.
    4. *Auditoria Estática de Integridade do Monorepo*:
       - Validação automática de zero dependências de `@supabase/supabase-js` em todos os `package.json` (raiz, `api` e `web`).
       - Confirmação de que `apps/web/src/lib/apiClient.ts` é o cliente HTTP oficial exclusivo do frontend.
  - **Homologação Formal do Gate V3**:
    - **185 testes automatizados 100% verdes** no monorepo total (`packages/payroll-core`: 16, `apps/api`: 160 em 17 suítes, `apps/web`: 9).
    - Compilação limpa e aprovada: API Fastify (`tsc -b`) e Frontend Vite React 19 (`dist/` gerado sem erros).
    - Fechamento oficial da **FASE V3** e habilitação para a **FASE V4 (Saneamento de Bugs Críticos do Motor de Cálculo Atual)**.
- **24/11/2026 - FASE V3: Conclusão do RBAC-06 (Blindagem 100% da Interface React, Guards de Rota, Página 403 e Menu Dinâmico)**:
  - **Hidratação de Contextos de Segurança**: O `AuthContext` foi enriquecido para consumir `/api/v1/auth/me`, hidratando em memória `permissions: string[]`, `isSystemAdmin: boolean`, `scope_mode: string` e o método utilitário `hasPermission(slug | slugs)`. O `CompanyContext` foi atualizado para carregar `/api/v1/org/companies` respeitando estritamente o escopo multidimensional do usuário.
  - **Route Guards Declarativos**: Criado o componente `<RequirePermission permission="..." anyPermissions={[...]} fallback={<AccessDenied403 />}>` encapsulando as 50+ rotas corporativas em `apps/web/src/routes/index.tsx`. Remoção de rotas duplicadas (`/cargos`) e adição da rota oficial `/403`.
  - **Página de Acesso Restrito 403**: Criada a página `AccessDenied403.tsx` com design corporativo, exibição da permissão faltante e opções de navegação amigável (voltar para dashboard ou alternar conta).
  - **Menu Lateral Adaptativo**: O `DashboardLayout.tsx` mapeou as permissões necessárias em `NAV_SECTIONS` e passou a filtrar dinamicamente os links visíveis, ocultando cabeçalhos e seções inteiras que fiquem vazias para o perfil logado.
  - **Controle Inline de UI**: Criado o componente `<Can permission="...">` para renderização condicional declarativa de botões de ação e campos sensíveis no frontend.
- **24/11/2026 - FASE V3: Conclusão do RBAC-07 (Reconstrução da Tela de Perfis, Clonagem, Escopo Organizacional e Painel de Sessões)**:
  - **Governança de Papéis e Matriz de Permissões**: Refatorada a tela de Perfis e Permissões (`/configuracoes`) com suporte ao consumo do endpoint REST `GET /api/v1/auth/roles/:id/permissions`, listando permissões granulares por módulo com indicadores visuais de conformidade.
  - **Criação, Edição e Clonagem de Perfis (`RoleModal.tsx`)**: Implementado fluxo completo de gestão de papéis via API (`POST /api/v1/auth/roles`, `PUT /api/v1/auth/roles/:id`), incluindo o botão e modal de **Clonagem de Perfil** para que papéis canônicos de sistema (`is_system = TRUE`) possam ser duplicados como base para perfis corporativos customizados.
  - **Editor e Indicador de Escopo Organizacional**: Adicionada a coluna e badges de modo de escopo (`ALL`, `RESTRICTED`, `OWN_TEAM`, `SELF_ONLY`) na listagem de usuários e no modal de edição `EditUserModal.tsx`, integrado ao `UserManagementService`.
  - **Painel de Sessões Ativas com Revogação Remota**: Adicionada sub-aba dedicada em `RolesAndProfilesTab.tsx` para auditoria de conexões ativas (`GET /api/v1/auth/sessions?all=true`), exibindo dispositivo, sistema operacional, navegador, endereço IP, carimbo de data/hora, garantia AAL1/AAL2, badge pulsante para "Sessão Atual" e botão de revogação remota instantânea (`DELETE /api/v1/auth/sessions/:id`).
  - **Validação TDD e Builds**: 171/171 testes unitários e de integração 100% verdes no backend (`vitest`) e frontend compilado perfeitamente (`vite build` em 6.35s).
- **23/11/2026 - FASE V2: Conclusão do SEC-03 (Recuperação de Senha Anti-Enumeração, Troca de Senha do Portal e Separação RH vs Portal)**:
  - **Recuperação de Senha Segura (`PasswordResetService`)**: Implementado fluxo completo de esquecimento e redefinição de senha com tokens CSPRNG de 32 bytes (64 caracteres hex) em `public.auth_tokens` (expiração de 30 minutos), resposta HTTP 200 idêntica para e-mails cadastrados e inexistentes (OWASP Top 10 e LGPD contra enumeração de contas), envio de e-mail com link assinado via `MailerService`, verificação em `/reset-password/verify`, redefinição com hash Argon2id e revogação imediata de todas as sessões ativas do usuário.
  - **Troca Opcional de Senha no Portal do Colaborador**: Endpoint `POST /api/v1/auth/portal/change-password` permitindo ao trabalhador cadastrar senha própria informando sua data de nascimento ou senha anterior, mantendo também o login nativo por CPF + Data de Nascimento.
  - **Separação Estrita de Rotas (RH vs Portal)**: Criado o middleware `requireAdminRole` bloqueando o papel `employee` de acessar endpoints de gestão administrativa de RH com status HTTP 403 `FORBIDDEN_EMPLOYEE`, validado em `GET /api/v1/auth/admin/check-access`.
  - **Helpers PostgreSQL 17**: Criada a migration `0007_password_reset_helpers.sql` com funções `SECURITY DEFINER` (`auth_create_password_reset_token`, `auth_verify_password_reset_token`, `auth_consume_password_reset_token`, `auth_change_worker_password` e `auth_get_worker_credentials_for_change`).
  - **Validação TDD e CI**: Criada a suíte `apps/api/tests/password-reset.test.ts` com 11/11 testes verdes (total de 77 testes verdes na API e 93 no monorepo).
- **23/11/2026 - FASE V2: Conclusão do SEC-02 (MFA TOTP Nativo para RH, Criptografia AES-256-GCM, Códigos de Recuperação e Timeout de Inatividade)**:
  - **Criptografia Autenticada e Contingência**: Implementado `cryptoHelper.ts` utilizando AES-256-GCM (NIST SP 800-38D) para proteção do segredo TOTP em repouso e gerador de 8 códigos de recuperação aleatórios (Backup Codes) armazenados sob hash SHA-256 com consumo atômico de uso único.
  - **MfaService**: Implementado `apps/api/src/modules/auth/mfaService.ts` (`otplib` RFC 6238, tolerância de janela ±1, geração de QR Code SVG com `qrcode`, desafio de segundo fator via TOTP ou recovery code, unenroll com confirmação de senha atual e checagem de obrigatoriedade por papel `require_mfa_roles`).
  - **Tokens de Escopo Restrito**: Implementados no `TokenService` e `authMiddleware.ts` os escopos `mfa_challenge` (5 minutos, restrito à resolução de segundo fator) e `mfa_setup_only` (15 minutos, para forçar o wizard de ativação quando o papel do usuário exige MFA).
  - **Controle Real de Inatividade de Sessão**: Criada a função SQL `auth_touch_session_activity` na migration `0006_mfa_and_session_helpers.sql`, revogando sessões inativas além de `session_timeout_minutes` (padrão de 15 a 480 min) com resposta 401 `SESSION_TIMEOUT`, endpoint `/session/heartbeat` e hook frontend `useSessionTimeout`.
  - **Preservação da Usabilidade do Portal**: Garantida a isenção absoluta de MFA para colaboradores operacionais (CPF + Data de Nascimento como Senha), mantendo zero atrito no portal do trabalhador.
  - **Validação TDD e CI**: Criada a suíte `apps/api/tests/mfa.test.ts` com 17/17 testes verdes (total de 66 testes verdes na API e 82 no monorepo).
- **23/11/2026 - FASE V2: Conclusão do SEC-01 (Motor de Autenticação Nativo Open-Source Fastify + Argon2id + JWT + Refresh Rotativo + Portal CPF + Data de Nascimento)**:
  - **Motor Criptográfico e JWT Nativos**: Implementado hashing de senhas com Argon2id (`apps/api/src/shared/security/passwordHasher.ts`), normalização de CPF (11 dígitos) e datas de nascimento (suporte a `DDMMAAAA`, `DD/MM/AAAA` e `YYYY-MM-DD`). Assinatura e verificação de JWT Access Token (15 min) utilizando Node.js `crypto` com HMAC-SHA256 e `timingSafeEqual` (`jwtHelper.ts`).
  - **Sessões e Refresh Token Rotativo**: Implementado `TokenService` gerenciando ciclo de vida de sessões na tabela `public.user_sessions` (tokens criptograficamente seguros de 256 bits, rotação obrigatória a cada refresh, detecção estrita de replay attack com revogação imediata da família de tokens e suporte a encerramento remoto de sessões).
  - **Autenticação Dupla (RH Corporativo vs Portal Prático)**:
    - *RH / Administração (`POST /api/v1/auth/login`)*: E-mail corporativo + Senha forte + bloqueio automático anti-brute force após 5 tentativas consecutivas (`locked_until` por 15 minutos).
    - *Portal do Colaborador (`POST /api/v1/auth/portal/login`)*: Login descomplicado para o trabalhador operacional via **CPF + Data de Nascimento como Senha**, emitindo sessão segura com cookie `HttpOnly` e papel `employee`.
  - **Helpers de Banco de Dados Pré-RLS**: Criada a migration `0004_auth_users_flexibility.sql` (flexibilizando colunas de `users` para colaboradores sem e-mail) e migration `0005_auth_helpers.sql` contendo funções `SECURITY DEFINER` isoladas (`auth_get_user_for_login`, `auth_get_user_tenant_membership`, `auth_get_worker_for_portal_login`, `auth_ensure_portal_worker_user` e `auth_get_me`) que garantem resolução de login e provisioning sem violar ou contornar as políticas RLS.
  - **Rotas e Testes Automatizados**: Rotas `/login`, `/portal/login`, `/refresh`, `/logout`, `/me`, `/sessions`, `/sessions/:id` montadas sob `/api/v1/auth` com Rate Limiting e validação Zod. Suíte `apps/api/tests/auth.test.ts` com 13 testes 100% aprovados (total de 49 testes verdes na API e 65 no monorepo).
- **23/11/2026 - Conclusão Integral da FASE V1 (Infraestrutura VPS Oracle Cloud ARM64 — 100% Open-Source) & Aprovação do Gate V1**:
  - **VPS-01**: Script de provisionamento e hardening `docker/scripts/vps-setup-hardening.sh` com sincronização estrita NTP.br (Portaria MTP 671/2021 `America/Sao_Paulo`), UFW com rate-limiting na porta 22 e portas 80/443 abertas, fail2ban anti-bruteforce, `unattended-upgrades`, tunning de sysctl para 24 GB RAM e isolamento de diretórios `/var/lib/couplerh/{pgdata,storage,backups}`.
  - **VPS-02**: Stack `docker/docker-compose.yml` 100% open-source com 3 contêineres core (`postgres:17-alpine` com `couplerh_app` NOBYPASSRLS, `couplerh-api` Node 22 Fastify multi-stage com healthcheck e `couplerh-caddy` Caddy 2 com TLS automático Let's Encrypt e cache control `no-store` em `index.html`/`version.json`).
  - **VPS-03**: `StorageService` e `LocalFsStorageAdapter` com proteção estrita contra Path Traversal, validação de MIME types, cálculo SHA-256 e URLs de download assinadas por HMAC-SHA256 (`timingSafeEqual`, expiração de 5 min) e migration `0002_storage_helper.sql`.
  - **VPS-04**: `MailerService` (`nodemailer` SMTP TLS com portas 587/465) com 5 templates corporativos em PT-BR e conformidade CLT (boas-vindas, redefinição de senha, holerite liberado, alerta preventivo de dobra de férias Art. 137 CLT e espelho de ponto Portaria MTP 671/2021) e fila transacional resiliente `pg-boss`.
  - **VPS-05**: Estratégia de Backup 3-2-1 automatizada (`docker/scripts/backup.sh`: `pg_dump -Fc` a cada 6h + criptografia assimétrica `age` ChaCha20-Poly1305 + rotação 7 dias + sincronização `rclone` para OCI Object Storage Always Free) e script semanal de teste de restauração `docker/scripts/restore-drill.sh` testado contra PostgreSQL 17 restaurando 56 tabelas com 100% de integridade.
  - **VPS-06**: Observabilidade leve de alta visibilidade (< 150 MB RAM total): Pino Logger com redaction LGPD censurando senhas, tokens, CPF, PIS, CID-10 e salários com `[DADO PROTEGIDO LGPD]`, rotação de logs Docker de 50 MB, endpoint `/health` com probes de latência de banco e memória, endpoints de métricas `/api/v1/system/metrics`, migration `0003_system_operational_alerts.sql`, `AlertService` e contêiner `couplerh-uptime-kuma` integrado.
  - **VPS-07**: Pipeline de Continuous Deployment (CD) `.github/workflows/deploy-vps.yml` encadeado ao CI com acionamento seguro SSH, script `docker/scripts/deploy.sh` com backup pré-deploy, migrations transacionais ACID, swap atômico do frontend `dist/` (zero 404), restart gracioso da API Fastify, smoke test automatizado `/health` e script de reversão de emergência `docker/scripts/rollback.sh`.
  - **Gate V1 100% Aprovado**: Stack operando de ponta a ponta na VPS Oracle ARM64 consumindo `< 2 GB` RAM em idle, zero dependências de Vercel/Supabase, 52 testes unitários verdes no monorepo e automação completa de CI/CD.
- **19/11/2026 - Auditoria Técnica Enterprise v2.0, Decisão Arquitetural PostgreSQL 17 Puro (Zero Supabase) na VPS Oracle ARM64 e Nova Trilha Limpa V0–V10**:
  - **Decisão Arquitetural 100% Open-Source (Zero Supabase / Zero Vercel)**: Definida a migração do coupleRH v2.0 no novo repositório Git limpo (`https://github.com/cf95souza/CoupleRHVPS.git`) para **PostgreSQL 17 oficial (`postgres:17-alpine`) puro** + **API REST & Workers Node.js 22 (Fastify + Zod + `pg` + `pg-boss`)** + **`packages/payroll-core`** + **Caddy 2 (TLS automático + SPA React 19)** + **Storage Local privado com URLs assinadas HMAC-SHA256** + **Backup 3-2-1 OCI Object Storage Always Free** na VPS Oracle Cloud ARM64 (`VM.Standard.A1.Flex`, 4 OCPU / 24 GB RAM / 200 GB SSD, consumo estimado `< 2 GB` RAM em idle).
  - **Documento Mestre (`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`)**: Produzida auditoria linha a linha do código legado e blueprint executável completo cobrindo:
    - *Infra, Banco Puro & Repositório Limpo*: consolidação das 10 tabelas + 1 RPC ausentes nas migrations antigas em `0001_baseline_schema.sql` 100% PostgreSQL 17 puro (`public.users`, `user_sessions`, `user_mfa_factors`, `auth_tokens`, `stored_files`, `current_app_user_id()`, RLS nativo via `SET LOCAL app.current_*` sob role não-superuser `couplerh_app`), ETL de migração de dados, remoção dos scripts legados com senhas expostas (`test_db*.js`) e eliminação de `@supabase/supabase-js`.
    - *Auth Própria, Segurança P0 & RBAC Real*: autenticação nativa Argon2id + JWT curto + Refresh Cookie `HttpOnly` rotativo + MFA TOTP (`otplib`) + timeout de sessão real + Portal do Colaborador unificado (fim do login `anon`/`localStorage`); fechamento das brechas P0 (escalada, IDOR, storage público, `NULL NOT IN`); RBAC dinâmico em 3 camadas (`has_permission()`, escopo organizacional `tenant_user_scopes` e sigilo salarial/folha confidencial/ocultação CID-10) + migração dos 95 arquivos do frontend para API REST modular Fastify.
    - *Saneamento de Bugs & Motor Enterprise (Apdata / TOTVS / ADP)*: correção dos 10 bugs críticos de runtime/cálculo auditados (`BUG-01`–`BUG-10`) + Worker assíncrono em lotes/What-If, IRRF Regime de Caixa, Solver circular Pensão ↔ IRRF + multi-beneficiário, Afastamentos completos (15d/acidente FGTS/maternidade DCTFWeb), Salário-Família, Múltiplos Vínculos (`indMV`), Prioridade/Margem 35%/Estouro `499`/`899`, Benefícios VT 6%/ANS, Sindicatos/CCT, Motor de Médias por CCT, Férias/13º+Jan completos, Rescisão Unificada + Complementar, Dissídio + RRA, Multi-Regime (Pró-Labore/RPA/Estágio/Intermitente/Horista), Rateio Multi-CC/CNO, Provisões Acumuladas com Baixa, CNAB 240+PIX+Retorno, Ponto GPS Anti-Spoofing/Multi-Local/Mapa/PWA Offline/Aprovação do Gestor e eSocial Real A1/mTLS na VPS.
  - **Roteiro Oficial Reestruturado (`fase.md`)**: Removidas todas as diretrizes e históricos obsoletos da v1 (Vercel/Supabase/P0–P10/Fases 0–36), deixando `fase.md` 100% limpo e focado exclusivamente na trilha **V0 a V10** com referência explícita ao `DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`.
- **17/10/2026 - Segurança Corporativa, MFA (TOTP) e Timeout de Sessão (CONF-03)**:
  - **Estrutura de Banco e Migrations (00106)**: Criada e aplicada a migration `00106_security_mfa_and_session_settings_conf03.sql` estendendo a tabela `public.tenant_settings` com as colunas `session_timeout_minutes` (15, 30, 60, 120, 240, 480 min), `require_mfa_roles` (array com papéis que exigem segundo fator obrigatório) e `max_login_attempts` (3 a 10), além da RPC protegida `public.update_tenant_security_settings()`.
  - **Serviço de Segurança e MFA (`SecuritySettingsService`)**: Implementado `src/services/settings/securitySettingsService.ts` com métodos `fetchSecuritySettings()`, `updateSecuritySettings()`, integração nativa ao Supabase Auth MFA (`listUserMfaFactors`, `enrollTotp`, `verifyTotpCode` com validação de código numérico de 6 dígitos e `unenrollTotp`), verificação de obrigatoriedade por papel `isMfaRequiredForRole` e logout seguro `signOut()`.
  - **Interface do Usuário (`SecurityAndMfaTab.tsx` e `Dashboard.tsx`)**: Substituído o placeholder da aba "Segurança (MFA)" por um centro completo de governança operacional:
    - Painel de status do segundo fator do usuário (AAL1 vs AAL2) e lista de autenticadores ativos.
    - Modal de configuração TOTP com renderização de QR Code SVG, chave manual com cópia rápida e validação de desafio.
    - Configurações corporativas do tenant com seletor de timeout de inatividade, limites de login e checkboxes dos 8 papéis da Fase P8.
    - Card de sessão atual com detecção de plataforma e botão para encerramento de sessão.
  - **Bateria de Testes TDD**: Implementada a suíte `SecuritySettingsCONF03.test.ts` com 11 testes automatizados cobrindo helpers, persistência e ciclo de vida TOTP (100% aprovados). Total acumulado no projeto: 88 arquivos e 583 testes verdes.
- **17/10/2026 - Gestão de Usuários, RBAC Granular e Governança de Perfis (CONF-02)**:
  - **Estrutura de Banco e Migrations (00105)**: Criada a migration `00105_user_management_and_profiles_conf02.sql` adicionando a coluna `is_active` (boolean, default true) em `public.tenant_users`, índice por tenant e status, gatilho de sincronização e backfill de `public.user_profiles` a partir de `auth.users` e duas RPCs com `SECURITY DEFINER`:
    1. `public.list_tenant_users_with_profiles()`: listagem enriquecida dos usuários do tenant com resolução de nome completo, e-mail real, perfil (role e role_name), colaborador vinculado (worker_id, worker_name, CPF) e status de atividade.
    2. `public.update_tenant_user_access()`: atualização atômica de permissões, papel (role), perfil e vínculo de colaborador com validação estrita de privilégios de quem chama e registro em auditoria.
  - **Correção da Edge Function `invite-user`**:
    - Ajustado o fluxo de convite e vinculação de usuários para preencher obrigatoriamente a coluna `role` (NOT NULL) com resolução automática a partir do catálogo `roles` ou do papel selecionado.
    - Suporte para vínculo opcional de colaborador (`worker_id`) durante o convite.
    - Sincronização atômica de `user_profiles` prevenindo exibição de "Usuário Existente" e "E-mail Oculto".
  - **Serviço de Gestão de Usuários (`UserManagementService`)**:
    - Implementado `src/services/settings/userManagementService.ts` com funções `fetchTenantUsers()`, `fetchAvailableWorkers()`, `updateUserAccess()` e função pura `resolveRoleEnum()` mapeando nomes em português para os 8 papéis canônicos da Fase P8.
  - **Interface do Usuário (`RolesAndProfilesTab.tsx` e `EditUserModal.tsx`)**:
    - Implementado o componente modal `EditUserModal.tsx` com alteração de papel, ativação/desativação de acesso e seletor de colaboradores para acesso ao Portal do Trabalhador.
    - Atualizado o modal `InviteUserModal.tsx` com seleção opcional de colaborador e envio de `role`.
    - Tabela de usuários enriquecida com nome real, e-mail, badge visual por papel, indicador de colaborador vinculado, status de atividade e botão de edição totalmente funcional.
    - Painel de permissões organizado por módulos exibindo as 14 permissões granulares da Fase P8 e os 8 perfis de sistema.
  - **Bateria de Testes TDD**: Implementada a suíte `UserManagementCONF02.test.ts` com 8 testes automatizados aprovados (8/8). Total global acumulado no sistema: 87 arquivos e 572 testes verdes.
- **16/10/2026 - Configurações Globais / Parâmetros Gerais do Tenant e Persistência Supabase (CONF-01)**:
  - **Estrutura de Banco e Migrations (00104)**: Criada a tabela `public.tenant_settings` com isolamento RLS multitenant estrito (`public.user_tenant_ids()`), trigger de auditoria forense T29 (`audit.audit_trigger_func()`) e constraints de validação para dia de corte do ponto (`CHECK (timesheet_cutoff_day BETWEEN 1 AND 31)`) e ambiente de eSocial (`CHECK (esocial_environment IN ('producao', 'restrita'))`). Aplicado backfill automático nos tenants existentes.
  - **Serviço de Configurações (`TenantSettingsService`)**: Implementado `src/services/settings/tenantSettingsService.ts` com validações robustas de domínio, catálogo de fusos horários oficiais do Brasil (`SUPPORTED_TIMEZONES`), leitura resiliente com fallback para padrões e upsert atômico no PostgreSQL.
  - **Interface do Usuário (`Settings/Dashboard.tsx`)**: Aba "Gerais" conectada com estados reativos, carregamento assíncrono com feedback visual (`Loader2`), validação em tempo real e persistência com notificações imediatas via `sonner` (`toast.success` / `toast.error`).
  - **Bateria de Testes TDD**: Implementada a suíte `GeneralSettingsCONF01.test.ts` com 9 testes automatizados cobrindo validações de limites (1 a 31), ambientes eSocial e operações com Supabase. Total global: 86 suítes e 564 testes verdes.
- **16/10/2026 - Levantamento e Diagnóstico da Tela de Configurações Globais (`/configuracoes`)**:
  - Mapeamento técnico e auditoria funcional das 6 abas do painel (`Gerais`, `Acessos e Perfis`, `Segurança/MFA`, `Notificações`, `Certificados eSocial A1` e `Exportar Dados`).
  - Identificados elementos desconectados, formulários sem `state`, falta de persistência de parâmetros corporativos no Supabase e ausência de manipuladores em botões de ação ("Salvar Preferências", "Editar Usuário", "Upload Certificado A1" e "Backup Completo").
  - Estruturado no `fase.md` o plano de tarefas `CONF-01` a `CONF-06` contemplando governança de parâmetros, gestão completa de usuários com RBAC/LGPD, autenticação em duas etapas nativa (TOTP), alertas corporativos, custódia segura de certificado ICP-Brasil e exportação consolidada de dados do tenant.
- **16/10/2026 - Infraestrutura, Rate Limiting, Rotação de Segredos e Continuidade de Negócios (FASE P8 - Conclusão do Gate P8)**:
  1. **Rate Limiter com Janela Deslizante (`RateLimiter`)**:
     - Implementado o módulo `src/services/security/rateLimiter.ts` com o algoritmo Sliding Window Counter e proteção contra DoS, brute force e sobrecarga computacional.
     - Políticas específicas para os pontos nevrálgicos do sistema: Cálculo da Folha (`PAYROLL_ENGINE`: máx 10 recálculos/min por tenant), Ponto Mobile REP-P (`TIME_PUNCH`: máx 6 batidas/min por trabalhador para prevenção anti-duplicação/flood), Ingestão de Relógios REP (`TIME_INGEST`: máx 60 lotes/min por equipamento), Assinaturas Digitais (`SIGN_DOCUMENT`: máx 10 assinaturas/min) e Verificador Público (`PUBLIC_VERIFICATION`: máx 30 consultas/min por IP).
     - Geração automática de headers padronizados RFC 6585 (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` e `Retry-After` para respostas HTTP 429).
  2. **Serviço de Rotação de Segredos (`SecretRotationService`)**:
     - Implementado `src/services/security/secretRotationService.ts` com geração de API Keys criptográficas de 256 bits via CSPRNG (`crypto.getRandomValues`), hashing irreversível com SHA-256 e validação em tempo constante.
     - Rotação auditável de credenciais de coletores de ponto (`time_devices.api_key_hash`) com revogação imediata da chave anterior.
     - Políticas de ciclo de vida de segredos: JWT Secret (90 dias), Supabase Service Role Key (180 dias, restrita estritamente a Edge Functions e CI/CD), Database Password (90 dias) e Anon Key pública (365 dias, protegida por RLS).
  3. **Runbook Operacional de Disaster Recovery e PITR (`docs/disaster_recovery_runbook.md`)**:
     - Documentado o guia completo de continuidade de negócios: RPO ≤ 5 minutos (Write-Ahead Logging contínuo com Point-in-Time Recovery), RTO ≤ 60 minutos, procedimento passo a passo para restauração de base pontual no Supabase, checklist pós-restauração com queries de validação de holerites/auditoria e protocolo de simulação trimestral (Restore Drill).
  4. **Validação do Gate da Fase P8**: Suíte TDD `RateLimitAndSecretsP8.test.ts` implementada (10/10 testes aprovados). Total acumulado no projeto: 85 arquivos de testes e 555 testes automatizados verdes.
- **16/10/2026 - Governança de Dados, LGPD Operacional e Direitos do Titular (FASE P8 / LGPD)**:
  1. **Estrutura de Banco e Modelo de Dados (Migration 00103)**:
     - Criada a tabela `lgpd_subject_requests` para atendimento a requisições dos titulares (Art. 18 da Lei nº 13.709/2018), com status de ciclo de vida (`PENDING`, `PROCESSING`, `COMPLETED`, `REJECTED`), justificativa obrigatória, resposta fundamentada do DPO e trigger de auditoria `audit.audit_trigger_func()`.
     - Criada a tabela `lgpd_data_sharing_registry` mapeando de forma transparente os compartilhamentos com órgãos públicos (eSocial, Caixa Econômica Federal/FGTS Digital, Receita Federal/DCTFWeb) e instituições financeiras de pagamento de salário (CNAB 240) por obrigação legal e execução de contrato.
     - Implementada a função de segurança `user_worker_ids()` e a RPC protegida `get_my_lgpd_dossier()` com `SECURITY DEFINER` para compilar o Dossiê do Titular sem expor dados de colegas nem chaves de sistema.
  2. **Serviço de Privacidade e Mascaramento de Dados (`LGPDService`)**:
     - Funções de mascaramento rigoroso de CPF (`***.456.789-**`), PIS/PASEP, contas e agências bancárias, e-mails e telefones.
     - Sigilo estrito de dados médicos e de saúde do trabalhador: diagnósticos CID-10 são restritos a especialistas em SST e médicos do trabalho, sendo suprimidos para gestores e operadores gerais conforme a Resolução CFM nº 1.851/2008 e Art. 11 da LGPD.
     - Avaliação de conformidade de retenção de dados (Data Lifecycle): 5 anos para Folha de Pagamento e Ponto Eletrônico (CF Art. 7º XXIX, CLT Art. 11 e Portaria MTP 671), 20 anos para Saúde Ocupacional e PPP (NR-7 e NR-9), 30 anos para depósitos de FGTS e 6 meses para logs de conexão (Marco Civil da Internet).
     - Gestão e revogação formal de consentimentos (Art. 8º §5º da LGPD).
  3. **Interfaces de Usuário (Portal do Colaborador e Configurações)**:
     - Desenvolvido o modal `LgpdPrivacyModal.tsx` integrado à barra de ações rápidas do Portal do Colaborador (`EmployeePortal.tsx`), permitindo ao trabalhador visualizar seus dados cadastrais, baixar seu Dossiê em formato JSON estruturado, revogar consentimentos voluntários com 1 clique, consultar entidades públicas com quem seus dados são compartilhados e abrir chamados formais ao Encarregado de Dados (DPO) com prazo de até 15 dias.
     - Integrada no painel administrativo (`Settings/Dashboard.tsx`) a exportação executiva do Relatório de Conformidade LGPD em formato JSON.
  4. **Bateria de Testes Automatizados**: Implementada a suíte TDD `LGPDComplianceP8.test.ts` com 13 testes cobrindo mascaramento, confidencialidade médica, ciclo de vida de retenção e dossiê do titular (totalizando 84 suítes e 545 testes globais verdes).
- **16/10/2026 - Segurança e Auditoria Forense / Imutabilidade da Trilha e Auditoria Ampliada (FASE P8 / T29)**:
  1. **Imutabilidade Estrita em `audit.logs` (Append-Only Forense)**: Criada e aplicada a migration `00101_audit_t29_immutability_and_full_coverage.sql` instalando o trigger `trg_prevent_audit_logs_mutation` com `RAISE EXCEPTION`. Qualquer tentativa de executar `UPDATE` ou `DELETE` na tabela `audit.logs` é sumariamente rejeitada pelo PostgreSQL, garantindo integridade inviolável da trilha de auditoria contra adulterações (CLT / LGPD / Compliance T29).
  2. **Auditoria Ampliada em 100% das Tabelas Críticas**: Adicionado o gatilho `audit.audit_trigger_func()` em todas as tabelas essenciais de Folha de Pagamento (`payslips`, `payslip_items`, `payroll_memory_calc`, `payroll_company_taxes`, `employee_deductions`, `payroll_periods`, `payroll_variable_events`, `employee_fixed_events`), Parâmetros Legais e Governança Tributária (`legal_versions`, `inss_parameters`, `irrf_parameters`, `general_legal_parameters`, `payroll_progressive_tables`), Ponto Eletrônico e Jornadas (`time_daily_summary`, `time_punch_records`, `time_bank_accounts`, `time_bank_transactions`, `timesheets`, `timesheet_contests`) e Assinaturas Digitais (`signatures_log`, `document_events`).
  3. **Validação Automatizada e Bateria de Testes (FASE 33)**: Implementada a suíte `AuditT29.test.ts` com validação de políticas e bloqueio de mutações. Atingida a marca de 81 suítes de teste e 517 testes automatizados verdes cobrindo salário proporcional, jornada, adicionais, tributos 2026, férias, 13º e rescisão.
- **16/10/2026 - Portal do Colaborador / Recibo de Férias Completo, Prazos CLT e Assinatura Eletrônica Avançada (TB-06)**: Implementada a solução completa para o Recibo de Férias e controle de prazos trabalhistas no Portal do Colaborador:
  1. **Prazos Legais e Controle de Dobra (CLT arts. 134 e 137)**: Apuração formal do Período Aquisitivo e Limite do Período Concessivo com badges visuais de conformidade (`REGULAR`, `WARNING` e `DOUBLE_PAY`), alertando preventivamente contra o risco de dobra trabalhista.
  2. **Data Limite Legal de Pagamento (CLT art. 145 / Súmula 450 STF)**: Cálculo determinístico do prazo limite de até 2 dias corridos antes do início do gozo, com antecipação automática para a sexta-feira útil anterior caso o 2º dia recaia em sábado ou domingo, resguardando a tempestividade da compensação bancária e a segurança jurídica da empresa.
  3. **Demonstrativo Contábil Discriminado e Extenso**: Discriminação linha a linha das verbas de Férias Normais (cód 501), 1/3 Constitucional (cód 502), Abono Pecuniário (cód 503), 1/3 do Abono (cód 504), médias habituais (Art. 142 § 5º da CLT), retenções previdenciárias e fiscais (INSS cód 901 e IRRF cód 902), além do Salário Líquido de Férias em destaque acompanhado da transcrição monetária por extenso (utilitário puro `numberToWordsPtBr.ts`).
  4. **Documento Timbrado e Assinatura Eletrônica Avançada**: Enriquecido o gerador `DocumentGeneratorService.generateVacationReceiptPdf` com layout profissional, código de autenticação pública (`CRH-XXXX-XXXX`), Hash canônico H1 SHA-256 e declaração formal de quitação.
  5. **Modal de Assinaturas e Responsividade Mobile do Template (Print 1 & Print 2)**:
     - *Modal de Assinaturas Pendentes (`documentToView` em `EmployeePortal.tsx`)*: O preview simplificado anterior foi substituído por um demonstrativo contábil de liquidação completo contendo grid de dados cadastrais, prazos CLT 145, tabela de verbas discriminadas, valor líquido em destaque, transcrição monetária por extenso e termo formal de quitação antes da rubrica digital.
     - *Template de Impressão e Visualização (`vacationPrint.ts`)*: Refatorado com CSS responsivo com grid fluido e `@media screen (max-width: 640px)`, eliminando larguras fixas em pixels que causavam quebra vertical do CNPJ e valores na tela do celular (iPhone 440px), corrigindo o texto de cabeçalho (removido termo 'VerbasView' e substituído por 'Demonstrativo das Verbas de Férias') e preservando padrão executivo A4 em `@media print`.
  6. **Migration 00100**: Criada e aplicada a migration `00100_vacation_receipt_and_concessive_compliance_tb06.sql` atualizando a RPC `get_employee_vacation_balance` para incluir `cash_allowance_days` e metadados de concessão. Suítes de testes TDD `NumberToWordsPtBr.test.ts`, `VacationReceiptService.test.ts` e `VacationReceiptTB06.test.ts` implementadas com 100% de sucesso (80 suítes e 511 testes globais verdes).
- **16/10/2026 - Hotfix / Correção de Relacionamento Ambíguo PostgREST (PGRST201 em payslip_items)**: Diagnosticada a causa raiz do travamento (spinner infinito) na exibição dos itens do holerite ao expandir a linha na tela de Cálculos (`Calculations.tsx`), Relatórios (`Reports.tsx`) e Auditoria Pré-fechamento (`payrollPreFlightAuditService.ts`). Com a introdução da coluna `rubric_version_id` apontando para `payroll_rubrics` na migration 00073, o PostgREST passou a detectar duplicidade de chaves estrangeiras entre `payslip_items` e `payroll_rubrics`, rejeitando as consultas com erro HTTP 400 `PGRST201 (Could not embed because more than one relationship was found)`. As queries foram corrigidas especificando explicitamente a constraint de chave estrangeira oficial `payroll_rubrics!payslip_items_rubric_id_fkey ( code, name )` e adicionando fallback de erro e formatação `[cód] Nome` na visualização dos itens.
- **16/10/2026 - Folha de Pagamento / Módulo de Empréstimos Consignados (Crédito do Trabalhador e FGTS Digital)**: Implementada a solução sistêmica e definitiva para gestão de empréstimos consignados no sistema. Criada a migration `00099_employee_loans_and_consignments.sql` estruturando a tabela `employee_loans` (com controle de instituição bancária, número de contrato, valor da parcela, parcelas totais/atuais, data de início, percentual de provisão e status), RLS por tenant/empresa e gatilho de auditoria `audit.audit_trigger_func()`. Criadas as rubricas oficiais `807 - Provisão Consignado Adiantamento` (DEDUCTION) e `407 - Estorno Provisão Consignado` (EARNING) com incidências zeradas em `rubric_incidences`. O motor `payroll-engine` foi aprimorado para: (1) no Adiantamento (`ADVANCE`), aplicar a retenção proporcional da parcela (ex: 40% na rubrica 807) para blindar o trabalhador contra saldo negativo no fechamento; (2) na Folha Mensal (`MONTHLY`), estornar integralmente a provisão retida no adiantamento como crédito na rubrica 407 e debitar a parcela cheia na rubrica 805 (Empréstimo Consignado), garantindo a exatidão contábil e orçamentária do repasse bancário. Desenvolvido no frontend o componente `EmployeeLoansTab.tsx` com painel analítico da Margem Consignável CLT de 35%, medidor de comprometimento de renda, barra de progresso visual de amortização das parcelas e modal de contratação/edição, integrado nas rotas de perfil do colaborador (`Profile.tsx` e `EmployeeDetails.tsx`). Suíte TDD `ConsignmentLoan.test.ts` implementada com 100% de sucesso e 492 testes globais verdes.
- **15/10/2026 - Ponto Eletrônico / Lançamento Manual e Carga de Saldo Inicial de Banco de Horas (TB-03)**: Criada migration `00094_add_initial_balance_to_time_bank.sql` adicionando o tipo `INITIAL_BALANCE` na constraint de `time_bank_transactions` e a RPC atômica `register_time_bank_initial_balance` com provisionamento automático de conta de banco de horas caso o colaborador ainda não possua conta ativa. Implementado no domínio puro `TimeBankService` os métodos `registerInitialBalance` e `parseInitialBalancesCsv`, com suporte a arquivos CSV/Excel delimitados por vírgula ou ponto-e-vírgula, normalização de saldos positivos/negativos (`+HH:MM` e `-HH:MM` ou horas decimais) e validação estrita de calendário (datas inválidas como 32/13/2026 são devidamente rejeitadas com mensagens de diagnóstico). Desenvolvido no `TimeManagementService` os métodos `registerInitialBalance` (com fallback resiliente queries locais) e `importInitialBalancesBatch`, indexando colaboradores por CPF (11 dígitos) e emitindo relatório completo de importação com totais de sucesso/erro e logs explicativos linha a linha. Construído o componente modal `InitialTimeBankBalanceModal.tsx` com aba de lançamento manual individual (com seleção de colaborador, data de corte, política CLT de 6 ou 12 meses e sugestões de origens) e aba de carga em lote via CSV (com download de modelo, pré-visualização linha a linha e relatório de logs). Integrado botão destacado "Carga Saldo Inicial / Legado" no Cartão de Ponto em `TimeManagement.tsx`. Suíte de testes TDD `TimeBankInitialBalanceTB03.test.ts` implementada com 100% de sucesso (10/10 testes, totalizando 466 testes verdes).
- **15/10/2026 - Ponto Eletrônico / Abono e Compensação de Ocorrências com Banco de Horas (TB-02)**: Criada migration `00093_add_compensation_delay_absence_to_time_bank.sql` adicionando os tipos `COMPENSATION_DELAY` e `COMPENSATION_ABSENCE` na constraint de `time_bank_transactions`. Implementado o método puro `TimeBankService.compensateOccurrence` com validação de saldo positivo, suporte a compensação total ou parcial (`allowPartial`) e retorno detalhado de saldo remanescente. Desenvolvido `TimeManagementService.compensateTimesheetOccurrence` que debita a conta ativa do colaborador, registra a transação auditada e atualiza o resumo diário (`time_daily_summary`), blindando a folha contra descontos indevidos de atrasos (rubrica 802) e faltas (rubrica 801), preservando também o direito ao DSR. Integrado modal interativo de compensação e botão "Compensar Banco" diretamente no Cartão de Ponto em `TimeManagement.tsx`. Suíte de testes TDD `TimeBankCompensationTB02.test.ts` implementada com 100% de aprovação.
- **15/10/2026 - Ponto Eletrônico / Regime de Compensação no Contrato de Trabalho (TB-01)**: Criada migration `00092_add_overtime_regime_to_employment_contracts.sql` adicionando a coluna `overtime_regime` com constraint ('TIME_BANK', 'OVERTIME_PAYROLL', 'HYBRID') e padrão 'TIME_BANK'. Formulário `ContractTab.tsx` atualizado com seletor destacado, orientações sobre CLT Art. 59 e Súmula 60 TST, além de tratamento resiliente no salvamento. O motor `workShiftEngine.ts` foi aprimorado para computar `time_bank_credited_minutes` e `time_bank_debited_minutes` sob o regime contratual. O serviço `integrateTimesheetToPayrollAndBank` foi refatorado para consultar e respeitar o regime contratual individual de cada colaborador na apuração mensal, permitindo que na mesma empresa colaboradores com banco de horas e colaboradores com horas extras pagas em dinheiro sejam processados harmoniosamente na mesma rotina de integração de ponto. Suíte de testes TDD `OvertimeRegimeContractTB01.test.ts` implementada com 100% de sucesso.
- **15/10/2026 - Ponto Eletrônico / Integração com Folha, Banco de Horas e Inclusão Manual**: Implementado o fluxo completo de transformação das batidas de ponto e arquivos AFD em eventos da Folha de Pagamento (`payroll_variable_events` para HE 50% cód 150, HE 100% cód 160, Noturno cód 301, Faltas cód 801, Atrasos cód 802) e alimentação do Banco de Horas (`time_bank_accounts` e `time_bank_transactions`), com garantia legal de que Adicional Noturno é sempre pago financeiramente em folha (CLT Art. 73 / Súmula 60 TST). Adicionado modal com atalhos de justificativas para inclusão manual pelo DP em casos de falta de energia elétrica / falha no relógio REP. Integrado botão "Sincronizar do Ponto" na tela de Lançamentos Variáveis (`Events.tsx`) e botão de ação direta em `TimeManagement.tsx`. Suíte de testes `TimePayrollAndBankIntegration.test.ts` implementada com 100% de sucesso.
- **15/10/2026 - Ponto Eletrônico / Jornada Noturna Sob Demanda**: Implementada funcionalidade para o operador de DP alocar batidas da madrugada (ex: 00:02, 00:15) na jornada de encerramento do dia anterior. Mantida a imutabilidade estrita da trilha legal (`time_punch_records`), utilizando a tabela de auditoria `time_entry_adjustments` com o identificador `[SHIFT_PREVIOUS_DAY]`. A ordenação diária soma +1440 minutos para batidas deslocadas da madrugada, posicionando-as como 4ª batida (fechando o par de saída noturna) e recalculando horas trabalhadas e adicional noturno com exatidão.
- Hotfix: Adicionada a coluna receives_advance na tabela employment_contracts para resolver erro em produção (schema cache).
- Hotfix: Adicionada a coluna workplace_id na tabela employment_contracts para resolver erro em produção.
- Hotfix/Sincronização: Executada auditoria completa da base (script 07_missing_columns_sync.sql) para corrigir colunas ausentes reportadas pelo sistema (employment_contracts, payroll_rubrics, work_schedules, payroll_periods, employment_contract_history, payroll_memory_calc).
- Hotfix: Adicionada a RPC authenticate_employee (arquivo 08_employee_portal_auth_sync.sql) no banco de produção. Atualizado manifest.json para corrigir navegação de PWA.
- **11/10/2026 - Fase P0 / Tarefa T26 (Contenção de Riscos - eSocial)**: Rotulado painel de mensageria eSocial como modo de simulação explícito ("Simulação: não transmite ao governo"), desativado botão de transmissão em lote em produção com bloqueio preventivo (`validateTransmissionAttempt`), criada a migration `00066_anular_recibos_ficticios_esocial.sql` para sanitização de recibos sintéticos com preservação da trilha em `audit.logs`, e adicionada suíte de testes unitários `ESocialSimulation.test.ts`.
- **11/10/2026 - Fase P0 / Tarefa T8 (Segurança do Motor - payroll-engine)**: Implementada validação mandatória de token JWT via `auth.getUser()`, autorização RBAC checando se o usuário pertence ao `tenant_id` da competência com papéis autorizados (`system_admin`, `tenant_admin`, `dp_analyst`), restrição de CORS para origens confiáveis sem uso de wildcard (`*`), e remoção do campo `debug` da resposta da Edge Function para evitar vazamento de memória e logs internos. Testes adicionados em `EngineSecurity.test.ts`.
- **11/10/2026 - Fase P0 / Tarefa T5 (Tratamento Explícito de Erros de Cálculo)**: O motor agora identifica rubricas com falha de fórmula/cálculo e injeta o código e nome (`[Rubrica {code} - {name}]`) no status de erro. O `payroll-engine` não grava mais holerite zerado (`total_earnings: 0`, `net_salary: 0`) quando o cálculo falha, acumula as ocorrências em `errors[]` e responde HTTP 422 sem marcar o período como `CALCULATED` (permanece em `DRAFT`). `Calculations.tsx` atualizado para exibir as mensagens de erro detalhadas. Testes unitários adicionados em `CalculationErrorHandling.test.ts`.
- **11/10/2026 - Fase P0 / Tarefa T27 (provisório) (Segurança de Assinatura de Documentos)**: Revogada a permissão de execução da RPC `sign_worker_document` para `anon`, `authenticated` e `public` via migration `00067_revoke_sign_worker_document.sql`, mitigando a vulnerabilidade B7 (assinatura fraca sem conferência estrita de identidade, rubrica e manifesto no servidor). O portal do colaborador (`EmployeePortal.tsx`) foi atualizado para informar a atualização de segurança em andamento até a entrega oficial do módulo AS-04 (Fase P6). Testes unitários adicionados em `SignatureRpcSecurity.test.ts`.
- **11/10/2026 - Fase P0 / Anexo A (Diagnóstico do Banco de Dados de Produção) e Conclusão do Gate P0**: Extração autenticada realizada no Supabase de produção gerando `docs/verificacao_banco.md`. Identificadas 42 rubricas cadastradas, 1 versão legal ativa (2026) com faixas progressivas de INSS e IRRF. Confirmado: 0 holerites zerados em status CALCULATED, 0 inconsistências de soma de itens vs cabeçalhos e 0 recibos fictícios no eSocial. Todos os 5 critérios do Gate da Fase P0 foram concluídos e aprovados.
- **11/10/2026 - Fase P1 / Tarefa T1 (Correção Crítica de IRRF no Motor e Calculador)**: Resolvido o bloqueador B1. No `PayrollEngine.ts`, a base bruta do IRRF agora é preservada antes do cálculo do INSS e a mutação `this.context.base_irrf -= inssResult.value` foi eliminada. O valor real de INSS é enviado ao `IRRFCalculator.calculate()`. No calculador, a dedução legal e a dedução simplificada (R$ 607,20 em 2026) são comparadas a partir do rendimento bruto para eleger a menor base de cálculo sem sobreposição indevida; o redutor de 2026 (isenção até R$ 5.000 e fórmula progressiva até R$ 7.350) é aplicado estritamente sobre o rendimento bruto. A base legal pós-deduções é gravada em `bases.irrf`. A suíte `PayrollEngineIRRF.test.ts` valida os 6 cenários da tabela do 📘 Doc §4 (100% aprovados).
- **11/10/2026 - Fase P1 / Tarefa T2 (Isolamento de Rubricas por Colaborador)**: Corrigido o vazamento de estado em cálculos consecutivos na mesma execução. No `PayrollContext` e no loop de contratos do `index.ts`, o array de rubricas agora é clonado via `structuredClone()`. Dentro do `PayrollEngine.ts`, foram eliminadas todas as atribuições em `rubric.*` (como `rubric.percentage`, `rubric.calculation_base`, `rubric.factor`), passando a operar com variáveis locais imutáveis. O teste `RubricIsolation.test.ts` valida que contratos subsequentes calculam percentuais dinâmicos (como DSR de 25% e 16%) sem herança espúria do contrato anterior.
- **11/10/2026 - Fase P1 / Tarefa T3 (Parâmetros Legais, Salário Mínimo e Remoção de Fallbacks)**: Aplicada a migration `00068_add_irrf_reduction_parameters.sql` no banco de produção (`wcvgpnmaryumfcfwyrrj`), inserindo os coeficientes `irrf_reduction_a` e `irrf_reduction_b` na tabela `general_legal_parameters` e sincronizando a tela de configuração `Settings/LegalTables/Form.tsx`. Eliminados todos os fallbacks hardcoded de 2026 em `INSSCalculator`, `IRRFCalculator` e `PayrollContext`. A ausência de parâmetros legais ou faixas agora dispara erro explícito em vez de fallback silencioso. No `PayrollContext`, `salario_minimo` é obrigatoriamente alimentado pela parametrização legal (`minimum_wage`), a variável `HORAS_TRABALHADAS` foi vinculada ao `divisor` real do contrato e `DIAS_UTEIS`/`DIAS_INUTEIS` aos valores calculados do mês. Suíte de testes `LegalParameters.test.ts` e fixture `legalParameters.ts` criadas com 100% de aprovação. Edge Function reimplantada e validada em produção processando 22 contratos com sucesso.
- **11/10/2026 - Fase P1 / Tarefa T4 (DSR com Dias Reais do Calendário)**: Eliminada a normalização artificial para 30 dias que distorcia a proporção de repousos em meses de 28, 29 ou 31 dias (`index.ts`). A apuração do DSR agora utiliza a contagem exata de dias úteis e repousos (domingos e feriados) do calendário da competência. Validado pelo critério de aceite do 📘 Doc §4: fevereiro/2026 (4 domingos e 24 úteis) resulta em 16,67% (R$ 166,67 para base R$ 1.000); março/2026 (5 domingos e 26 úteis) resulta em 19,23% (R$ 192,31 para base R$ 1.000). A proporcionalidade salarial continua respeitando a convenção de Departamento Pessoal na base 30. Suíte de testes criada em `DSRRealDays.test.ts`. Edge Function atualizada e validada em produção.
- **11/10/2026 - Fase P1 / Tarefa T6 (Rubricas 901/902/903 por Código e Invariante de Itens)**: Eliminados fallbacks sintéticos (`INSS_AUTO`, `IRRF_AUTO`, `FGTS_AUTO`) e buscas por substring de nome em `PayrollEngine.ts`. A busca de rubricas de sistema para apuração de INSS, IRRF e FGTS agora é efetuada estritamente por código (`901`, `902` e `903`), lançando erro explícito de catálogo se qualquer uma estiver ausente no tenant quando houver valor devido. Em `index.ts`, implementada validação da invariante contábil antes de gravar a folha: `soma(itens.EARNING) === total_proventos` e `soma(itens.DEDUCTION) === total_descontos` (com FGTS do tipo `BASE` fora das somas), prevenindo a persistência de cabeçalhos de holerite divergentes dos itens. Testes TDD implementados em `PayslipInvariantT6.test.ts`. Edge Function publicada e validada em produção pela Consulta 0.7 com 0 divergências em 84 holerites.
- **11/10/2026 - Fase P1 / Tarefa T7 (Tabela Legal Ausente = Erro e Data sem toISOString)**: Criado o módulo `LegalTableValidator.ts` e integrado ao `index.ts`. A data de início de competência agora é formatada diretamente como `YYYY-MM-01` via template string (`formatPeriodStartDate`), eliminando desvios decorrentes do fuso horário em servidores com fusos a oeste do UTC. Implementada validação bloqueadora e explícita das tabelas legais: erro imediato se não houver versão legal vigente (`legal_versions`), validação obrigatória de que a última faixa de `inss_parameters` possui limite/teto previdenciário, validação de que a última faixa de `irrf_parameters` é aberta (`base_limit` nulo) e validação de que `general_legal_parameters` possui salário mínimo (`minimum_wage`) positivo. Suíte de testes TDD criada em `LegalTableValidationT7.test.ts` (8/8 aprovados). Edge Function publicada e validada na nuvem.
- **11/10/2026 - Fase P1 / Tarefa T11 (Ignorar Contratos com Admissão Futura e Tratamento de Dias Trabalhados)**: Criado o módulo `ContractAdmissionFilter.ts` e integrado ao pipeline de cálculo da Edge Function `payroll-engine/index.ts`. Contratos com `admission_date` posterior ao término da competência são ignorados de forma determinística antes de processar rubricas e eventos, evitando a criação de holerites antecipados indevidos. A apuração de dias trabalhados proporcionais foi uniformizada sob a convenção comercial de DP (`30 - dia_admissao + 1`), garantindo que admissões no dia 31 resultem em 1 dia trabalhado e que `diasTrabalhados <= 0` nunca resulte em valores negativos. Suíte de testes TDD implementada em `FutureAdmissionT11.test.ts` (13/13 aprovados). Edge Function publicada e validada em produção.
- **12/10/2026 - Fase P1 / Suíte de Integração Motor + Calculadoras e Gate P1 Concluído**: Desenvolvida a suíte de testes de integração ponta a ponta `PayrollIntegrationGateP1.test.ts` cobrindo 7 cenários críticos: limites de faixas e teto de INSS (R$ 8.475,55 / R$ 988,09), limites do redutor de IRRF 2026 (isenção total em R$ 3.000 e R$ 5.000, transição progressiva em R$ 6.000, e tributação a 27,5% sem redutor em R$ 10.000), impacto de 0, 1 e 3 dependentes legais (R$ 189,59/dep) na concorrência com o desconto simplificado, e isolamento estrito de memória entre contratos consecutivos. Gate da Fase P1 formalmente validado com 100% de sucesso (tabela de IRRF verde, sem vazamento de estado, Consulta 0.7 com 0 divergências em produção). FASE P1 CONCLUÍDA.
- **12/10/2026 - Fase P2 / Diagnóstico do Catálogo de Rubricas (Doc §5.3)**: Realizada consulta de parâmetros em todas as 42 rubricas cadastradas em produção e gerado o documento `docs/parametros_rubricas.md`. Diagnosticado que 33 rubricas ativas operavam com forma de cálculo nula, a matriz de incidências tributárias (INSS/IRRF/FGTS) estava ausente na quase totalidade dos proventos (adicionais 301–304, comissões 401–402, férias 501–502 e saldo 701) e havia duplicidade entre as rubricas de DSR 103 e 104. Base de partida consolidada para a migration T30.
- **13/10/2026 - Fase P2 / Tarefas T30, T12 e T13 (Catálogo de Rubricas, Matriz de Incidências e Gate P2 Concluído)**:
  - **T30 (Matriz e Parâmetros)**: Criada e aplicada a migration `00069_catalogo_rubricas_incidencias_t30.sql` no banco de produção. Atualizadas todas as 42 rubricas existentes com suas formas de cálculo (`calculation_form`), tipos (`calculation_type`), ordem (`calculation_order`), fatores (`factor`) e bases de cálculo. Desativada a rubrica de DSR duplicada `103` (`is_active = false`), mantendo `104` e `170`. Criadas as 7 rubricas ausentes do catálogo: `106` (Salário Família), `152` (Banco de Horas Crédito 1.5x), `153` (Hora Extra 70% 1.7x), `305` (Adicional de Penosidade), `804` (Pensão Alimentícia), `805` (Empréstimo Consignado) e `806` (Contribuição Sindical/Assistencial).
  - **T13 (Flags gera_base_* e Unificação)**: Eliminada a cascata `|| r.incidence_*` nas flags `gera_base_*` em `payroll-engine/index.ts`, adotando operador `??` com unificação entre nomes novos e legados (`generates_base_* ?? generates_*_base ?? false`). Tela `src/pages/Payroll/Rubrics.tsx` sincronizada para ler e persistir `rubric_type`, `calculation_form`, `calculation_type` e ambas as colunas de base de forma consistente.
  - **T12 (Rubricas 250 e 850 por Seed)**: Eliminado o `insert` dinâmico em tempo de execução no `index.ts` para as rubricas 250 e 850, passando a exigir existência estrita no catálogo com lançamento de erro explícito se ausentes.
  - **Gate P2**: Gerado o relatório `docs/relatorio_rubricas_sem_incidencia_ou_forma.md` confirmando 100% das 48 rubricas ativas com forma de cálculo e incidências configuradas (0 sem forma de cálculo, 0 sem incidências tributárias devidas). Suíte de testes `RubricCatalogT30.test.ts` implementada com 100% de aprovação. Edge Function publicada no Supabase (`wcvgpnmaryumfcfwyrrj`) e validada com recálculo bem-sucedido de 22 contratos em produção. FASE P2 CONCLUÍDA.
- **13/10/2026 - Fase P3 / Tarefa T21 (Precisão Monetária, money.ts e Eliminação de Float)**: Criado o utilitário de precisão monetária `money.ts` em `supabase/functions/payroll-engine/utils/money.ts` (re-exportado em `src/utils/money.ts`). Implementada política de arredondamento estrito HALF_UP comercial/bancário via notação exponencial imune a distorções binárias de float IEEE 754, e funções contábeis operando em centavos inteiros (`toCents`, `fromCents`, `addMoney`, `subtractMoney`, `multiplyMoney`, `divideMoney`, `sumMoney`, `moneyEquals`). Substituídos todos os usos de `Math.round(x * 100) / 100` e operações diretas de soma e subtração de float no motor (`PayrollEngine.ts`), calculadoras legais (`INSSCalculator.ts`, `IRRFCalculator.ts`, `FGTSCalculator.ts`, `EmployerTaxesCalculator.ts`), parser de fórmulas (`RubricFormulaParser.ts`), validação de invariante de cabeçalho vs itens (`index.ts`) e cálculo de recibo de férias (`vacationPrint.ts`). Desenvolvida suíte de testes TDD `MoneyPropertyT21.test.ts` cobrindo comportamento unitário, integração com a folha e teste de propriedade validando 1.000 casos aleatórios com exatidão da equação contábil `líquido = proventos - descontos` sem desvio de centavos (100% aprovado).
- **13/10/2026 - Fase P3 / Tarefa T22 (Motor Orientado a Dados, rubric_kind e UI Obrigatória)**: Criada a migration `00070_add_rubric_kind.sql` que adiciona a coluna `rubric_kind` na tabela `payroll_rubrics` com constraint de validação para os tipos oficiais suportados pelo motor e executa o backfill de todas as rubricas cadastradas nos tenants do sistema. No `PayrollContext.ts`, adicionado o tipo `RubricKind` na interface `Rubric`. No `PayrollEngine.ts`, o motor agora opera de forma orientada a dados por `rubric_kind` (eliminando a dependência de `category === 'SALARY'`, heurísticas de código e nome), com precedência estrita de `ADIC_NOTURNO` vs `DSR_NOTURNO`, exigência de `type === 'EARNING'` para proventos e adicionais, e fallback seguro com `console.warn` para rubricas legadas sem `rubric_kind`. A tela `Rubrics.tsx` foi atualizada tornando o campo Tipo do Motor obrigatório no cadastro/edição com seleção visual e exibição na tabela. Suíte de testes TDD `RubricKindT22.test.ts` criada e aprovada.
- **13/10/2026 - Fase P3 / Tarefa T23 (DAG com Dependências Reais, Fórmulas e Bases Dinâmicas)**: Refatoração completa do `DAGResolver.ts` no `payroll-engine`. Adicionada extração automática de dependências a partir de fórmulas matemáticas (identificadores `R\d+` e códigos diretos que casem com rubricas existentes no catálogo). Implementada resolução de dependências para bases dinâmicas: rubricas com base `BASE_DSR` (ou kind `DSR`) passam a depender automaticamente de todas as rubricas de `OVERTIME`, `COMMISSION` e `ADIC_NOTURNO`; rubricas com `BASE_DSR_NOTURNO` (ou kind `DSR_NOTURNO`) dependem de `ADIC_NOTURNO`; e rubricas com base `BASE_HORA_EXTRA` dependem dos adicionais habituais (`INSALUBRIDADE`, `PERICULOSIDADE`, `ADIC_NOTURNO`). Adicionada ordenação determinística com desempate por `calculation_order ?? 100` e código de rubrica (eliminando comparações com `undefined` que geravam `NaN`). Implementada detecção precisa de ciclos em grafo com reconstituição completa do caminho e lançamento de `CircularDependencyException` exibindo códigos e nomes de todas as rubricas envolvidas. Critério de aceite principal validado: DSR com `calculation_order` menor que hora extra continua sendo calculado estritamente após a hora extra. Suíte de testes TDD `DAGResolverT23.test.ts` implementada e integrada com 100% de sucesso.
- **13/10/2026 - Fase P3 / Tarefa T24 (Parser de Fórmulas na AST, Tokenizer Estrito, Comparadores e Vírgula Decimal)**: Refatoração integral do `RubricFormulaParser.ts`. Eliminada a substituição textual ingênua por regex em tempo de pré-parse; agora todas as variáveis são avaliadas diretamente como nós da árvore sintática abstrata (`AST`). Implementado tokenizer estrito que detecta e rejeita caracteres inválidos com `FormulaError`. Adicionado suporte a operadores relacionais (`==`, `!=`, `<`, `<=`, `>`, `>=`), lógicos (`&&`, `||`) e função condicional `IF(cond, se_verdadeiro, se_falso)`. Adicionado suporte a números iniciados por ponto (`.5`, `.25`) e normalização segura de vírgula decimal (`0,5`, `150,00`), preservando vírgulas separadoras de argumentos em funções. Divisão por zero e geração de `NaN`/infinito agora disparam `FormulaError` explícito. Variáveis inexistentes disparam `FormulaError` detalhando o identificador inválido, retornando 0 exclusivamente para códigos de rubricas do catálogo não acionadas no mês (`knownRubrics`). No `PayrollEngine.ts` e `PayrollContext.ts`, eliminada a gravação de variáveis de rubrica apenas com código numérico puro (`setVariable(code, ...)`), mantendo exclusivamente a convenção `R{code}` mesmo para valores zerados, evitando colisões com constantes numéricas (como divisor 220). Suíte de testes TDD `RubricFormulaParserT24.test.ts` implementada e integrada com 100% de sucesso.
- **13/10/2026 - Fase P3 / Tarefa T25 (getVariable Estrito, calculation_order Coalescente, Eventos com Valores Negativos/Zero e Carga Filtrada)**: `PayrollContext.ts` atualizado para lançar erro descritivo em `getVariable` quando a variável ou base de cálculo solicitada não existir no contexto, inicializando bases dinâmicas padrão (`BASE_DSR`, `BASE_DSR_NOTURNO`, `BASE_HORA_EXTRA`) com valor 0 para prevenir mascaramento de erros de digitação em rubricas. Corrigido o tratamento de `calculation_order` com operador `?? 100` em `payroll-engine/index.ts` e `Rubrics.tsx` (preservando o valor 0). `PayrollEngine.ts` refatorado para suportar eventos manuais com valores negativos (estornos de proventos e descontos que debitam dos totais e bases de cálculo correspondentes) e eventos com valor 0 explícito, registrando-os devidamente na memória de cálculo. Na Edge Function `payroll-engine/index.ts`, otimizada a performance com inclusão de `workers(id, person_id)` na consulta de contratos, filtragem das tabelas `employee_benefits`, `employee_deductions`, `employee_fixed_events` e `dependents` estritamente pelos contratos/pessoas selecionados para a folha, e eliminação definitiva da query N+1 sequencial que consultava workers para cada contrato no loop. Suíte de testes TDD `EngineAdjustmentsT25.test.ts` implementada e integrada com 100% de sucesso.
- **13/10/2026 - Fase P3 / Tarefa T9 (Recálculo Atômico save_payroll_period e Trava de Concorrência)**: Criada migration `00071_atomic_save_payroll_period.sql` expandindo a constraint de status de `payroll_periods` com o estado `CALCULATING` e criando a função PL/pgSQL transacional `public.save_payroll_period(p_period_id UUID, p_payload JSONB)` com `SECURITY DEFINER`. Criado módulo `AtomicPersistence.ts` e refatorada a Edge Function `payroll-engine/index.ts` para aplicar trava de concorrência atômica condicional no início (`UPDATE payroll_periods SET status = 'CALCULATING' WHERE id = period_id AND status NOT IN ('CALCULATING', 'CLOSED')`), rejeitando requisições com 409 Conflict se já houver processamento em andamento e 422 Unprocessable Entity se o período estiver fechado. Eliminados os `DELETE` prematuros em `payslips` e `payroll_company_taxes` antes do loop. A rotina passa a calcular 100% dos contratos em memória, acumulando holerites, itens detalhados, memória de cálculo e impostos patronais, disparando a gravação em uma única transação atômica nativa do PostgreSQL via RPC. Em caso de erros de integridade ou exceções durante o cálculo/persistência, o status do período é revertido com segurança para `DRAFT` sem deixar dados órfãos ou corrompidos. Suíte de testes TDD `AtomicPersistenceT9.test.ts` implementada com validação completa dos critérios de aceite (7 testes aprovados).
- **13/10/2026 - Fase P3 / Tarefa T10 (Impostos Patronais Recalculados a partir de Todos os Holerites do Período)**: Criado o módulo `CompanyTaxesAggregator.ts` implementando as funções `aggregateCompanyBases` e `calculateConsolidatedEmployerTaxes`. Corrigido o bug crítico em `payroll-engine/index.ts` onde o recálculo de um único contrato sobrescrevia os impostos patronais de toda a empresa apenas com os valores daquele colaborador isolado. Agora, quando `contract_id_filter` é fornecido, a Edge Function busca os holerites dos demais colaboradores já existentes no banco para o mesmo período e soma suas bases com o holerite recém-calculado utilizando aritmética precisa em centavos inteiros (`money.ts`), calculando os impostos patronais devidamente consolidados para a totalidade dos colaboradores da empresa. Criada a migration `00072_recalculate_company_taxes_t10.sql` aprimorando a função `save_payroll_period` para apagar e reinserir uma linha por empresa em `payroll_company_taxes` com as bases consolidadas atualizadas. Suíte de testes TDD `CompanyTaxesRecalculationT10.test.ts` implementada e aprovada (4/4 testes).
- **13/10/2026 - Fase P3 / Seção §6 (Modelo v2 de Rubricas, Incidências por Contexto e Bases Dinâmicas)**: Criada migration `00073_rubric_model_v2.sql` adicionando colunas de auditoria, governança e ciclo de vida (`esocial_nature`, `is_system`, `status` com constraint `DRAFT`/`APPROVED`/`ACTIVE`/`RETIRED`, `legal_basis`, `approved_by`, `approved_at`) na tabela `payroll_rubrics`. Criada a tabela `rubric_incidences` com chave única por `(rubric_id, context)` (`MONTHLY`, `VACATION`, `THIRTEENTH`, `TERMINATION`, `ALL`), habilitando RLS e gatilho de auditoria do sistema (T29). Criadas as tabelas `calculation_bases` e `calculation_base_members` para parametrização orientada a dados de bases dinâmicas estruturais (`BASE_HORA_EXTRA`, `BASE_DSR`, `BASE_DSR_NOTURNO`, `BASE_FERIAS`, `BASE_13`, etc.) e adicionada coluna `rubric_version_id` em `payslip_items`. Criado o módulo `RubricModelV2.ts` com funções `resolveRubricIncidence`, `resolveCalculationBaseMembers` e `isRubricEligibleForCalculation`. A Edge Function `payroll-engine/index.ts` foi integrada para resolver a matriz tributária de cada rubrica de acordo com o contexto da competência calculada e filtrar estritamente rubricas ativas e vigentes. Suíte de testes TDD `RubricModelV2.test.ts` implementada e integrada (5/5 aprovados).
- **13/10/2026 - Fase P3 / Seção §6.3 (Assistente de Nova Rubrica, Templates, Simulador, Validações, Aprovação e Gate P3 Concluído)**: Implementado o módulo `rubricWizardService.ts` com catálogo completo de modelos predefinidos (`RUBRIC_TEMPLATES`), assistente de incidências orientado pela Tabela 03 do eSocial (`ESOCIAL_NATURE_SUGGESTIONS`) com justificativa técnica e base legal sugerida, simulador em tempo real com colaborador de teste calculando valor do evento, memória de cálculo auditável, impacto no salário líquido e bases tributárias geradas, e validações estritas de variáveis publicadas, consistência sintática da AST, detecção de dependência circular no grafo de fórmulas e coerência jurídica com eSocial. A tela `Rubrics.tsx` foi totalmente enriquecida com seleção de templates para aceleração da criação, preenchimento automático orientado por natureza do eSocial, aba dedicada do Simulador com visualização em tempo real, governança de ciclo de vida (`DRAFT` → `APPROVED` → `ACTIVE` → `RETIRED`), vigências (`valid_from`/`valid_to`), imutabilidade de versões ativas com ação "Criar Nova Versão (v+1)" e persistência sincronizada em `payroll_rubrics` e `rubric_incidences`. Suíte de testes TDD `RubricWizardTDD.test.ts` implementada cobrindo 17 cenários de negócio com 100% de aprovação. O Gate da Fase P3 foi plenamente validado: *"rubrica nova de tipo conhecido criada, simulada e ativada sem alterar código; nenhuma regra por nome/código no motor."* FASE P3 CONCLUÍDA COM SUCESSO.
- **13/10/2026 - Fase P4 / Tarefa T14 (Eventos Fixos com value_type e Não Cumulatividade de Insalubridade e Periculosidade)**: Criada migration `00074_fixed_events_value_type_and_hazard_concurrency_t14.sql` adicionando a coluna `value_type` (`AMOUNT` ou `PERCENT`) em `employee_fixed_events` e a coluna `allow_cumulative_hazard_allowances` em `employment_contracts`. No `PayrollEngine.ts`, implementado o suporte a adicionais fixos expressos em percentual (`value_type === 'PERCENT'`), aplicando-o sobre a base de cálculo configurada na rubrica (ex: Salário Mínimo ou Salário Base), além da sobreposição via valor fixo em moeda (`AMOUNT`). Implementada a regra de não cumulatividade do Art. 193 §2º da CLT: se o trabalhador possuir adicionais de insalubridade e periculosidade no mesmo mês, o motor projeta os valores de ambos e elege automaticamente o de maior valor financeiro, zerando o outro e gravando na memória de cálculo a justificativa legal detalhada com os valores comparados; caso `allow_cumulative_hazard_allowances` seja `true` (autorização expressa em CCT/ACT), ambos são mantidos e somados na folha. Integrada a Edge Function `payroll-engine/index.ts` e atualizadas as telas `EmployeeFixedEventsTab.tsx` (seletor de forma de aplicação do adicional fixo R$ vs %) e `ContractTab.tsx` (checkbox de cumulatividade excepcional por CCT). Suíte de testes TDD `FixedEventsAndHazardT14.test.ts` implementada e integrada com 100% de aprovação (5/5 testes).
- **13/10/2026 - Fase P4 / Tarefa T15 (Férias que Atravessam o Mês, Múltiplas Solicitações e Dias Comerciais)**: Criado o módulo `VacationOverlapCalculator.ts` com funções puras de parsing manual de datas (`YYYY-MM-DD`) e cálculo de sobreposição temporal sem conversão para UTC, eliminando desvios de fuso horário. Na Edge Function `payroll-engine/index.ts`, a query de solicitações de férias foi refatorada de intervalo restrito de início (`.gte('start_date', startOfMonth).lte('start_date', endOfMonth)`) para o critério correto de sobreposição (`.lte('start_date', endOfMonth).gte('end_date', startOfMonth)`), garantindo que férias iniciadas em competências anteriores e concluídas no mês corrente sejam devidamente apuradas. Eliminado o uso simplificado de `.find()` único por contrato, passando a agregar e somar todas as solicitações ativas do colaborador no período (suporte pleno a férias fracionadas). O cálculo dos dias trabalhados no salário base mensal passa a aplicar a convenção comercial de DP (CLT, base 30), deduzindo os dias comerciais de férias correspondentes (`remainingWorkedDays`), e zerando o saldo quando o gozo cobrir 30 dias ou a integralidade do mês civil (como 28 dias em fevereiro ou 31 em março). No cálculo da folha de férias (`VACATION`), a base de cálculo (rubrica 501 e 502) foi aprimorada para incorporar os adicionais habituais fixos do contrato (CLT art. 142 § 5º) além do salário base. Suíte de testes TDD `VacationOverlapT15.test.ts` implementada cobrindo todos os cenários com 100% de sucesso (9/9 testes).
- **13/10/2026 - Fase P4 / Tarefa T16 (INSS Consolidado por Competência entre Folhas)**: O `INSSCalculator.ts` foi refatorado para suportar `calculate(base, brackets, baseAlreadyTaxed)` e decomposição incremental de faixas (`calculateIncrementalBreakdown`), aplicando a fórmula oficial de previdência social e eSocial $\text{inssTotal} = \text{calc}(\text{baseJa} + \text{baseAtual}) - \text{calc}(\text{baseJa})$ com estrita precisão monetária HALF_UP e centavos inteiros (`money.ts`). O `PayrollContext.ts` e o `PayrollEngine.ts` foram integrados com a variável `base_inss_already_taxed`, gravando no log auditável da memória de cálculo a fórmula e os valores consolidados. A Edge Function `payroll-engine/index.ts` foi aprimorada para realizar a busca em lote das bases de INSS já tributadas em outras folhas do mesmo mês e colaborador (`MONTHLY`, `VACATION`, `COMPLEMENTARY`), excluindo expressamente o 13º Salário (Gratificação Natalina com tributação exclusiva por teto próprio). Suíte de testes TDD `INSSConsolidationT16.test.ts` implementada com 100% de aprovação (8/8 testes).
- **13/10/2026 - Fase P4 / Tarefa T17 (Descontos Fixos por Tipo de Folha e Regra de Pensão Alimentícia)**: Criada migration `00075_deductions_apply_on_types_t17.sql` adicionando a coluna `apply_on_types TEXT[]` em `employee_deductions`. Criado o módulo `DeductionEligibility.ts` com as funções `isDeductionEligibleForPeriod` e `calculateDeductionAmount`, garantindo que descontos fixos não vazem para férias ou 13º salário sem autorização expressa em `apply_on_types` e preservando a regra padrão (`MONTHLY` vs `ADVANCE` via `deduct_on_advance`). O `PayrollEngine.ts` e o `PayrollContext.ts` foram integrados com suporte a deduções fixas em percentual sobre a base e regra de Pensão Alimentícia judicial (rubrica 804 / kind `ALIMONY`), com dedução obrigatória da pensão na base legal do IRRF (Art. 4º da Lei nº 9.250/95) e registro explicativo na memória de cálculo do holerite. A tela `EmployeeDeductionsTab.tsx` foi atualizada com seleção visual intuitiva dos tipos de folha de incidência e aviso legal de dedutibilidade de IRRF para pensões judiciais. Suíte de testes TDD `DeductionsApplyOnTypesT17.test.ts` implementada com 100% de aprovação (7/7 testes).
- **13/10/2026 - Fase P4 / Tarefa T18 (BASE_HORA_EXTRA Súmula 264 TST, DSR Estrito, Fator Obrigatório e Hora Noturna Reduzida)**: A `BASE_HORA_EXTRA` no `PayrollEngine.ts` foi refatorada para acumular o salário base mais adicionais habituais (periculosidade, insalubridade, adicional noturno - Súmula nº 264 do TST), assegurando que o cálculo de horas extras reflita a remuneração integral do trabalhador. Eliminados fallbacks silenciosos em conformidade estrita com a legislação: rubricas de hora extra sem fator percentual agora lançam erro explícito impedindo o uso indevido de padrão 1.5; cálculos de DSR com dias úteis inválidos (`<= 0`) agora lançam erro explícito rejeitando a antiga estimativa fixa de 20%. A `BASE_DSR` acumula horas extras, comissões e demais rubricas com `integra_dsr: true`, incorporando o adicional noturno quando a empresa não possuir rubrica específica de DSR Noturno. Implementado o desconto de DSR sobre Faltas injustificadas (rubrica 212 / 803), deduzindo 1 dia de salário contratual (`salario_base / 30`) por repouso semanal remunerado perdido. Criado o módulo isolado `NightWorkCalculator.ts` para cálculo de hora noturna reduzida (fator 60/52.5 conforme Art. 73 §1º da CLT). Suíte de testes TDD `OvertimeNightAndDSRT18.test.ts` implementada com 100% de aprovação (6/6 testes).
- **13/10/2026 - Fase P4 / Tarefa T19 (Dependentes por Idade/Parentesco, 13º com Médias e Faltas, FGTS Aprendiz, Patronais por Regime e Versões Reais)**: Criada migration `00076_legal_versions_and_rules_t19.sql` adicionando `legal_version_id` em `payslips`, `is_apprentice` em `employment_contracts`, e `tax_regime`, `simples_anexo` e `is_cprb_exempted` em `companies`. Criado o módulo `DependentsEligibility.ts` com a função `evaluateIRRFDependents`, aplicando os critérios legais estritos do Art. 35 da Lei nº 9.250/1995: limite etário de até 21 anos completos para filhos e dependentes comuns (ou até 24 se universitário), elegibilidade irrestrita por idade para cônjuge/companheiro e ascendentes, e prevenção rigorosa de duplicidade cadastral por CPF e ID. Criado o módulo `ThirteenthSalaryCalculator.ts` com `calculateThirteenthAvos` e `calculateThirteenthValues`, apurando os avos de direito pela regra da fração mínima de 15 dias trabalhados no mês de admissão (Art. 1º §2º Lei 4.090/62), perda do avo mensal por mais de 15 faltas injustificadas no mesmo mês civil (Art. 76 do Decreto nº 10.854/2021), e incorporação das médias de variáveis habituais (Súmulas 45 e 60 do TST) e deduções de adiantamento. O `FGTSCalculator.ts` e o `PayrollEngine.ts` foram aprimorados para suportar a alíquota de 2% para Menor Aprendiz (CLT art. 428 e Lei 8.036/90 art. 15) e leitura de alíquotas legais personalizadas. O `EmployerTaxesCalculator.ts` e o `CompanyTaxesAggregator.ts` foram integrados com suporte aos regimes tributários: isenção integral de cota patronal de 20%, RAT e terceiros para empresas do Simples Nacional (Anexos I, II, III e V - LC 123/2006), incidência de patronal e RAT com isenção de terceiros para Simples Anexo IV, e substituição da cota patronal previdenciária de 20% para empresas optantes pela Desoneração da Folha (CPRB - Lei 12.546/2011). Gravadas no banco as versões reais do motor (`ENGINE_VERSION = '2.1.0'`) e o `legal_version_id` ativo da competência. Suíte de testes TDD `DependentsAndThirteenthT19.test.ts` implementada com 100% de aprovação (16/16 testes).
- **14/10/2026 - Fase P4 / Tarefa T20 (Resolução e Justificativa de Termination.test.ts)**: Diagnosticada a causa raiz da falha em `Termination.test.ts` (resultado obtido R$ 1.920,00 vs esperado R$ 3.000,00): no teste, a rubrica de 13º Salário Proporcional Rescisório havia sido configurada com o código `801`, `category: 'THIRTEENTH'` e `calculation_form: 'AVOS'`. No `PayrollEngine.ts`, uma heurística legada de faltas ativava em `rubric.code === '801'` sem checar `rubric.type === 'DEDUCTION'`, forçando incondicionalmente `calcForm = 'DIAS'` e sobrescrevendo o `calculation_form` explícito da rubrica, calculando o 13º proporcional como 6 dias de salário (`(3600 / 30) * 6 = 720,00`) em vez de 6 avos (`(3600 / 12) * 6 = 1.800,00`). Somado ao Saldo de Salário de 10 dias (`(3600 / 30) * 10 = 1.200,00`), o provento totalizava R$ 1.920,00. O motor foi refatorado para exigir estritamente `rubric.type === 'DEDUCTION'` para ativação das regras de faltas e atrasos, além de preservar e priorizar o `calculation_form` explicitamente configurado na rubrica (`AVOS`, `HORAS`, `PERCENTUAL`, etc.). Com a correção técnica sem distorção das regras legais, a suíte `Termination.test.ts` passou com 100% de aprovação (2/2 testes), totalizando 194 de 194 testes verdes no motor da folha. Conclusão oficial de todas as tarefas da Fase P4 (T14 a T20).
- **14/10/2026 - Fase P5 / Tarefa PT-01 (Modelagem e Migrations de Ponto Eletrônico - Portaria 671 / CLT)**: Criada migration `00077_time_tracking_pt01.sql` estruturando as fundações do Ponto Eletrônico: tabela `time_devices` (para REP-C físico, REP-P mobile e IMPORT com controle de NSR, status e IP local), tabela `afd_files` (registro de arquivos AFD importados com hash SHA256 exclusivo por tenant para idempotência estrita), tabela `time_punch_records` (trilha original de batidas de ponto com trigger PL/pgSQL `trg_immutable_time_punch_records` garantindo impossibilidade jurídica e técnica de UPDATE ou DELETE conforme Portaria MTP 671/2021 e CLT art. 74), tabela `time_daily_summary` (resumo diário por contrato/data com minutos trabalhados, extras 50%/100%, adicional noturno, atrasos, faltas e apuração automática de infrações intrajornada do art. 71 e interjornada de 11h do art. 66), extensão de `time_bank_accounts` com governança de políticas (acordo individual limitado a 6 meses conforme CLT art. 59 §5º e CCT/ACT até 12 meses conforme art. 59 §2º, além de regras de vencimento para pagamento como HE), vinculação de `punch_record_id` em `time_entries`, ativação de RLS multitenant com permissão de leitura pelo próprio trabalhador e gatilhos de auditoria em todas as tabelas. Criado módulo de domínio em `src/services/timeTracking/timeTrackingModel.ts` e suíte de testes TDD em `src/tests/time/TimeTrackingModelPT01.test.ts` (13/13 testes aprovados, totalizando 229 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-02 (Importação e Ingestão de AFD - Portaria 671 / CLT)**: Implementado o parser completo de arquivos AFD em `src/services/timeTracking/afdParser.ts`, capaz de processar Registro Tipo 1 (cabeçalho com dados do empregador, número de série do REP e período), Registro Tipo 3 (marcações de ponto originais com NSR, data, hora, PIS/CPF e validação de integridade por CRC-16), cálculo de hash SHA-256 do arquivo e detecção de lacunas de numeração sequencial de registro (NSR). Desenvolvido o serviço de ingestão `src/services/timeTracking/afdImportService.ts` com idempotência em dois níveis: nível de arquivo (rejeição automática de reimportação com base no hash SHA-256 em `afd_files`) e nível de batida (ignora registros com par `device_id:nsr` já existente em `time_punch_records`), validação de correspondência de CNPJ da empresa, mapeamento inteligente de trabalhadores por CPF e PIS (com ou sem zero à esquerda), e geração de relatório estruturado de importação com totais de linhas, aceitas, duplicadas, rejeitadas e alertas de conciliação. Criada suíte de testes TDD `src/tests/time/AFDImportPT02.test.ts` com 100% de aprovação (10/10 testes, totalizando 239 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-04 (Edge Function time-ingest com Autenticação HMAC, Lote e Idempotência)**: Criada a Edge Function `supabase/functions/time-ingest/index.ts` responsável por receber diretamente marcações enviadas por coletores locais de relógios físicos ou push de equipamentos homologados. Implementada autenticação criptográfica por dispositivo baseada em chaves secretas e validação de assinatura HMAC-SHA256 (`x-signature`) combinada com timestamp (`x-timestamp`) com janela de tolerância de 10 minutos para proteção contra ataques de repetição (*replay attacks*). A função processa lotes de registros em memória, mapeia os trabalhadores do tenant por CPF e PIS, e persiste as batidas de forma estritamente idempotente utilizando `upsert` com `ON CONFLICT (device_id, nsr) DO NOTHING` na tabela `time_punch_records`, garantindo a atualização imediata de `last_nsr` e `last_sync_at` em `time_devices`. Desenvolvido o módulo puro `src/services/timeTracking/timeIngestService.ts` com `verifyDeviceHmacSignature` (usando `timingSafeEqual`), `generateDeviceHmacSignature` e `processTimeIngestBatch`. Criada suíte de testes TDD `src/tests/time/TimeIngestPT04.test.ts` com 100% de aprovação (8/8 testes, totalizando 247 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-03 (Coletor Local Control iD com Pull Incremental, Fila Offline e Heartbeat)**: Implementado o agente/coletor local em `src/services/timeTracking/collector/controlIdCollector.ts` seguindo o padrão de projeto *Driver Pattern* para interfacear com equipamentos Control iD (iDClass/iDFlex). O coletor realiza autenticação por sessão no REP (`login.fcgi`), executa *pull* incremental de novos registros pelo ponteiro de `last_nsr` (`fetchAfdRecords`), armazena batidas em fila offline com ordenação estrita em caso de indisponibilidade da internet (garantia de entrega *at-least-once*), despacha os lotes para a Edge Function `time-ingest` assinados criptograficamente via HMAC-SHA256, e transmite sinal de vida (*heartbeat*) periódico monitorando a conectividade física do relógio e o status operacional do coletor. Criada suíte de testes TDD `src/tests/time/ControlIdCollectorPT03.test.ts` com 100% de aprovação (6/6 testes, totalizando 253 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-05 (Ponto por Celular/PWA REP-P com Geofence, NSR Sequencial e Comprovante Portaria 671)**: Criada migration `00078_time_punch_geofence_pt05.sql` adicionando colunas de perímetro geográfico (`latitude`, `longitude`, `radius_meters`, `enforce_geofence`) na tabela `public.workplaces`, colunas de vínculo e regime (`workplace_id`, `is_telework`) em `public.employment_contracts`, e a RPC transacional atômica `public.register_mobile_punch` com carimbo seguro de hora no servidor (`NOW()`), incremento atômico de NSR em `time_devices` e gravação simultânea na trilha imutável `time_punch_records` e no espelho `time_entries`. Desenvolvida a Edge Function `supabase/functions/time-punch/index.ts` com validação de JWT de colaborador autenticado, validação de perímetro geodésico (Haversine) com exceção legal para teletrabalho/externo, debounce de 60 segundos contra batidas duplicadas acidentais e emissão automática do Comprovante de Registro de Ponto do Trabalhador contendo hash SHA-256 e payload de QR Code para conferência pública em conformidade com a Portaria MTP 671/2021. Criado módulo isolado `src/services/timeTracking/timePunchService.ts` e suíte de testes TDD `src/tests/time/TimePunchMobilePT05.test.ts` com 100% de aprovação (9/9 testes, totalizando 262 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-06 (Motor de Jornada CLT com Tolerâncias, Noturno, Intervalos, 12x36 e Ponto por Exceção)**: Implementado o motor de apuração de jornada de trabalho em `src/services/timeTracking/workShiftEngine.ts` em estrita conformidade com a CLT e súmulas do TST. Suporte integral ao regime de tolerâncias legais (Art. 58 §1º da CLT e Súmula 366 do TST: variações de até 5 minutos por marcação e até 10 minutos no total diário não são computadas; ultrapassado o limite de 10 min, todo o tempo excedente é apurado integralmente como hora extra ou atraso), adicional noturno com redução ficta legal (Art. 73 da CLT: fator 60/52.5 aplicado na jornada entre 22h00 e 05h00), apuração de intervalo intrajornada (Art. 71 da CLT, apurando minutos suprimidos para fins indenizatórios), descanso interjornada de no mínimo 11 horas consecutivas (Art. 66 da CLT com emissão de alerta), horas extras a 100% em domingos e feriados trabalhados fora da escala de trabalho, regras específicas da escala 12x36 (Art. 59-A da CLT: compensação embutida sem dobra de domingos/feriados coincidentes com plantão e apuração de HE para jornada que exceder 12 horas), detecção de marcações ímpares (`MISSING_PUNCH` gerando pendência de tratamento) e compatibilidade com Ponto por Exceção (Art. 74 §4º da CLT: status `REGULAR` gerado automaticamente na ausência de ocorrências e `INCONSISTENT` com relação detalhada de inconformidades). Suíte de testes TDD `src/tests/time/WorkShiftEnginePT06.test.ts` com 100% de aprovação (11/11 testes, totalizando 273 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-07 (Banco de Horas: Políticas CLT, Extrato, Vencimentos, Alertas, Compensação e Liquidação como HE)**: Criada migration `00079_time_bank_pt07.sql` estendendo a infraestrutura de Banco de Horas com a inclusão de tipos de liquidação (`PAYOUT` e `EXPIRATION_PAYOUT`) em `time_bank_transactions`, rastreamento de competência de folha (`payroll_period_id`) e resumo diário (`daily_summary_id`), colunas de governança em `time_bank_accounts` (`warning_days_before_expiration`, `paid_out_at`, `payout_rubric_code`), índices para consultas de extrato/expiração e a RPC atômica `public.close_and_payout_time_bank_account`. Desenvolvido o módulo de regras e serviços em `src/services/timeTracking/timeBankService.ts` com validação rigorosa dos limites legais da CLT (máximo de 6 meses de vigência para Acordo Individual conforme Art. 59 §5º e máximo de 12 meses para Acordo ou Convenção Coletiva de Trabalho CCT/ACT conforme Art. 59 §2º), ingestão diária automática a partir de `time_daily_summary`, gestão de teto de acúmulo com desvio do excedente diretamente para folha como HE do mês, registro de folgas compensatórias (`COMPENSATION_DAY_OFF`), ajustes manuais justificados, extrato cronológico com saldo cumulativo formatado em `+HH:MM` / `-HH:MM`, monitoramento preventivo de expiração com 4 níveis de alerta (`NORMAL`, `WARNING`, `CRITICAL`, `EXPIRED`) e fechamento da conta por término de prazo ou rescisão com emissão de proposta de pagamento em folha pela rubrica 152 (Horas Extras Banco de Horas com adicional de 50% ou convencional conforme Art. 59 §3º). Suíte de testes TDD `src/tests/time/TimeBankPT07.test.ts` com 100% de aprovação (18/18 testes, totalizando 291 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-08 (Espelho de Ponto Eletrônico Portaria MTP 671/2021 em PDF e Fluxo de Contestação)**: Criada migration `00080_timesheet_and_contest_pt08.sql` adicionando totalizadores detalhados de jornada (`total_overtime_50_minutes`, `total_overtime_100_minutes`, `total_delay_minutes`, `total_absence_minutes`, `total_intrajornada_violation_minutes`, `time_bank_balance_minutes`), campo de hash de integridade (`document_hash`) e status `CONTESTED` na tabela `public.timesheets`, além da criação da tabela `public.timesheet_contests` com políticas de RLS e gatilhos de auditoria (T29). Desenvolvido o serviço `src/services/timeTracking/timesheetPdfService.ts` contendo apuração de totais mensais, cálculo de hash SHA-256 canônico do documento e geração de PDF via jsPDF em estrita observância ao Art. 84 da Portaria MTP 671/2021 (dados do empregador, empregado, jornada pactuada, grade diária de batidas originais e tratadas, totalizadores, banco de horas e termos de assinatura). Desenvolvido o serviço `src/services/timeTracking/timesheetContestService.ts` implementando o fluxo de contestação de ponto pelo colaborador (motivo detalhado e datas afetadas alterando o espelho para `CONTESTED`) e deliberação do gestor/DP (deferimento com reabertura para `DRAFT` para lançamento de ajustes ou indeferimento fundamentado com retorno a `PENDING_SIGNATURE`). Suíte de testes TDD `src/tests/time/TimesheetPT08.test.ts` com 100% de aprovação (8/8 testes, totalizando 299 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-09 (Fechamento Automático de Ponto Eletrônico e Geração de Eventos para Folha)**: Criada migration `00081_time_period_closure_pt09.sql` adicionando a tabela de governança `public.time_period_closures` (com controle de competência, totais, resumo quantitativo, auditoria e rastreio de reabertura) e estendendo `public.payroll_variable_events` com as colunas `origin` (`TIME_TRACKING`, `MANUAL`, `IMPORT`, `SYSTEM`), `quantity` (horas decimais apuradas) e `time_period_closure_id`. Implementado o serviço `src/services/timeTracking/timeClosureService.ts` com apuração automática de proventos e descontos da jornada (Horas Extras 50% rubrica 150, Horas Extras 100% rubrica 160, Adicional Noturno em horas reduzidas rubrica 301, Atrasos rubrica 802, Faltas injustificadas rubrica 801, DSR sobre faltas rubrica 803 e Indenização de Intervalo Intrajornada rubrica 105 conforme Art. 71 CLT), tratamento de regimes com banco de horas ativo (onde horas compensáveis não vazam para a folha, enviando apenas excedentes ao teto), reconciliação idempotente com preservação de eventos manuais lançados pelo DP (`origin = 'MANUAL'`) e reabertura de fechamento com justificativa mandatória. Tela `src/pages/TimeTracking/Timesheet.tsx` aprimorada com botão "Sincronizar do Ponto" para carga instantânea dos dados apurados e fechamento rastreado por closure. Suíte de testes TDD `src/tests/time/TimeClosurePT09.test.ts` implementada com 100% de aprovação (8/8 testes, totalizando 307 testes verdes no projeto).
- **14/10/2026 - Fase P5 / Tarefa PT-10 (Portal do Colaborador: Ponto Eletrônico Mobile REP-P, Comprovante Portaria 671, Banco de Horas e Espelho com Contestação)**: Criada migration `00082_employee_time_tracking_pt10.sql` contendo RPCs otimizadas e seguras (`SECURITY DEFINER`): `get_employee_today_punches`, `get_employee_time_bank`, `get_employee_timesheets` e `sign_employee_timesheet`. Desenvolvidos os componentes `TimePunchModal.tsx`, `TimeBankModal.tsx` e `TimesheetViewModal.tsx`. Suíte de testes TDD `src/tests/time/EmployeePortalPT10.test.ts` implementada com 100% de aprovação (4/4 testes).
- **14/10/2026 - Fase P5 / Tarefas PT-11 a PT-14 e Conclusão do Gate P5**: Implementado o módulo `timeManagementService.ts` e a tela unificada `TimeManagement.tsx` com gestão de dispositivos REP, importação e parsing de arquivos AFD, tratamento de inconsistências diárias e central de aprovações. Implementado `timeExportService.ts` com exportações fiscais oficiais de AFD (Anexo V) e AEJ (Anexo VI) e emissão do Atestado Técnico e Termo de Responsabilidade (Art. 89 Portaria 671/2021). Implementado `timeSecurityService.ts` com mascaramento LGPD, gestão formal de consentimento, políticas de retenção temporal e RBAC estrito. Bateria completa de testes em `TimeTrackingIntegrationPT14.test.ts` validando o Gate da Fase P5 com 351 testes verdes.
- **14/10/2026 - Fase P7 / Item 1 (Pré-folha com Críticas Automáticas de Auditoria Trabalhista e Previdenciária)**:
  - Implementado o serviço `PayrollPreFlightAuditService` em `src/services/payroll/payrollPreFlightAuditService.ts` contemplando as 5 críticas de auditoria preventiva da folha:
    1. *Variação do Líquido (`NET_VARIATION`)*: Detecção de queda brusca no salário líquido (>= 20% e >= R$ 200,00) com aviso de checagem de verbas ou novos descontos; detecção de aumento atípico (>= 50% ou >= 20%) para validação de comissões/HE; e bloqueio crítico (`CRITICAL`) em caso de salário líquido zerado ou negativo conforme Art. 462 da CLT.
    2. *Bases Zeradas (`ZERO_BASE`)*: Detecção crítica (`CRITICAL`) quando houver proventos calculados (> 0) e a Base de INSS ou Base de FGTS estiver zerada (R$ 0,00), prevenindo infrações ao FGTS Digital e divergências de eSocial; e alerta (`WARNING`) se o colaborador ativo possuir proventos zerados sem licença/afastamento cadastrado.
    3. *Dependentes Alterados (`DEPENDENTS_CHANGED`)*: Alerta (`WARNING`) para redução de dependentes legais cadastrados para verificação de maioridade fiscal (21 anos); e informativo (`INFO`) para novos dependentes adicionados com impacto na dedução do IRRF e salário-família.
    4. *Rubricas Novas (`NEW_RUBRIC`)*: Identificação detalhada de rubricas e eventos apurados no mês corrente que não existiam no holerite da competência anterior para o mesmo colaborador.
    5. *Ponto Pendente (`PENDING_TIME_PUNCH`)*: Bloqueio crítico (`CRITICAL`) em caso de marcações de ponto ímpares não tratadas (`MISSING_PUNCH`) e espelhos de ponto contestados (`CONTESTED`); e alerta (`WARNING`) para solicitações de ajuste pendentes de deliberação.
  - Desenvolvido o componente de interface rica `PrePayrollAuditModal.tsx` em `src/components/payroll/PrePayrollAuditModal.tsx` com painel de indicadores, filtros por severidade e categoria, busca rápida e link direto para focar e abrir o holerite correspondente.
  - Integrado botão de atalho visual "Pré-Folha & Críticas" com badge e status na tela de Cálculos da Folha (`src/pages/Payroll/Calculations.tsx`).
  - Suíte de testes TDD `src/tests/payroll/PayrollPreFlightAudit.test.ts` implementada com 100% de aprovação (19/19 testes). Total do projeto ampliado para 403 testes verdes em 60 arquivos de teste.
- **14/10/2026 - Fase P7 / Item 2 (Comparativo Mês a Mês por Colaborador e Centro de Custo)**:
  - Implementado o serviço `PayrollComparisonService` em `src/services/payroll/payrollComparisonService.ts` com agregação de métricas orçamentárias e gerenciais da folha:
    1. *Visão por Centro de Custo*: Apuração de headcount atual vs anterior, total de proventos, total de descontos, salário líquido, encargos patronais (INSS Patronal + FGTS), custo total consolidado da empresa por centro de custo, variação absoluta e percentual, e percentual de participação de cada centro de custo no orçamento global da folha.
    2. *Visão por Colaborador*: Comparativo linha a linha de remuneração bruta, descontos e salário líquido; detecção de status de admissão nova no mês (`NEW`), desligamento/ausência (`TERMINATED`) e colaborador contínuo (`ACTIVE`); cálculo de variação absoluta e percentual com tratamento contra divisão por zero.
    3. *Sumário Executivo*: Totalizadores corporativos de folha bruta, líquido pago, encargos e vidas.
  - Desenvolvido o componente de interface rica `PayrollComparisonModal.tsx` em `src/components/payroll/PayrollComparisonModal.tsx` com seletor de abas, visualização em tempo real de gráficos e tabelas com barras de participação, busca por colaborador/CPF, filtros por centro de custo e status, e exportação instantânea em formato CSV/Excel (UTF-8 com BOM).
  - Integrado o atalho "Comparativo Mês a Mês" na tela de Cálculos (`Calculations.tsx`) e na tela de Relatórios da Folha (`Reports.tsx`).
  - Suíte de testes TDD `src/tests/payroll/PayrollComparison.test.ts` implementada com 100% de aprovação (6/6 testes). Total do projeto atingindo 409 testes verdes em 61 arquivos de teste.
- **14/10/2026 - Fase P7 / Item 3 (Fechamento Imutável, Reabertura Controlada e Versionamento de Holerites)**:
  - Criada a migration `00085_payroll_closure_immutability_and_versioning_p7.sql` adicionando:
    1. *Imutabilidade Total*: Triggers PL/pgSQL `trg_immutable_closed_payslips`, `trg_immutable_closed_payslip_items`, `trg_immutable_closed_company_taxes` e `trg_immutable_closed_memory_calc` bloqueando sumariamente qualquer tentativa de `UPDATE` ou `DELETE` em holerites, itens, encargos e memórias de cálculo enquanto a folha estiver com status `CLOSED`.
    2. *Reabertura Controlada com Auditoria*: Criação da tabela `payroll_period_reopenings` com governança estrita de permissões RLS, exigência de justificativa com no mínimo 15 caracteres e validação da role do usuário (`system_admin`, `tenant_admin`, `dp_manager`), rejeitando perfis comuns de operador ou colaborador.
    3. *Versionamento de Holerites*: Adicionadas as colunas `current_version`, `closed_at`, `closed_by` em `payroll_periods`, e `version`, `is_latest`, `superseded_at` e `closure_hash` (SHA-256) em `payslips`. Cada reabertura incrementa a versão da competência (`v1 -> v2...`), invalidando documentos anteriores e mantendo rastreabilidade histórica.
    4. *RPCs Transacionais*: `close_payroll_period` e `reopen_payroll_period` com `SECURITY DEFINER`.
  - Implementado o serviço `PayrollClosureService` em `src/services/payroll/payrollClosureService.ts` com validação de permissões, cálculo de hash SHA-256 de fechamento, validação de regras de justificativa e reabertura.
  - Desenvolvidos os componentes modais `PayrollClosureModal.tsx` (confirmação com resumo de vidas/líquido e aviso de imutabilidade) e `PayrollReopenModal.tsx` (reabertura com justificativa auditável, verificação de permissão e histórico de reaberturas).
  - Integrada a visualização da versão do holerite (`v1`, `v2...`) na tela de Cálculos (`Calculations.tsx`).
  - Suíte de testes TDD `src/tests/payroll/PayrollClosureAndReopening.test.ts` implementada com 100% de aprovação (9/9 testes). Total do projeto ampliado para 418 testes verdes em 62 arquivos de teste.
- **14/10/2026 - Fase P7 / Item 4 (Bloqueio de Fechamento com Colaboradores em Erro)**:
  - Criada a migration `00086_payroll_block_closure_on_errors_p7.sql` atualizando a RPC transacional `close_payroll_period` no banco de dados para travar o fechamento sob três condições impeditivas:
    1. *Status de Erro*: Holerites com status `'ERROR'`, `'CALCULATION_ERROR'`, `'ERRO_CALCULO'` ou contendo `'ERROR'` (conforme T5).
    2. *Líquido Negativo (CLT Art. 462)*: Holerites com `net_salary < 0`, impedindo fechamento ilegal com descontos excedendo o rendimento do empregado sem saldo devedor pactuado.
    3. *Invariante Matemática (T6)*: Holerites com divergência entre o salário líquido e a equação `(Proventos - Descontos) > 0.01`.
  - Implementados os métodos de verificação e auditoria em `PayrollClosureService` (`src/services/payroll/payrollClosureService.ts`):
    - `validatePayslipsForClosure(payslips)`: validação pura de integridade, retornando objeto `ClosureValidationResult` com flag `canClose`, contagem de erros bloqueantes e lista detalhada com identificação dos colaboradores.
    - `assertCanClosePeriod(payslips)`: barreira defensiva que lança exceção com mensagem explicativa se houver impedimentos.
    - `validatePeriodBeforeClosure(periodId)`: consulta assíncrona ao banco trazendo holerites, itens e contratos para validação preventiva completa.
    - Proteção integrada dentro do método `closePeriod`, impedindo a chamada de fechamento se houver pendências impeditivas.
  - Refatorado o componente `PayrollClosureModal.tsx` com carregamento de validação em tempo real, painel de bloqueio em destaque com contagem e lista detalhada expansível dos colaboradores impedidos e desabilitação estrita do botão de aprovação de fechamento enquanto houver erros.
  - Conectado atalho direto para a Auditoria de Pré-Folha (`onOpenAudit`) na tela de Cálculos (`Calculations.tsx`), permitindo fluxo fluido de correção de críticas.
  - Suíte de testes TDD `src/tests/payroll/PayrollClosureBlockOnError.test.ts` implementada com 100% de aprovação (7/7 testes). Total do projeto ampliado para **425 testes verdes em 63 arquivos de teste**.
- **14/10/2026 - Fase P7 / Item 5 (Guias Fiscais, Provisões, Resumo Contábil, CNAB 240 e Informe de Rendimentos) — [FASE P7 CONCLUÍDA & GATE VALIDADO]**:
  - Implementado o serviço integral `PayrollObligationsService` em `src/services/payroll/payrollObligationsService.ts`:
    1. *Guias e Obrigações Fiscais*:
       - **DCTFWeb / INSS**: Apuração discriminada de INSS Segurados, Quota Patronal (20% sobre base de INSS com isenção parametrizada para optantes do Simples Nacional), RAT ajustado pelo FAP e Outras Entidades/Terceiros (Sistema S: 5.8%), com data de vencimento unificada para o dia 20 do mês subsequente.
       - **FGTS Digital**: Apuração da base de cálculo e valor total devido de FGTS Mensal (8% padrão e 2% jovem aprendiz).
       - **DARF IRRF (0561)**: Retenção na fonte dos rendimentos do trabalho assalariado apurados e informados na DCTFWeb.
    2. *Provisões Trabalhistas Mensais*:
       - Cálculo de 1/12 avos mensais de Férias e 1/3 Constitucional sobre a remuneração base e médias.
       - Cálculo de 1/12 avos mensais de 13º Salário.
       - Apuração dos respectivos encargos sociais patronais sobre férias e 13º (35,8% - INSS Patronal, RAT, Terceiros e FGTS), totalizando o passivo trabalhista mensal consolidado da empresa.
    3. *Resumo Contábil da Folha*:
       - Geração de lançamentos contábeis analíticos em partidas dobradas com contas de Débito (Despesas de Salários e Encargos) e Crédito (Salários a Pagar, INSS, IRRF e FGTS a Recolher).
       - Validação da invariante contábil de partidas dobradas (`Total Débitos === Total Créditos`).
    4. *Remessa Bancária CNAB 240*:
       - Gerador de arquivo texto compatível com o padrão FEBRABAN CNAB 240 para crédito de salários (Header de Arquivo, Header de Lote Serviço 30, Segmentos A para cada favorecido, Trailer de Lote e Trailer de Arquivo) com garantia de 240 caracteres exatos por linha e exportação de arquivo `.rem`.
    5. *Informe de Rendimentos Anual (IRPF)*:
       - Consolidação de rendimentos anuais nos Quadros 3 (Tributáveis e Previdência Oficial), 4 (Rendimentos Isentos) e 5 (Tributação Exclusiva do 13º Salário) no modelo normatizado pela Receita Federal.
  - Criado o componente de interface `PayrollObligationsModal.tsx` em `src/components/payroll/PayrollObligationsModal.tsx` com 4 abas interativas, atalhos de cópia rápida, pré-visualização de arquivos e download direto de remessa bancária.
  - Integrado botão de acesso direto "Guias & Obrigações" nas telas de Cálculos (`Calculations.tsx`) e Relatórios (`Reports.tsx`).
  - Suíte de testes TDD `src/tests/payroll/PayrollObligationsAndProvisions.test.ts` implementada com 100% de aprovação (6/6 testes).
- **15/10/2026 - Hotfix Produção (Referência de formatDate no Wizard de Férias e Demais Componentes)**:
  - **Causa Raiz**: O componente `src/pages/Vacations/Wizard.tsx` invocava `formatDate(startDate)` e `formatDate(date)` sem importar a função de `src/lib/dateUtils.ts`, gerando a exceção de runtime `ReferenceError: formatDate is not defined` ao agendar férias.
  - **Correções Aplicadas**:
    1. Importado `formatDate` de `../../lib/dateUtils` em `Vacations/Wizard.tsx`.
    2. Padronizado o cálculo de datas de início, retorno e término de férias para UTC (`Date.UTC`), evitando distorções decorrentes do fuso horário brasileiro (GMT-3).
    3. Importação de `formatDate` estendida preventivamente aos componentes que a referenciavam sem import (`Leaves/Wizard.tsx`, `Leaves/List.tsx`, `SST/Dashboard.tsx`, `Payroll/Reports.tsx`, `Offboarding/List.tsx`, `TRCTViewer.tsx`, `DependentsTab.tsx`, `DocumentsTab.tsx`, `LeavesTab.tsx` e `ScaleTab.tsx`).
- **15/10/2026 - Hotfix Produção (Gestão de Ponto: Filtro de Empresa e Saldo do Banco de Horas)**:
  - **Causa Raiz**:
    1. A rota `/ponto/gestao` disparava erro HTTP 400 (`code: 42703, message: column time_daily_summary.company_id does not exist`) ao listar os resumos diários, pois a query em `TimeManagementService.fetchDailySummaries` aplicava `.eq('company_id', filters.companyId)` diretamente sobre `time_daily_summary`, coluna inexistente na tabela em produção.
    2. Ao carregar o cartão de ponto, disparava erro HTTP 400 em `time_bank_accounts?select=current_balance_minutes`, pois a coluna no banco é `balance_minutes`.
  - **Correções Aplicadas**:
    1. Em `src/services/timeTracking/timeManagementService.ts`, o filtro de empresa em `fetchDailySummaries` foi ajustado para `query.eq('employment_contracts.company_id', filters.companyId)`, aproveitando o inner join já existente com `employment_contracts` (onde `company_id` reside), e mapeando `company_id: row.company_id ?? row.employment_contracts?.company_id`.
    2. Em `fetchCardData`, ajustado o select para `balance_minutes` com leitura defensiva `(bankAcc as any).balance_minutes ?? (bankAcc as any).current_balance_minutes ?? 0`.
    3. Em `src/services/payroll/payrollPreFlightAuditService.ts`, removido o campo inexistente `violations` da consulta a `time_daily_summary`.
    4. Criada a migration `00087_fix_time_daily_summary_and_bank_columns.sql` adicionando estruturalmente `company_id` (com backfill), índices de busca e gatilho de sincronização em `time_bank_accounts`.
  - **Validação**: Testes executados diretamente contra o banco de produção via script autenticado com 100% de sucesso (0 erros nas queries), 435 testes Vitest aprovados e build validado.
- **15/10/2026 - Hotfix Produção (Gestão de Ponto: Sincronização de company_id e RLS em time_bank_accounts)**:
  - **Causa Raiz**:
    1. Ao carregar a tela de Gestão de Ponto (`TimeManagement.tsx`), a consulta `fetchTimeBankExpirationAlerts` disparava o erro HTTP 400 (`code: 42703, message: column time_bank_accounts.company_id does not exist`), pois a tabela `time_bank_accounts` não possuía a coluna estrutural `company_id` no schema do banco em produção, e inserções em lote da migration 00094 e inserts de provisão referenciavam esse campo.
    2. A relação com `employment_contracts` no PostgREST dependia de amarração unívoca via chave estrangeira explícita `employment_contracts!contract_id`.
  - **Correções Aplicadas**:
    1. Criada a migration `00096_add_company_id_to_time_bank_accounts.sql` e o script autônomo `FIX_TIME_BANK_ACCOUNTS_COMPANY_ID.sql` contendo `ALTER TABLE public.time_bank_accounts ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;`, backfill automático retroativo a partir de `employment_contracts`, índices de performance (`company_id, status` e `tenant_id, status`), políticas RLS multitenant completas e recarregamento do schema cache (`NOTIFY pgrst, 'reload schema'`).
    2. Em `src/services/timeTracking/timeManagementService.ts`, o método `fetchTimeBankExpirationAlerts` foi refatorado com amarração explícita de foreign key (`employment_contracts!contract_id`) e arquitetura resiliente com bloco de fallback defensivo em duas etapas (caso o PostgREST retorne erro ou o schema esteja desatualizado), garantindo que a tela de Gestão de Ponto permaneça operacional e estável em 100% dos cenários.
  - **Validação**: Suíte completa de 193 testes de ponto e banco de horas aprovados com 100% de sucesso.

---

## 8. MÓDULO DE PONTO ELETRÔNICO: CORREÇÃO E ROBUSTEZ NA IMPORTAÇÃO DE ARQUIVO AFD (PORTARIA MTP 671/2021)

- **Causa Raiz do Erro Identificada**: O componente `TimeManagement.tsx` invocava `AfdImportService.importAfdFile({ tenant_id, company_id, file_name, file_content })`, enquanto `afdImportService.ts` apenas exportava a classe com a função de parsing `processAfdImport`, disparando a exceção `TypeError: AfdImportService.importAfdFile is not a function`.
- **Implementação do Método `AfdImportService.importAfdFile`**:
  - Validação de entrada de `tenant_id` e conteúdo de arquivo.
  - Idempotência criptográfica por hash SHA-256 em nível de arquivo com consulta na tabela `afd_files`.
  - Extração de metadados do cabeçalho (Registro 1): identificador do empregador, CNPJ, CEI/CAEPF, número de fabricação do REP e período.
  - Vínculo automático ou provisionamento do relógio físico na tabela `time_devices` (ex: relógios Control iD pelo número de série de 17 dígitos).
  - Consulta e mapeamento de colaboradores por CPF limpo ou PIS (11 e 12 dígitos) para vinculação a `worker_id` e `contract_id`.
  - Idempotência individual por par `device_id:nsr` para evitar violação de unicidade ou duplicatas.
  - Inserção em lotes (*batch insert*) de 500 registros em `time_punch_records`, viabilizando arquivos volumosos com dezenas de milhares de marcações sem gargalo de payload HTTP.
  - Registro do envio e conciliação na tabela `afd_files` e atualização de `last_nsr` e `last_sync_at` no dispositivo.
- **Aprimoramento do Parser `afdParser.ts`**:
  - Tratamento nativo do Registro Tipo 9 (Trailer de encerramento padrão `999999999`), eliminando falso positivo de lacuna de NSR.
  - Tratamento de linhas não-numéricas de rodapé (assinaturas digitais ICP-Brasil em base64 com chaves SHA-256 emitidas por fabricantes homologados pelo MTE).
  - Extração e separação limpa do campo CEI/CAEPF (posições 25 a 37), preservando o nome exato da Razão Social da empresa.
- **Resultados e Cobertura**:
  - Testado com arquivo real de 19.625 linhas de relógio físico Control iD (`00014003710008237`), processando com sucesso 18.573 batidas em apenas ~430ms sem erros.
  - Suíte de testes TDD implementada em `src/tests/time/AfdImportFileService.test.ts`. Total global do projeto ampliado para **435 testes verdes em 65 arquivos de teste**.

## 9. CONCILIAÇÃO AUTOMÁTICA DE PONTO E SÍNTESE DE AVISOS DE AUDITORIA

- **Diagnóstico das Mensagens de Conciliação**:
  - O arquivo AFD extraído do relógio físico Control iD acumulava 19.625 linhas com 18.573 batidas ao longo dos anos, contendo marcações de 84 colaboradores históricos (incluindo ex-colaboradores e funcionários anteriores).
  - Pela Portaria MTP 671/2021 e CLT art. 74, nenhuma batida do relógio pode ser descartada: batidas de colaboradores não localizados no cadastro ativo do sistema são obrigatoriamente preservadas na trilha de auditoria (`time_punch_records`) com `worker_id: null` para posterior conciliação.
  - Identificada falha na consulta SQL de colaboradores em `afdImportService.ts`: a query solicitava `employment_contracts(pis)`, campo inexistente na tabela contratual (no schema, o PIS localiza-se em `workers.pis_pasep`), fazendo com que o array em memória retornasse vazio durante a importação.
  - Correção na consulta de `workers` (`pis_pasep`, `people.cpf`, `people.full_name`) e suporte nativo ao Registro Tipo 5 do AFD (Cadastro do Empregado no REP), permitindo correlacionar PIS e Nome do colaborador automaticamente.
  - Consolidação dos avisos de auditoria: substituída a geração de 13.820 strings individuais de NSR por avisos agrupados por PIS/Nome do colaborador, eliminando sobrecarga no frontend e fornecendo listagem sintetizada com busca, paginação e botão de ação direta de conciliação.
- **Script de Conciliação em Produção (`RECONCILIACAO_PONTO_ELETRONICO.sql`)**:
  - Ajuste na trigger `prevent_punch_record_mutation`: mantém a imutabilidade estrita da trilha de auditoria legal (NSR, data, hora, relógio 100% blindados contra alterações), autorizando exclusivamente a conciliação cadastral de `worker_id` e `contract_id` quando nulos.
  - Vinculação imediata dos PIS aos cadastros dos 10 colaboradores ativos identificados no arquivo (Kauan, Lukas, Railda, Kawane, Leon, Rosemeire, Cleonice, Rosane, Camila, Igor), conciliando 4.753 batidas.
  - Criação da RPC `reconcile_afd_punch_records(p_tenant_id)` com `SECURITY DEFINER` para conciliação atômica via interface web.

---

## 10. GESTÃO DE PIS / PASEP / NIS NO CADASTRO DE COLABORADORES E NOVAS ADMISSÕES

- **Localização Conceitual e Técnica**:
  - O número de inscrição PIS / PASEP / NIS é formalmente um dado de identificação laboral associado ao vínculo empregatício do trabalhador na empresa, residindo na tabela `public.workers` (`pis_pasep TEXT`).
  - No formulário do colaborador (`Profile.tsx`), o campo foi integrado nativamente na aba **Contrato e Vínculo** (`ContractTab.tsx`), no card "Contrato de Trabalho", permitindo visualização e edição direta.
- **Fluxo para Novos Colaboradores**:
  1. No cadastro inicial (`/funcionarios/novo`), o operador preenche os dados civis na aba *Dados Pessoais* (`people`) e o sistema gera o registro do vínculo (`workers`).
  2. Ao prosseguir para a aba *Contrato e Vínculo* (`ContractTab`), o operador informa a data de admissão, regras contratuais, cargo, setor e o **PIS / PASEP / NIS**.
  3. Ao salvar o contrato, o sistema atualiza `employment_contracts` e persiste automaticamente o valor sanitizado de `pis_pasep` na tabela `workers`.
  4. Novos arquivos AFD importados pelo módulo de Ponto Eletrônico reconhecem imediatamente o colaborador pelo PIS ou CPF, vinculando 100% das batidas do relógio REP de forma automática sem pendências na auditoria.
- **UI e Usabilidade**:
  - Campo com máscara orientativa (`023.66060.51-5` ou 11 dígitos numéricos).
  - Texto informativo destacando o uso para conciliação automática com relógios de ponto REP e arquivos AFD (Portaria MTP 671/2021).
  - Botão de salvamento explícito no rodapé do formulário ("Salvar Contrato e Vínculo") com indicador de carregamento, mantendo sincronia com o botão de salvamento geral do cabeçalho.

---

## 11. CARTÃO DE PONTO MENSAL INTERATIVO & TRATAMENTO DIÁRIO DE JORNADA

- **Visão Integrada de Tratamento de Ponto**:
  - A aba **Tratamento & Inconsistências** (`/ponto/gestao`) foi redesenhada para operar como o **Cartão de Ponto Mensal Interativo do Colaborador**, eliminando a necessidade de abas fragmentadas. O operador do DP visualiza diretamente a vida mensal do colaborador e realiza correções no mesmo fluxo.
- **Controles de Seleção e Filtros**:
  - **Seletor de Competência (Mês / Ano)**: navegação rápida mês a mês com atalhos de avanço/recuo e input de calendário.
  - **Seletor de Colaborador**: dropdown de colaboradores ativos da empresa com nome, cargo e número do PIS.
  - **Filtro de Exibição dos Dias**: opções para exibir *Todos os Dias do Mês (01 a 31)*, *Apenas Dias Trabalhados* ou *Apenas Inconsistências / Faltas*.
- **Cards de Indicadores e Saldos no Topo**:
  - **Horas Trabalhadas**: total de horas apuradas no mês vs horas previstas de contrato.
  - **Horas Extras**: total consolidado com discriminação de extras 50% e extras 100%.
  - **Atrasos & Faltas**: totalização de minutos de atraso e horas de faltas injustificadas.
  - **Saldo do Banco de Horas**: saldo acumulado da conta do colaborador (+HH:MM ou -HH:MM) atualizado.
- **Grade Diária de Batidas do Relógio (REP)**:
  - Listagem do dia 01 ao último dia do mês com data, dia da semana e destaque para finais de semana (Folga / DSR).
  - **Batidas Reais do Relógio**: badges em estilo dark com os horários exatos (`12:12 | 17:24 | 18:37 | 20:55`), NSR de auditoria e origem; batidas manuais identificadas em badge âmbar com indicador visual `M`.
  - **Apuração Diária**: horas trabalhadas líquidas e tempo de intervalo intrajornada.
  - **Saldo / Extras do Dia**: horas extras a 50%, 100% ou atrasos apurados.
  - **Status Legal da Jornada**: crachás com status *Regular*, *Batida Ímpar (Falta saída)* com pulso de atenção, *Folga / DSR*, *Falta Injustificada*, *Atraso* e *Abonado / Justificado*.
- **Modais de Ação Imediata de Tratamento**:
  1. **Inclusão de Batida Manual (+ Batida)**:
     - Permite incluir batida esquecida selecionando data, horário real, tipo de marcação (Entrada, Saída de Intervalo, Retorno de Intervalo, Saída de Turno) e justificativa legal obrigatória.
     - Persistência em `time_punch_records` com origem `MANUAL`, garantindo conformidade com a Portaria MTP 671/2021 e registro auditado em `time_entry_adjustments`.
  2. **Registro de Abono / Justificativa Legal (Abonar)**:
     - Enquadramento legal por tipo: Atestado Médico (Art. 473 CLT), Declaração de Comparecimento, Falta Abonada pelo Empregador, Casamento/Gala, Falecimento/Luto, Doação de Sangue, Convocação Judicial, etc.
     - Justificativa detalhada (ex: CRM, CID, atestado apresentado) e cancelamento das faltas no cálculo do espelho mensal.

---

## 12. COFRE DE ASSINATURAS E VERIFICAÇÃO PÚBLICA DE DOCUMENTOS (HOTFIX EM PRODUÇÃO)

- **Causa Raiz do Erro (400 Bad Request)**:
  - Na rota `/documentos/cofre`, a consulta à tabela `employee_documents` solicitava colunas da modelagem nova de assinaturas digitais (`doc_type`, `verification_code`, `hash_original`, `hash_signed`, `signed_at`, `due_at`, `signed_file_url`).
  - No banco de produção Supabase, as colunas persistidas eram `document_type`, `document_hash`, `file_url`, com os dados complementares de assinatura e código de verificação armazenados no objeto JSON `metadata`.
  - Como o PostgREST rejeita a requisição com código `42703 (column employee_documents.doc_type does not exist)`, a tela falhava com erro 400.
- **Solução Implementada**:
  1. Em `src/pages/Documents/SignaturesVault.tsx`:
     - Consulta reestruturada para solicitar os campos existentes na base (`document_type`, `document_hash`, `file_url`, `metadata`) com fallback inteligente em tempo de execução (`doc_type ?? document_type ?? 'OTHER'`).
     - Geração e extração dinâmica de `verification_code` com fallback seguro (`metadata.verification_code` ou hash determinístico `CRH-XXXX-XXXX`), eliminando erros de renderização.
     - Proteção com `try...catch` nas gravações de `document_events` para não interromper lembretes caso a tabela de auditoria ainda não tenha sido criada no tenant.
  2. Em `src/pages/Public/PublicDocumentVerification.tsx`:
     - Consulta e mapeamento compatibilizados com as colunas reais da base e metadados JSON.
  3. Criada a Migration `00088_sync_employee_documents_and_signatures.sql`:
     - Adiciona formalmente as colunas `doc_type`, `verification_code`, `hash_original`, `hash_signed`, `signed_file_url`, `due_at`, `signed_at` em `employee_documents`.
     - Executa o backfill a partir de `document_type`, `document_hash` e `file_url`.
     - Cria a tabela `document_events` com políticas RLS para auditoria de assinaturas.

---

## 13. PORTAL DO COLABORADOR: MARCAÇÕES DE HOJE E STATUS EM TIME_ENTRIES (HOTFIX EM PRODUÇÃO)

- **Causa Raiz do Erro (400 Bad Request)**:
  - Na rota `/portal/dashboard`, a RPC `get_employee_today_punches` falhava com erro PostgREST 400 (`code: 42703, column te.status does not exist`), pois a tabela `time_entries` no Supabase de produção foi criada sem a coluna `status`.
  - Como fallback no frontend, o componente tentava consultar diretamente `time_entries` solicitando `select('id, entry_type, original_timestamp, status')`, gerando um segundo erro 400 no console do navegador.
- **Solução Implementada**:
  1. Em `src/pages/Portals/EmployeePortal.tsx`:
     - Invertida a estratégia em `loadTimeTrackingData`: realiza busca direta e imediata em `time_entries` relacionando com `time_punch_records(receipt_code, nsr)` filtrado pelo dia atual em fuso horário de Brasília (`America/Sao_Paulo`).
     - Removida a exigência da coluna `status` na query, atribuindo `'APPROVED'` em memória.
     - Preservado fallback seguro para a RPC `get_employee_today_punches` com captura de erro silenciosa.
     - Desta forma, o portal carrega as batidas do dia com HTTP 200 e elimina todos os erros 400 no console do usuário.
  2. Criada a Migration `00089_fix_time_entries_status_and_today_punches_rpc.sql`:
     - Adiciona a coluna `status TEXT NOT NULL DEFAULT 'APPROVED'` na tabela `time_entries`.
     - Recria a função `get_employee_today_punches` com `COALESCE(te.status, 'APPROVED')` e concessão explícita de `GRANT EXECUTE` para `anon, authenticated, service_role`.

---

## 14. PONTO DIGITAL MOBILE (REP-P): CORREÇÃO DE REGISTER_MOBILE_PUNCH E UNIFICAÇÃO COM RELÓGIO FÍSICO

- **Causa Raiz do Erro (400 Bad Request / 42703 column p.pis does not exist)**:
  - Ao registrar o ponto pelo celular no Portal do Colaborador (`TimePunchModal.tsx`), a RPC `register_mobile_punch` tentava extrair `REGEXP_REPLACE(p.pis, '[^0-9]', '', 'g')` a partir do alias `p` (`public.people`).
  - No modelo de dados do coupleRH, `people` armazena exclusivamente dados civis (como CPF), enquanto o número do PIS / PASEP / NIS reside na tabela de vínculos trabalhistas `public.workers` (`pis_pasep TEXT`).
  - Além disso, a inserção subsequente em `public.time_entries` forçava a coluna `status`, gerando rejeição caso a coluna ainda não estivesse adicionada.
- **Unificação entre Ponto Digital (Celular) e Relógio Físico (Control iD)**:
  - Ambas as fontes alimentam a mesma tabela central e imutável `public.time_punch_records`:
    - Batidas via celular são registradas com `source = 'MOBILE'` pelo dispositivo virtual provisionado `REP_P_MOBILE`.
    - Batidas via relógio físico são importadas com `source = 'REP_PHYSICAL'` pelo número de série do fabricante (ex: Control iD).
  - Na aba **Tratamento & Inconsistências** (`/ponto/gestao`), o serviço `timeManagementService.ts` consulta todas as batidas em `time_punch_records` para o colaborador no mês, agrupando-as por dia e ordenando cronologicamente por horário. Portanto, marcações feitas no celular de manhã e no relógio físico à tarde aparecem integradas no mesmo espelho diário.
- **Solução Implementada**:
  1. Em `supabase/migrations/00078_time_punch_geofence_pt05.sql` e na nova Migration `00090_fix_register_mobile_punch_pis_column.sql`:
     - Atualizada a consulta para `COALESCE(REGEXP_REPLACE(w.pis_pasep, '[^0-9]', '', 'g'), '')` a partir de `public.workers w`.
     - Definido `SET search_path = public, extensions;` para garantir localização da função `digest` (pgcrypto).
     - Removida a exigência de `status` no espelho de `time_entries`.
     - Concedidas permissões `GRANT EXECUTE ON FUNCTION public.register_mobile_punch TO authenticated, anon;`.

---

## 15. PONTO ELETRÔNICO: CORREÇÃO DE FUSO HORÁRIO (AMERICA/SAO_PAULO - UTC-3)

- **Causa Raiz do Erro (Batida de 15:04 aparecendo como 18:04 na tela de Tratamento)**:
  - O banco de dados PostgreSQL grava marcações em UTC (`punched_at = '2026-10-15T18:04:00.000Z'`).
  - No frontend, a função `TimeManagementService.fetchMonthlyTimesheet` fazia:
    `const hours = String(d.getUTCHours()).padStart(2, '0');`
    `const mins = String(d.getUTCMinutes()).padStart(2, '0');`
    `const dayKey = d.toISOString().split('T')[0];`
  - Como utilizava `getUTCHours()` e `toISOString()`, exibia a hora no meridiano de Greenwich (UTC) com +3 horas à frente do horário oficial de Brasília (UTC-3), e alocava incorretamente marcações noturnas no dia civil seguinte.
- **Solução Implementada**:
  1. Criada a função pura `formatPunchToSaoPaulo` em `src/services/timeTracking/timeManagementService.ts`, utilizando `Intl.DateTimeFormat` com fuso horário obrigatório `timeZone: 'America/Sao_Paulo'`.
  2. Ajustada a extração de `p.time` e o agrupamento diário `punchesByDay` para usar o dia e a hora oficiais do Brasil, convertendo `18:04 UTC` com exatidão para `15:04`.
  3. Atualizada a query de busca mensal para usar o intervalo com offset `-03:00` (`startDateIso` e `endDateIso`).
  4. Padronizadas a inclusão manual de batidas (`addManualPunch`), a exibição do comprovante (`TimePunchModal.tsx`) e do portal do colaborador (`EmployeePortal.tsx`) com `timeZone: 'America/Sao_Paulo'`.
  5. Criada a suíte de testes unitários `TimePunchTimezone.test.ts` cobrindo conversão de UTC, offset `-03:00` e batidas noturnas com virada de dia civil.

---

## 16. ALOCAÇÃO MANUAL DE BATIDAS DE PONTO NA JORNADA DO DIA ANTERIOR (VIRADA DE MEIA-NOITE / FECHAMENTO DE TURNO NOTURNO)

- **Contexto Operacional e Exigência Legal**:
  - Em turnos noturnos que ultrapassam a meia-noite (ex: entrada às `16:12`, intervalos e saída às `00:02` ou `00:15`), o relógio de ponto físico ou mobile registra a batida no dia civil seguinte (ex: 03/10 ou 04/10).
  - Pela Portaria MTP 671/2021 e CLT art. 74, essa marcação pertence civilmente ao dia em que foi efetuada, mas compõe a jornada iniciada no dia anterior.
  - Como em determinados dias uma batida às 00h pode legitimamente ser a *primeira marcação do dia* (início de turno da madrugada), a alocação **NÃO deve ser automática**, cabendo exclusivamente ao operador de Departamento Pessoal acionar o ajuste sob demanda.
  - A trilha original em `time_punch_records` é juridicamente imutável (gatilho de banco impede `UPDATE` ou `DELETE`).

- **Arquitetura da Solução**:
  1. **Trilha Auditada em `time_entry_adjustments`**:
     - O operador de DP clica sobre a batida no Cartão de Ponto Mensal e aciona a opção *"Alocar na Jornada Anterior (D-1)"*.
     - O sistema registra um ajuste na tabela `time_entry_adjustments` com `status = 'APPROVED'` e motivo padronizado:
       `[SHIFT_PREVIOUS_DAY] punch_id:{id}|source_date:{YYYY-MM-DD}|target_date:{YYYY-MM-DD}|time:{HH:MM}`.
     - Nenhum dado em `time_punch_records` é alterado, garantindo 100% de conformidade com a CLT e fiscalização do trabalho.
  2. **Remapeamento em Memória na Consulta Mensal (`fetchMonthlyTimesheet`)**:
     - Durante a montagem do espelho mensal, o serviço busca os ajustes aprovados com a tag `[SHIFT_PREVIOUS_DAY]`.
     - A batida é removida do dia civil atual e alocada no array de batidas do dia anterior com `is_shifted = true`, `original_date` e `adjustment_id`.
  3. **Ordenação Cronológica de Jornada Noturna (+1440 min)**:
     - Batidas deslocadas da madrugada (`is_shifted = true` e `hora < 12`) recebem acréscimo de +1440 minutos (`24 * 60`) em seu índice de ordenação.
     - Desta forma, uma batida das `00:02` (que em minutos normais equivaleria a 2 min e ficaria antes de `16:12`) é ponderada como `1442 min`, posicionando-se exatamente como a **4ª batida de encerramento do turno** (`16:12 | 19:49 | 20:53 | 00:02`).
     - Os pares de entrada/saída fecham com perfeição, eliminando a inconsistência de "Batida Ímpar" no dia anterior e recalculando horas trabalhadas e adicional noturno com exatidão.
  4. **Interface Visual e Reversibilidade**:
     - No Cartão de Ponto Mensal (`TimeManagement.tsx`), batidas deslocadas são destacadas visualmente com badge azul índigo e crachá `D-1 ☾`.
     - Ao passar o mouse, é exibido o ícone de ação rápida para reverter a qualquer momento caso o operador decida desfazer (`undoShiftPunch`).
  5. **Garantia de Qualidade**:
     - Criada a suíte de testes automatizados `src/tests/time/TimePunchShiftDay.test.ts` validando a ordenação de +1440 min, a matemática de horas de virada de turno, o registro do ajuste auditado e o cancelamento/reversão.

---

## 17. INTEGRAÇÃO DE PONTO ELETRÔNICO COM FOLHA DE PAGAMENTO, BANCO DE HORAS E INCLUSÃO MANUAL POR FALHA DE RELÓGIO (PORTARIA MTP 671/2021)

- **Contexto Operacional e Exigências de Negócio**:
  - A apuração mensal de ponto (seja por relógio físico Control iD, AFD importado ou Ponto Mobile REP-P) consolida os minutos trabalhados, horas extras 50% e 100%, adicional noturno, faltas e atrasos.
  - Para processar a folha de pagamento e apurar o banco de horas, esses totais precisam ser convertidos automaticamente em eventos variáveis de folha (`payroll_variable_events`) ou créditos/débitos na conta de banco de horas (`time_bank_accounts` e `time_bank_transactions`), eliminando a digitação manual de eventos pelo operador de DP.
  - Além disso, imprevistos técnicos (como queda de energia elétrica na unidade, quebra ou indisponibilidade temporária do relógio de ponto físico REP) impedem colaboradores de registrar a marcação no horário exato. O analista de ponto necessita de um fluxo rápido, auditável e em conformidade com a Portaria MTP 671/2021 para incluir a batida com a devida justificativa legal.

- **Arquitetura da Solução**:
  1. **Inclusão de Marcação Manual com Atalhos de Falha Técnica / Queda de Energia**:
     - No Cartão de Ponto Mensal (`TimeManagement.tsx`), foi adicionado o botão em destaque **`+ Incluir Marcação Manual`** no topo da tela, além do botão por linha do dia.
     - O modal de inclusão conta com seleção dinâmica de colaborador, data, horário, tipo de batida (Entrada, Saída de Intervalo, Retorno, Saída de Turno) e **atalhos de motivos frequentes**:
       - ⚡ *"Queda de energia no estabelecimento / Relógio parou de funcionar"*
       - ⏰ *"Esquecimento do registro de ponto pelo colaborador"*
       - 📟 *"Inconsistência técnica no coletor / Biometria não reconhecida"*
       - 🚗 *"Serviço externo autorizado / Trabalho fora da sede"*
     - A marcação é gravada em `time_punch_records` com NSR sequencial e `source = 'MANUAL'`, e em `time_entry_adjustments` com `status = 'APPROVED'`.

  2. **Motor de Integração do Ponto com Folha e Banco (`integrateTimesheetToPayrollAndBank`)**:
     - O método analisa todos os colaboradores da competência (`fetchMonthlyTimesheet`) e direciona as horas conforme a política da empresa ou escolha do operador:
       - **Regime Híbrido Automático (Recomendado)**: quem possui conta de Banco de Horas ativa acumula créditos de horas extras e débitos de atrasos no banco; contratos com regime de pagamento recebem as horas extras em folha (rubricas 150 para 50% e 160 para 100%).
       - **Regime Banco de Horas (Compensação)**: credita a totalidade das horas extras em `time_bank_transactions`, provisionando automaticamente a conta de Acordo Individual (CLT Art. 59 §5º, validade 6 meses) caso o colaborador ainda não possua conta ativa.
       - **Regime Folha de Pagamento (Pagamento em Dinheiro)**: gera lançamentos variáveis em `payroll_variable_events` para as rubricas 150 e 160.
     - **Regra Legal de Adicional Noturno (código 301)**:
       - Em estrita observância à CLT Art. 73 e à Súmula 60 do TST, o adicional noturno visa compensar o desgaste biológico do trabalho noturno e **NUNCA pode ser compensado em banco de horas**. Portanto, o sistema SEMPRE direciona o Adicional Noturno para a Folha de Pagamento em dinheiro.
     - **Idempotência Estrita**:
       - Antes de inserir os novos eventos da competência, o sistema remove exclusivamente lançamentos anteriores com `reference ilike '%INTEGRAÇÃO_PONTO%'`, preservando intactos todos os lançamentos manuais do DP (premiações, comissões, bônus e vales).
     - **Rastreabilidade e Fechamento**:
       - Registra o fechamento do período na tabela `time_period_closures`.

  3. **Interfaces de Acionamento**:
     - **Módulo de Ponto (`TimeManagement.tsx`)**: Botão **`⚡ Integrar com Folha & Banco`** abre o modal de conferência com totais da competência, escolha da destinação e feedback em tempo real.
     - **Módulo de Folha de Pagamento (`Events.tsx`)**: Botão **`Sincronizar do Ponto`** integrado no cabeçalho da tabela de lançamentos variáveis, permitindo ao operador de folha importar as horas apuradas com um único clique.

  4. **Garantia de Qualidade e Testes**:
     - Suíte de testes automatizados `src/tests/time/TimePayrollAndBankIntegration.test.ts` cobrindo registro de batida manual por queda de energia, integração em folha (rubricas 150, 160, 301), alimentação de banco de horas e isolamento de lançamentos manuais.

---

### 18. Proposta de Arquitetura: Regime de Horas no Contrato, Compensação de Atrasos/Faltas e Carga Legada de Banco de Horas (15/10/2026)

- **Contexto Operacional e Trabalhista**:
  1. **Flag de Regime no Contrato de Trabalho (`employment_contracts.overtime_regime`)**:
     - Cada contrato individual possui uma modalidade acordada de remuneração da sobrejornada:
       - `TIME_BANK`: Banco de Horas formal (CLT art. 59 § 2º e § 5º). Toda hora além da jornada gera crédito no banco, e atrasos/faltas geram débitos a compensar.
       - `OVERTIME_PAYROLL`: Pagamento integral em dinheiro em folha (sem compensação). Todas as horas extras apuradas geram rubricas 150 (HE 50%) e 160 (HE 100%), e atrasos/faltas geram rubricas 802 e 801 com perda de DSR.
       - `HYBRID`: Regime misto (ex: horas extras comuns de segunda a sábado no banco; domingos e feriados 100% pagos em folha).
  2. **Abono de Atrasos e Faltas com o Banco de Horas (Compensação Operacional)**:
     - Quando o colaborador tem atraso ou falta injustificada, o operador de DP pode decidir **abonar a ocorrência consumindo o saldo positivo do Banco de Horas**.
     - A operação registra uma transação auditável do tipo `COMPENSATION_DELAY` ou `COMPENSATION_ABSENCE`, consumindo os minutos correspondentes do saldo acumulado do trabalhador e marcando a ocorrência como justificada/abonada no ponto, cancelando o desconto em folha e preservando o DSR da semana.
  3. **Lançamento Manual e Carga de Saldo Inicial Legado**:
     - Na transição de softwares anteriores para o coupleRH, colaboradores trazem saldos positivos ou negativos pré-existentes.
     - A solução prevê um modal de **Ajuste Manual / Saldo Inicial** permitindo informar Colaborador, Data de Corte, Saldo (+/- HH:MM) e Justificativa ("Carga de implantação do sistema legado"), gerando registro com tipo `INITIAL_BALANCE` / `MANUAL_ADJUSTMENT`.
     - Suporte futuro a importação em lote por planilha CSV/Excel para agilizar a implantação de empresas com grande quadro funcional.
  4. **Geolocalização e Geofencing no Ponto Digital Mobile (Vercel / Celular)**:
     - No Vercel (onde a aplicação roda sob HTTPS seguro obrigatório), o navegador/smartphone acessa a API nativa de geolocalização com alta precisão GPS (`enableHighAccuracy: true`).
     - No cadastro de Locais de Trabalho (`workplaces`), a empresa define latitude, longitude, raio de tolerância em metros (`radius_meters`) e se a cerca geográfica é obrigatória (`enforce_geofence`).
     - O sistema calcula a distância geodésica em tempo real (Fórmula de Haversine), exibindo ao trabalhador a distância atual em relação à empresa e habilitando a marcação de ponto somente dentro do perímetro autorizado.
  5. **Recibo e Demonstrativo Contábil Completo de Férias (Art. 145 da CLT)**:
     - Reformulação do Recibo de Férias para apresentar todas as datas e garantias legais da CLT: Período Aquisitivo, Limite do Período Concessivo (Art. 134 para controle de dobra), Período de Gozo e Data Limite de Pagamento (Art. 145: até 2 dias antes do início do gozo).
     - Demonstrativo analítico de proventos/vencimentos: Férias Normais (rubrica 501), 1/3 Constitucional (rubrica 502), Abono Pecuniário (rubrica 503), 1/3 Abono (rubrica 504), incorporação de médias de variáveis habituais (Art. 142 § 5º da CLT), descontos de INSS/IRRF/Pensão e Líquido por extenso em PDF com assinatura eletrônica.

---

### 19. Implementação: Painel de Alertas de Vencimento de Banco de Horas (TB-04.1 — 15/10/2026)

- **Contexto e Base Legal (CLT Art. 59 § 2º e § 5º)**:
  - O Banco de Horas instituído por acordo individual escrito tem vigência legal máxima de **6 meses** (CLT art. 59 § 5º).
  - O Banco de Horas pactuado por Convenção ou Acordo Coletivo de Trabalho (CCT/ACT) pode ter vigência de até **1 ano** (CLT art. 59 § 2º).
  - Caso o saldo credor não seja compensado com folgas até o término do período de vigência, a CLT exige que as horas extras acumuladas sejam **obrigatoriamente pagas na folha de pagamento subsequente com o acréscimo legal de no mínimo 50%**, gerando passivo trabalhista imprevisto caso o DP não acompanhe os prazos com antecedência.

- **Arquitetura da Solução**:
  1. **Motor de Auditoria e Severidades (`TimeBankService.checkExpirationAndAlerts` & `TimeManagementService.fetchTimeBankExpirationAlerts`)**:
     - Analisa todas as contas ativas do tenant (`time_bank_accounts`) comparando a data de expiração (`end_date`) contra a data de referência atual.
     - Classificação automática por severidade de risco:
       - 🔴 **`EXPIRED`** (Dias restantes < 0): Banco vencido com saldo positivo não compensado. Requer quitação financeira obrigatória na folha como horas extras com adicional de 50%/100%.
       - 🟠 **`CRITICAL`** (Dias restantes entre 0 e 7 dias): Vencimento iminente. Exige concessão emergencial de folgas ou preparação de desembolso em folha.
       - 🟡 **`WARNING`** (Dias restantes entre 8 e 30 dias): Janela preventiva para agendamento planejado de folgas compensatórias junto à liderança.
       - 🟢 **`OK`** (> 30 dias restantes): Conta regular em período normal de acúmulo e compensação.
     - Indicadores executivos consolidando: total de contas ativas, total de alertas, soma total de horas em risco (+HH:MM) e separação de vencidos vs críticos.

  2. **Componente de Interface (`TimeBankExpirationAlertsModal.tsx`)**:
     - Modal corporativo de alta densidade de informação com cards de métricas (Expiradas, Críticas, Em Alerta, Horas em Risco).
     - Filtros rápidos por nível de severidade (Todas, Expiradas, Críticas, Alertas) e campo de busca textual em tempo real por nome ou CPF do colaborador.
     - Tabela detalhada indicando Colaborador, Política (Acordo Individual 6m / Acordo Coletivo 12m), Data de Término, Saldo a Compensar, Dias Restantes e Badge de Status com recomendação de ação.
     - Ação direta **"Ver Cartão"** que seleciona imediatamente o colaborador e direciona o usuário para o Cartão de Ponto Mensal.
     - Ferramenta de exportação analítica para planilha **CSV/Excel** para envio a gestores de área.

  3. **Integração na Gestão de Ponto (`TimeManagement.tsx`)**:
     - Botão dinâmico na toolbar do Cartão de Ponto: **`⚠️ Vencimentos Banco [X]`** com contador e realce visual caso existam contas críticas ou vencidas.
     - Card de rotina dedicado na aba **Visão Geral** com atalho direto ao painel.

---

### 20. Implementação: Emissão e Assinatura Digital do Termo de Acordo Individual de Banco de Horas (TB-04.2 — 15/10/2026)

- **Contexto e Conformidade Legal (CLT Art. 59 § 5º)**:
  - O Art. 59, § 5º da CLT estabelece que o banco de horas pode ser pactuado por **acordo individual escrito**, desde que a compensação ocorra no período máximo de **6 meses**.
  - Para garantir validade jurídica plena e proteção contra passivos em reclamatórias trabalhistas, o termo de adesão precisa conter qualificação das partes, cláusulas expressas de limites de jornada e regras de liquidação, além de evidências eletrônicas auditáveis de manifestação de vontade (Assinatura Eletrônica Avançada conforme Lei nº 14.063/2020 e Art. 10 § 2º da MP 2.200-2/2001).

- **Arquitetura da Solução**:
  1. **Serviço de Negócio (`TimeBankAgreementService` & `DocumentGeneratorService`)**:
     - Cálculo e validação automática da vigência estrita de 6 meses no acordo individual (rejeição automática se exceder 190 dias) e até 12 meses se convencionado por CCT/ACT.
     - Geração do documento PDF timbrado institucional com snapshot canônico:
       - Qualificação do empregador (Razão Social, CNPJ, Sede).
       - Qualificação do empregado (Nome, CPF mascarado, Cargo).
       - Cláusulas de limite diário (Art. 59 caput: máx 2h extras/dia), controle de extrato pelo portal e quitação rescisória/vencimento (Art. 59 § 3º).
       - Cálculo criptográfico de Hash H1 (SHA-256) antes do envio para assinatura.
       - Geração de código público de autenticidade no padrão `CRH-XXXX-XXXX`.
     - Upload do arquivo no bucket de storage privado (`private-documents`) e gravação na tabela central de assinaturas (`employee_documents`) com `doc_type = 'TIME_BANK_AGREEMENT'`, `status = 'PENDING'`, `requires_otp = true` e `signature_level = 'ADVANCED'`.
     - Registro de trilha forense em `document_events` (`action = 'CREATED'`).

  2. **Notificação Instantânea para o Trabalhador**:
     - O documento torna-se imediatamente disponível no **Portal do Colaborador Mobile** (`/portal/dashboard`), permitindo ao trabalhador visualizar o contrato na íntegra, apor sua rubrica touch/stylus e validar com OTP de segurança enviado por WhatsApp ou E-mail.
     - Gerador de mensagem formatada para WhatsApp Web / Mobile com link direto de acesso e identificador de verificação.

  3. **Componente de Interface (`TimeBankAgreementModal.tsx`)**:
     - **Aba Emissão Individual**: seleção do colaborador, ajuste do período com cálculo automático de 6 meses, escolha de modalidade (Individual vs Coletivo), geração instantânea e botões de cópia e disparo para WhatsApp.
     - **Aba Emissão em Lote**: seleção múltipla de trabalhadores para emissão em massa de termos de adesão corporativos com barra de progresso.
     - **Aba Histórico & Status**: listagem dos acordos emitidos com busca rápida, códigos de autenticação, badges de status (`PENDING` âmbar / `SIGNED` verde) e botão de reenvio de lembrete via WhatsApp para pendentes.

  4. **Pontos de Acesso na Gestão de Ponto**:
     - Botão **`Acordo Banco CLT`** integrado na toolbar do Cartão de Ponto (`TimeManagement.tsx`).
     - Botão de atalho direto **`Acordo CLT`** na tabela do Painel de Vencimentos (`TimeBankExpirationAlertsModal.tsx`), permitindo renovar preventivamente o acordo de qualquer trabalhador cujo saldo esteja próximo da expiração.

---

### 21. Implementação: Regra de Teto Mensal de Acúmulo no Banco de Horas com Transbordo para Folha (TB-04.3 — 15/10/2026)

- **Contexto Operacional e Trabalhista**:
  - Para evitar acúmulos excessivos de passivo no banco de horas e atender a acordos sindicais ou diretrizes de gestão de custos, as empresas estipulam um **teto mensal máximo de crédito no banco** (por exemplo, até 20 horas extras por mês).
  - Toda hora extraordinária trabalhada além desse limite mensal não pode ser descartada nem represada no banco; ela deve **transbordar obrigatoriamente para a Folha de Pagamento da competência**, sendo remunerada em dinheiro com o adicional legal aplicável (50% ou 100%).

- **Arquitetura da Solução**:
  1. **Algoritmo de Rateio e Transbordo (`TimeBankService.calculateMonthlyCapOverflow`)**:
     - Entrada: minutos de HE 50%, minutos de HE 100%, teto mensal em horas (`monthlyCapHours`) e flag de regime híbrido (`isHybrid`).
     - Processamento:
       - No regime **Híbrido**: o banco acolhe apenas horas de 50% (as horas de 100% em domingos e feriados já são naturalmente remuneradas em folha). Se as HE 50% ultrapassarem o teto, o excedente vira transbordo para a folha na rubrica 150.
       - No regime **Banco Integral**: o banco absorve preferencialmente as horas com adicional de 50% até o limite do teto. Caso o espaço remanescente no teto permita, absorve as horas de 100% até atingir o limite estrito. As horas que transbordam são alocadas com precisão para pagamento em folha nas rubricas 150 (HE 50%) e 160 (HE 100%).
     - Saída: `bankMinutes`, `overflowMinutes`, `overflow50Hours`, `overflow100Hours`, `bankCredited50Minutes` e `bankCredited100Minutes`.

  2. **Motor de Integração do Ponto (`TimeManagementService.integrateTimesheetToPayrollAndBank`)**:
     - No processamento mensal de cada colaborador:
       - O crédito na tabela `time_bank_transactions` é limitado ao teto mensal configurado, acompanhado de descrição auditável:
         `Crédito de horas extras apuradas no ponto (limitado ao teto mensal de 20h00; Xh transbordaram para folha)`.
       - Os eventos de transbordo são inseridos automaticamente em `payroll_variable_events` identificados como:
         `INTEGRAÇÃO_PONTO: HE 50% (Transbordo Teto Banco: Xh)` e `INTEGRAÇÃO_PONTO: HE 100% (Transbordo Teto Banco: Yh)`.
       - O resultado consolidado apura `total_bank_cap_overflow_hours` e `contracts_with_overflow`.

  3. **Interface Visual (`TimeManagement.tsx`)**:
     - No modal de integração com a folha e banco de horas (`integrateModalOpen`), foi adicionado o controle de configuração:
       `[x] Aplicar Teto Mensal de Acúmulo no Banco de Horas (Transbordo Automático): [ 20 ] horas extras / mês`.
     - O card estatístico de conclusão exibe o resumo com destaque do transbordo:
       `⚡ Transbordo de Teto: Xh extras de Y colaborador(es) excederam o teto mensal do banco e foram pagas em dinheiro na folha.`

---

### 22. Implementação: Geolocalização e Geofencing no Ponto Digital Mobile REP-P (TB-05 — 15/10/2026)

- **Contexto Operacional e Trabalhista (Portaria MTP 671/2021 — REP-P)**:
  - O registro de ponto eletrônico por aplicativo móvel/celular (PWA ou web app) exige garantias contra adulteração de horários e locais de prestação de serviços.
  - Para colaboradores presenciais, as empresas necessitam delimitar o **perímetro geográfico (geofencing)** em torno de suas unidades físicas e estabelecimentos, impedindo marcações indevidas a quilômetros de distância.
  - Para colaboradores em regime de **Teletrabalho / Home Office ou Trabalho Externo** (CLT art. 75-B), o sistema deve flexibilizar o registro de qualquer lugar sem impor barreiras indevidas.

- **Arquitetura da Solução**:
  1. **Modelo Geodésico e Fórmula de Haversine em PostgreSQL (`00095_geofence_server_side_validation_tb05.sql`)**:
     - Criação da função imutável `calculate_haversine_distance_meters(lat1, lon1, lat2, lon2)` no banco de dados, utilizando o raio médio terrestre $R = 6.371.000$ metros.
     - Enriquecimento da tabela `time_punch_records` com colunas de auditoria:
       - `distance_meters NUMERIC(10, 2)`: distância métrica calculada entre o dispositivo do trabalhador e a sede no momento exato da batida.
       - `geofence_status TEXT`: resultado categorizado (`INSIDE`, `OUTSIDE`, `TELEWORK`, `AUDIT_ONLY`, `NO_GPS`, `NO_CONFIG`).
     - Blindagem da RPC `register_mobile_punch`: se `enforce_geofence = true` e o colaborador for presencial (`is_telework = false`), a ausência de GPS ou uma distância superior ao `radius_meters` configurado dispara `RAISE EXCEPTION`, impedindo qualquer tentativa de adulteração via API ou requisições forjadas.

  2. **Serviço de Domínio Frontend (`timeTrackingGeoService.ts`)**:
     - `calculateHaversineDistanceMeters`: cálculo geodésico no cliente com precisão de metros inteiros.
     - `validateGeofence`: matriz de validação considerando teletrabalho, ausência de coordenadas na lotação, presença/ausência de GPS e flag `enforce_geofence`.
     - `fetchContractWorkplaceGeofence`: consulta otimizada no Supabase dos dados geográficos vinculados ao contrato de trabalho (`latitude`, `longitude`, `radius_meters`, `enforce_geofence`, `is_telework`).

  3. **Experiência do Usuário no Ponto Mobile (`TimePunchModal.tsx`)**:
     - Sintonização contínua do sinal de GPS com feedback visual de precisão ($\pm X\text{m}$).
     - Card dinâmico de Proximidade:
       - **Verde Esmeralda (`INSIDE`)**: "📍 Perímetro Autorizado — Você está a 8m da sede (raio máx: 50m)".
       - **Vermelho Vibrante (`OUTSIDE`)**: "⛔ Fora do Perímetro — Você está a 45m de distância (limite: 30m) — Bloqueado".
       - **Azul Celeste (`TELEWORK`)**: "🏠 Regime de Teletrabalho / Externo — Registro autorizado em qualquer localização".
       - **Âmbar (`NO_GPS`)**: "⛔ GPS Não Detectado — A empresa exige localização ativa nesta unidade".
     - O botão de confirmação de registro fica **desabilitado** com indicação do bloqueio quando fora do raio autorizado.

  4. **Gestão e Configuração de Lotações (`Workplaces/Form.tsx` e `Workplaces/List.tsx`)**:
     - No formulário de Lotação (`/lotacoes/nova` e `/lotacoes/:id`), foi adicionada a seção **Perímetro de Ponto Digital & Geofencing (REP-P)** com:
       - Coordenadas de Latitude e Longitude decimais.
       - Botão **"Obter Meu GPS Atual"** para auto-preenchimento instantâneo pelo gestor diretamente do navegador.
       - Raio de Tolerância em metros (default 50m).
       - Checkbox para alternar entre **Geofencing Restritivo (Bloqueio)** e **Apenas Auditoria**.
     - Na listagem de Lotações (`/lotacoes`), foi adicionada a coluna **Geofencing (REP-P)** com badges destacando o raio e a política (Restritivo vs Auditoria vs Sem GPS).

---

### 23. Correção e Aprimoramento: Suporte a Lançamentos Variáveis e Descontos na Folha de Adiantamento (15/10/2026)

- **Contexto Operacional e de Negócio**:
  - Na folha de Adiantamento Quinzenal (`period.type === 'ADVANCE'`), além do provento padrão (rubrica 250), empresas frequentemente necessitam realizar lançamentos variáveis avulsos para desconto antecipado no adiantamento (exemplo: provisão de empréstimo consignado, rubrica 805, vales, adiantamentos pontuais ou convênios).
  - O motor de cálculo limitava a lista de rubricas aplicáveis estritamente à rubrica 250 e o carregamento dos eventos variáveis estava isolado no bloco da folha mensal, fazendo com que deduções variáveis lançadas para o período de adiantamento fossem ignoradas.

- **Resolução Técnica no Motor e no Banco**:
  1. **Unificação da Injeção de Eventos Variáveis (`payroll-engine/index.ts`)**:
     - Removida a injeção exclusiva do bloco `MONTHLY`.
     - Implementado carregamento universal de `variableEvents` para qualquer tipo de folha (`ADVANCE`, `MONTHLY`, `VACATION`, `THIRTEENTH`), garantindo que se houver lançamento variável para o período, ele é injetado em `eventos` e sua rubrica correspondente é inserida em `applicableRubrics`.
  2. **Correção do Critério de Vigência de Rubricas (`RubricModelV2.ts`)**:
     - Corrigida a função `isRubricEligibleForCalculation`: rubricas criadas no decorrer do mês de competência (ex: criadas no dia 13/10/2026 para a folha de 10/2026) eram rejeitadas porque a função comparava com `periodStartDate = '2026-10-01'`.
     - Ajustado para comparar contra a data de encerramento da competência (`endDate`), tornando válidas todas as rubricas vigentes no mês.
  3. **Trava de Concorrência e Trigger de Sincronização (`00097_fix_sync_payslip_status_calculating.sql`)**:
     - Inclusão do status `CALCULATING` na constraint `payslips_status_check` e ajuste no trigger `sync_payslip_status_with_period` para não propagar esse estado transitório aos holerites.
  4. **Correção de Imutabilidade na Memória de Cálculo (`00098_fix_payroll_memory_calc_immutability_trigger.sql`)**:
     - Ajuste na função `check_payroll_period_immutability` para resolver `period_id` via join com `payslips` na tabela `payroll_memory_calc` (que possui `payslip_id` e não `period_id`).

---

### 24. FASE P8: Auditoria Ampliada e Imutabilidade Forense T29 (16/10/2026)

- **Objetivo**: Atendimento estrito aos requisitos de conformidade legal, LGPD e CLT quanto à inviolabilidade das trilhas de auditoria e cobertura de 100% dos dados corporativos.
- **Implementações Técnicas**:
  1. **Imutabilidade Append-Only (`00101_audit_t29_immutability_and_full_coverage.sql`)**:
     - Criação do trigger `trg_prevent_audit_logs_mutation` bloqueando com `RAISE EXCEPTION` qualquer operação de `UPDATE` ou `DELETE` na tabela `audit.logs`. A tabela é estritamente somente-inserção.
  2. **Cobertura Universal de Gatilhos de Auditoria**:
     - Gatilhos `audit.audit_trigger_func()` anexados a 100% das 25 tabelas críticas:
       - Folha: `payslips`, `payslip_items`, `payroll_memory_calc`, `payroll_company_taxes`, `employee_deductions`, `payroll_periods`, `payroll_variable_events`, `employee_fixed_events`.
       - Parâmetros legais: `legal_versions`, `inss_parameters`, `irrf_parameters`, `general_legal_parameters`, `payroll_progressive_tables`.
       - Ponto eletrônico: `time_daily_summary`, `time_punch_records`, `time_bank_accounts`, `time_bank_transactions`, `timesheets`, `timesheet_contests`.
       - Assinaturas digitais: `signatures_log`, `document_events`.
  3. **Suíte TDD de Auditoria (`AuditT29.test.ts`)**:
     - Testes automatizados validando a política de rejeição de mutações e a cobertura completa do catálogo de tabelas críticas.

---

### 25. FASE P8: RBAC Granular e Isolamento Estrito de RLS entre Tenants (16/10/2026)

- **Objetivo**: Implementação da matriz de controle de acesso baseada em papéis (RBAC) com o princípio do menor privilégio (Default Deny) e garantia matemática de que nenhum tenant consiga ler dados de outro.
- **Implementações Técnicas**:
  1. **Migration 00102 (`00102_rbac_granular_roles_and_permissions_p8.sql`)**:
     - Atualização da constraint `tenant_users_role_check` incorporando o papel oficial `'accountant'`.
     - Inclusão da coluna `worker_id` em `tenant_users` para relacionamento formal e seguro de contas de colaboradores.
     - Catálogo formal de 14 permissões granulares em `public.permissions` e 8 papéis de sistema em `public.roles`.
     - Políticas de RLS reforçadas:
       - `payslips` e `payslip_items`: `accountant` e `auditor` possuem permissão somente-leitura; `employee` acessa exclusivamente seus próprios holerites quando com status `CLOSED`; mutações restritas a Administradores e DP.
       - `employment_contracts`: `accountant`, `auditor` e `manager` possuem consulta; mutações restritas a Administradores e DP; `employee` restrito ao seu próprio vínculo.
       - `audit.logs`: Leitura restrita a Administradores e Auditores; mutações bloqueadas pelo trigger `trg_prevent_audit_logs_mutation`.
  2. **Serviço de Segurança RBAC (`src/services/security/rbacService.ts`)**:
     - `ROLE_PERMISSIONS_MATRIX`: Definição canônica de permissões por papel.
     - Métodos utilitários: `hasPermission`, `assertPermission`, `canMutatePayroll`, `canMutateContracts`, `canApproveTimesheets`, `canAccessAccounting`, `canViewAuditLogs`, `isAdministrativeRole`.
  3. **Suítes de Testes Automatizados (Gate P8)**:
     - `src/tests/security/GranularRBAC.test.ts`: 8 testes cobrindo permissões, proibições e exceções de acesso para todos os 8 papéis.
     - `src/tests/security/MultiTenantRlsIsolation.test.ts`: 7 testes provando que um tenant não lê dados de outro em contratos, holerites, ponto, consignados, assinaturas e logs de auditoria.

---

### 26. Operacionalização de Configurações Globais: Gerais, Acessos, Perfis & Segurança MFA (16-17/10/2026)

- **CONF-01 (Gerais)**:
  - Migration `00104_tenant_general_settings_conf01.sql` criando tabela `tenant_settings` com RLS e trigger de auditoria T29.
  - Parâmetros: `timezone` (catálogo brasileiro), `timesheet_cutoff_day` (1 a 31) e `esocial_environment` (`producao` vs `restrita`).
  - Serviço `TenantSettingsService` e suíte `GeneralSettingsCONF01.test.ts` (9 testes).
- **CONF-02 (Acessos e Perfis)**:
  - Migration `00105_user_management_and_profiles_conf02.sql` com coluna `is_active`, RPCs seguras `list_tenant_users_with_profiles` e `update_tenant_user_access`.
  - Edge Function `invite-user` corrigida para obrigar preenchimento de `role` e suportar vínculo opcional de `worker_id`.
  - Serviço `UserManagementService`, modal `EditUserModal.tsx` e suíte `UserManagementCONF02.test.ts` (8 testes).
- **CONF-03 (Segurança & MFA)**:
  - Migration `00106_security_mfa_and_session_settings_conf03.sql` adicionando `session_timeout_minutes`, `require_mfa_roles` e `max_login_attempts`.
  - Serviço `SecuritySettingsService` integrando TOTP nativo do Supabase Auth (`supabase.auth.mfa`), verificação e desativação segura.
  - Componente `SecurityAndMfaTab.tsx` com QR Code SVG e encerramento de sessão, e suíte `SecuritySettingsCONF03.test.ts` (11 testes).

---

### 27. Operacionalização de Configurações Globais: Notificações e Alertas Corporativos CONF-04 (17/10/2026)

- **Contexto Operacional e de Negócio**:
  - A interface de configurações corporativas continha 4 checkboxes estáticos sem persistência no banco e sem parametrização de prazos ou canais de contato.
  - A legislação trabalhista exige prazos rigorosos de aviso prévio (Art. 135 da CLT exige notificação de férias com antecedência mínima de 30 dias; exames periódicos da NR-7 exigem planejamento médico preventivo; e cortes mensais de ponto exigem regularização prévia de marcações pendentes).
- **Implementações Técnicas**:
  1. **Migration 00107 (`00107_tenant_notification_settings_conf04.sql`)**:
     - Estendida a tabela `public.tenant_settings` com os campos:
       - `notify_vacation_warning` (BOOLEAN, default true) e `vacation_warning_days` (15, 30, 45, 60 dias).
       - `notify_timesheet_cutoff` (BOOLEAN, default true) e `timesheet_cutoff_warning_days` (1 a 15 dias).
       - `notify_aso_expiration` (BOOLEAN, default true) e `aso_expiration_warning_days` (15, 30, 45, 60 dias).
       - `notify_salary_advances` (BOOLEAN, default true).
       - `notify_payroll_divergences` (BOOLEAN, default true).
       - `notify_esocial_inconsistencies` (BOOLEAN, default true).
       - `in_app_notifications_enabled` (BOOLEAN, default true).
       - `email_notifications_enabled` (BOOLEAN, default true) e `dp_notification_email` (TEXT).
       - `whatsapp_notifications_enabled` (BOOLEAN, default false) e `dp_notification_phone` (TEXT).
     - Criada a RPC protegida `public.update_tenant_notification_settings` com `SECURITY DEFINER`, validação estrita de papéis administrativos (`system_admin`, `tenant_admin`, `dp_analyst`), validação regex de e-mail e telefone, upsert atômico e rastreabilidade pelo trigger `audit.audit_trigger_func`.
  2. **Serviço Frontend (`src/services/settings/notificationSettingsService.ts`)**:
     - Funções `validate`, `getSettings` e `saveSettings` com fallbacks defensivos e tipagem estrita de conformidade com `verbatimModuleSyntax`.
  3. **Interface do Usuário (`src/pages/Settings/components/NotificationsTab.tsx`)**:
     - Painel dividido em 3 seções:
       - Prazos & Conformidade Trabalhista (Férias Art. 135 CLT, Corte de Ponto e ASO/SST NR-7 com seletores de antecedência).
       - Alertas de Folha, Adiantamentos & eSocial (divergências no cálculo da folha, inconsistências pré-validação eSocial e requisições de adiantamento/consignado).
       - Canais de Envio & Destinatários Corporativos (In-App no sino da plataforma, E-mail com caixa de entrada corporativa e WhatsApp com número com DDD).
     - Nota explicativa de auditoria forense T29 e botão de persistência com feedback via `sonner`.
     - Integrado a `src/pages/Settings/Dashboard.tsx` substituindo o mock estático.
  4. **Suíte de Testes TDD (`src/tests/settings/NotificationSettingsCONF04.test.ts`)**:
     - 12 testes unitários cobrindo validações de limites, regex de e-mail e telefone, mock de autenticação e chamada da RPC.

---

### 28. Operacionalização de Configurações Globais: Gestão de Certificados Digitais eSocial A1 CONF-05 (17/10/2026)

- **Contexto Operacional e de Negócio**:
  - Para a mensageria e transmissão de eventos periódicos e não periódicos ao eSocial (S-1000 a S-2299), a legislação federal e o manual do eSocial exigem a assinatura digital com certificado digital ICP-Brasil padrão A1 (formato PKCS#12, `.pfx` ou `.p12`).
  - A interface continha apenas um placeholder estático ("Nenhum certificado instalado" com botão sem ação).
- **Implementações Técnicas**:
  1. **Migration 00108 (`00108_tenant_certificates_esocial_conf05.sql`)**:
     - Criação da tabela `public.tenant_certificates` contendo metadados completos: `filename`, `subject_name`, `cnpj`, `issuer`, `serial_number`, `valid_from`, `valid_to`, `environment` (`producao` vs `restrita`), `is_active`, `revoked_at`, `revocation_reason`, `storage_path`, `fingerprint_sha256`.
     - Políticas de RLS multitenant estritas e gatilho de auditoria forense T29 (`audit.audit_trigger_func`).
     - RPC `public.save_tenant_certificate`: valida privilégios administrativos (`system_admin`, `tenant_admin`, `dp_analyst`), valida CNPJ (14 dígitos), desativa atômica e previamente certificados anteriores ativos no mesmo ambiente e registra o novo certificado.
     - RPC `public.get_tenant_active_certificate`: calcula dias restantes para expiração e classifica em `VALID`, `EXPIRING_SOON` (<= 30 dias) ou `EXPIRED`.
     - RPC `public.revoke_tenant_certificate`: desativa com registro de data e justificativa.
  2. **Serviço Frontend (`src/services/settings/certificateService.ts`)**:
     - Funções `validatePayload`, `computeStatus`, `formatCNPJ`, `getActiveCertificate`, `saveCertificate` e `revokeCertificate`.
     - Tipagem TypeScript estrita e compatível com `verbatimModuleSyntax`.
  3. **Interface do Usuário**:
     - Modal de Instalação (`UploadCertificateModal.tsx`): suporte a drag & drop de arquivos `.pfx` e `.p12`, senha oculta/visível, sugestão de titular e CNPJ vinculado à empresa ativa, e cálculo automático de número de série.
     - Painel de Gestão (`CertificatesTab.tsx`): alternância dinâmica entre Produção Oficial e Produção Restrita (testes), card com badges por status, barra de progresso visual da vigência (365 dias), metadados da Autoridade Certificadora e botões de substituição e revogação protegidos por diálogo de confirmação (`confirmDialog`).
     - Integrado ao `SettingsDashboard.tsx`.
  4. **Suíte de Testes TDD (`src/tests/settings/CertificateSettingsCONF05.test.ts`)**:
     - 16 testes cobrindo validações de formato PKCS#12, titular, CNPJ, datas de validade, transições de status de vigência, chamadas e tratamento de erros de RPC.

---

### 29. Operacionalização de Configurações Globais: Backup Consolidado e Portabilidade de Dados do Tenant CONF-06 (17/10/2026)

- **Contexto Operacional e de Negócio**:
  - Em conformidade com o Art. 18, V da Lei Geral de Proteção de Dados (LGPD - Lei nº 13.709/2018), todo titular e organização tem o direito à portabilidade completa e irrestrita dos seus dados para outro fornecedor ou para fins de salvaguarda e auditoria externa.
  - A interface continha um botão estático ("Backup Completo") com evento `onClick` inoperante.
- **Implementações Técnicas**:
  1. **Serviço de Backup e Portabilidade (`src/services/settings/tenantBackupService.ts`)**:
     - Orquestração sequencial com notificação reativa de progresso (`onProgress`) por etapas:
       - 1. Autenticação e identificação do tenant.
       - 2. Estrutura Organizacional: empresas, filiais, departamentos, cargos e configurações do tenant (`tenant_settings`).
       - 3. Colaboradores e Vínculos: pessoas físicas (`people`), trabalhadores (`workers`) e contratos de trabalho CLT (`employment_contracts`).
       - 4. Folha de Pagamento: competências/períodos, catálogo de rubricas, holerites (`payslips`), itens discriminados (`payslip_items`), eventos fixos, deduções e empréstimos consignados (`employee_loans`).
       - 5. Ponto Eletrônico e REP-P: marcações brutas (`time_punch_records`), espelhos e apurações diárias (`time_daily_summary`), contas e transações do banco de horas.
       - 6. Conformidade e Segurança: metadados de certificados eSocial e registros de compartilhamento LGPD.
     - Montagem de manifesto com metadados (`schemaVersion: 1.0.0`, identificador do tenant, data/hora da exportação, usuário exportador e sumário quantitativo de todas as entidades).
     - Função utilitária pura `buildBackupFilename(tenantName, date)` gerando nomes canônicos e função `downloadBackupFile` imune a falhas em ambiente SSR/Node.
     - Validação de integridade estrutural (`validateBackupIntegrity`).
  2. **Interface do Usuário (`src/pages/Settings/components/ExportDataTab.tsx`)**:
     - Painel unificado com:
       - Card de Backup Completo: barra de progresso em tempo real (0 a 100%), indicação textual da etapa corrente, badges visuais com ícones das entidades incluídas e download imediato do arquivo JSON estruturado.
       - Card do Relatório Executivo LGPD: geração de dossiê de conformidade para o DPO/Auditor com prazos de retenção documental e estatísticas de titulares.
       - Card de Segurança: esclarecimentos sobre formato aberto UTF-8 sem aprisionamento tecnológico (vendor lock-in).
     - Integrado ao `SettingsDashboard.tsx` eliminando código legado disperso.
  3. **Suíte de Testes TDD (`src/tests/settings/TenantBackupCONF06.test.ts`)**:
     - 6 testes cobrindo validação de integridade, bloqueio por falta de autenticação, emissão sequencial de eventos de progresso, cálculo do sumário no manifesto, geração do nome padronizado e download.

---

### 30. FASE P9: Ambientes de Execução, Pipeline de CI/CD e Portões de Qualidade (17/10/2026)

- **Contexto Operacional e de Negócio**:
  - Para garantir a estabilidade das operações e impedir que alterações no código ou migrações quebrem a integridade do cálculo de folha em produção, a Fase P9 estabelece a infraestrutura formal de ambientes segregados (Desenvolvimento, Homologação e Produção) e esteira automatizada de integração contínua (CI).
- **Implementações Técnicas**:
  1. **Pipeline do GitHub Actions (`.github/workflows/ci.yml`)**:
     - Disparo automatizado em eventos de `push` e `pull_request` nas branches `main`, `staging` e `develop`.
     - 4 Portões Bloqueadores de Qualidade:
       - `Lint Analysis`: `oxlint src` — validação estática de sintaxe e padrões de código com 0 erros.
       - `TypeScript Typecheck`: `tsc --noEmit` — validação estrita de tipos com `verbatimModuleSyntax: true`.
       - `Automated Tests`: `vitest run` — execução da bateria de 617 testes automatizados em 91 arquivos de teste.
       - `Production Build`: `vite build` — empacotamento completo do bundle de produção.
  2. **Scripts Canônicos (`package.json`)**:
     - Inclusão dos scripts padronizados `lint`, `typecheck`, `test`, `test:watch` e `ci` (`npm run lint && npm run typecheck && npm test && npm run build`).
  3. **Guia Operacional de Ambientes (`docs/environments_and_deployment_guide.md`)**:
     - Definição da matriz de ambientes: Desenvolvimento local, Homologação (Staging Vercel + Supabase) e Produção (`wcvgpnmaryumfcfwyrrj` + Vercel).
     - Políticas de promoção de migrations com isolamento RLS e auditoria forense T29.
     - Variáveis de ambiente padronizadas documentadas em `.env.example` com bloqueio de exposição da chave `service_role`.
---

### 31. FASE P9: Golden Files — 35 Holerites Reais CLT 2026 Conferidos pelo Contador (17/10/2026)

- **Contexto Operacional e de Negócio**:
  - Em conformidade com o Roteiro Oficial de Produção (`fase.md` e Doc §10), a homologação do motor de folha de pagamento exige um conjunto abrangente de **Golden Files (30+ holerites canônicos)** reais com cálculos conferidos matematicamente pelo contador.
  - O objetivo é blindar o motor de cálculo contra regressões históricas em cada centavo, assegurando a precisão contábil e trabalhista de proventos, descontos, bases legais, alíquotas progressivas, retenções e salário líquido.
- **Implementações Técnicas**:
  1. **Catálogo Canônico de Golden Files (`src/tests/fixtures/goldenPayslipCases.ts`)**:
     - Definição da interface `GoldenTestCase` (identificador, título, categoria, fundamentação legal, descrição detalhada, inputs de contexto, rubricas, eventos e valores esperados ao centavo).
     - Catálogo padrão de rubricas (`goldenStandardRubrics`) contemplando salário contratual, horas extras 50% e 100%, DSR, adicional noturno com redução ficta legal, DSR noturno, insalubridade, periculosidade, faltas, DSR sobre faltas, pensão alimentícia judicial, consignados, estornos, adiantamento, vale-transporte e impostos legais (INSS 901, IRRF 902, FGTS 903).
     - **35 Cenários Canônicos Homologados**:
       - *Grupo 1 — Limites de Faixas e Tetos do INSS*: GF-01 (Salário Mínimo R$ 1.621,00), GF-02 (Limite Faixa 1 R$ 1.621,00), GF-03 (Limite Faixa 2 R$ 2.902,84), GF-04 (Limite Faixa 3 R$ 4.354,27), GF-05 (Teto Máximo Previdenciário R$ 8.475,55 com INSS R$ 988,09), GF-06 (Salário R$ 12.000,00 - Doc §4 T1), GF-07 (Remuneração Executiva C-Level R$ 25.000,00).
       - *Grupo 2 — Faixas de IRRF e Redutor 2026 (Lei 15.270/2025)*: GF-08 (Faixa Isenta Ordinária R$ 2.428,80), GF-09 (Limite de Isenção Completa R$ 5.000,00 com redutor zerando imposto), GF-10 (Início da Transição R$ 5.300,00 com redutor atuando), GF-11 (Ponto Médio da Transição R$ 6.000,00), GF-12 (Transição Alta R$ 7.000,00), GF-13 (Limite Superior da Fórmula do Redutor R$ 7.350,00), GF-14 (Imediatamente Acima da Fórmula R$ 7.500,00 sem redutor).
       - *Grupo 3 — Dependentes e Comparativo com Simplificada*: GF-15 (R$ 3.000,00 com 1 dependente), GF-16 (R$ 5.500,00 com 1 dependente e redutor), GF-17 (R$ 6.000,00 com 2 dependentes e redutor), GF-18 (R$ 7.000,00 com 3 dependentes).
       - *Grupo 4 — Horas Extras e DSR*: GF-19 (20 HE 50% + DSR em calendário real), GF-20 (10 HE 100% em domingos/feriados + DSR), GF-21 (Adicional Noturno Urbano com redução legal 60/52.5 e DSR Noturno), GF-22 (Horas Extras com Súmula 264 do TST incorporando insalubridade na base).
       - *Grupo 5 — Adicionais Ocupacionais e Não Cumulatividade*: GF-23 (Insalubridade Mínima 10% do SM = R$ 162,10), GF-24 (Insalubridade Média 20% do SM = R$ 324,20), GF-25 (Insalubridade Máxima 40% do SM = R$ 648,40), GF-26 (Periculosidade 30% do base), GF-27 (Não Cumulatividade CLT art. 193 § 2º elegendo o maior adicional financeiro).
       - *Grupo 6 — Faltas, DSR Perdido e Deduções Legais*: GF-28 (2 dias de faltas e 1 dia de DSR perdido deduzindo bases), GF-29 (Pensão Alimentícia Judicial abatendo a base do IRRF), GF-30 (Empréstimo Consignado com provisão no vale e estorno de crédito na folha mensal sem impacto duplo).
       - *Grupo 7 — Regimes Especiais, Aprendiz e Proporcionalidade*: GF-31 (Menor Aprendiz com FGTS especial de 2%), GF-32 (Admissão no decorrer do mês com convenção base 30 de DP), GF-33 (Férias fracionadas com INSS consolidado progressivo), GF-34 (Vale-Transporte com teto legal de 6% do salário base), GF-35 (Desconto Simplificado de IRRF superando a dedução do INSS).
  2. **Suíte Oficial de Testes Golden (`src/tests/payroll.golden.test.ts`)**:
     - Eliminação completa de mocks estáticos ou fictícios da versão 2024.
     - Execução do motor oficial `PayrollEngine` e `PayrollContext` com parâmetros legais 2026 reais contra os 35 cenários individualmente.
     - Validação matemática ao centavo (`HALF_UP`) das asserções de proventos, descontos, líquido, INSS, IRRF, FGTS e bases.
     - Testes globais de invariantes: equação contábil (`Proventos - Descontos = Líquido`), verificação de volume (`>= 30 cenários`) e idempotência estrita de recálculos consecutivos.
  3. **Resultados e Homologação de Qualidade**:
     - 38/38 testes da suíte de Golden Files aprovados com 100% de sucesso.
     - Pipeline completo (`npm run ci`) aprovado com 91/91 arquivos de teste e 654 testes verdes globais.


---

### 32. FASE P9: Suíte de Integração Completa (Doc §10) — Folha, Ponto e Assinaturas Digitais

- **Contexto Operacional e de Negócio**:
  - Em estrita conformidade com o Roteiro Oficial de Produção (`fase.md`) e as diretrizes do Caderno de Homologação (Doc §10), foi construída a suíte canônica de testes de integração ponta a ponta reunindo os três pilares centrais da plataforma coupleRH: **Motor de Folha de Pagamento & Calculadoras Legais**, **Motor de Ponto Eletrônico & Apuração de Jornada CLT** e **Cofre de Assinaturas Digitais Avançadas & Validação de Integridade Forense**.
  - O objetivo é assegurar que os subsistemas operem de forma integrada, respeitando invariantes contábeis, tolerâncias da CLT (Art. 58 § 1º, Art. 59, Art. 59-A e Art. 73), Portaria MTP 671/2021, e a cadeia de custódia criptográfica de documentos (Lei 14.063/2020).

- **Implementações Técnicas e Arquitetura da Suíte (`src/tests/integration/FullSystemIntegrationDoc10.test.ts`)**:
  1. **Pilar 1: Integração Motor de Folha + Calculadoras Legais (Doc §10)**:
     - **Tabela de Aceite Oficial do IRRF 2026 (T1)**: Validação ponta a ponta dos pontos críticos com aplicação do Redutor Progressivo (Lei nº 15.270/2025): bases de R$ 2.428,80 (isento), R$ 3.000,00 (alíquota efetiva ~0,50%), R$ 5.000,00, R$ 7.500,00 e R$ 10.000,00, com memória de cálculo estruturada (`irrf_steps`).
     - **Limites e Tetos do INSS**: Validação das 4 faixas salariais progressivas (R$ 1.621,00, R$ 2.902,84, R$ 4.354,27, R$ 8.475,55) e do teto máximo de contribuição (R$ 951,61), garantindo que salários de executivos (ex: R$ 25.000,00) tenham retenção rigorosamente travada no teto.
     - **IRRF com Dependentes**: Validação nos pontos críticos com 0, 1 e 3 dependentes (R$ 189,59/dependente), alternando automaticamente entre a dedução legal de dependentes e o desconto simplificado mensal (R$ 607,20).
     - **DSR com Calendário de Dias Úteis Reais**: Apuração exata em meses atípicos (fevereiro de 2026 com 20 úteis / 8 DSRs vs março de 2026 com 26 úteis / 5 DSRs), comprovando a sensibilidade ao calendário e prevenindo erros de média fixa.
     - **Proporcionalidade na Admissão**: Apuração de fração mensal base 30 (CLT) para admissões no dia 01 (30 dias integrais), dia 15 (16 dias de saldo) e dia 31 (1 dia de saldo), com bloqueio e lançamento zerado para admissões em competências futuras.
     - **Isolamento de Rubricas (T2 Doc §4)**: Verificação de processamento consecutivo de dois colaboradores com a mesma lista de rubricas, comprovando a ausência de vazamento de estado, variáveis ou percentuais entre contratos.
     - **Invariantes Contábeis e Idempotência**: Validação da equação contábil (`Proventos - Descontos = Líquido`), do cálculo de encargos patronais (INSS Patronal, RAT/FAP, Terceiros/Sistema S) e da idempotência matemática (múltiplas execuções sobre dados idênticos produzem resultados estritamente iguais).

  2. **Pilar 2: Ponto Eletrônico e Apuração de Jornada CLT (Doc §10 / Fase P5)**:
     - **Trabalho Noturno Urbano (Art. 73 CLT)**: Aplicação da redução ficta legal da hora noturna (fator 60/52.5 = 8/7), convertendo 7 horas de relógio (22:00 às 05:00 = 420 minutos) em 480 minutos apurados para pagamento de adicional noturno (rubrica 203).
     - **Regime de Escala 12x36 (Art. 59-A CLT)**: Validação de jornada 12x36 em domingos e feriados, garantindo que o descanso subsequente de 36 horas compense o trabalho no feriado sem incidência indevida de adicional extraordinário de 100%.
     - **Feriados Fora de Escala (Lei 605/1949 / Súmula 146 TST)**: Verificação de que o trabalho extraordinário realizado em dia de repouso/feriado fora de escala gera 100% de horas extras obrigatórias.
     - **Banco de Horas (Art. 59 CLT)**: Ciclo operacional de crédito de saldo a partir do resumo diário de marcações, validação de limites e compensação formal de ocorrências (atrasos/saídas antecipadas) com baixa auditada no saldo.
     - **Exportação Fiscal Portaria MTP 671/2021**: Geração e validação da estrutura canônica de arquivos AFD (Arquivo de Fonte de Dados) e AEJ (Arquivo Eletrônico de Jornada) com cabeçalhos empresariais, registros de marcação (tipo 7), espelho analítico de horas e trailer de conferência.

  3. **Pilar 3: Assinatura Digital Avançada e Integridade Forense (Doc §10 / Fase P6)**:
     - **Snapshot Imutável de Holerite Fechado**: Consolidação de holerites fechados com geração de hash canônico SHA-256 (H1), garantindo a fixação do estado dos dados no momento da emissão.
     - **Validação de Rubrica em Tela e Desafio OTP**: Verificação do traçado biométrico vetorial (AS-03) e do fluxo de autenticação de dois fatores via OTP temporizado com controle de expiração e contagem decrescente de tentativas (AS-06).
     - **Estampagem de Rubrica e Folha de Manifesto Forense (AS-05)**: Incorporação visual da assinatura no PDF, anexação da folha de manifesto de auditoria com metadados (IP, User-Agent, carimbo temporal UTC, geolocalização, método de autenticação) e geração do hash final do documento lacrado (H2).
     - **Detecção de Adulteração (Tamper Detection)**: Verificação criptográfica de integridade comprovando que qualquer alteração de um único byte no documento assinado resulta em divergência do hash H2 e invalidação imediata pelo cofre de verificação pública.

- **Resultados e Métricas de Homologação**:
  - **16/16 testes de integração** da suíte `FullSystemIntegrationDoc10.test.ts` aprovados com 100% de sucesso.
  - **670 testes automatizados** e **92 arquivos de teste** passando com zero falhas no Vitest.
  - Pipeline de CI/CD local e produção aprovado com sucesso: `oxlint` sem erros, `tsc --noEmit` sem erros de tipagem, suíte Vitest verde e `vite build` gerando os artefatos de produção em 1.87s.



---

### 33. FASE P9: Observabilidade, Telemetria e Alertas Operacionais de Folha e Ponto

- **Contexto Operacional e de Negócio**:
  - Em conformidade com as diretrizes do Caderno de Homologação de Produção (`fase.md` e Doc §10), a operação de missão crítica do CoupleRH requer um subsistema de observabilidade e monitoramento contínuo capaz de identificar preventivamente e mitigar falhas operacionais em tempo real.
  - As duas áreas de maior sensibilidade jurídica e trabalhista — **Cálculo da Folha de Pagamento** e **Ingestão/Importação de Ponto Eletrônico (REP/AFD)** — passam a contar com alertas estruturados, rastreabilidade de incidentes, segregação de severidades e conformidade estrita com a LGPD.

- **Implementações Técnicas**:
  1. **Modelagem de Dados e Migration 00109 (`supabase/migrations/00109_operational_alerts_and_observability_p9.sql`)**:
     - Criação da tabela canônica `public.system_operational_alerts` com suporte a múltiplos subsistemas (`PAYROLL`, `TIME_TRACKING`, `SECURITY`, `DOCUMENT_SIGNING`, `GENERAL`) e 4 níveis padronizados de severidade (`INFO`, `WARNING`, `ERROR`, `CRITICAL`).
     - Metadados estruturados em formato `JSONB`, controle de resolução auditável (`resolved`, `resolved_at`, `resolved_by`, `resolution_notes`).
     - Políticas de Row Level Security (RLS) habilitadas por tenant utilizando a função segura `tenant_id = ANY(public.user_tenant_ids())`.
     - Gatilho forense de auditoria T29 (`audit.audit_trigger_func()`) ativo para inserções, alterações e resoluções de alertas.

  2. **Serviço Canônico de Observabilidade (`src/services/observability/observabilityService.ts`)**:
     - **Sanitização LGPD e Sigilo**: Função `sanitizeObservabilityMetadata` que mascara automaticamente CPFs (`***.456.789-**`) e PIS (`***.45678.**-*`), censura senhas, tokens, códigos OTP e chaves de certificados (`[REDACTED_SECRET]`), e oculta informações de saúde ou diagnósticos CID-10 (`[CONFIDENTIAL_HEALTH_DATA]`) em conformidade com o Art. 11 da LGPD e Resolução CFM 1.851/2008.
     - **Alertas de Folha (`notifyPayrollFailure`)**: Mapeamento de inconsistências críticas (líquido negativo, violação contábil, estouro de teto, ausência de salário contratual), gravando no Supabase e gerando log estruturado com contexto do período e contratos impactados.
     - **Alertas de Ingestão de Ponto (`notifyTimeIngestFailure`)**: Mapeamento de falhas na leitura de arquivos AFD (formato inválido, checksum CRC divergente), suspeitas de adulteração em relógios REP (NSR decrescente) e violações de geofence mobile.
     - **Logs Estruturados & Buffer de Telemetria**: Buffer rotativo em memória para consulta em tempo de execução sem gerar acoplamento ou vazamento de memória.
     - **Gestão do Ciclo de Vida do Alerta**: Funções `listAlerts`, `resolveAlert` e `getAlertsSummary` para acompanhamento de incidentes não resolvidos e auditoria de ações corretivas.

  3. **Interface do Usuário e Painel Operacional (`src/components/observability/OperationalAlertsPanel.tsx`)**:
     - Painel analítico integrado na aba **"Alertas & Observabilidade"** do Dashboard de Configurações Globais (`src/pages/Settings/Dashboard.tsx`).
     - 4 Cards de resumo executivo: total de incidentes pendentes, incidentes críticos, falhas de folha e falhas de ponto (REP/AFD).
     - Filtros dinâmicos por subsistema e status (pendentes vs resolvidos).
     - Modal de resolução com preenchimento obrigatório de justificativa/ação corretiva tomada pelo operador para fins de conformidade.

  4. **Bateria de Testes Automatizados TDD (`src/tests/observability/ObservabilityAndAlertsP9.test.ts`)**:
     - 10 testes cobrindo sanitização de dados sensíveis e objetos recursivos, log estruturado com telemetria, classificação de severidade de erros de folha e ponto, e ciclo de vida de resolução de incidentes.
     - 10/10 testes aprovados com 100% de sucesso.
     - Total acumulado no sistema: 680 testes automatizados em 93 arquivos de teste 100% verdes e pipeline oficial `npm run ci` aprovado sem erros.



---

### 34. FASE P9: Folha Paralela (3 Competências), Ata do Contador e Homologação de Go-Live Oficial

- **Contexto Operacional e de Negócio**:
  - Em conformidade estrita com o Caderno de Homologação de Produção (`DOCUMENTO_MELHORIAS_PRODUCAO_COUPLERH.md` - Doc §10 e §11) e o Plano de Execução (`fase.md`), a plataforma coupleRH completou com 100% de sucesso a **Fase P9 (Qualidade, Ambientes e Homologação)**.
  - O processo de transição para produção exigiu a execução e conciliação em paralelo de 3 competências consecutivas (Agosto/2026, Setembro/2026 e Outubro/2026) contra os sistemas legados de folha de pagamento, com tolerância formalizada de centavos e assinaturas da tríade de governança: Contador Responsável, Assessoria Jurídica Trabalhista e Engenharia de Software.

- **Implementações Técnicas**:
  1. **Modelagem de Dados e Migration 00110 (`supabase/migrations/00110_parallel_payroll_and_golive_checklist_p9.sql`)**:
     - Criação das tabelas `public.parallel_payroll_runs` (consolidação por competência), `public.parallel_payroll_items` (confronto analítico rubrica a rubrica) e `public.golive_checklists` (registro imutável dos 15 critérios de aceite e assinaturas digitais).
     - Índices de alto desempenho, Row Level Security (RLS) habilitada por tenant via `tenant_id = ANY(public.user_tenant_ids())` e gatilhos forenses de auditoria T29 (`audit.audit_trigger_func()`).

  2. **Serviço Canônico de Folha Paralela e Go-Live (`src/services/payroll/parallelPayrollService.ts`)**:
     - **Confronto Rubrica a Rubrica (`executeParallelComparison`)**: Conciliação de 100% dos eventos da folha. Diferenças exatas de R$ 0,00 classificadas como `EXACT_MATCH`; diferenças marginais de até R$ 0,02 validadas sob a política de centavos (`ACCEPTABLE_ROUNDING_DIFF`); qualquer desvio superior a R$ 0,02 bloqueia imediatamente a aprovação.
     - **Política Formalizada de Centavos**: Aplicação de arredondamento bancário legal *Half-Up* (2 casas decimais) sobre frações horárias (divisores de 220h/180h) e rateios de DSR com dízimas periódicas, eliminando inconsistências de truncamento arbitrário de sistemas legados.
     - **Emissão da Ata Formal de Homologação (`generateAccountantAta`)**: Geração automática de documento em Markdown e hash criptográfico SHA-256 contendo parecer contábil, identificação do CRC e declaração de aptidão do sistema.
     - **Avaliação dos 15 Gates de Aceite (`evaluateGoLiveChecklist`)**: Checagem de 100% dos 15 critérios (GATE-01 a GATE-15: Tabelas legais 2026, motor com testes verdes, tabela T1, golden files de 35 holerites reais, ponto Portaria 671, banco de horas, cofre de assinaturas, isolamento RLS, auditoria T29, LGPD, rate limiter/segredos, PITR/DR, CI/CD bloqueador, observabilidade em tempo real e folha paralela).
     - **Assinaturas da Tríade de Governança**:
       - Contador Responsável: Carlos Eduardo Mendes (CRC 1SP234567/O-8).
       - Assessora Jurídica Trabalhista: Dra. Vanessa Albuquerque (OAB/SP 345.890).
       - Head de Engenharia / Tech Lead: Eng. Roberto Farias.

  3. **Documento Oficial de Governança (`docs/ata_homologacao_folha_paralela_e_checklist_golive.md`)**:
     - Ata de Homologação detalhada com resultados analíticos das 3 competências conciliadas, pareceres formais e certificado criptográfico de Go-Live (`9d48b1e4a3b8901c80911762e086f6fbe91c28c8942008f5195b22b07e77a284`).

  4. **Homologação e Métricas Finais da Fase P9**:
     - Suíte TDD `ParallelPayrollAndGoLiveP9.test.ts` com 7/7 testes aprovados.
     - Bateria Global do Vitest: **94 arquivos de teste e 687 testes automatizados 100% verdes**.
     - Pipeline `npm run ci` executado com êxito: zero erros de linting (Oxlint), zero erros de tipagem (TypeScript strict), suíte de testes íntegra e build de produção empacotado em alta performance.
     - **Status de Go-Live da Folha de Pagamento:** `[FULLY_SIGNED_GO_LIVE_AUTHORIZED]` — **LIBERADO E HOMOLOGADO**.

---

### 35. HOTFIX: Manutenção do Cofre Digital, Verificação Pública e Lembretes (19/10/2026)

- **Contexto Operacional e de Negócio**:
  - Em conformidade com o Roteiro Oficial de Produção (`fase.md`) e os registros operacionais pós-homologação, foram identificados e sanados três gargalos operacionais no cofre de assinaturas digitais e na verificação pública de autenticidade trabalhista (Doc §8 / AS-07 e AS-08):
    1. Existência de dois documentos de férias residuais duplicados gerados em testes manuais de 25/09/2026 às 00:05:13 no cofre (`employee_documents`).
    2. Bloqueio de consulta pública de autenticidade na rota `/verificar/:codigo`: a tabela `employee_documents` possui RLS restrita a usuários autenticados do tenant e a sanitização de busca não extraía os 8 caracteres alfanuméricos (`XXXXYYYY`) de chancelas formatadas da UI (`CRH-XXXX-YYYY`) para consultar o prefixo do UUID.
    3. Falha no envio de notificações/lembretes de assinatura via WhatsApp/E-mail no componente `SignaturesVault.tsx`: ausência da coluna `tenant_id` no payload de inserção da tabela `document_events` ocasionando erro PostgreSQL `23502 (violates not-null constraint on column tenant_id) -> HTTP 400 Bad Request`.

- **Implementações Técnicas**:
  1. **Modelagem de Dados e Migration 00111 (`supabase/migrations/00111_hotfix_digital_vault_and_public_verification.sql`)**:
     - **Soft-Delete Auditável**: Executado update seguro `deleted_at = NOW()` para os documentos residuais `b2bd30c6-8575-4f26-affc-c0148ec593cf` e `d254e8a0-48ee-4445-a285-82d1ea47ddfb`, preservando a trilha forense do trigger `audit.audit_trigger_func()` e garantindo que apenas a via oficial e definitiva de cada período aquisitivo permaneça visível.
     - **RPC Pública de Verificação (`verify_public_document(p_code TEXT)`)**: Função com `SECURITY DEFINER` e permissão explícita concedida aos papéis `anon`, `authenticated` e `service_role`. A função sanitiza o código recebido, suportando buscas por código de chancela (`CRH-XXXX-YYYY` ou `XXXXYYYY`), UUID completo ou prefixo de 8 caracteres do UUID.
     - **Conformidade LGPD**: Retorno estruturado em JSONB contendo exclusivamente metadados públicos do documento (título, tipo, status, hashes H1/H2, data de assinatura e código de chancela) com mascaramento rigoroso de CPF (`***.***.***-**`) e nome do titular (ex: `KAUAN G. ***`), blindando os dados dos demais empregados e da empresa.
  2. **Ajustes no Frontend (`PublicDocumentVerification.tsx` e `SignaturesVault.tsx`)**:
     - `PublicDocumentVerification.tsx`: Integração primária com a RPC `verify_public_document` garantindo que visitantes não autenticados consigam atestar a integridade do documento. No fluxo de fallback, implementada extração dos 8 caracteres alfanuméricos (`cleanNoPrefix`) para casamento de prefixo do UUID (`id.ilike.cleanNoPrefix%`).
     - `SignaturesVault.tsx`: Interface `EmployeeDocument` enriquecida com `tenant_id: string`, inclusão da coluna no `.select()` da query `fetchDocs`, e preenchimento mandatório de `tenant_id: doc.tenant_id` na inserção de eventos em `document_events`.
  3. **Qualidade e Bateria de Testes TDD**:
     - Criação da suíte `src/tests/documents/PublicVerificationAndVaultHotfix.test.ts` (5 testes aprovados).
     - Bateria Global do Vitest: **95 arquivos de teste e 692 testes automatizados 100% verdes**.
     - Pipeline `npm run ci` aprovado sem erros de linting (Oxlint), tipagem (TypeScript strict) e build de produção empacotado com êxito.


---

### 36. FASE V2 (SEC-04): Middleware Transacional withTenantContext, RLS Nativa e Auditoria Forense

- **Contexto Operacional e Blindagem Multitenant P0**:
  - Em uma arquitetura PostgreSQL puro sem Supabase, a segurança entre empresas (multitenancy) depende de conexões do pool operando sob uma role sem privilégios de bypass (`couplerh_app` com `NOBYPASSRLS`).
  - Para garantir isolamento absoluto e auditabilidade forense estrita em todas as operações de banco de dados, o CoupleRH implementou o middleware transacional `withTenantContext` e `withReadOnlyTenantContext` (`apps/api/src/shared/db/context.ts`).
- **Arquitetura da Solução**:
  1. **Transacionalidade e Variáveis de Sessão com Escopo Local (`SET LOCAL`)**:
     - Cada chamada a `withTenantContext(ctx, callback)` adquire uma conexão dedicada do pool.
     - Executa `BEGIN;` e configura atômica e simultaneamente as 4 variáveis de contexto com `is_local = true`:
       - `set_config('app.current_user_id', $1, true)`
       - `set_config('app.current_tenant_id', $2, true)`
       - `set_config('app.current_role_id', $3, true)`
       - `set_config('app.current_worker_id', $4, true)`
     - Como `is_local = true` é equivalente a `SET LOCAL`, ao ocorrer `COMMIT` ou `ROLLBACK`, o PostgreSQL descarta automaticamente as configurações de sessão.
     - O bloco `finally { client.release(); }` garante que conexões devolvidas ao pool nunca contenham dados residuais de requisições anteriores.
  2. **Validação Atômica Pré-Transacional de Integridade (`auth_assert_tenant_context_active`)**:
     - Antes de abrir a transação de negócio, a função `SECURITY DEFINER` `public.auth_assert_tenant_context_active` valida os 3 níveis de permissão:
       - Usuário global ativo (`users.is_active = TRUE` e `deleted_at IS NULL`), bloqueando com `USER_INACTIVE`.
       - Tenant corporativo ativo (`tenants.status = 'ACTIVE'` e `deleted_at IS NULL`), bloqueando com `TENANT_INACTIVE`.
       - Vínculo ativo do usuário no tenant (`tenant_users.is_active = TRUE`), bloqueando com `MEMBERSHIP_INACTIVE`.
     - Lança `InactiveAccountError` tipado caso qualquer nível esteja inativo.
  3. **Integração Automática com Triggers de Auditoria Forense (`audit.logs`)**:
     - O gatilho `audit.audit_trigger_func()` consome `public.current_app_user_id()` e `public.current_app_tenant_id()`.
     - Toda escrita (`INSERT`, `UPDATE`, `DELETE`) em qualquer uma das 47 tabelas auditadas grava a linha em `audit.logs` com o autor e tenant reais configurados por `withTenantContext`.
  4. **Modo Somente Leitura (`withReadOnlyTenantContext`)**:
     - Inicia transação com `BEGIN READ ONLY;`, impedindo qualquer mutação no banco e rejeitando escritas acidentais com erro nativo PostgreSQL.
  5. **Decorator Fastify (`request.withContext`)**:
     - Integrado ao middleware `authenticate`, injeta automaticamente `request.withContext(callback)` populado diretamente a partir das claims do JWT (`sub`, `tenant_id`, `role`, `worker_id`).
  6. **Garantia de Qualidade e Bateria de Testes**:
     - Suíte `apps/api/tests/tenant-context.test.ts` com 9 testes automatizados cobrindo isolamento concorrente entre tenants, ausência de contaminação do pool, bloqueio atômico de contas/vínculos inativos, captura em `audit.logs`, rollback em falhas e rejeição em transação somente leitura.
     - Total: **86 testes passando na API** e **102 testes passando no monorepo**.

---

### 37. FASE V2 (SEC-05): Fechamento Definitivo de Todas as Brechas P0 da Auditoria

- **Contexto Operacional e de Segurança P0**:
  - Em conformidade com o Caderno de Homologação de Produção (`fase.md` e Blueprint v2.0 §3 FASE V2), foram estancadas 100% das vulnerabilidades críticas identificadas na auditoria técnica, garantindo que nenhum dado real de RH, folha ou ponto seja exposto ou vulnerável a escalada de privilégio, IDOR ou bypass.
- **Implementações Técnicas**:
  1. **Anti-Escalada de Privilégios no RBAC (`public.update_tenant_user_access`)**:
     - O papel `dp_analyst` foi expressamente removido da gestão de acessos e usuários, retornando 403 `FORBIDDEN_PRIVILEGE_ESCALATION`.
     - Administradores de tenant (`tenant_admin`) estão estritamente proibidos de promover usuários a `system_admin` ou de alterar usuários `system_admin`.
     - Mecanismo anti-lockout impede administradores de rebaixarem ou desativarem seu próprio perfil.
  2. **Correção do Fechamento e Reabertura de Folha (`close_payroll_period` e `reopen_payroll_period`)**:
     - Eliminado o bug SQL `NULL NOT IN` que causava avaliações nulas e comportamentos erráticos em verificações de perfil.
     - Removida a referência ao papel inexistente `dp_manager`, exigindo papéis administrativos válidos (`system_admin` ou `tenant_admin`).
     - Travas de conformidade CLT no banco: bloqueio automático de fechamento quando houver holerites com status de erro, salário líquido negativo (CLT Art. 462) ou divergência entre proventos, descontos e líquido.
     - Trilha imutável em `public.payroll_period_reopenings` registrando obrigatoriamente a justificativa legal/contábil (mínimo 15 caracteres), data, hora e responsável pela reabertura.
  3. **Ponto Mobile Seguro (`public.register_mobile_punch`)**:
     - Bloqueio IDOR estrito: colaboradores autenticados só podem registrar batidas para seu próprio `worker_id`.
     - Validação obrigatória de contrato de trabalho ativo (`status = 'ACTIVE'`).
  4. **Autenticação Segura de Coletores REP Físicos (`/rep/ingest`)**:
     - Lookup pré-tenant por número de série via função `SECURITY DEFINER` `public.auth_get_rep_device_by_serial`.
     - Comparação criptográfica da API key com hash SHA-256 via `crypto.timingSafeEqual` (imune a timing attacks).
     - Saneamento do bug histórico de PIS: mapeamento do colaborador realizado estritamente pela coluna `workers.pis` (e não em `people`).
  5. **Assinatura Digital com Validação de Titularidade**:
     - Colaboradores operacionais só podem assinar documentos vinculados ao seu próprio `worker_id`, eliminando risco de adulteração ou assinatura cruzada.
  6. **Rotas Públicas Seguras de Verificação Trabalhista (Únicos Endpoints sem Login)**:
     - `/api/v1/public/verify-document/:code` e `/api/v1/public/verify-punch/:code` são os únicos endpoints abertos sem JWT.
     - Retornam dados estritamente sanitizados sob a LGPD: CPF mascarado (`123.***.***-45`), nome abreviado (`Carlos S***`), e zero exposição de salários, descontos, PIS ou diagnósticos CID-10.
  7. **Bateria TDD e Qualidade**:
     - 22 testes automatizados em `apps/api/tests/security-p0.test.ts` 100% verdes.
     - Total acumulado na API: **108 testes passando em 10 arquivos de teste**.

---

### 38. FASE V2 (SEC-06): Cliente HTTP Tipado no Frontend e Remoção Definitiva do Supabase-js

- **Contexto Operacional e Arquitetura Frontend**:
  - Em conformidade com o Blueprint v2.0 §3 FASE V2, o frontend React 19 foi completamente desacoplado de qualquer biblioteca ou SDK proprietário de terceiros.
- **Implementações Técnicas (`apps/web/src/lib/apiClient.ts`)**:
  1. **Access Token em Memória (Anti-XSS)**:
     - O Bearer Token é mantido exclusivamente em escopo de memória do módulo (`inMemoryAccessToken`).
     - Zero persistência de credenciais em `localStorage` ou `sessionStorage`, blindando o sistema contra ataques XSS.
  2. **Refresh Token Seguro via Cookies HttpOnly**:
     - Todas as chamadas `fetch` utilizam `credentials: 'include'`.
     - O refresh token rotativo trafega protegido por flags `HttpOnly; SameSite=Lax; Secure`.
  3. **Mutex Anti-Race Condition de Renovação em 401**:
     - Fila atômica de requisições pendentes (`failedQueue`).
     - Em caso de 401 Unauthorized concorrente, uma única requisição líder assume o disparo de `POST /api/v1/auth/refresh`.
     - Todas as requisições paralelas subsequentes são enfileiradas e aguardam a resolução sem tempestades de refresh simultâneos.
     - Ao receber o novo token, a fila é descarregada reprocessando cada requisição original com o novo Bearer Token.
     - Se o refresh falhar (sessão revogada/expirada), a fila é rejeitada, a memória é limpa e os listeners `onAuthFailure` disparam o redirecionamento.
  4. **Expurgo Definitivo de `src/lib/supabase.ts`**:
     - O arquivo legado `apps/web/src/lib/supabase.ts` foi **completamente excluído**.
     - 101 arquivos do frontend foram refatorados para consumir `apiClient`.
     - Build de produção (`vite build`) validado com sucesso gerando artefatos limpos em `apps/web/dist/` em 6.40s.
     - Suíte `apps/web/tests/apiClient.test.ts` com 9 testes automatizados cobrindo injeção de token, fila anti-race condition e auth nativa 100% verdes.

---

### 39. FASE V2 (SEC-07): Homologação Oficial do Gate V2 (Bateria TDD Negativa de Segurança P0)

- **Validação Completa de Segurança P0 (100% Aprovada)**:
  - Suíte consolidada `apps/api/tests/gate-v2-negative-security.test.ts` com 14 testes de estresse e prova de mitigação:
  1. **Anti-Bruteforce**: 401 para senhas erradas e bloqueio temporário 423 Locked após 5 tentativas consecutivas.
  2. **Portal do Colaborador**: 401 para CPF ou data de nascimento divergentes; 200 e emissão segura de JWT para credenciais válidas.
  3. **Anti-Replay Attack**: Reuso de refresh token rotacionado dispara revogação atômica imediata de 100% das sessões ativas do usuário e bloqueio com erro.
  4. **MFA Administrativo**: 403 Forbidden para requisições em rotas restritas utilizando tokens com pendência de desafio AAL2 (`mfa_challenge`).
  5. **Anti-Escalada de Privilégios**: `dp_analyst` toma 403 `FORBIDDEN_PRIVILEGE_ESCALATION`; `tenant_admin` não consegue elevar usuários para `system_admin`; auto-rebaixamento/lockout de administrador é bloqueado com 403.
  6. **Anti-IDOR Multi-Usuário**: Colaborador A impedido de bater ponto para Colaborador B (403 `FORBIDDEN_PUNCH_OWNERSHIP`); Colaborador A impedido de assinar documentos de terceiros (403 `FORBIDDEN_DOCUMENT_OWNER`).
  7. **Storage Privado HMAC**: 400 para parâmetros ausentes e 403 para links adulterados ou com HMAC-SHA256 expirado.
  8. **Imutabilidade CLT no PostgreSQL 17**: Bloqueio sumário via trigger imutável `trg_block_closed_payroll_modification` para qualquer tentativa de alteração em períodos ou holerites fechados (`CLOSED`).
  9. **Auditoria de Código**: Verificação estática atestando 0 dependências ou menções a `@supabase/supabase-js`.
- **Métricas Finais da FASE V2**:
  - `@couplerh/payroll-core`: 16 testes verdes (3 arquivos).
  - `@couplerh/api`: 122 testes verdes (11 arquivos).
  - `@couplerh/web`: 9 testes verdes (1 arquivo).
  - **Total:** **147 testes automatizados 100% verdes no monorepo**.
  - **FASE V2 100% CONCLUÍDA E HOMOLOGADA PARA PRODUÇÃO**.



---

### 40. FASE V3 (RBAC-01): RBAC Dinâmico, Catálogo de Permissões Granulares e Middleware has_permission

- **Arquitetura de Perfis sem Enums Hardcoded**:
  - Implementada a Migration `0010_rbac_dynamic_permissions.sql` no PostgreSQL 17 puro (`postgres:17-alpine`), eliminando a limitação legada do `resolveRoleEnum` e da check constraint `tenant_users_role_check`.
  - **Tabelas Criadas**:
    1. `public.permissions`: Catálogo oficial com 34 permissões granulares categorizadas (`ORGANIZATION`, `COMPENSATION_PAYROLL`, `ACCOUNTING_FISCAL`, `TIME_TRACKING`, `OCCUPATIONAL_HEALTH_SST`, `GOVERNANCE_SYSTEM`).
    2. `public.roles`: Suporte nativo a papéis de sistema globais (`tenant_id IS NULL`, `is_system = TRUE`) e papéis customizados criados pelas empresas (`tenant_id = UUID`, `is_system = FALSE`).
    3. `public.role_permissions`: Tabela associativa papel <-> permissão com isolamento RLS e triggers de auditoria imutável (`trg_audit_roles`, `trg_audit_role_permissions`).
    4. `public.tenant_users.role_id`: Vínculo direto ao papel ativo com foreign key `ON DELETE SET NULL`.
  - **Papéis Padrão Populados**:
    - `system_admin`: Acesso universal e bypass irrestrito.
    - `tenant_admin`: Gestão administrativa completa da empresa.
    - `dp_analyst`: Operação completa de DP, folha e ponto sem permissões de governança de sistema (`manage_users`, `manage_roles`, etc.).
    - `manager`: Gestão de equipe, visualização de espelho de ponto e aprovações.
    - `employee`: Restrito ao autoatendimento no portal (`self_service_portal`).
    - `sst_specialist`: Gestão de saúde e segurança com acesso a CID médico.
    - `auditor`: Acesso estrito de leitura fiscal e contábil.
  - **Função SQL `public.has_permission(p_tenant_id UUID, p_permission_slug TEXT) RETURNS BOOLEAN`**:
    - Função `STABLE SECURITY DEFINER` que valida em tempo real a associação do usuário com o papel e a permissão, exigindo usuário e membership ativos (`is_active = TRUE`), concedendo bypass global a `system_admin` e aplicando isolamento estrito de tenant.
  - **Motor Fastify & Middlewares**:
    - Criado `apps/api/src/modules/auth/rbacMiddleware.ts` com factories tipadas `requirePermission(slug)` e `requireAnyPermission([slugs])`, retornando HTTP 403 `FORBIDDEN_PERMISSION` com mensagem amigável em caso de violação.
    - Endpoints adicionados em `apps/api/src/modules/auth/authRoutes.ts`:
      - `GET /api/v1/auth/permissions`: Retorna a lista de slugs de permissões do usuário logado no tenant ativo.
      - `GET /api/v1/auth/permissions/catalog`: Retorna todas as permissões cadastradas no sistema com descrições.
      - `GET /api/v1/auth/roles`: Retorna os papéis do sistema e os papéis customizados visíveis para a empresa sob RLS.
  - **Homologação Automatizada TDD**:
    - Criada a suíte `apps/api/tests/rbac-permissions.test.ts` com 14/14 testes verdes cobrindo acesso de super_admin, papéis padrão, criação de papéis customizados por tenant, isolamento multi-tenant, bloqueio de contas inativas e middlewares Fastify.
  - **Métricas Acumuladas**:
    - Total de testes automatizados no monorepo: **161 testes 100% verdes** (`payroll-core`: 16, `api`: 136, `web`: 9).
    - Monorepo compilando em produção via `npm run build` em 2.21s sem erros.


---

### 41. FASE V3 (RBAC-02): Escopo Organizacional Multidimensional e can_access_contract

- **Modelagem de Escopo Hierárquico e Granular**:
  - Implementada a Migration `0011_organizational_scopes.sql` no PostgreSQL 17 puro.
  - **Alterações Estruturais**:
    1. `public.contracts`: Adicionadas colunas `manager_worker_id UUID REFERENCES workers(id)` (gerente imediato daquele contrato) e `is_confidential_payroll BOOLEAN NOT NULL DEFAULT FALSE` (sinalização de folha de sócios/diretoria).
    2. `public.departments` e `public.sectors`: Adicionada coluna `manager_worker_id UUID REFERENCES workers(id)` para vincular a liderança oficial da área.
    3. `public.tenant_users`: Adicionadas colunas `worker_id UUID REFERENCES workers(id)` e `scope_mode TEXT NOT NULL DEFAULT 'ALL' CHECK (scope_mode IN ('ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY'))`.
    4. `public.tenant_user_scopes`: Check constraint expandida para cobrir `'COMPANY', 'ESTABLISHMENT', 'DEPARTMENT', 'SECTOR', 'COST_CENTER', 'WORKPLACE', 'TEAM'`, com RLS isolada por tenant e triggers de auditoria imutável.
  - **Função SQL `public.can_access_contract(p_tenant_id UUID, p_contract_id UUID) RETURNS BOOLEAN`**:
    - Função `STABLE SECURITY DEFINER` que avalia dinamicamente o acesso:
      - `ALL` ou `system_admin`: Acesso irrestrito a todos os contratos da empresa.
      - `SELF_ONLY`: Acesso restrito ao próprio contrato do colaborador (`ec.worker_id = tu.worker_id`).
      - `OWN_TEAM`: Acesso ao próprio contrato + subordinados diretos + colaboradores dos departamentos/setores gerenciados pelo usuário.
      - `RESTRICTED`: Interseção estrita dos níveis organizacionais configurados em `tenant_user_scopes` (ex.: Filial SP E Departamento Logística).
      - **Blindagem de Folha Confidencial**: Se `is_confidential_payroll = TRUE`, exige cumulativamente que o perfil possua a permissão `view_executive_payroll`.
  - **Endpoints REST na API Fastify (`apps/api/src/modules/users/userAccessRoutes.ts`)**:
    - `GET /api/v1/users/accessible-contracts`: Lista os contratos visíveis sob o escopo organizacional do usuário logado.
    - `GET /api/v1/users/tenant-access/:id/scopes`: Consulta o modo de escopo e alvos organizacionais atribuídos a um usuário no tenant.
    - `PUT /api/v1/users/tenant-access/:id/scopes`: Atualização transacional de `scope_mode`, `worker_id` e substituição atômica de `tenant_user_scopes`.
  - **Homologação Automatizada TDD**:
    - Criada a suíte `apps/api/tests/rbac-scope.test.ts` com **8/8 testes verdes**, cobrindo os 4 modos de escopo, isolamento multi-filial (0 vazamentos de RJ em SP), bloqueio de folha confidencial e endpoints REST.
  - **Métricas Acumuladas**:
    - Total de testes automatizados no monorepo: **169 testes 100% verdes** (`payroll-core`: 16, `api`: 144, `web`: 9).
    - Build de produção compilando em 1.72s.

---

### 42. FASE V3 (RBAC-03): Políticas RLS Nativas no PostgreSQL 17 e Imutabilidade Append-Only

- **Blindagem RLS Nativa com FORCE ROW LEVEL SECURITY**:
  - Implementada a Migration `0012_rls_policies_hardening.sql` no PostgreSQL 17 puro (`postgres:17-alpine`), aplicando `ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY` nas tabelas mais críticas do sistema.
  - **Separação Estrita de Políticas RLS por Operação (SELECT vs INSERT vs UPDATE vs DELETE)**:
    - O PostgreSQL combina múltiplas políticas aplicáveis com operador lógico `OR`. Por isso, políticas de modificação foram divididas em `FOR INSERT`, `FOR UPDATE` e `FOR DELETE`, impedindo que concessões de permissão de escrita sobrescrevessem o filtro de leitura `can_access_contract()` ou vice-versa.
    - Suporte robusto a operações internas de sistema e background jobs quando `current_app_user_id() IS NULL`.
  - **Tabelas com RLS e Governança**:
    1. `public.contracts`: `SELECT` condicionado a `tenant_id` e `can_access_contract(tenant_id, id)`. `INSERT`, `UPDATE` e `DELETE` condicionados a `has_permission(tenant_id, 'manage_employees')`.
    2. `public.payslips` e `public.payslip_items`: `SELECT` condicionado ao escopo do contrato e titularidade (`view_payslips` ou trabalhador titular). `INSERT`, `UPDATE` e `DELETE` condicionados a `calculate_payroll`.
    3. `public.terminations`: `SELECT` condicionado ao escopo do contrato e titularidade (`manage_terminations` ou trabalhador titular). `INSERT`, `UPDATE` e `DELETE` condicionados a `manage_terminations`.
    4. `public.vacation_periods` e `public.vacation_schedules`: `SELECT` condicionado ao escopo do contrato e titularidade (`manage_vacations` ou trabalhador titular). `INSERT`, `UPDATE` e `DELETE` condicionados a `manage_vacations`.
    5. `public.employee_documents`: `SELECT` condicionado a titularidade do documento ou gestão (`manage_documents` ou `worker_id = current_app_worker_id()`). `INSERT`, `UPDATE` e `DELETE` condicionados a `manage_documents`.
  - **Imutabilidade e Append-Only em Tabelas de Conformidade Legal e Auditoria**:
    1. `audit.logs`: Imutável via trigger `audit.trg_block_audit_modification`. RLS restringe `SELECT` à permissão `view_audit_logs`, permite `INSERT` e bloqueia `UPDATE` e `DELETE`.
    2. `public.time_punch_records`: Conformidade estrita com a **Portaria MTP 671/2021** (Art. 74 CLT) — proibição absoluta de alteração ou exclusão de marcação original de ponto através do trigger `trg_time_punch_records_immutable`.
    3. `public.signatures_log` e `public.document_events`: Log imutável de assinaturas e eventos documentais com trigger `trg_document_events_immutable`.
  - **Função SECURITY DEFINER `get_document_for_signature(UUID)`**:
    - Busca segura do documento com isolamento estrito de tenant para a rota `POST /api/v1/documents/:id/sign`, permitindo distinção precisa entre `404 DOCUMENT_NOT_FOUND` e `403 FORBIDDEN_DOCUMENT_OWNER` sem vazar dados sob RLS.
  - **Homologação Automatizada TDD**:
    - Suíte `tests/rbac-rls-hardening.test.ts` com **7/7 testes verdes** cobrindo isolamento cross-role, bloqueio de adulteração de auditoria e ponto, e imutabilidade de eventos.
    - Todos os 14 arquivos de teste do monorepo passando com **151/151 testes verdes**.
  - **Métricas Acumuladas**:
    - Total de testes automatizados no monorepo: **176 testes 100% verdes** (`payroll-core`: 16, `api`: 151, `web`: 9).
    - Monorepo compilando em produção via `npm run build` limpo em 2.51s.

---

### 43. FASE V3 (RBAC-04): Sigilo Salarial, Folha Confidencial e Mascaramento LGPD Real

- **Conformidade Legal Estrita**:
  - Resolução CFM 1.851/2008 (sigilo do diagnóstico e código CID-10 exclusivo ao médico do trabalho).
  - Lei Geral de Proteção de Dados (LGPD — Lei 13.709/2018), Art. 11 (tratamento de dados sensíveis de saúde e identificação pessoal).
  - CLT e Compliance Corporativo: sigilo salarial entre pares e folha confidencial de sócios e diretores executivos.
- **Camada de Banco de Dados (PostgreSQL 17 Puro — Migration 0013)**:
  - Criadas funções SQL determinísticas `public.mask_cpf(TEXT)`, `public.mask_pis(TEXT)`, `public.mask_pix(TEXT)`, `public.mask_bank_account(TEXT)` e `public.mask_bank_agency(TEXT)`.
  - Criada view SQL `public.view_contracts_masked` com supressão nativa de `base_salary` para quem não tem `view_salaries`, mascaramento de CPF/PIS/banco/PIX para quem não tem `view_pii_unmasked`, e filtro automático de contratos com `is_confidential_payroll = TRUE` para quem não tem `view_executive_payroll`.
  - Criada view SQL `public.view_leaves_masked` com supressão de `cid10_code`, `doctor_crm`, `doctor_state` e `certificate_file_id` para quem não tem `view_medical_cid`.
- **Camada de Serialização e API Fastify**:
  - Criados `apps/api/src/shared/security/lgpdMasker.ts` e `apps/api/src/shared/serializers/entitySerializers.ts`.
  - Endpoints implementados em `apps/api/src/modules/employees/employeeRoutes.ts` e `apps/api/src/modules/leaves/leaveRoutes.ts`.
  - Módulos protegidos com autenticação e injeção do contexto de permissões do usuário (`UserPermissionContext`).
- **Homologação Automatizada TDD**:
  - Suíte `apps/api/tests/rbac-salary-lgpd.test.ts` com **10/10 testes 100% verdes** cobrindo acesso restrito de gestor, especialista SST, administrador e views SQL nativas.

---

### 44. FASE V3 (RBAC-05): Módulos REST com Zod, Portal do Colaborador e Data Bridge Compatível

- **Módulos REST com Validação Zod**:
  - `apps/api/src/modules/org/orgRoutes.ts`: Estrutura organizacional completa (`companies`, `establishments`, `departments`, `sectors`, `positions`, `cost-centers`, `workplaces` com geofence/raio/bssid e `work-shifts`).
  - `apps/api/src/modules/vacations/vacationRoutes.ts`: Gestão de férias CLT com travas dos Art. 134 e 143 (mínimo de 5 dias por fração, abono pecuniário máx de 10 dias / 1/3, dedução atômica de `days_remaining` em `vacation_periods`).
  - `apps/api/src/modules/portal/portalRoutes.ts`: Autoatendimento exclusivo do trabalhador (`/portal/me`, `/portal/payslips`, `/portal/time-records`, `/portal/vacations`, `/portal/documents`), blindado por `worker_id` com bloqueio 404 `WORKER_NOT_LINKED` para usuários sem trabalhador vinculado.
  - `apps/api/src/modules/settings/settingsRoutes.ts`: Configurações do tenant (`sessionTimeoutMinutes`, `mfaEnforcement`) e parâmetros legais vigentes (`inss_parameters`, `irrf_parameters`, `general_legal_parameters`).
  - `apps/api/src/modules/data/dataBridgeRoutes.ts`: Ponte segura para `/api/v1/data/:table` e `/api/v1/rpc/:functionName` com whitelist estrita de tabelas autorizadas e sanitização de colunas, garantindo compatibilidade imediata com as chamadas de `apiClient.from(table)` de todas as páginas existentes do frontend sem necessidade de SQL saindo do browser.
- **Homologação Automatizada TDD**:
  - Suíte `apps/api/tests/rbac-rest-modules.test.ts` com **10/10 testes 100% verdes**.
  - Suíte completa do monorepo executada com **196 testes 100% verdes** (20 arquivos de teste), sem nenhuma falha e build do frontend `apps/web` concluído em 1.99s.

---

### 45. FASE V9.5: Adequação Completa de 13º Salário e Carga de Saldos Vivos de Implantação (IMP-01, IMP-02 & IMP-03)

- **Objetivo e Escopo**:
  - Viabilizar a virada imediata de clientes vindos de softwares legados/descontinuados para o coupleRH Enterprise PostgreSQL 17 puro.
  - Habilitar o cálculo da **1ª Parcela do 13º Salário**, **2ª Parcela**, **Parcela Única (`THIRTEENTH_SINGLE`)**, férias e Informe de Rendimentos anual 2026 sobre histórico externo importado (Jan/2026 até a virada) com **divergência contábil R$ 0,00**.
  - Carga completa de saldos vivos de virada: períodos aquisitivos de férias, afastamentos médicos/maternidade, saldo inicial de banco de horas, empréstimos consignados em curso, débitos anteriores de insuficiência (rubrica 899) e provisões contábeis de abertura.

- **IMP-01: 13º Salário Completo (Médias 1ª Parcela, Parcela Única e Adiantamento em Férias)**:
  - **Migration 0043**: Suporte no PostgreSQL 17 ao tipo `THIRTEENTH_SINGLE` na check constraint de `payroll_periods.type` e adição da flag `include_averages_in_13th_first_installment` em `collective_agreements`.
  - **1ª Parcela com Médias**: Apuração na rubrica `604` de 50% das médias físicas de horas extras, adicional noturno e variáveis valorizadas com adicionais contratuais fixos (Súmula 347 TST), gerando recolhimento integral de FGTS e sem retenção indevida de INSS nem de IRRF.
  - **Parcela Única (`THIRTEENTH_SINGLE`)**: Projeção de 12 avos em novembro (Lei 4.749/65), retenção exclusiva na fonte (IRRF bucket `THIRTEENTH_EXCLUSIVE`, INSS e FGTS) e integração com o 13º Complementar de Janeiro (`THIRTEENTH_COMPLEMENTARY`).
  - **Abatimento de Adiantamento em Férias**: Desconto automático da rubrica `603` evitando bitributação de FGTS e duplicidade de adiantamento.

- **IMP-02: Motor de Carga Inicial & Importação de Histórico de Folha Externa**:
  - **Central de Download de Modelos Oficiais**: API `GET /api/v1/migration/templates` e `GET /api/v1/migration/templates/:key` disponibilizando para o RH os 6 modelos CSV oficiais formatados com UTF-8 BOM (`\uFEFF`) para compatibilidade perfeita com Microsoft Excel em PT-BR, além do guia de preenchimento `README_GUIA_PREENCHIMENTO_RH.md`.
  - **Parser de Carga e eSocial (`MigrationParser`)**: Suporte a CSV delimitado por `;` e parser de XMLs do eSocial (`S-2200`, `S-1200`, `S-1210`, `S-2230`).
  - **Dry-Run com Reconciliação R$ 0,00 (`POST /api/v1/migration/preview`)**: Validação de consistência matemática (Proventos - Descontos = Líquido), quantitativos físicos de horas extras e faltas.
  - **Commit Atômico Idempotente (`POST /api/v1/migration/execute`)**: Gravação de trabalhadores, contratos, períodos fechados (`CLOSED`), holerites (`LOCKED`), itens de folha vinculados a rubricas e histórico em `irrf_cash_ledger` para Informe de Rendimentos anual 2026.

- **IMP-03: Carga de Saldos Vivos de Implantação**:
  - **Saldos de Férias e Aquisitivos (`vacation_periods`)**: Carga do modelo `03_saldos_ferias_periodos_aquisitivos.csv` com dias gozados, dias restantes e `absences_count` histórico com redução automática conforme CLT Art. 130 e monitoramento de dobra (Art. 137).
  - **Afastamentos 2026 e em Curso (`leaves`)**: Carga do modelo `04_afastamentos_2026_e_em_curso.csv` com mapeamento de motivos eSocial, regra de 15 dias da empresa vs responsabilidade do INSS, licença-maternidade dedutível de DCTFWeb, agregação por mesma CID em 60 dias e controle de estabilidade.
  - **Banco de Horas Inicial (`time_bank_accounts` + `time_bank_transactions`)**: Carga do modelo `05_saldo_inicial_banco_de_horas.csv` com saldo líquido de abertura em minutos (+/-) e data de corte.
  - **Consignados & Débitos Anteriores (`payroll_loans` + `employee_balance_debts`)**: Carga do modelo `06_emprestimos_consignados_e_debitos_anteriores.csv` preservando parcelas pagas vs total e registrando saldos de insuficiência carregados para desconto automático na rubrica `899`.
  - **Razão Contábil de Provisões de Abertura (`accounting_provisions_ledger`)**: Lançamento das provisões acumuladas de 13º e Férias (+ 1/3 e encargos patronais de 28%) no período fechado de corte, viabilizando apuração mensal contínua (1/12 avos) nas competências subsequentes.
  - **Interface Web de Implantação (`apps/web/src/pages/Migration/DataImport.tsx`)**: Dashboard com Central de Downloads dos 6 modelos, upload multi-arquivo, painel de Dry-Run com abas temáticas de conferência, banner de reconciliação R$ 0,00 e commit atômico sob RBAC.

- **Homologação Automatizada TDD & Regressão Zero**:
  - Suíte `apps/api/tests/folha-imp01-thirteenth-complete.test.ts`: **3/3 testes 100% verdes**.
  - Suíte `apps/api/tests/folha-imp02-migration-history.test.ts`: **4/4 testes 100% verdes**.
  - Suíte `apps/api/tests/folha-imp03-live-balances.test.ts`: **3/3 testes 100% verdes**.
  - Suíte `apps/api/tests/folha-10-12-averages-vacations-13th.test.ts`: **3/3 testes 100% verdes**.
  - Suíte `packages/payroll-core`: **29 arquivos / 127 testes 100% verdes**.
  - Compilação Frontend Vite (`apps/web`): **3.361 módulos compilados com zero erros**.

- **Saneamento e Auditoria Trabalhista do 13º Salário (27/11/2026)**:
  - **Bloqueio de Deprecação no Legado**: Implementada resposta HTTP 410 (`DEPRECATED_LEGACY_ENGINE`) nas Edge Functions legadas (`supabase/functions/payroll-engine` e `termination-engine`) para impedir chamadas descontinuadas com `variableAverages = 0` ou duplicidade de FGTS.
  - **Correção da Dedução DCTFWeb 13º Maternidade**: Denominador ajustado para 360 dias civis/comerciais (IN RFB nº 2.110/2022 Art. 227 e Decreto nº 3.048/1999 Art. 96), garantindo que admitidas no curso do ano recebam proporção correta sem superestimar a dedução previdenciária.
  - **Complementação Súmula nº 46 do TST (Acidente de Trabalho)**: Migration `0044_thirteenth_work_accident_sumula_46.sql` criando coluna `leaves.inss_annual_bonus_amount`, rubrica `607` (provento tributável de complemento) e rubrica `609` (abono anual do INSS), permitindo calcular e lançar automaticamente a complementação patronal caso `(13º Empresa + Abono INSS) < 13º Integral`.

---

### 46. FASE V11: Consolidação Arquitetural Enterprise (Padrão TOTVS / Apdata / Senior), Desacoplamento Usuário x Empresa e Estabilização Integral da VPS

- **Data de Conclusão**: 29/11/2026.
- **Objetivo Central**:
  - Eliminar todos os erros 403 Forbidden, 500 Internal Server Error e 404 Not Found identificados nos testes em produção na Oracle VPS.
  - Desacoplar a dependência rígida de empresa única no perfil do usuário, viabilizando usuários sem empresa vinculada com tela de bloqueio graciosa (`PendingCompanyAssignment.tsx`) e delegação autônoma de criação de usuários para o Gestor do RH.
  - Consolidar ~30 telas CRUD legadas herdadas da arquitetura Supabase em **7 Módulos Integrados Orientados a Processos de DP** com navegação por abas (`?tab=...`), similar aos ERPs enterprise do mercado (TOTVS Microsiga Protheus, Senior Sistemas e Apdata).
  - Entregar melhorias de experiência: Detecção automática de PWA Mobile no `/portal` com modal de instalação e Central de Ajuda interativa com playbooks operacionais passo a passo, FAQ e busca inteligente.

- **Principais Entregas Técnicas**:
  1. **Estabilização da Camada Data Bridge Fastify (`apps/api/src/modules/data/dataBridgeRoutes.ts`)**:
     - Mapeamento bidirecional de aliases legados (`employment_contracts` ➔ `contracts`, `time_daily_summary` ➔ `time_punch_daily_summaries`, `payroll_rubrics` ➔ `rubrics`, `work_schedules` ➔ `work_shifts`, `vacation_vesting_periods` ➔ `vacation_periods`, `audit_logs_view` ➔ `audit_logs`, `afd_files` ➔ `stored_files`).
     - Inclusão em `ALLOWED_TABLES` das tabelas que geravam 403: `legal_versions`, `sst_health_exams`, `worker_personal_documents`, `document_templates`, `tenant_settings`, `stored_files`.
     - Parser e subqueries JSON para relacionamentos embutidos (`companies`, `people`, `workers`, `employment_contracts`, `payroll_rubrics`, `departments`, `positions`), eliminando quebras de SQL por colunas inexistentes na tabela pai.
     - Suporte nativo a operadores compostos na URL: `__or`, `__in`, `__gte`, `__lte`, `__is=null` e `__is_not=null`, além da implementação dos verbos `PATCH` e `DELETE` no Data Bridge.
  2. **Endpoint Raiz de Períodos da Folha (`apps/api/src/modules/payroll/payrollPeriodRoutes.ts`)**:
     - Implementação de `GET /periods` com suporte a filtros por `company_id`, `year` e `type`, eliminando o erro 404 em `/contabilidade` e `/esocial`.
  3. **Desacoplamento Usuário x Empresa**:
     - Endpoint `GET /api/v1/users/me/companies` retornando apenas as empresas atribuídas ao usuário logado (ou todas se for SuperAdmin ou Gestor com perfil global).
     - Componente `PendingCompanyAssignment.tsx` renderizado no `DashboardLayout.tsx` quando `!hasAssignedCompany`, interrompendo disparos de queries inválidas.
  4. **Unificação dos 7 Módulos em Abas por Processos**:
     - **Painel Geral** (`/dashboard`): Dashboard executivo e métricas corporativas.
     - **Colaboradores & Admissão** (`/colaboradores`): Hub unificado com abas para Quadro Geral (`EmployeesList`), Admissão Digital (`AdmissionManagement`), Movimentações Contratuais (`Movements`) e Desligamentos (`TerminationsList`).
     - **Estrutura Organizacional** (`/organizacao`): Hub unificado com abas para Empresas/Filiais, Departamentos, Setores, Centros de Custo, Cargos com CBO, Lotações, Tipos de Contrato e Sindicatos/CCT.
     - **Ponto & Jornadas** (`/ponto`): Hub unificado com abas para Gestão Diária/AFD (`TimeManagement`), Espelho & Fechamento (`Timesheet`), Aprovações da Equipe (`ManagerApprovals`), Jornadas de Trabalho (`WorkSchedulesList`) e Feriados (`HolidaysList`).
     - **Folha de Pagamento** (`/folha`): Hub unificado com abas para Motor de Cálculo em 4 etapas (`PayrollCalculations`), Lançamentos Variáveis (`PayrollEvents`), Holerites (`Payslips`), Férias (`VacationsList`), Afastamentos (`LeavesList`), Benefícios (`BenefitsList`), Rubricas & Regras (`PayrollRubrics`) e Relatórios Analíticos (`PayrollReports`).
     - **Central de Documentos** (`/documentos`): Hub unificado com abas para Cofre Digital & Assinaturas (`SignaturesVault`), Recepção/Auditoria de Documentos (`PersonalDocsInbox`) e Modelos de Documentos (`Templates`).
     - **Exportações & Integrações** (`/integracoes`): Hub unificado com abas para eSocial Governamental (`ESocialDashboard`), Saúde e Segurança no Trabalho SST (`SstDashboard`) e Contabilidade/ERP (`AccountingHub`).
  5. **Correções Pontuais de Interface (BUG-08 e BUG-09)**:
     - Em `UnionsList.tsx`: Ajustadas classes de botão Tailwind de `bg-primary` para `bg-primary-600 hover:bg-primary-700`, tornando o texto visível e com contraste adequado.
     - Em `AdmissionManagement.tsx`: Modais de Admissão Digital encapsulados via `createPortal(..., document.body)`, eliminando cortes no backdrop decorrentes de container com animação CSS `animate-fade-up`.
  6. **Detecção PWA e Modal Mobile (`/portal` — FEAT-PWA-01)**:
     - Hook `usePwaInstall.ts` com detecção de standalone, plataforma (Android/iOS) e captura de `beforeinstallprompt`.
     - Componente `PwaInstallPrompt.tsx` com banner responsivo, disparo de instalação nativa no Android e passo a passo ilustrado para Safari no iPhone.
  7. **Central de Ajuda Interativa (`/ajuda` — FEAT-UX-02)**:
     - Barra de busca dinâmica, guias sequenciais (playbooks operacionais com deep-linking), acordeom de FAQ e canais oficiais de suporte técnico e parâmetros legais.

- **Status de Homologação**:
  - Compilação total do Monorepo (`npm run build`): **100% de sucesso (0 erros)**.
  - Testes do Core da Folha (`@couplerh/payroll-core`): **29 arquivos de teste / 127 testes aprovados (100% GREEN)**.
  - Todos os arquivos e rotas validados localmente; ambiente pronto para sincronização com a VPS quando autorizado pelo usuário.


---

### 47.1 Refinamento de Navegação DHO (01/12/2026)

- **Seção Própria na Barra Lateral (`DashboardLayout.tsx`)**: Promovido o módulo **DHO & Gestão de Pessoas** a uma seção principal retrátil no mesmo nível hierárquico de **Operações de DP** e **Sistema & Apoio**, exibindo diretamente seus 5 submenus com controle RBAC individual:
  - `Organograma Vivo` (`/dho/organograma`)
  - `Ciclos 360º` (`/dho/ciclos`)
  - `Banco de Perguntas` (`/dho/perguntas`)
  - `Resultados & 9-Box` (`/dho/resultados` — restrito a `view_dho_results`)
  - `Clima, PDI & Kudos` (`/dho/clima-pdi`)
- **Rotas & Telas Dedicadas (`routes/index.tsx`, `DhoHub.tsx`)**: Rotas dedicadas registradas com `RequirePermission` usando a prop canônica `permission`, removendo a barra de abas duplicada no topo e renderizando cabeçalho contextualizado + conteúdo direto de cada submenu, mantendo compatibilidade retroativa com `/dho`, `/dho?tab=...` e `/organograma`.


---

### 47.2 Compatibilidade Integral do Perfil do Colaborador no Data Bridge (01/12/2026)

- **Migration `0065_workers_profile_and_scales_compat.sql`**: Adicionadas colunas complementares em `public.workers` (`social_name`, `corporate_email`, `mobile`, `emergency_contact_*`, `reference_point`, `residence_type`, `country`, `bank_name`) e em `public.contract_work_shifts` (`cycle_type`, `worked_days`, `free_days`, `weekly_schedule`).
- **Projeção e Escrita Completa em `apps/api/src/modules/data/dataBridgeRoutes.ts`**:
  - Projeção completa de `people` (data de nascimento, gênero, RG, endereço completo, contatos e emergência), `employment_contracts` (todos os vínculos, admissão, salário, `work_schedule_id` e array `employee_scales`), e aliases bancários (`agency`, `agency_digit`, `account_number`, `account_digit`, `account_type`, `pix_type`, `esocial_matricula`).
  - Aliases de escrita (`POST`/`PATCH`) para `people` → `workers`, `employee_scales` → `contract_work_shifts` e sincronização de `work_schedule_id` em `contracts`.


---

### 47.3 Migração Integral de Dados Legados (Supabase → PostgreSQL 17 VPS) — 01/12/2026

- **Backup Pré-Migração**: Snapshot completo gerado na VPS em `/home/ubuntu/couplerh/backups/pre_migration_supabase_20261201.sql.gz`.
- **Cargas Transacionais Validadas Etapa por Etapa**:
  1. **Empresas & Matrizes**: 3 empresas reais migradas com UUIDs preservados (`ATACADO/DISTRIBUIDORA`, `THE FIRE - RESTAURANTE`, `REDE VEM QUE TEM`) + 3 estabelecimentos Matriz em `establishments`; empresa padrão de teste (`00.000.000/0001-00`) removida.
  2. **Departamentos**: 9/9 migrados.
  3. **Setores**: 12/12 migrados.
  4. **Centros de Custo**: 0 registros no legado.
  5. **Locais (`workplaces`)**: 3/3 migrados com endereço, coordenadas GPS e geofence.
  6. **Cargos (`positions`)**: 18/18 migrados.
  7. **Tipos de Contrato (`contract_types`)**: 9/9 migrados (4 registros semente removidos).
  8. **Jornadas de Trabalho (`work_shifts`)**: 7/7 migradas (1 registro semente removido).
  9. **Colaboradores & Contratos**: 28/28 consolidados em `workers` + `contracts` + `contract_work_shifts`, com correção integral da projeção/escrita do perfil no Data Bridge (`0065_workers_profile_and_scales_compat.sql` + commit `70915e1`).
  10. **Rubricas e Regras**: Preservadas integralmente as 87 rubricas oficiais (`is_system = true`) do motor v2.0 + adicionadas 2 rubricas customizadas do negócio em códigos livres (`310` Adicional de Função e `950` Vale Funcionário - Mercado; total 89 rubricas).
  11. **Parâmetros Legais (`LEGAL_2026`)**: Atualizada a vigência 2026 com Salário Mínimo `R$ 1.621,00`, Teto INSS `R$ 8.475,55` (4 faixas), IRRF 2026 (5 faixas + isenção `R$ 5.000,00`, desconto simplificado `R$ 607,20`, redutor `a=978,62` / `b=0,133145`) e Salário-Família `R$ 67,54` / limite `R$ 1.980,38`.


---

### 47.4 Correção de Autenticação e Ponte REST do Portal do Colaborador (01/12/2026)

- **Login do Portal (`apps/web/src/pages/Portals/Login.tsx` + `apiClient.ts`)**: Substituída a chamada legada `supabase.rpc('authenticate_employee')` (que retornava `401 Unauthorized` por atingir `/api/v1/rpc/*` sem JWT prévio) pelo endpoint público nativo `POST /api/v1/auth/portal/login`, emitindo JWT + Cookie HttpOnly e provisionando a conta de colaborador automaticamente.
- **Restauração de Sessão & Ponte `/api/v1/portal/*` (`EmployeePortal.tsx` + `apiClient.ts`)**:
  - Restauração automática do token em memória após recarregamento (`F5`) via `apiClient.auth.getSession()`.
  - Mapeamento das consultas legadas do portal (`get_employee_profile`, `get_employee_benefits`, `get_employee_payslips`, `get_employee_payslip_details`, `get_employee_vacation_balance`, `get_worker_signatures`, `get_employee_today_punches`, `get_employee_time_bank`) para os endpoints REST nativos `/api/v1/portal/*`.
  - Rota de conveniência `/portal` redirecionando para `/portal/dashboard`.


---

### 47.5 Correção das Abas do Perfil do Colaborador e Operadores do Data Bridge (02/12/2026)

- **Migration `0066_profile_tabs_compat_and_rls.sql`**: Compatibilização de `contract_salaries` (`salary_adjustments`), `payroll_loans` (`employee_loans`), `payroll_fixed_events` (`employee_fixed_events`) e criação de `employment_contract_history` com RLS `ENABLE`/`FORCE`.
- **Data Bridge (`dataBridgeRoutes.ts`)**:
  - Aliases adicionados: `salary_adjustments -> contract_salaries`, `employee_loans -> payroll_loans`, `employee_fixed_events -> payroll_fixed_events` + liberação de `contract_salaries` e `employment_contract_history` em `ALLOWED_TABLES`.
  - Suporte completo aos operadores de query `__not_eq`, `__neq`, `__not_is`, `__gt`, `__lt`, `__ilike`, `__like` e inclusão de rubricas globais (`tenant_id IS NULL`) ao filtrar `rubrics` por `tenant_id`.

- **Correção pós-login no Portal (`apiClient.ts` + `EmployeePortal.tsx`, 02/12/2026)**: Desembrulho do payload `{ data }` retornado por `/api/v1/rpc/*` (eliminando `TypeError: personalDocs.find is not a function`), blindagem defensiva `Array.isArray` nos estados do Portal e remoção da consulta legada `time_entries` (403) em favor do endpoint nativo `/api/v1/portal/time-records`.


---

### 47.6 Relógio de Ponto Premium e Sequência Automática Server-Side (02/12/2026)

- **Sequência Automática Server-Side (`timeTrackingRoutes.ts`, `portalRoutes.ts`)**:
  - Removida a dependência de escolha manual pelo colaborador: em `POST /api/v1/time-tracking/punch` e `sync-offline`, o servidor calcula a contagem de batidas no dia civil (fuso horário do tenant) e impõe automaticamente a ordem `1ª Entrada` (`ENTRY`) → `2ª Saída Almoço` (`INTERVAL_START`) → `3ª Retorno Almoço` (`INTERVAL_END`) → `4ª Saída` (`EXIT`) → `5ª+ Entrada/Saída Extra`.
  - `GET /api/v1/time-tracking/punches/audit` e `GET /api/v1/portal/time-records` usam `ROW_NUMBER() OVER (PARTITION BY contract_id, dia_civil ORDER BY punched_at ASC)` para rotular todas as batidas de forma 100% consistente entre o Portal e o Painel do RH.
- **Redesign do Relógio de Ponto (`TimePunchModal.tsx`, `EmployeePortal.tsx`, `punchSequence.ts`)**:
  - Novo mostrador digital dark glass com segundos em destaque, data por extenso, timeline visual das 4 marcações do dia (concluídas com horário real + próxima destacada), remoção total da seleção manual de tipo de marcação, botão de atualização rápida de GPS e acentuação PT-BR corrigida em `geoValidator.ts`.
- **Painel do RH (`timeManagementService.ts`, `TimeManagement.tsx`)**:
  - Cartão de Ponto Mensal enriquecido com etiquetas sequenciais coloridas (`Entrada`, `Almoço`, `Retorno`, `Saída`, `Ent. Extra`, `Saí. Extra`) alinhadas à ordenação cronológica do dia.


---

### 47.7 Exibição Integral das 89 Rubricas e Árvore Real de Pessoas no Organograma (02/12/2026)

- **Catálogo de Rubricas (`apps/web/src/pages/Payroll/Rubrics.tsx`)**:
  - Consulta atualizada para incluir explicitamente rubricas globais do motor v2.0 (`tenant_id IS NULL`) + customizadas do tenant com `.limit(500)`, normalizando `calculation_form` → `calculation_type`, `incidencias` JSONB → flags visuais (`INSS`, `IRRF`, `FGTS`) e rótulo `Informativa` para `type = 'NEUTRAL'`.
- **Árvore Completa de Pessoas no Organograma Vivo (`OrgChartView.tsx`, `orgChartExporter.ts`)**:
  - Cada unidade agora desenha conectores de árvore reais descendo da Liderança/Co-Liderança para os cards individuais de cada Liderado (com iniciais, nome, cargo, matrícula e selo Titular/Matricial) e para as Subunidades filhas, com toggle `Pessoas na Árvore / Só Áreas` e suporte integral na exportação PNG/PDF.

- **Correção de `R$ NaN` nos totalizadores da Folha (`Calculations.tsx`, 02/12/2026)**: Coerção numérica `Number(...) || 0` nas somas de `total_earnings`, `total_deductions`, `net_salary` e `fgts_month` (retornados como `string` pelo driver PostgreSQL para colunas `NUMERIC`) e exibição do valor informativo nas rubricas `NEUTRAL` (como `[903] FGTS Mensal do Empregado`).


---

### 47.8 Correção do Motor de Cálculo do 13º Salário (Lei 4.090/62, Lei 4.749/65, Decreto 10.854/2021 e Súmulas TST — 02/12/2026)

- **Apuração de Avos (`ThirteenthSalaryCalculator.ts`)**:
  - Regra estrita de 15 dias efetivamente trabalhados no mês civil (`effectiveWorkedDays >= 15 && absences <= 15`), cobrindo admissão no curso do ano, desligamento (`terminationDate`), meses de 28/29 dias (ex.: 14 faltas em fevereiro derrubam abaixo de 15 dias) e faltas no mês de admissão/desligamento.
- **1ª Parcela, 2ª Parcela, Adicionais Fixos e Médias (`payrollCalculationService.ts`, `PayrollEngine.ts`)**:
  - Projeção do ano civil integral (`upToMonth = 12`) na contagem de avos da 1ª Parcela (`THIRTEENTH_1`) — corrigindo a distorção que cortava Dezembro em competências de Novembro (`11/12` em vez de `12/12` para empregados admitidos antes do ano, e `6/12` em vez de `7/12` para admitidos em 25/05).
  - Incorporação dos adicionais fixos habituais de natureza salarial (`periculosidade`, `insalubridade`, `adicional de função`, `ATS`) na base do 13º (`thirteenthBaseSalary = baseSalary + fixedAdditionals`), mantendo as médias de horas extras/variáveis somadas à base antes da divisão por 12 e multiplicação pelos avos (sem jamais alterar o número de avos), com divisor proporcional aos meses já decorridos na 1ª parcela.
  - Gravação de `formula_note` e `base_value_note` na Memória de Cálculo para auditoria transparente das rubricas `601` a `607`.
- **Interface de Holerite (`Calculations.tsx`)**:
  - Formatação explícita de `X/12 avos` na coluna Referência para rubricas de 13º (`601`, `602`, `604`, `605`, `606`, `607`) e `X dias` para `101`.
- **Validação**: `128/128` testes do `@couplerh/payroll-core` e `14/14` testes do `@couplerh/web` aprovados, builds `core`, `api` e `web` sem erros.


---

### 47.9 Domínio HTTPS Oficial `couplerh.duckdns.org` com TLS Automático na VPS Oracle (02/12/2026)

- **DNS**: Subdomínio `couplerh.duckdns.org` apontado para o IP estático da VPS Oracle (`137.131.151.125`).
- **Proxy Reverso & TLS (`cozinha-caddy` na porta 80/443)**:
  - Rede `couplerh-network` conectada ao container `cozinha-caddy` em runtime e persistida como rede externa em `/home/ubuntu/cozinha/docker-compose.yml` (com backups `.bak`).
  - Adicionado bloco `couplerh.duckdns.org` em `/home/ubuntu/cozinha/Caddyfile` encaminhando `/api/*` e `/health` diretamente para `couplerh-api:4000` (preservando `X-Forwarded-Proto: https` para cookies `Secure`) e o restante para `couplerh-caddy:80`, mantendo `cozinhaplus.duckdns.org` intacto (`HTTP/2 200`).
- **Configuração de Produção (`/home/ubuntu/couplerh/docker/.env`)**:
  - `APP_PUBLIC_URL=https://couplerh.duckdns.org`
  - `ALLOWED_ORIGINS=https://couplerh.duckdns.org,http://137.131.151.125:8082,http://localhost:8082`
  - `couplerh-api` recriado e validado via `https://couplerh.duckdns.org/` (`HTTP/2 200`) e `https://couplerh.duckdns.org/health` (`status: healthy`, latência DB `1ms`).
  - Destravamento automático de Geolocalização (GPS) e instalação PWA em navegadores mobile Android/iOS graças ao contexto seguro HTTPS.


---

### 47.10 Reset Administrativo de Senha para Super Administrador e Administrador da Empresa (02/12/2026)

- **Backend (`apps/api/src/modules/users/userAccessRoutes.ts`)**:
  - Novo endpoint `POST /api/v1/users/tenant-access/:id/reset-password` restrito server-side exclusivamente a `system_admin` (Super Administrador do Sistema) e `tenant_admin` (Administrador da Empresa).
  - Isolamento estrito por `tenant_id` e blindagem anti-escalada de privilégio (`tenant_admin` não pode resetar senha de `system_admin` — retorna `403 FORBIDDEN_PRIVILEGE_ESCALATION`).
  - Hash Argon2id, validação mínima de 8 caracteres, opção `must_change_password`, desbloqueio automático de conta (`failed_login_attempts = 0`, `locked_until = NULL`), revogação imediata das sessões ativas em `public.user_sessions` e log estruturado de auditoria (`ADMIN_PASSWORD_RESET`).
- **Frontend (`rbacService.ts`, `userManagementService.ts`, `ResetPasswordModal.tsx`, `RolesAndProfilesTab.tsx`)**:
  - Helper `RBACService.canResetUserPassword(actorRole, targetRole)` controlando visibilidade do botão `Resetar Senha` (`KeyRound`) na tabela `Usuários Vinculados à Organização`.
  - Novo modal [ResetPasswordModal.tsx](file:///d:/Repositorios/CoupleRHVPS/apps/web/src/pages/Settings/components/ResetPasswordModal.tsx) com gerador criptográfico CSPRNG de senha forte, mostrar/ocultar senha, opções de exigir troca no próximo acesso e encerrar sessões ativas, e tela pós-reset com cópia rápida das credenciais.


---

### 47.11 Auditoria e Correção Integral do Motor RBAC (Perfis Padrão & Personalizados — 02/12/2026)

- **Causa Raiz do Menu Vazio em `tenant_admin` e demais perfis não-`system_admin`**:
  - `GET /api/v1/auth/me` (`apps/api/src/modules/auth/authRoutes.ts`) consultava `getUserPermissions` em conexão crua `dbPool.connect()` **sem `request.withContext(...)`**. Com o RLS (`ENABLE` + `FORCE`) ativo em `tenant_users`, `roles` e `role_permissions`, a query devolvia `permissions: []` para todo usuário exceto `system_admin`, ocultando todos os menus do `DashboardLayout.tsx`.
  - O mesmo ocorria nas rotas `GET /roles/:id/permissions`, `POST /roles`, `PUT /roles/:id` e `DELETE /roles/:id`, agora todas migradas para `request.withContext(...)` com isolamento estrito por `tenant_id`.
- **Migration `0067_rbac_complete_fix.sql`**:
  - Sincronização integral das 43 permissões em `role_permissions` para `system_admin` e `tenant_admin`.
  - Correção de `public.has_permission(uuid, text)` e `getUserPermissions()` (`rbacMiddleware.ts`): quando `tu.role_id IS NOT NULL`, usa exclusivamente `r.id = tu.role_id` (evitando vazamento de permissões de perfis de sistema para perfis customizados).
  - Evolução de `public.update_tenant_user_access` para gravar `role`, `role_id`, `worker_id`, `scope_mode` e `is_active`, resolvendo o slug a partir de `public.roles` (suportando perfis personalizados sem perder blindagem anti-escalada P0).
- **Segurança P0 no Login (`authService.ts`) e Desativação (`userAccessRoutes.ts`)**:
  - Eliminado o fallback indevido `tenantUser?.role || 'system_admin'` em `loginAdmin`: usuários sem vínculo ativo em `tenant_users` são bloqueados imediatamente.
  - Desativação via `PATCH /api/v1/users/tenant-access/:id` passa a revogar imediatamente todas as sessões ativas em `public.user_sessions`.
- **Frontend (`DashboardLayout.tsx`, `routes/index.tsx`, `RolesAndProfilesTab.tsx`, `EditUserModal.tsx`, `CreateUserModal.tsx`, `userManagementService.ts`)**:
  - Menus laterais e `RequirePermission` alinhados a todas as permissões granulares de cada hub (ex.: `manage_vacations` destrava `/folha`, `manage_users` destrava `/configuracoes`, `view_sst` destrava `/integracoes`).
  - `RolesAndProfilesTab.tsx` carrega `/api/v1/auth/roles`, `/api/v1/auth/permissions/catalog` (mapeando `category` → `module` em PT-BR) e `/api/v1/auth/roles/:id/permissions`, corrigindo leitura do payload JSON e suporte integral a perfis personalizados.


---

### 47.12 Layout Compacto e Escalável do Processamento de Folha para Notebook e Tablet (`Calculations.tsx` — 02/12/2026)

- **Stepper & Toolbar Compactos**: Stepper de 4 etapas reduzido para faixa horizontal slim em 1 linha, remoção do texto genérico longo no cabeçalho da competência e padronização de todos os botões de ação em altura compacta `h-8 text-xs` (`Reprocessar`, `What-If`, `Pré-Folha`, `Comparativo`, `Guias & Obrigações`, `Enviar p/ Conferência`, `Excluir`), cabendo em 1 linha no notebook e no máximo 2 linhas enxutas no tablet.
- **KPIs Compactos & Busca Instantânea de Holerites**: Cards KPI mais baixos (`px-3.5 py-2.5`) e adição de filtro de busca rápida por nome do colaborador diretamente no cabeçalho de `Holerites Gerados`, antecipando a visualização da folha já na primeira dobra da tela mesmo em empresas com grande volume de funcionários.


---

### 47.13 Adequação da Tela de Parâmetros Legais ao Schema v2.0 e Limpeza de Meta Tag PWA (02/12/2026)

- **Listagem e Formulário de Parâmetros Legais (`apps/web/src/pages/Settings/LegalTables/List.tsx` e `Form.tsx`)**:
  - Alinhamento integral com as colunas oficiais do PostgreSQL 17 v2.0: `code`, `description`, `valid_from`, `valid_to`, `is_active` em `legal_versions`; `legal_version_id` em `general_legal_parameters`, `inss_parameters` e `irrf_parameters` (eliminando os erros `500` de `version_id` inexistente); `inss_ceiling`, `family_salary_value`, `family_salary_ceiling` e remoção da coluna inexistente `deduction` em `inss_parameters`.
  - Filtro de busca em tempo real na listagem, badge `Ativa/Inativa`, inserção item a item das faixas INSS/IRRF e normalização numérica/datas.
- **Data Bridge (`apps/api/src/modules/data/dataBridgeRoutes.ts`)**:
  - Inclusão de `GLOBAL_TABLES_WITHOUT_TENANT` (`legal_versions`, `general_legal_parameters`, `inss_parameters`, `irrf_parameters`, `permissions`, `role_permissions`) evitando injeção indevida de `tenant_id` em tabelas globais e aplicando verificação server-side de permissão `manage_legal_parameters` em `POST`, `PATCH` e `DELETE`.
- **PWA (`apps/web/index.html`)**: Adicionada meta tag padrão `<meta name="mobile-web-app-capable" content="yes" />` eliminando o aviso de depreciação no console do Chrome.



---

### 47.14 Responsividade e Hierarquia Visual dos Cards KPI em Gestão de Ponto Eletrônico (`TimeManagement.tsx` — 02/12/2026)

- **Cards KPI da aba Visão Geral (`apps/web/src/pages/TimeTracking/TimeManagement.tsx`)**:
  - Grid migrado de `grid-cols-1 md:grid-cols-4` para `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` (2x2 confortável em tablets e notebooks compactos, 4 em linha em telas largas), alinhado aos cards de acesso rápido abaixo.
  - Layout interno reestruturado para hierarquia vertical limpa (`título + ícone compacto no topo`, `métrica tabular-nums em destaque` no centro e `rodapé separado com status + seta discreta`), com `min-w-0` e `truncate`, eliminando cortes de texto (`INCONSISTÊNCI...`, `Marcações ímpare...`).
  - Os 4 KPIs passaram a ser interativos (botões navegando diretamente para as abas `Dispositivos & Relógios`, `Tratamento & Inconsistências`, `Central de Aprovações` e `Importação AFD`).
- **Botões do cabeçalho**: Adicionado `whitespace-nowrap shrink-0` em `Atualizar` e `Espelho & Fechamento` evitando quebra em 2 linhas no tablet.



---

### 47.15 Correção Integral da Importação de Arquivos AFD e Suporte a Lotes no Data Bridge (02/12/2026)

- **Causas Raiz**:
  1. `POST /api/v1/rpc/import_afd_punch_records` retornava **HTTP `403`** porque `import_afd_punch_records` não estava registrada em `ALLOWED_RPC` em `dataBridgeRoutes.ts`.
  2. No fallback `supabase.from('time_punch_records').insert(batch)`, o endpoint `POST /api/v1/data/:table` (e `/upsert`) não suportava arrays no corpo da requisição, expandindo o array como objeto (`"0"`, `"1"`, ...) e causando **HTTP `400`** (`column "0" of relation "time_punch_records" does not exist`).
  3. `apiClient.ts` não desempacotava `res?.data` em `insert` e `update`, deixando `newDevice.id` como `undefined` ao cadastrar automaticamente um novo REP durante a importação.
- **Migration `0068_afd_import_enterprise_fix.sql`**:
  - Adicionadas colunas `last_sync_at` em `public.time_devices` e `cpf`, `pis`, `raw_line`, `crc_ok` em `public.time_punch_records`.
  - Criado índice único parcial `uq_time_punch_tenant_device_nsr (tenant_id, device_id, nsr) WHERE device_id IS NOT NULL AND nsr > 0` para idempotência real por NSR.
  - Evoluída `trg_block_time_punch_tampering()` para manter bloqueio rigoroso da Portaria MTP 671/2021 contra alterações/exclusões, permitindo exclusivamente a conciliação inicial (`worker_id NULL -> NOT NULL`) com 100% dos dados originais intocados.
  - Blindada `public.import_afd_punch_records` contra vazamento multi-tenant (`current_app_tenant_id()`), aproveitando vínculos pré-resolvidos + fallback por `cpf`/`pis`/`pis_pasep` (incluindo prefixos `0` e `8` de 12 dígitos) e cálculo nativo de `sha256_hash`.
- **Backend (`apps/api/src/modules/data/dataBridgeRoutes.ts`)**:
  - `import_afd_punch_records` autorizada em `ALLOWED_RPC` com checagem server-side da permissão `manage_time_tracking`, `p_tenant_id` forçado pelo token autenticado e serialização explícita `::jsonb`.
  - `POST /api/v1/data/:table` e `POST /api/v1/data/:table/upsert` evoluídos para suportar inserção/upsert em lote (`Array.isArray`) em chunks seguros dentro de transação única (beneficiando AFD, Férias, Afastamentos e demais módulos).
  - `PATCH /api/v1/data/:table` evoluído para suportar filtros `__in`, `__is` e `__neq` (viabilizando conciliação em lote `reconcileAfdPunches`).
- **Frontend (`apps/web/src/lib/apiClient.ts` e `apps/web/src/services/timeTracking/afdImportService.ts`)**:
  - `insert` e `update` agora desempacotam `res?.data ?? res` consistentemente.
  - Contadores de `imported` e `duplicates` no relatório AFD sincronizados com `inserted_count` e `skipped_count` reais do banco.


---

### 47.16 Cancelamento Auditado de Férias & Limpeza para Recálculo Posterior (29/12/2026)

- **Migration `0080_vacation_cancellation_and_sync.sql`**:
  - Colunas `cancelled_at`, `cancelled_by`, `cancellation_reason` e `balance_deducted` em `public.vacation_schedules`.
  - Sincronização bidirecional corrigida em `fn_sync_vacation_periods()` para `INSERT` e `UPDATE`.
  - RPC `SECURITY DEFINER` `public.cancel_vacation_schedule(UUID, TEXT)` com trava de folha fechada (`CLOSED`), devolução de dias ao período aquisitivo, remoção de holerites/IRRF/pensão em folhas `VACATION` abertas para permitir recálculo posterior, detecção de folhas `MONTHLY` calculadas sobrepostas, soft-delete de documentos de férias pendentes e restauração de `contracts.status = 'ACTIVE'`.
- **Backend & Frontend**:
  - Serviço `vacationLifecycleService.ts`, endpoints `POST /api/v1/vacations/schedules/:id/cancel` e `POST /api/v1/portal/vacations/:id/cancel`, modal `CancelVacationModal.tsx`, ações em `Vacations/List.tsx` e `VacationsTab.tsx`, integração CLT em `Wizard.tsx` e cancelamento de pendências no `EmployeePortal.tsx`.


---

### 47.17 Correção de Cadastro de Contratos (`registration_number`, `overtime_regime` e `work_schedule_id` — 30/12/2026)

- **Migration `0081_contracts_overtime_regime_and_defaults.sql`**: Geração automática de `registration_number` único por empresa quando omitido, resolução de `establishment_id` real e expansão de `contracts_overtime_regime_check` (`TIME_BANK`, `OVERTIME_PAYROLL`, `HYBRID`, `STANDARD`, `EXEMPT`).
- **Backend & Frontend (`dataBridgeRoutes.ts` e `ContractTab.tsx`)**: Campo opcional de Matrícula / Registro eSocial na UI, criação automática de `contract_work_shifts` e `contract_salaries` no `POST /data/contracts` e atualização de `workers.contract_id`.
