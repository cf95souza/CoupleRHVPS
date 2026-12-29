# Fases de Desenvolvimento — coupleRH v2.0 Enterprise (PostgreSQL 17 Puro + VPS Oracle ARM64)

Este documento é o **roteiro oficial de desenvolvimento** da nova versão do **coupleRH v2.0 Enterprise**, 100% código aberto (**PostgreSQL 17 puro + Node.js 22 / Fastify / `pg-boss` + React 19 / Vite + Caddy 2**), projetado para operar em **VPS Oracle Cloud Always Free (ARM64)** em um **novo repositório Git limpo** e no padrão técnico de **Apdata / TOTVS / ADP**.

---

## 📌 Documento Mestre de Referência (Leitura Obrigatória)

- 🌐 **Novo Repositório Oficial v2.0 (Produção VPS):** `https://github.com/cf95souza/CoupleRHVPS.git` *(nasce de `git init -b main` zerado — jamais fazer push do histórico legado)*
- 📗 **Especificação Técnica, Arquitetura, Algoritmos, SQL e Critérios TDD:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) *(citado neste roteiro como **📗 Blueprint v2.0**)*
- 📘 **Controle Contínuo:** [`documentacao.md`](./documentacao.md) e [`database.md`](./database.md)

> **Como saber exatamente onde estamos mexendo:** cada tarefa abaixo traz um código rastreável (`REPO-01`, `VPS-02`, `SEC-03`, `RBAC-02`, `BUG-01`, `FOLHA-03`, `CONT-02`, `PONTO-01`, `ESOC-03`, `ENT-01`...) cuja especificação completa (diagnóstico do legado, arquitetura, algoritmo, schema SQL e critério de aceite TDD) está na seção correspondente de **`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`**.

---

## 🎯 Princípio Central & Regras Absolutas de Engenharia (v2.0)

> **Princípio Central:** Cadastro define a realidade. Regra define o comportamento. Evento registra o que aconteceu. Motor calcula. Folha registra o resultado. Memória explica como o resultado foi obtido.

- 🚫 **ZERO Supabase e ZERO Vercel:** 100% código aberto com **PostgreSQL 17 puro** (`postgres:17-alpine`), API REST/Worker Node.js 22 (Fastify + `pg` + `pg-boss`) e Caddy 2. O browser **nunca** acessa o banco diretamente.
- 🚫 **NENHUMA regra de cálculo legal** (INSS, IRRF, FGTS, encargos, férias, 13º, rescisão, médias, pensão) no frontend.
- 🚫 **NUNCA usar `eval()`, `new Function()` ou SQL dinâmico** para fórmulas — apenas AST segura (`RubricFormulaParser`).
- 🚫 **NUNCA usar `float` para valores monetários** — operar exclusivamente via `money.ts` (centavos inteiros, arredondamento HALF_UP).
- 🚫 **NUNCA salvar apenas o resultado** — exigir **Memória de Cálculo** auditável em toda rubrica/tributo/convergência.
- 🚫 **NUNCA alterar folha fechada, ponto original ou `audit.logs`** — imutabilidade por triggers no PostgreSQL 17 e versionamento controlado.
- 🚫 **NUNCA apagar regras/tabelas legais históricas** — sempre versionar por vigência (`valid_from`/`valid_to`).
- 🚫 **NUNCA misturar 13º com folha mensal** e **NUNCA tratar FGTS como desconto do empregado**.
- 🚫 **NUNCA expor PII/salários/CID sem autorização** — defesa em profundidade: API (RBAC + Escopo + DTO) **+** PostgreSQL 17 RLS (`SET LOCAL app.current_*` sob role não-superuser `couplerh_app`).
- 🚫 **NUNCA copiar o histórico `.git` legado** para o novo repositório (credenciais antigas expostas em `test_db*.js`).

---

## 📋 Protocolo de Execução para o Agente

1. Ao iniciar o desenvolvimento no novo repositório, execute o **Boot Obrigatório (`/skills/*`)** exigido pelo Project Execution Kernel (`ui-design-system/`, `dashboard-layout/`, `responsive-design/`, `code-maturity-assessor/`).
2. Pegue a **primeira tarefa `[ ]`** da fase atual. Não pule fases nem tarefas, salvo indicação `(paralelizável)`.
3. **Leia integralmente o item correspondente em [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md)** antes de programar. Escreva os **testes TDD do critério de aceite primeiro**, depois a implementação.
4. Um item = um commit limpo (`tipo(escopo): descrição [CÓDIGO]`). Rode `npm run ci` (`lint`, `typecheck`, `test`, `build` e `db-migration-check`) antes e depois; **nunca commite com teste vermelho**.
5. Ao concluir: troque `[ ]` por `[x]`, anote data, commit e resumo; atualize `documentacao.md` e `database.md` (quando houver mudança estrutural no banco).
6. **Dúvida de regra legal, alíquota ou CCT → pare**, marque `[!]` e registre em **"Pendências para Contador / Jurídico / Infraestrutura"** no fim deste arquivo. Não invente regras legais.
7. Toda tabela nova deve nascer com: **RLS habilitada (`ENABLE` + `FORCE`) usando `has_permission()` / `can_access_contract()` + `is_active = TRUE` + gatilho `audit.audit_trigger_func()`**.
8. Só marque uma fase como `[Concluído]` quando **100% dos critérios do Gate** estiverem validados na prática.

---

## 📊 Painel de Progresso — coupleRH v2.0

| Fase | Escopo Principal | Ref. no Blueprint | Status |
|---|---|---|---|
| **V0** | Novo Repositório Git Limpo, Monorepo Open-Source & Baseline PostgreSQL 17 Puro | 📗 Blueprint v2.0 §3 (FASE V0) | `[Concluída]` |
| **V1** | Infraestrutura VPS Oracle Cloud ARM64 (`postgres:17` + Fastify/`pg-boss` + Caddy + Storage HMAC + Backup OCI) | 📗 Blueprint v2.0 §2 e §3 (FASE V1) | `[Concluída]` |
| **V2** | Autenticação Própria Open-Source (Argon2id/JWT/Cookie/MFA `otplib`), Portal Unificado & Blindagem P0 | 📗 Blueprint v2.0 §3 (FASE V2) | `[Concluída]` |
| **V3** | Controle de Perfis Real (RBAC Dinâmico + Escopo Filial/Depto/CC/Equipe + Sigilo Salarial) & API REST Modular | 📗 Blueprint v2.0 §3 (FASE V3) | `[Concluída]` |
| **V4** | Saneamento de Todos os Bugs Críticos do Motor Atual (Férias, 13º, Ponto→Folha, T16, Wizard, Rescisão, Guias) | 📗 Blueprint v2.0 §3 (FASE V4) | `[Concluída]` |
| **V5** | Motor de Folha Enterprise Parte 1 (Worker Lotes/What-If, IRRF Caixa, Pensão Circular ↔ IRRF, Afastamentos, Salário-Família, `indMV`, Estouro `499`/`899`, VT/ANS, CCT) | 📗 Blueprint v2.0 §3 (FASE V5) | `[Concluída]` |
| **V6** | Motor de Folha Enterprise Parte 2 (Médias CCT, Férias/13º+Jan Completos, Rescisão Unificada + Complementar, Dissídio + RRA, Multi-Regime, Patronais) | 📗 Blueprint v2.0 §3 (FASE V6) | `[Concluída]` |
| **V7** | Contabilização Enterprise, Rateios Multi-CC/CNO, Provisões Acumuladas com Baixa, CNAB 240+PIX e Informe | 📗 Blueprint v2.0 §3 (FASE V7) | `[Concluída]` |
| **V8** | Ponto Eletrônico com Geolocalização Enterprise (Anti-Spoofing, Multi-Local, Mapa, PWA Offline, QR Real) & Portal 2.0 + Aprovação do Gestor | 📗 Blueprint v2.0 §3 (FASE V8) | `[Concluída]` |
| **V9** | eSocial Real na VPS Oracle (Cofre A1 AES-256-GCM, XML S-1.2/S-1.3, XML-DSig, mTLS SERPRO e Totalizadores) | 📗 Blueprint v2.0 §3 (FASE V9) | `[Concluída]` |
| **V9.5** | Implantação Go-Live: 13º Completo (Médias 1ª Parc, Parcela Única, Férias) & Importação de Histórico Externo 2026 | Escopo Implantação (RH/DP) | `[Concluída]` |
| **V10** | Notificações Reais, BI & Radar Trabalhista, Admissão Digital, 100+ Golden E2E & Cutover Controlado | 📗 Blueprint v2.0 §3 (FASE V10) | `[Concluída]` |

---

## 🧹 FASE V0: Novo Repositório Git Limpo, Monorepo Open-Source & Baseline PostgreSQL 17 Puro
**Status:** `[Concluída em 22/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V0

- [x] **REPO-01** [Concluído em 19/11/2026] Novo repositório limpo criado em `D:\Repositorios\CoupleRHVPS` via `git init -b main` conectado a `https://github.com/cf95souza/CoupleRHVPS.git`; histórico `.git` legado isolado (protegendo credenciais); `.gitignore` estrito configurado; remoção completa de `supabase/`, scripts soltos, `vercel.json` e dependência `@supabase/supabase-js`. (Commit `35e1c67`)
- [x] **REPO-02** [Concluído em 19/11/2026] Monorepo open-source estruturado (`packages/payroll-core` com TypeScript puro, `money.ts` HALF_UP e 16 testes unitários verdes; `apps/api` Fastify 5 + Zod + pg + pool com health check e testes verdes; `apps/web` React 19 + Vite 8 + Tailwind 4 compilando limpo em `dist/` com `apiClient.ts` e `src/config/env.ts` sem hardcodes; `npm run ci` 100% verde). (Commit `85bb834`)
- [x] **REPO-03** [Concluído em 19/11/2026] Runner `apps/api/db/migrate.ts` e baseline 100% PostgreSQL 17 puro `apps/api/db/migrations/0001_baseline_schema.sql` (schema `audit` com trigger imutável, tabelas nativas de segurança `users`, `user_sessions`, `user_mfa_factors`, `auth_tokens`, `stored_files`, funções de sessão `current_app_user_id()`/`current_app_tenant_id()`, todas as 56 tabelas de negócio consolidadas incluindo as 10 antes ausentes, catálogo unificado `benefit_catalogs`, 150 triggers de auditoria e imutabilidade, 46 tabelas com RLS habilitada e role `couplerh_app`) + seeds `apps/api/db/seeds/001_system_and_legal_2026.sql` (vigência 2026, 4 faixas INSS, 5 faixas IRRF, 23 rubricas CLT de sistema e feriados nacionais). Validado com 0 erros no container Docker `postgres:17-alpine`. (Commit `de2b681`)
- [x] **REPO-04** [Concluído em 22/11/2026] Script ETL idempotente `apps/api/db/etl/import_from_legacy.ts` para migração higienizada de dados legados para PostgreSQL 17 puro (mapeando `auth.users` → `public.users` preservando UUIDs, `benefits_catalog` → `benefit_catalogs`, arquivos legados → `stored_files` e documentos) com relatório de reconciliação financeira (divergência R$ 0,00, integridade referencial 100% e 0 registros órfãos), testado e validado no container `postgres:17-alpine` com suite Vitest verde. (Commit `f142033`)
- [x] **REPO-05** [Concluído em 22/11/2026] Configurado `.github/workflows/ci.yml` com 5 gates bloqueadores (Gate 1: Lint, Gate 2: Typecheck, Gate 3: DB Migrations + Seeds 2026 + ETL Dry-Run em container oficial `postgres:17-alpine`, Gate 4: Testes automatizados unitários/integração, Gate 5: Production Build com upload de artefatos). (Commit `4159e3d`)
- [x] **REPO-06** [Concluído em 22/11/2026] Sincronizados `database.md`, `documentacao.md` e `fase.md` do novo repositório `CoupleRHVPS` com a baseline PostgreSQL 17 puro, catalogando as 56 tabelas, arquitetura do monorepo, regras financeiras sem ponto flutuante e governança completa. (Commit `d87684a`)

**Gate V0 (Aprovado):** Repositório nasce com histórico limpo (`0` referências a Supabase/Vercel/segredos), `0001_baseline_schema.sql` sobe em `postgres:17-alpine` vazio com `0` erros e todos os 5 gates do CI passam 100% verdes.

---

## ☁️ FASE V1: Infraestrutura VPS Oracle Cloud Always Free (ARM64) — 100% Open-Source
**Status:** `[Concluído em 23/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §2 e §3 FASE V1

- [x] **VPS-01** [Concluído em 23/11/2026] Criado script automatizado de provisionamento e hardening da VPS Oracle Cloud ARM64 `docker/scripts/vps-setup-hardening.sh` (sincronização NTP.br Portaria MTP 671/2021, timezone `America/Sao_Paulo`, firewall UFW blindado 22-rate-limit/80/443, fail2ban anti-bruteforce, unattended-upgrades, sysctl 24 GB RAM e estrutura `/var/lib/couplerh/{pgdata,storage,backups}`) e documentação `docs/VPS_HARDENING_ORACLE.md`. (Commit `8115ea3`)
- [x] **VPS-02** [Concluído em 23/11/2026] Stack `docker/docker-compose.yml` 100% open-source configurada e validada com sucesso (3 containers core: `postgres:17-alpine` tunado para 24 GB RAM com role `couplerh_app` e script `init-user-db.sh`, `couplerh-api` Node 22 Fastify multi-stage `Dockerfile` + `pg-boss`, `caddy:2-alpine` com TLS automático e serving de `dist/` com `no-store` em `index.html`/`version.json`). (Commit `8f0a1df`)
- [x] **VPS-03** [Concluído em 23/11/2026] Implementado `StorageService` e `LocalFsStorageAdapter` (`/var/lib/couplerh/storage`) com blindagem contra Path Traversal, validação estrita de MIME types, cálculo SHA-256 e URLs de download assinadas HMAC-SHA256 (zero bucket público, expiração de 5 min e proteção contra timing attacks com `timingSafeEqual`), rota de stream `GET /api/v1/storage/download/:fileId` e migration `0002_storage_helper.sql` validada com 10/10 testes Vitest verdes. (Commit `55b223c`)
- [x] **VPS-04** [Concluído em 23/11/2026] Configurado `MailerService` (`nodemailer` SMTP TLS com suporte a STARTTLS/SSL) com 5 templates HTML corporativos responsivos em PT-BR e conformidade CLT (boas-vindas/primeiro acesso com CPF mascarado, redefinição de senha com expiração, holerite liberado com link/download PDF, alerta preventivo de prazo concessivo de férias sob Art. 137 CLT e encerramento de espelho de ponto sob Portaria MTP 671/2021) e fila transacional assíncrona `pg-boss` com retentativas automáticas, backoff e fallback direto transparente, validado com 13 testes Vitest verdes. (Commit `1bf2d07`)
- [x] **VPS-05** [Concluído em 23/11/2026] Implementada estratégia de Backup 3-2-1 automatizada (`docker/scripts/backup.sh`: `pg_dump -Fc` do PostgreSQL 17 + compactação do storage `/var/lib/couplerh/storage` + criptografia assimétrica de ponta a ponta ChaCha20-Poly1305 com `age` + manifesto SHA-256 + rotação local 7 dias + sincronização off-site `rclone` para OCI Object Storage Always Free 20 GB), script semanal de simulação de restauração e checagem de sanidade `docker/scripts/restore-drill.sh` (validado em banco temporário com 56 tabelas públicas restauradas e 100% íntegras), instalador de agendamento cron `setup-backup-cron.sh` e guia operacional completo `docs/BACKUP_RESTORE_STRATEGY.md`. (Commit `51e292d`)
- [x] **VPS-06** [Concluído em 23/11/2026] Configurada observabilidade leve de alta performance (< 150 MB RAM total): Pino Logger com sanitização estrita LGPD (censor de senhas, tokens, CPF, PIS, CID-10, salários e contas bancárias), rotação de logs Docker (json-file com limite de 50 MB por contêiner), endpoint `/health` com probes ativas de PostgreSQL e memória, endpoints de métricas de sistema `/api/v1/system/metrics`, migration `0003_system_operational_alerts.sql` e `AlertService` para gestão de incidentes operacionais, contêiner `couplerh-uptime-kuma` integrado ao `docker-compose.yml` e documentação técnica `docs/OBSERVABILITY_MONITORING.md`, 100% validado com 36 testes Vitest no backend e CI verde. (Commit `ad1b1dd`)
- [x] **VPS-07** [Concluído em 23/11/2026] Configurado pipeline de Continuous Deployment (CD) `.github/workflows/deploy-vps.yml` encadeado ao CI com acionamento seguro via SSH, script de deploy automatizado `docker/scripts/deploy.sh` com backup preventivo, migrations transacionais ACID do PostgreSQL 17, swap atômico do frontend `dist/` (zero 404 durante updates), restart gracioso da API Fastify, smoke test automatizado com 10 tentativas contra `/health`, script de rollback de emergência `docker/scripts/rollback.sh` e runbook operacional detalhado `docs/DEPLOY_AND_ROLLBACK_RUNBOOK.md`. (Commit `ad78369`)

**Gate V1 (Aprovado em 23/11/2026):** Stack 100% open-source operando em HTTPS na VPS Oracle ARM64 consumindo `< 2 GB` RAM em idle, `couplerh_app` sujeita a RLS, SMTP validado, Storage privado com URLs HMAC, Backup 3-2-1 e Restore Drill 100% aprovado, CD com zero downtime e rollback garantido.

---

## 🔒 FASE V2: Autenticação Própria Open-Source (RH/Admin vs Portal do Colaborador Prático), MFA TOTP & Blindagem P0
**Status:** `[Concluída em 24/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V2 · **BLOQUEADOR DE DADOS REAIS**

- [x] **SEC-01** [Concluído em 23/11/2026] Implementado motor de autenticação nativo Fastify (`apps/api/src/modules/auth/`): hash **Argon2id** (`passwordHasher.ts`), JWT Access Token curto (15 min) com HMAC-SHA256 (`jwtHelper.ts`), Refresh Token rotativo de 7 dias com detecção de replay attack e encerramento remoto de sessões (`tokenService.ts`), cookie `HttpOnly; Secure; SameSite=Lax`, bloqueio anti-brute-force (`max_login_attempts = 5` com lock temporário de 15 min), Rate Limiting Fastify por rota (RFC 6585), rotas corporativas (`/login`) e do portal (`/portal/login` com CPF e Data de Nascimento como senha), migrations `0004_auth_users_flexibility.sql` e `0005_auth_helpers.sql` (funções `SECURITY DEFINER` para resolução pré-RLS e provisioning atômico no portal) e suíte automatizada com 13/13 testes Vitest verdes. (Commit `d6b046e`)
- [x] **SEC-02** [Concluído em 23/11/2026] Implementado **MFA TOTP nativo para RH e Gestão** (`otplib` RFC 6238, secret criptografado com AES-256-GCM via `cryptoHelper.ts`, geração de QR Code SVG, 8 códigos de contingência/recuperação de uso único com hash SHA-256, desafio AAL2 restrito a `require_mfa_roles` administrativos com escopos de token `mfa_setup_only` e `mfa_challenge`), endpoints (`/mfa/enroll`, `/mfa/verify`, `/mfa/challenge`, `/mfa/:id`, `/mfa/factors`, `/session/heartbeat`), hook frontend `useSessionTimeout`, controle real de inatividade de sessão (`session_timeout_minutes`) com revogação e retorno 401 `SESSION_TIMEOUT`, migration `0006_mfa_and_session_helpers.sql` e 17/17 testes Vitest verdes. Isenção total e comprovada de MFA para o Portal do Colaborador mantendo máxima praticidade (CPF + Data de Nascimento). (Commit `85091ec`)
- [x] **SEC-03** [Concluído em 23/11/2026] Implementadas as duas jornadas de acesso unificadas e seguras: 1. **Jornada RH / Gestão / Admin (`/login`)**: E-mail corporativo + Senha forte + MFA TOTP + fluxo completo "Esqueceu a Senha?" (`/forgot-password` com resposta anti-enumeração LGPD, tokens CSPRNG de 32 bytes em `auth_tokens` com expiração de 30 min, verificação `/reset-password/verify` e redefinição `/reset-password` com hash Argon2id e revogação imediata de todas as sessões ativas). 2. **Jornada Portal do Colaborador Prático (`/portal/login`)**: Login direto com CPF + Data de Nascimento como Senha padrão (suporte a `DDMMAAAA` e `DD/MM/AAAA`), fluxo opcional de cadastro/troca de senha própria (`/portal/change-password`) e separação estrita de rotas com bloqueio do papel `employee` no ambiente administrativo (`requireAdminRole` com 403 `FORBIDDEN_EMPLOYEE`). Migration `0007_password_reset_helpers.sql` e suíte com 11/11 testes Vitest verdes. (Commit `5a1d5bf`)
- [x] **SEC-04** [Concluído em 23/11/2026] Implementado middleware transacional PostgreSQL `withTenantContext` e `withReadOnlyTenantContext` (`apps/api/src/shared/db/context.ts`) com escopo estritamente local à transação (`SET LOCAL app.current_user_id / current_tenant_id / current_role_id / current_worker_id`), validação atômica de atividade do usuário, tenant e membership (`public.auth_assert_tenant_context_active` via migration `0008_tenant_context_helpers.sql`), RLS nativa forçada sob a role `couplerh_app`, captura automática de autoria em `audit.logs` pelos triggers existentes, garantia de rollback em falhas, proteção contra poluição do pool de conexões e decorator `request.withContext` integrado ao Fastify. Suíte com 9/9 testes Vitest verdes (totalizando 86 testes na API e 102 no monorepo). (Commit `57fc1f3`)
- [x] **SEC-05** [Concluído em 24/11/2026] Estancadas 100% das brechas P0 da auditoria: 1. Bloqueada escalada de privilégios (`public.update_tenant_user_access` impedindo `dp_analyst` de gerenciar acessos com 403 `FORBIDDEN_PRIVILEGE_ESCALATION`, impedindo `tenant_admin` de promover a `system_admin`, e bloqueando auto-rebaixamento/lockout). 2. Eliminado o bug `NULL NOT IN` e o papel inexistente `dp_manager` em `public.close_payroll_period` e `public.reopen_payroll_period`, com travas CLT (bloqueio de líquido negativo Art. 462, holerites em erro e divergência matemática T6) e trilha imutável `public.payroll_period_reopenings`. 3. Ponto mobile seguro (`public.register_mobile_punch`) com bloqueio IDOR e validação de contrato ativo. 4. Ingestão REP física (`/rep/ingest`) com autenticação via `crypto.timingSafeEqual`, lookup em `time_devices` por serial (`auth_get_rep_device_by_serial`) e mapeamento do trabalhador estritamente por `workers.pis`. 5. Assinatura digital protegida contra IDOR. 6. Autenticação mandatória em todos os endpoints sensíveis (`termination`, `bi`, `documents`, `time-tracking`, `payroll`), mantendo como únicas rotas públicas `/api/v1/public/verify-document/:code` e `/api/v1/public/verify-punch/:code` com mascaramento estrito LGPD. Migration `0009_security_p0_fixes.sql` e 22/22 testes Vitest verdes (totalizando 108 testes na API e 124 no monorepo). (Commit `1d1e483`)
- [x] **SEC-06** [Concluído em 24/11/2026] Implementado cliente HTTP tipado oficial `apps/web/src/lib/apiClient.ts` com gerenciamento de Access Token estritamente em memória (anti-XSS, zero `localStorage`), cookies `HttpOnly; SameSite=Lax; Secure` para Refresh Token, fila de renovação automática em `401 Unauthorized` com mutex anti-race condition (disparo de requisições simultâneas aguarda único refresh sem tempestades concorrentes), suporte integrado a `apiClient.auth` (login, portalLogin, refresh, logout, mfa), expurgo e remoção definitiva de `apps/web/src/lib/supabase.ts` e refatoração limpa de 101 arquivos do frontend, mantendo `vite build` 100% aprovado (`dist/` compilado limpo em 6.40s) e 9/9 testes unitários em `apps/web/tests/apiClient.test.ts` verdes. (Commit `b809937`)
- [x] **SEC-07** [Concluído em 24/11/2026] Executada bateria TDD consolidada de segurança negativa P0 homologando 100% dos requisitos do Gate V2 (`apps/api/tests/gate-v2-negative-security.test.ts` com 14/14 testes verdes): 1. Bloqueio anti-bruteforce (401 na credencial errada e 423 Locked após 5 tentativas consecutivas). 2. Portal do Colaborador (401 em CPF ou Data de Nascimento divergentes; 200 e emissão segura de JWT para credenciais válidas). 3. Detecção e mitigação de Replay Attack em Refresh Token (revogação atômica de todas as sessões ativas do usuário e bloqueio imediato). 4. Bloqueio de acesso administrativo sem MFA AAL2 (403 em tokens com escopo `mfa_challenge`). 5. Bloqueio de escalada de privilégios (`dp_analyst` toma 403, `tenant_admin` não eleva a `system_admin`, e bloqueio de auto-rebaixamento/lockout). 6. Bloqueio IDOR multi-usuário (Colaborador A impedido de bater ponto ou assinar documentos do Colaborador B com 403). 7. Storage Privado com HMAC-SHA256 (400 para parâmetros ausentes e 403 para URLs assinadas adulteradas ou expiradas). 8. Imutabilidade CLT no PostgreSQL 17 (bloqueio atômico de alteração ou inserção de holerites em períodos de folha com status `CLOSED`). 9. Auditoria estática no monorepo atestando 0 ocorrências de `@supabase/supabase-js`. Total acumulado: **147 testes automatizados 100% verdes no monorepo** (`payroll-core`: 16, `api`: 122, `web`: 9). (Commit `bd0931e`)

**Gate V2 (Aprovado em 24/11/2026):** Zero acesso anônimo a PII/holerite/ponto/documentos; portal do colaborador operando perfeitamente com CPF + Data de Nascimento de forma segura no servidor; suíte negativa de segurança prova bloqueio de escalada, IDOR, brute-force e acesso sem MFA para RH quando exigido; 100% dos 14 testes do Gate V2 verdes e 147 testes verdes no monorepo.

---

## 🛡️ FASE V3: Controle de Perfis Real (RBAC Dinâmico + Escopo + Sigilo Salarial) & API REST Modular
**Status:** `[Concluída em 24/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V3

- [x] **RBAC-01** [Concluído em 24/11/2026] Expandido catálogo oficial para 34 permissões granulares categorizadas (`ORGANIZATION`, `COMPENSATION_PAYROLL`, `ACCOUNTING_FISCAL`, `TIME_TRACKING`, `OCCUPATIONAL_HEALTH_SST`, `GOVERNANCE_SYSTEM`), criadas tabelas `permissions`, `roles` (suporte a papéis nativos de sistema e papéis customizados por tenant) e `role_permissions`, adicionada coluna `role_id` em `tenant_users` e removida a check constraint restritiva eliminando enums hardcoded e o bug do `resolveRoleEnum`, criada função SQL `public.has_permission(p_tenant_id, p_slug)` STABLE SECURITY DEFINER com bypass de super_admin e isolamento RLS, implementados middlewares Fastify `requirePermission` e `requireAnyPermission`, endpoints `/api/v1/auth/permissions`, `/catalog` e `/roles`, e validada suíte TDD `tests/rbac-permissions.test.ts` com 14/14 testes verdes (161 testes verdes no monorepo).
- [x] **RBAC-02** [Concluído em 24/11/2026] Implementado Escopo Organizacional Multidimensional (Migration 0011): colunas `manager_worker_id` e `is_confidential_payroll` em `contracts`, `manager_worker_id` em `departments` e `sectors`, `scope_mode` (`ALL`, `RESTRICTED`, `OWN_TEAM`, `SELF_ONLY`) e `worker_id` em `tenant_users`, tabela `tenant_user_scopes` (`COMPANY`, `ESTABLISHMENT`, `DEPARTMENT`, `SECTOR`, `COST_CENTER`, `WORKPLACE`, `TEAM`) com RLS e auditoria imutável, função SQL `public.can_access_contract(p_tenant_id, p_contract_id)` com blindagem de folha confidencial, endpoints `/api/v1/users/accessible-contracts` e `/tenant-access/:id/scopes` (GET/PUT), validado com 8/8 testes TDD verdes (169 testes verdes no monorepo).
- [x] **RBAC-03** [Concluído em 24/11/2026] Aplicadas políticas RLS nativas no PostgreSQL 17 puro (`ENABLE` + `FORCE ROW LEVEL SECURITY`) em 100% das tabelas críticas combinando `has_permission()`, `can_access_contract()` e isolamento por tenant; implementada imutabilidade append-only inviolável via triggers em `audit.logs`, `time_punch_records` (Portaria MTP 671/2021), `signatures_log` e `document_events`; criada função SECURITY DEFINER `get_document_for_signature`; validação de escopo ALL antecipada em `can_access_contract`; suíte TDD `tests/rbac-rls-hardening.test.ts` com 7/7 testes verdes e 151/151 testes verdes em 14 arquivos no monorepo.
- [x] **RBAC-04** [Concluído em 24/11/2026] Implementado Sigilo Salarial, Folha Confidencial (Diretoria) e Mascaramento LGPD Real: Migration 0013 (funções de sanitização SQL `mask_cpf`, `mask_pis`, `mask_pix`, `mask_bank_account`, `mask_bank_agency`, views SQL mascaradas `view_contracts_masked` e `view_leaves_masked` sob RLS); serializers no servidor (`serializeWorker`, `serializeContract`, `serializeMedicalLeave`, `serializePayslip`); módulos Fastify `/api/v1/employees` e `/api/v1/leaves` com supressão de `base_salary` sem `view_salaries`, ocultação da folha executiva sem `view_executive_payroll`, mascaramento PII sem `view_pii_unmasked` e sigilo estrito de CID-10 e CRM sem `view_medical_cid` (Resolução CFM 1.851/2008 & LGPD Art. 11); suíte TDD `tests/rbac-salary-lgpd.test.ts` com 10/10 testes verdes.
- [x] **RBAC-05** [Concluído em 24/11/2026] Construídos módulos REST validados com Zod em `apps/api/src/modules/*` (`orgRoutes`: empresas, estabelecimentos, departamentos, cargos, centros de custo, locais de trabalho com geofence e escalas; `vacationRoutes`: gestão de férias CLT com travas dos Art. 134 e 143; `portalRoutes`: autoatendimento do colaborador para perfil, holerites com rubricas, ponto, férias e documentos; `settingsRoutes`: parâmetros do tenant e tabelas legais INSS/IRRF; `dataBridgeRoutes`: ponte segura e tipada para `/api/v1/data/:table` e `/api/v1/rpc/:functionName` com whitelist estrita de tabelas e funções sob RLS, assegurando compatibilidade imediata com o frontend `apiClient`); suíte TDD `tests/rbac-rest-modules.test.ts` com 10/10 testes verdes e 196 testes 100% verdes no monorepo total.
- [x] **RBAC-06** [Concluído em 24/11/2026] Blindagem 100% da interface do frontend: `AuthContext` hidratado via `/api/v1/auth/me` (carregando `permissions`, `scope_mode`, `isSystemAdmin` e método `hasPermission`), `CompanyContext` filtrado pelo escopo do usuário, `<RequirePermission>` em todas as 50+ rotas corporativas e operacionais, rota duplicada `/cargos` removida e página de erro `403 Acesso Restrito` (`AccessDenied403.tsx`) exibindo a permissão exigida, `DashboardLayout` filtrando dinamicamente `NAV_SECTIONS` por permissão e ocultando seções sem itens visíveis, e componente declarativo `<Can permission="...">` para botões e campos sensíveis. Build do frontend `apps/web` testado e aprovado com sucesso.
- [x] **RBAC-07** [Concluído em 24/11/2026] Reconstruída tela de Perfis, Acessos e Sessões (`/configuracoes`): matriz interativa de permissões por módulo com seleção granular e atalhos em lote consumindo `GET /api/v1/auth/roles/:id/permissions`, criação/edição e clonagem de perfis customizados a partir de papéis de sistema via `POST`/`PUT`/`DELETE /api/v1/auth/roles`, editor de escopo organizacional multidimensional (`ALL`, `RESTRICTED`, `OWN_TEAM`, `SELF_ONLY`) com badges descritivas na listagem de usuários e modal `EditUserModal`, e painel integrado de Sessões Ativas em tempo real com identificação de dispositivo, sistema operacional, navegador, IP, nível de segurança (AAL1 vs AAL2), badge de "Sessão Atual" e revogação remota via `DELETE /api/v1/auth/sessions/:id`. Suíte TDD da API com 171/171 testes 100% verdes e builds do monorepo validados com sucesso.
- [x] **RBAC-08** Suíte automatizada de Matriz de Isolamento (2 tenants × 8 papéis padrão + 2 perfis customizados validando API + PostgreSQL 17 RLS + UI)

**Gate V3:** Cada usuário só vê no menu, nas rotas, nas telas, na API e no PostgreSQL 17 **estritamente** os módulos, empresas, setores/equipes e dados salariais/médicos permitidos ao seu perfil; zero `@supabase/supabase-js` no projeto.

---



## 🔧 FASE V4: Saneamento de Todos os Bugs Críticos do Motor Atual
**Status:** `[Concluída em 25/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V4

- [x] **BUG-01** Corrigir `ReferenceError: fixedEventsByContract` na folha `VACATION` + fluxo do `Vacations/Wizard.tsx` (`status: 'DRAFT'` + aprovação + `toast.success` em Férias e Offboarding)
- [x] **BUG-02** Corrigir `TypeError: sumMoney` → `addMoney` na consolidação T16 de INSS (`payrollCalculationService.ts`)
- [x] **BUG-03** Incluir rubrica `903` na `THIRTEENTH_1` (fim do erro 422) + corrigir duplo FGTS na `THIRTEENTH_2` (`fgts_base_already_taxed` para FGTS diferencial exato sem tributar 2x a 1ª parcela)
- [x] **BUG-04** Corrigir integração Ponto → Folha e Eventos Variáveis por quantidade (`amount: null` vs `0` no banco, `timeTrackingRoutes.ts` e `PayrollEngine` com `force_zero_override`)
- [x] **BUG-05** Unificar catálogo de variáveis em `packages/payroll-core/src/variablesCatalog.ts` (`PUBLISHED_PAYROLL_VARIABLES` em PT-BR único entre `PayrollContext`, `rubricWizardService` e API)
- [x] **BUG-06** Eliminar hardcodes `5000`/`7350` no `IRRFCalculator` (100% guiado por vigência em `general_legal_parameters`), remover fallbacks `1621.0`, corrigir 1/3 (`divideMoney(val, 3)`) e clamping `>= 0` nas bases legais
- [x] **BUG-07** Remover códigos hardcoded conflitantes (`101`/`150`/`806`) e regex numérica no `DAGResolver`; propagar `integra_dsr`/`irrf_mode`/`media_*`; corrigir `BASE_HORA_EXTRA` (salário integral Súmula 264 TST + separação de `BASE_HORA_EXTRA_NOTURNA`)
- [x] **BUG-08** Criar `TerminationCalculator` unificado e corrigir bugs imediatos da rescisão (dupla dedução INSS no IRRF, projeção Dez→Jan e > 1 avo, dependentes, aprendiz 2% e datas UTC puras sem `toISOString()`)
- [x] **BUG-09** Corrigir bugs satélites: `tax-guides` (`id` de `payslips` + FGTS 2% aprendiz real), pré-folha (`leaves` + filtro `company_id`), backup (`lgpd_data_sharing_registry`), `Payslips.tsx` (filtro empresa), `save_payroll_period` (`legal_version_id`, `rubric_version_id` e incremento `payslips.version`) e `CompanyTaxesAggregator`
- [x] **BUG-10** Filtrar `holidays` por `tenant_id` + âmbito (Nacional/UF/Município IBGE da lotação + política RLS), respeitar `total_limit` em deduções percentuais e eliminar truncamento de 1.000 linhas via `pg` direto

**Gate V4 — APROVADO (25/11/2026):** Férias, 13º (1ª e 2ª), Ponto→Folha, Consolidação INSS T16, Wizard de Rubricas, Rescisão e Guias Tributárias validados em 223 testes automatizados no monorepo e via validação E2E ao vivo dentro do container Docker `couplerh-api` contra PostgreSQL 17 (`couplerh-db`).

---

## ⚙️ FASE V5: Motor de Cálculo Enterprise — Parte 1 (Padrão Apdata / TOTVS / ADP)
**Status:** `[Concluída em 26/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V5

- [x] **FOLHA-01** [Concluído em 25/11/2026] **Worker Assíncrono em Lotes (`payroll_calculation_jobs` + `pg-boss`) + Simulação *What-If* em Lote:** Migrations `0015_payroll_calculation_jobs_and_watchdog.sql` e `0016_pgboss_bootstrap.sql` (schema `pgboss` e objetos internos sob `couplerh_app`, `locked_at`/`heartbeat_at` em `payroll_periods`, tabela `payroll_calculation_jobs` com RLS `ENABLE`+`FORCE` e auditoria T29, funções `recover_stuck_payroll_calculations` e `worker_fail_payroll_job`); módulo puro `WhatIfSimulator.ts` no `@couplerh/payroll-core`; `QueueService` atualizado para `pg-boss` v10 com worker `payroll-calculation-job` e Watchdog Cron (`*/2 * * * *`) gerando alertas `CRITICAL`; `payrollCalculationService.ts` otimizado com `Map` O(1), cache de calendário e chunks de 50 contratos; `payrollJobService.ts` + rotas `/api/v1/payroll/jobs`, `/simulate`, `/jobs/:jobId`, `/periods/:id/jobs`, `/jobs/:jobId/cancel` e `/watchdog/run`; frontend com barra de progresso em tempo real (`Calculations.tsx`) e modal `PayrollWhatIfModal.tsx` sem tocar em `payslips`. Validado com 235 testes verdes no monorepo (`payroll-core`: 30, `api`: 196, `web`: 9) e benchmark de **1.000 contratos (20 chunks de 50) em 1.339 ms** (< 5s).
- [x] **FOLHA-02** [Concluído em 25/11/2026] **IRRF em Regime de Caixa (Lei 7.713/88 / IN RFB 1.500):** Migration `0017_irrf_cash_regime_ledger.sql` (`irrf_regime` `'CASH' | 'COMPETENCE'` em `payroll_periods`, tabela `public.irrf_cash_ledger` com RLS `ENABLE`+`FORCE` e trigger T29); `PaymentDateHelper.ts` (cálculo de 5º dia útil CLT art. 459 §1º considerando sábados e feriados vs último dia do mês); `IRRFCalculator.calculateCashConsolidated(...)` com consolidação mensal por `(worker_id, cash_year, cash_month, 'MONTHLY_CASH')` e isolamento de buckets exclusivos (`VACATION_EXCLUSIVE`, `THIRTEENTH_EXCLUSIVE`, `PLR_EXCLUSIVE`, `RRA_EXCLUSIVE`); integração no `PayrollEngine`, `payrollCalculationService` (`persistIrrfCashLedger` em lote `UNNEST` sem gravar em `SIMULATION`), suporte a `withhold_irrf_on_advance` em `ADVANCE`, rotas `POST/PATCH /api/v1/payroll/periods` e `GET /periods/:id/irrf-cash-ledger` e UI em `Companies/Form.tsx` e `Calculations.tsx`. Validado com **242 testes verdes** no monorepo (`payroll-core`: 34, `api`: 199, `web`: 9).
- [x] **FOLHA-03** [Concluído em 25/11/2026] **Pensão Alimentícia Enterprise (Solver Circular Pensão ↔ IRRF + Multi-Beneficiário):** Migration `0018_alimony_enterprise_and_splits.sql` (tabelas `public.alimony_beneficiaries` e `public.payslip_alimony_splits` com RLS `ENABLE`+`FORCE`, auditoria T29 e trava CLT em folha `CLOSED` em `trg_block_closed_payroll_modification`); módulo puro `AlimonySolver.ts` no `@couplerh/payroll-core` com algoritmo iterativo de ponto fixo (tolerância R\$ 0,01) resolvendo circularidade sobre líquido (`Bruto - INSS - IRRF`) inclusive em Regime de Caixa (`CASH`) e registrando trace completo na memória (`SOLVER_PENSAO`); integração no `PayrollEngine`, `payrollCalculationService` (`persistAlimonySplits` em lote `UNNEST`) e `payrollJobService`; endpoints CRUD `/api/v1/employees/:id/alimony-beneficiaries` com mascaramento LGPD (`serializeAlimonyBeneficiary`/`serializeAlimonySplit`), consultas `/api/v1/payroll/payslips/:payslipId/alimony-splits` e `/periods/:id/alimony-splits`, preview `/api/v1/payroll/alimony/preview` e UI em `AlimonyBeneficiariesPanel.tsx`, `EmployeeDeductionsTab.tsx` e `Payroll/Calculations.tsx`. Validado com **251 testes 100% verdes** no monorepo (`payroll-core`: 40, `api`: 202, `web`: 9).
- [x] **FOLHA-04** [Concluído em 25/11/2026] **Integração Completa de Afastamentos (`leaves` — Tabela 18 eSocial):** Migration `0019_leaves_esocial_dctfweb_and_stability.sql` (`company_paid_days`, `is_same_cid_relapse`, `parent_leave_id`, `stability_until`, `is_extended_maternity` em `public.leaves`; `maternity_deduction`, `family_salary_deduction`, `net_inss_due` em `public.payroll_company_taxes` + `save_payroll_period`; `lost_by_leave`, `leave_days_in_acquisition`, `loss_reason` e status `FORFEITED` em `public.vacation_periods`; rubricas `104` Salário-Maternidade, `105` Auxílio-Doença 15d e `906` Base FGTS Afastamento Legal); módulo puro `LeaveImpactCalculator.ts` cobrindo Auxílio-Doença (15d empresa + soma automática de mesma CID em 60d + INSS ≥16º dia), Acidente de Trabalho (**FGTS obrigatório mantido** via `906` + estabilidade 12 meses Lei 8.213/91 art. 118), Licença-Maternidade (120d dedutíveis na DCTFWeb vs 180d Empresa Cidadã), Serviço Militar (FGTS mantido), licença sem vencimentos, reflexo em 13º (`ThirteenthSalaryCalculator.ts`) e perda de aquisitivo de férias (>180d INSS — CLT art. 133 IV); integração em `payrollCalculationService`, `CompanyTaxesAggregator`, `leaveRoutes.ts`, `vacationRoutes.ts`, `payrollPeriodRoutes.ts` e UI em `Leaves/Wizard.tsx`, `Leaves/List.tsx`, `PayrollObligationsModal.tsx` e `payrollObligationsService.ts`. Validado com **260 testes 100% verdes** no monorepo (`payroll-core`: 46, `api`: 205, `web`: 9).
- [x] **FOLHA-05** [Concluído em 25/11/2026] **Salário-Família Automático + Dedução DCTFWeb:** Migration `0020_family_allowance_and_dependents_compliance.sql` (colunas `start_date`, `end_date`, `birth_certificate_number`, `vaccination_card_date`, `school_frequency_date`, `vaccination_proof_file_id`, `school_proof_file_id` em `public.dependents`, rubrica oficial `305` Salário-Família isenta de INSS/IRRF/FGTS com aposentadoria da duplicidade `501`); módulo puro `FamilyAllowanceCalculator.ts` no `@couplerh/payroll-core` avaliando remuneração bruta INSS ≤ teto vigente (inclusive verificação pela remuneração mensal equivalente na admissão/demissão), vínculo segurado empregado (CLT/Temporário/Aprendiz), filhos/equiparados ≤ 14 anos ou inválidos de qualquer idade, exigência de vacinação anual (≤ 6 anos) e frequência escolar semestral (7–14 anos) e proporcionalidade por dias corridos na admissão e rescisão (`TerminationCalculator.ts`); integração no Passo 3.5 do `PayrollEngine.ts` (após consolidação de `base_inss`), `CompanyTaxesAggregator.ts` abatendo automaticamente `family_salary_deduction` na DCTFWeb (`net_inss_due`), `payrollCalculationService.ts`, `payrollJobService.ts` (REAL e What-If), `terminationRoutes.ts`, `payrollPeriodRoutes.ts` (alertas vacina/escola em `/pre-flight-audit` e retorno em `/tax-guides`), CRUD REST `/api/v1/employees/:id/dependents` com mascaramento LGPD em `employeeRoutes.ts` e UI em `DependentsTab.tsx` e `PayrollObligationsModal.tsx`. Validado com **266 testes 100% verdes** no monorepo (`payroll-core`: 50, `api`: 207, `web`: 9).
- [x] **FOLHA-06** [Concluído em 26/11/2026] **Múltiplos Vínculos (INSS Outro Empregador — `indMV` 1/2/3):** Migration `0021_multiple_employments_indmv.sql` (tabela `public.employee_other_employments` com RLS `ENABLE`+`FORCE` e auditoria T29, colunas `ind_mv`, `other_employments_base` e `other_employments_inss` em `public.payslips` e atualização da RPC `public.save_payroll_period`); módulo puro `MultipleEmploymentINSSCalculator.ts` no `@couplerh/payroll-core` implementando `indMV` `1` (soma progressiva combinada até o teto INSS), `2` (complemento considerando o INSS já retido nas outras fontes) e `3` (teto atingido com INSS segurado zero preservando base patronal e FGTS); integração no `PayrollEngine.ts`, `PayrollContext.ts`, `AtomicPersistence.ts`, `payrollCalculationService.ts` e `payrollJobService.ts` com consolidação automática de múltiplas matrículas do mesmo CPF na mesma competência e entre empresas do mesmo grupo econômico (`tenant_id`), rotas REST `/api/v1/employees/:id/other-employments` em `employeeRoutes.ts` e UI `MultipleEmploymentsPanel.tsx` em `Profile.tsx`. Validado com **270 testes 100% verdes** no monorepo (`payroll-core`: 53, `api`: 208, `web`: 9), benchmark de 1.000 contratos em 2.796 ms (< 5s) e `vite build` limpo em 9.71s.
- [x] **FOLHA-07** [Concluído em 26/11/2026] **Fila de Prioridade Legal de Descontos, Margem Consignável 35% e Insuficiência de Saldo (`499`/`899`):** Migration `0022_discount_priority_and_negative_net_carryover.sql` (coluna `discount_priority` em `rubrics`, rubricas oficiais de sistema `499` Insuficiência de Saldo e `899` Desconto Insuficiência Mês Anterior, `negative_net_policy` em `companies`, evolução de `payroll_loans` com `status`, `notes` e `updated_at`, tabela `employee_balance_debts` com RLS `ENABLE`+`FORCE` e auditoria T29, e RPC `close_payroll_period` atualizada para baixa automática de parcelas de empréstimos consignados e geração/liquidação de saldo devedor); módulo puro `DiscountPriorityManager.ts` no `@couplerh/payroll-core` implementando a fila de prioridades legais (10 Tributos/INSS/IRRF → 20 Pensão → 30 Faltas/Adiantamentos → 35 Débito Anterior 899 → 40 Consignados 35% Lei 10.820/2003 → 50 Benefícios → 60 Voluntários), trava estrita da margem de 35% sobre a remuneração disponível (`Bruto - Descontos Compulsórios com prioridade < 40`) e resolução de políticas de saldo negativo (`INSUFFICIENCY_CARRYOVER` gerando crédito 499 para garantir líquido CLT Art. 462 exatamente em R$ 0,00, `CAP_OPTIONAL_DISCOUNTS` e `BLOCK`); integração no `PayrollEngine.ts`, `PayrollContext.ts`, `AtomicPersistence.ts`, `payrollCalculationService.ts` (injeção automática da rubrica 899 na competência seguinte e cálculo resiliente) e rotas REST `/api/v1/employees/:id/loans` e `/balance-debts` em `employeeRoutes.ts`. Validado com **274 testes 100% verdes** no monorepo (`payroll-core`: 57, `api`: 212, `web`: 9), benchmark de 1.000 contratos em 2.840 ms (< 5s), container `couplerh-api` rebuildado e saudável, e `vite build` limpo em 2.90s.
- [x] **FOLHA-08** [Concluído em 26/11/2026] **Benefícios Enterprise (Teto Legal VT Lei 7.418/85, Planos de Saúde/Odonto ANS e Coparticipação CSV):** Migration `0023_benefits_enterprise_vt_ans_copay.sql` (rubricas oficiais `905` Desconto VT 6% Lei 7.418/85, `907` Plano Saúde Titular, `908` Plano Saúde Dependentes, `909` Coparticipação Saúde, `910` Plano Odonto, `911` Coparticipação Odonto e `912` PAT Alimentação/Refeição com `discount_priority: 50`; campos `ans_code`, `provider_cnpj`, `discount_rule`, `pat_coverage` em `public.benefit_catalogs`; `opt_in`, `work_regime`, `weekly_remote_days`, `daily_passes`, `pass_unit_value`, `holder_monthly_cost`, `holder_discount_value`, `company_subsidy_amount` em `public.employee_benefits`; tabelas `public.employee_benefit_dependents`, `public.benefit_import_batches` e `public.benefit_copayments` com RLS `ENABLE`+`FORCE` e auditoria T29); módulo puro `BenefitsCalculator.ts` no `@couplerh/payroll-core` calculando VT com fórmula legal `MIN(6% salário proporcional, custo efetivo de passes)`, proporção por escala/dias úteis presenciais (desconto zerado para teletrabalho total ou recusa formal com opt-in false) e apuração de titulares/dependentes com subsídio patronal; integração no `payrollCalculationService.ts`, fechamento de folha (`payrollPeriodRoutes.ts` liquidando coparticipações para `'DEDUCTED'`), rotas REST em `benefitRoutes.ts` (CRUD de catálogo, gestão de colaboradores e dependentes, importação de CSV de fatura médica com conferência de CPF e listagem) e interface em `EmployeeBenefitsTab.tsx`. Validado com 4/4 testes de integração dedicados, **278 testes 100% verdes** no monorepo, container Docker `couplerh-api` rebuildado e saudável, e `vite build` limpo em 2.82s.
- [x] **FOLHA-09** [Concluído em 26/11/2026] **Sindicatos e Convenções Coletivas (CCT):** Migration `0024_unions_and_collective_agreements.sql` (permissão RBAC `manage_unions`, rubricas oficiais `106` ATS e `107` Diferença de Piso CCT, tabelas `public.unions` e `public.collective_agreements` com RLS `ENABLE`+`FORCE` e auditoria T29, colunas `union_id` e `collective_agreement_id` em `public.contracts`); módulo puro `CollectiveAgreementCalculator.ts` no `@couplerh/payroll-core` implementando cálculo determinístico de anos de serviço, ATS configurável (Anuênio, Biênio, Triênio, Quinquênio) com teto máximo percentual, validação de piso salarial da categoria (geral e por cargo/CBO), resolução de base de cálculo de insalubridade configurável (`MINIMUM_WAGE`, `BASE_SALARY`, `CATEGORY_FLOOR`), taxas de hora extra escalonadas, parâmetros noturnos diferenciados e verificação de estabilidade pós-férias; integração no `PayrollEngine.ts`, `PayrollContext.ts`, `payrollCalculationService.ts` (apuração automática das rubricas 106 e 107 na folha e no holerite) e rotas REST completas `/api/v1/unions` e `/api/v1/collective-agreements` em `unionRoutes.ts` com RBAC; interface de gestão em `apps/web/src/pages/Organization/Unions/List.tsx` e rota `/sindicatos`. Validado com 4/4 testes de integração dedicados em `folha-09-unions-cct.test.ts`, 69/69 testes unitários em `payroll-core`, 30/30 testes de integração de folha no `@couplerh/api`, container Docker `couplerh-api` rebuildado e saudável, e `vite build` compilado em 10.61s.

**Gate V5 — APROVADO (26/11/2026):** Suíte TDD completa e integralmente verde no monorepo cobrindo: Worker Assíncrono em Lotes (`pg-boss` com 1.000 contratos em 1.339 ms e Watchdog Cron), IRRF em Regime de Caixa com consolidação mensal e isolamento de buckets, Solver Circular Iterativo de Pensão Alimentícia ↔ IRRF com memória auditável, Afastamentos eSocial T18 com FGTS acidente/militar mantido e maternidade na DCTFWeb, Salário-Família automático com conformidade de vacina/escola, Múltiplos Vínculos com progressão previdenciária `indMV` 1/2/3, Fila Legal de Descontos e trava de margem 35% com provento neutro `499` e débitos `899`, Benefícios Enterprise (teto legal VT Lei 7.418/85, planos ANS com titular/dependentes e importação de faturas de coparticipação) e Sindicatos/CCT com piso de categoria, ATS e insalubridade customizada. Todos os 99 testes de folha verdes sem nenhuma regressão.

---

## 🧮 FASE V6: Motor de Cálculo Enterprise — Parte 2 (Médias, Férias, 13º, Rescisão, Dissídio e Multi-Regime)
**Status:** `[Concluída em 26/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V6

- [x] **FOLHA-10** [Concluído em 26/11/2026] **Motor de Médias Configurável por CCT (`AveragesCalculator`):** Migration `0025_averages_engine_and_rubric_flags.sql` (`average_type`, `include_in_vacation_avg`, `include_in_13th_avg`, `include_in_notice_avg` em `public.rubrics` e `average_window_mode`, `average_monetary_index_rate` em `public.collective_agreements`); calculador puro `AveragesCalculator.ts` (janelas `ACQUISITIVE_OR_12M`, `LAST_12M`, `LAST_6M`, `BEST_OF_6M_OR_12M` e `CALENDAR_YEAR`, média física por horas valorizada pelo salário atual conforme Súmula 347 TST vs valor monetário atualizado + reflexo DSR, com memória auditável mês a mês); carregamento em lote `loadHistoricalAveragesItems` e prévia REST `GET /api/v1/payroll/contracts/:contractId/averages-preview` alimentando Férias, 13º e Rescisão. Validado com 4/4 testes unitários e integração E2E.
- [x] **FOLHA-11** [Concluído em 26/11/2026] **Férias Enterprise:** Migration `0026_enterprise_vacations_collective_and_double.sql` (`collective_vacation_batches` com RLS+T29, evolução de `vacation_schedules` e rubricas `705`/`706`/`707`); módulo puro `VacationEnterpriseCalculator.ts` (redução por faltas Art. 130 CLT, fracionamento Art. 134 §1º e bloqueio 2 dias antes de feriado/DSR Art. 134 §3º, férias em dobro Art. 137 isentas de INSS/IRRF/FGTS, rateio de INSS/FGTS entre competências que cruzam meses vs IRRF integral no caixa, médias automáticas Art. 142 CLT e férias coletivas Art. 139–140 com reinício de período aquisitivo para `< 1 ano`); rotas `POST /api/v1/vacations/schedules` e `POST /api/v1/vacations/collective`. Validado com 6/6 testes unitários e E2E completo.
- [x] **FOLHA-12** [Concluído em 26/11/2026] **13º Salário Enterprise:** Migration `0027_thirteenth_complementary_and_rubrics.sql` (inclusão do tipo `'THIRTEENTH_COMPLEMENTARY'` em `payroll_periods` e rubricas `604` Médias sobre 13º, `605` Diferença Positiva e `606` Ajuste Devedor de 13º Complementar em Janeiro); evolução de `ThirteenthSalaryCalculator.ts`, `IRRFCalculator.ts`, `AlimonySolver.ts`, `PayrollContext.ts` e `PayrollEngine.ts` com tributação exclusiva `THIRTEENTH_EXCLUSIVE`, FGTS diferencial exato sem bitributação (`fgts_base_already_taxed`), `prior_thirteenth_irrf_entry`, dedução de 13º maternidade (`calculateThirteenthMaternityDeduction`) e apuração automática do **13º Complementar de Janeiro** (Decreto 10.854/2021 art. 79) no backend e em `Calculations.tsx`.
- [x] **FOLHA-13** [Concluído em 26/11/2026] **Motor de Rescisão Unificado ao `PayrollEngine` + Rescisão Complementar:** Migration `0028_unified_termination_and_complementary.sql` (`notice_type = 'MIXED'`, vínculo com `payroll_periods`/`payslips`, `parent_termination_id`, `esocial_reason_code` e rubricas rescisórias `510`–`590`); orquestrador puro `TerminationOrchestrator.ts` cobrindo os 11 motivos eSocial (Tabela 19), aviso prévio Lei 12.506/2011 (`WORKED`, `INDEMNIFIED`, `MIXED` NT 184/2012), férias vencidas/em dobro/proporcionais via `vacation_periods`, médias automáticas (`AveragesCalculator`), indenização adicional trintídio Art. 9º Lei 7.238/84, quitação de banco de horas positivo como hora extra, teto legal de descontos Art. 477 §5º CLT, multa FGTS sobre saldo real e método `calculateComplementary`; endpoints `/api/v1/termination/calculate`, `/confirm`, `/:id/complementary` e `/:id/trct` (JSON + HTML). Validado com 10/10 testes unitários e integração E2E.
- [x] **FOLHA-14** [Concluído em 26/11/2026] **Folha Complementar e Dissídio Coletivo Retroativo Multi-Competência + RRA:** Migration `0029_retroactive_dissidio_and_rra.sql` (tabelas `retroactive_adjustments` e `payslip_retroactive_breakdown` com `esocial_ide_adc_json`, RLS `ENABLE`+`FORCE` e T29, rubricas `110`/`111`/`112` e `915` IRRF sobre RRA); `IRRFCalculator.calculateRRA` (Art. 12-A Lei 7.713/88 / IN RFB 1.500) + `RetroactiveDissidioCalculator.ts` (recálculo diferencial competência a competência com reflexos em HE/DSR/Férias/13º, INSS/FGTS de origem e separação de competências de ano anterior para RRA vs ano corrente); rotas REST `/api/v1/payroll/dissidio` (`GET`, `POST`, `/:id/calculate`, `/:id/apply`) gerando período `COMPLEMENTARY` e memória detalhada `ideADC`.
- [x] **FOLHA-15** [Concluído em 26/11/2026] **Categorias Especiais de Vínculos (Multi-Regime eSocial):** Migration `0030_multi_regime_esocial_and_intermittent.sql` (`esocial_category_code`, `calculation_regime`, `autonomous_service_type`, `iss_rate`, `hourly_rate`, `daily_rate` em `contract_types`/`contracts`, tabela `intermittent_calls` com RLS+T29 e rubricas `115`–`123`, `916` SEST/SENAT e `917` ISS); calculador puro `MultiRegimeCalculator.ts` integrado ao `PayrollEngine.ts` e `payrollCalculationService.ts` cobrindo Pró-Labore (Cat. 722, INSS 11% limitado ao teto, sem FGTS/13º/Férias), Autônomo/RPA (Cat. 701/711, base reduzida 20% carga / 60% passageiros, SEST/SENAT 2,5% e ISS), Estagiário (Cat. 901, Lei 11.788 sem INSS/FGTS), Intermitente (Cat. 111, Art. 452-A CLT com convocações REST `/:id/intermittent-calls` e alerta DARF abaixo do mínimo) e Horista/Diarista/Comissionista Puro (DSR separado e garantia de piso rubrica `123`). Validado com 5/5 testes unitários e E2E com os 7 regimes.
- [x] **FOLHA-16** [Concluído em 26/11/2026] **Encargos Patronais Avançados & Frontend Zero-Cálculo:** Migration `0031_advanced_employer_taxes_cprb_rat_special.sql` (`cprb_gross_revenue_exempt`, `cprb_gross_revenue_total`, `cprb_reoneration_year` em `companies`, `special_retirement_exposure_code` em `contracts`, 5 colunas patronais em `payroll_company_taxes` e RPC `save_payroll_period` atualizada); `EmployerTaxesCalculator.calculateAdvanced` (CPRB proporcional mista + reoneração gradual Lei 14.973/2024, RAT adicional aposentadoria especial `02`=12% / `03`=9% / `04`=6%, CPP Pró-Labore/Autônomo segregada e deduções Salário-Família/Maternidade na DCTFWeb); novos endpoints `/periods/:id/provisions-summary` e `/periods/:id/accounting-summary` (Partidas Dobradas `D === C`); refatoração completa de `payrollObligationsService.ts` (expurgando 100% das fórmulas patronais e fallbacks `supabase` do frontend) e atualizações em `PayrollObligationsModal.tsx` e `Companies/Form.tsx`.

**Gate V6 — APROVADO (26/11/2026):** Motor enterprise validado ponta a ponta contra o PostgreSQL 17 real e suítes automatizadas do monorepo com **51 arquivos / 337 testes 100% verdes (0 falhas)** — `@couplerh/payroll-core`: 20 arquivos / 101 testes, `@couplerh/api`: 30 arquivos / 227 testes (incluindo suítes E2E `folha-10-12`, `folha-13-14`, `folha-15-16` e benchmark de 1.000 contratos em `< 5s`), `@couplerh/web`: 1 arquivo / 9 testes — além de `lint`, `typecheck` e `build` (`vite build` com 3.343 módulos em 8.92s) integralmente aprovados com exit code 0 e zero regras patronais no frontend.

---

## 📊 FASE V7: Contabilização Enterprise, Rateios, Provisões Reais, Bancos e Obrigações
**Status:** `[Concluída em 26/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V7

- [x] **CONT-01** **Rateio Multi-CC, Projetos, Tomadores (Lei 9.711/98) e Obras CNO (S-1020):** `contract_cost_allocations` (soma 100%) e `payslip_cost_allocations` rateando proventos, encargos e provisões sem perda de centavos
- [x] **CONT-02** **Provisões Contábeis Reais Acumuladas com Baixa Mensal:** `accounting_provisions_ledger` (saldo anterior + avo mensal + reajuste/médias − baixas reais de férias/13º/rescisão = lançamento líquido contábil do mês)
- [x] **CONT-03** **Motor Contábil Parametrizável + Exportadores ERP:** plano de contas editável (`accounting_chart_of_accounts` / `accounting_mapping_rules`), partidas dobradas `D === C` e exportação nos leiautes **Domínio, Alterdata, TOTVS Protheus, Senior e CSV configurável**
- [x] **CONT-04** **CNAB 240 Completo (Bancos + PIX/TED + Pensão + Retorno):** Segmentos A e B no backend, leiautes multi-banco, pagamento separado dos pensionistas (`payslip_alimony_splits`) e importador de `.ret` conciliando liquidação bancária
- [x] **CONT-05** **Informe de Rendimentos Completo (Quadros 1–7 RFB) & Painel de Conciliação DCTFWeb / FGTS Digital:** incluindo pensão por beneficiário/CPF, previdência privada, plano de saúde por titular/dependente/ANS, RRA e PLR

**Gate V7 — APROVADO (26/11/2026):** `lint`, `typecheck` (zero erros V7 no frontend e zero erros em `@couplerh/payroll-core` / `@couplerh/api`) e `build` (`vite build` 3.349 módulos) verdes; **58 arquivos / 354 testes 100% verdes (0 falhas)** (`@couplerh/payroll-core` 25/112, `@couplerh/api` 32/233 com PostgreSQL 17 e 36/36 migrations aplicadas, `@couplerh/web` 1/9), com contabilização fechando `D === C`, razão de provisões acumuladas, CNAB 240 ASCII 240 colunas + retorno `.ret` e Informe de Rendimentos Quadros 1–7 validados end-to-end.

---

## 📍 FASE V8: Ponto Eletrônico com Geolocalização Enterprise & Portal do Colaborador 2.0
**Status:** `[Concluída em 27/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V8

- [x] **PONTO-01** **Endpoint Único `/api/v1/time-tracking/punch` + Anti-Spoofing GPS:** JWT + ownership + contrato `ACTIVE`, debounce 60s, IP real via Caddy, `receipt_code` exclusivo server-side, validação de `accuracy_meters` máxima, detecção de `accuracy === 0` e teletransporte/velocidade impossível (`fraud_flags`)
- [x] **PONTO-02** **Múltiplos Locais Permitidos (`contract_allowed_workplaces`) + Mapa/Auditoria GPS no RH:** autorizar 1..N locais ou externo auditável + exibição na `TimeManagement.tsx` de status geofence, distância, precisão e modal de mapa (Leaflet/OpenStreetMap gratuito) com raio vs ponto da batida
- [x] **PONTO-03** **PWA Real + Modo Offline Resiliente para Ponto Mobile:** manifest PWA + Service Worker nativo (`vite.config.ts`), ícones PNG 192/512 e fila IndexedDB (`offlinePunchQueue.ts`) sincronizando ao reconectar via `/api/v1/time-tracking/punch/sync-offline` gravando `sync_origin = 'OFFLINE_PWA'`, `device_timestamp` e `server_received_at` separados
- [x] **PONTO-04** **Comprovante REP-P com QR Code Real + `/verificar-ponto` + Selfie Opcional LGPD:** QR Code verdadeiro (`qrcode`) gerado no servidor sem CPF na URL, página pública `/verificar-ponto/:codigo`, e captura opcional de selfie condicionada a consentimento ativo em `lgpd_consents` (storage privado `PUNCH_SELFIE`)
- [x] **PONTO-05** **Portal do Colaborador 2.0 (Correções + Escala Visual + Anexo de Atestado):** padronizar rótulos `entry_type` PT-BR, migrar `TimeBankModal` e `TimesheetViewModal` para API autenticada multi-mês (sem auto-débito!), corrigir `get_my_lgpd_dossier` (`positions.title` / `base_salary`), renderizar aba Benefícios e âncora Férias, adicionar **Calendário Visual da Escala/Turno** e **Justificativa com Upload de Atestado Médico** (storage privado `MEDICAL_CERTIFICATE`)
- [x] **PONTO-06** **Workflow Multinível de Aprovação pelo Gestor do Setor (`/aprovacoes`):** fila filtrada por `can_access_contract` para o Gestor aprovar/indeferir ajustes de ponto, atestados (com CID oculto!), folgas de banco de horas e férias da própria equipe (`PENDING_MANAGER → APPROVED_MANAGER → APPROVED_DP`)
- [x] **PONTO-07** **Regras Avançadas de Jornada:** HE noturna composta (OJ 97 SDI-1 TST — rubricas `108`/`109`), sobreaviso 1/3 (`124`), prontidão 2/3 (`125`), escalas rotativas/revezamento (`ROTATING_12X36`, `ROTATING_5X1`, `ROTATING_6X1`, `ROTATING_6X2`, `ROTATING_4X2`, `ROTATING_24X48`) e banco de horas negativo parametrizado por CCT

**Gate V8 — APROVADO (27/11/2026):** Colaborador bate ponto com GPS anti-spoofing (online ou offline PWA), recebe comprovante com QR Code verificável sem exposição de CPF, visualiza escala rotativa/benefícios/férias e envia atestado privado; Gestor aprova apenas sua equipe sem acesso a CID-10; DP homologa com efeito no banco de horas; RH audita batidas no mapa Leaflet e integra verbas avançadas na folha. Validação CI 100% verde: `lint` OK, `typecheck` OK, `build` OK (`3.355` módulos + `sw.js`/`manifest.webmanifest`), `@couplerh/payroll-core` (`27` arquivos / `118` testes OK), `@couplerh/web` (`1` arquivo / `9` testes OK) e `@couplerh/api` contra PostgreSQL 17 real (`34` arquivos / `240` testes OK; benchmark `FOLHA-01` 1.000 contratos em `3264ms`; total `62` arquivos / `367` testes OK), além das Migrations `0037` a `0039` aplicadas com zero erros (`39/39`).

---

## 🌐 FASE V9: eSocial Real na VPS Oracle Cloud (A1 ICP-Brasil + mTLS + Totalizadores)
**Status:** `[Concluída em 27/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V9

- [x] **ESOC-01** [Concluído em 27/11/2026] **Cofre Criptografado do Certificado Digital A1 (`.pfx`):** upload real multipart/base64 + parse X.509 real com `node-forge` (CNPJ/titular/emissor/serial/thumbprint/validade + bloqueio de expirado e CNPJ divergente) + criptografia envelope **AES-256-GCM** (`CERTIFICATE_MASTER_KEY` fora do banco + DEK por certificado em storage privado) + alertas automáticos de vencimento (60/30/15/7d) via `pg-boss` cron e `AlertService` (`0040`, `0042`).
- [x] **ESOC-02** [Concluído em 27/11/2026] **Gerador XML Layouts S-1.2 / S-1.3 + Validador XSD:** eventos de tabela (`S-1000`, `S-1005`, `S-1010`, `S-1020`), não periódicos (`S-2190`, `S-2200`, `S-2205`, `S-2206`, `S-2230`, `S-2240`, `S-2299`, `S-2300`, `S-2399`) e periódicos (`S-1200`, `S-1210`, `S-1298`, `S-1299`) no `@couplerh/payroll-core` (`EsocialXmlGenerator.ts`, `EsocialXsdValidator.ts`) + `esocialEventGeneratorService.ts` lendo dados reais do PostgreSQL 17.
- [x] **ESOC-03** [Concluído em 27/11/2026] **Assinatura XML-DSig (RSA-SHA256) + Transmissor mTLS Assíncrono (SERPRO/Gov.br):** assinatura Enveloped C14N RSA-SHA256 (`xmlDsigSigner.ts`), cliente SOAP HTTPS mTLS com certificado A1 (`esocialMtlsClient.ts`), filas `pg-boss` (`esocial-send-batch`, `esocial-poll-batch`) com retry exponencial e gravação de recibos oficiais em `esocial_events`/`esocial_batches`.
- [x] **ESOC-04** [Concluído em 27/11/2026] **Processamento dos Eventos Totalizadores (`S-5001`, `S-5002`, `S-5003`, `S-5011`, `S-5012`, `S-5013`):** parser e reconciliador em centavos (`EsocialTotalizerParser.ts` + `esocialTotalizerService.ts` + migration `0041`) confrontando automaticamente **CoupleRH × Governo** com detecção de divergências >= R\$ 0,01.
- [x] **ESOC-05** [Concluído em 27/11/2026] **Homologação Oficial em Produção Restrita (eSocial):** trava de segurança bloqueando `PRODUCTION` (`422 PRODUCTION_NOT_HOMOLOGATED`) até que 1 ciclo completo em `HOMOLOGATION` seja aceito com recibos e totalizadores batendo R\$ 0,00 (`POST /api/v1/esocial/homologation/verify-cycle`), mais UI reconstruída sem Supabase/simulação (`CertificatesTab.tsx`, `UploadCertificateModal.tsx`, `eSocial/Dashboard.tsx`).

**Gate V9 — APROVADO (27/11/2026):** `npm run ci` 100% verde (**66 arquivos / 381 testes**: `@couplerh/payroll-core` 29/124, `@couplerh/api` 36/248 contra PostgreSQL 17 com handshake HTTPS mTLS real e totalizadores batendo R\$ 0,00, `@couplerh/web` 1/9 + `vite build` 3.359 módulos em 2.32s); stack Docker (`couplerh-api`, `couplerh-db`, `couplerh-caddy`) rebuildada e saudável com **42/42 migrations aplicadas**. *(Nota operacional: para transmissão aos webservices governamentais externos, resta apenas a entrega/upload do certificado A1 ICP-Brasil real da empresa nas Configurações.)*

---

## 🚀 FASE V9.5: Preparação para Implantação Imediata — 13º Salário Completo & Carga de Dados Históricos (Sistema Externo)
**Status:** `[Concluída — 27/11/2026]` · **Go-Live Aprovado (1ª Parcela 13º com Médias + Carga de Saldos Vivos Jan/2026 até a Virada)**

- [x] **IMP-01** [Concluído em 27/11/2026] **Adequação Integral do 13º Salário (1ª Parcela com Médias, Parcela Única & Adiantamento em Férias):**
  - Migration `0043_thirteenth_single_and_first_installment_averages.sql` aplicada no PostgreSQL 17 puro, adicionando `THIRTEENTH_SINGLE` à check constraint de `payroll_periods.type` e `include_averages_in_13th_first_installment` na tabela `collective_agreements`.
  - Corrigida a `THIRTEENTH_1` em `payrollCalculationService.ts` e `PayrollEngine.ts` para incluir **50% das médias de horas extras, adicional noturno, DSR e variáveis** apuradas na rubrica `604` com base horária valorizada com adicionais fixos (periculosidade/insalubridade — Súmula 347 TST), sem retenção indevida de INSS nem de IRRF, e gerando recolhimento integral de FGTS (8% / 2%) sobre a soma de `601 + 604`.
  - Suporte nativo à **Parcela Única de 13º (`THIRTEENTH_SINGLE`)** no banco, API (`/api/v1/payroll/periods`), motor (`ThirteenthSalaryCalculator` / `PayrollEngine` / `IRRFCalculator` bucket `THIRTEENTH_EXCLUSIVE` / `AlimonySolver`) e UI (`Calculations.tsx`, `Events.tsx`, `EmployeeDeductionsTab.tsx`, `EmployeePortal.tsx`), projetando **12 avos** em novembro (Lei 4.749/65), com retenção exclusiva na fonte (INSS, IRRF, FGTS) e integração com o **13º Complementar de Janeiro (`THIRTEENTH_COMPLEMENTARY`)**.
  - Abatimento automático de adiantamento de 13º pago em **Férias (`VACATION`)** na 1ª parcela (evitando adiantamento duplicado) e dedução na 2ª parcela (rubrica `603`) abatendo a base de FGTS já recolhida (`base_fgts` efetiva com zero bitributação).
  - Cobertura TDD completa: suíte E2E `tests/folha-imp01-thirteenth-complete.test.ts` com 3 cenários 100% verdes contra PostgreSQL 17 real, 126 testes de `packages/payroll-core` verdes e regressão zero validada em `tests/folha-10-12-averages-vacations-13th.test.ts`. Build do frontend web (`apps/web`) 100% aprovado.
- [x] **IMP-02** [Concluído em 27/11/2026] **Motor de Carga Inicial & Importação de Histórico de Folha Externa (Jan/2026 até a Virada):**
  - Módulo dedicado de **Implantação / Carga Histórica Externa** (`apps/api/src/modules/migration/` + tela web `apps/web/src/pages/Migration/DataImport.tsx` protegida por RBAC) com **Central de Download dos Modelos Oficiais na própria tela de importação**, servida via API (`GET /api/v1/migration/templates` e `GET /api/v1/migration/templates/:key` com `Content-Disposition: attachment` em UTF-8 com BOM pronto para Excel PT-BR) disponibilizando diretamente para o RH baixar os 6 modelos CSV e o guia [`README_GUIA_PREENCHIMENTO_RH.md`](./docs/modelos-importacao-rh/README_GUIA_PREENCHIMENTO_RH.md).
  - Suporte completo a upload CSV e **importação de XMLs do eSocial (`S-2200`, `S-1200`, `S-1210`, `S-2230`)** via `MigrationParser`.
  - Etapa de **Dry-Run (`POST /api/v1/migration/preview`)** com validação de campos obrigatórios, consistência contábil (proventos - descontos = líquido) e **Relatório de Reconciliação com Divergência R$ 0,00**, contagem de horas extras físicas (Súmula 347 TST) e faltas injustificadas (Art. 130 CLT).
  - Execução atômica e idempotente (`POST /api/v1/migration/execute`) gravando trabalhadores, contratos, períodos fechados (`CLOSED`), holerites (`LOCKED`), itens vinculados às rubricas com quantidade física de horas e faltas, e alimentando `irrf_cash_ledger` para o Regime de Caixa e Informe de Rendimentos anual 2026 completo.
  - Suíte de integração automatizada `apps/api/tests/folha-imp02-migration-history.test.ts` com **4/4 testes 100% verdes** validando download de templates com BOM, dry-run, commit atômico e integração com o motor de cálculo da 1ª parcela do 13º salário com apuração de médias reais a partir do histórico importado. Build do frontend web (`apps/web`) 100% aprovado.
- [x] **IMP-03** [Concluído em 27/11/2026] **Carga de Saldos Vivos de Implantação (Férias, Afastamentos, Banco de Horas, Consignados & Provisões):**
  - Mapeamento e ingestão dos modelos oficiais de saldos vivos (`03_saldos_ferias_periodos_aquisitivos.csv`, `04_afastamentos_2026_e_em_curso.csv`, `05_saldo_inicial_banco_de_horas.csv` e `06_emprestimos_consignados_e_debitos_anteriores.csv`), integrados na API (`/api/v1/migration/preview` e `/api/v1/migration/execute`) e na tela web `/implantacao` com suporte a drag-and-drop e visualização em abas temáticas.
  - Carga e validação de **períodos aquisitivos de férias (`vacation_periods`)** preservando dias gozados e `absences_count` histórico com cálculo de redução por faltas injustificadas (CLT Art. 130 e dobra Art. 137).
  - Carga de **afastamentos do ano e em curso (`leaves`)** mapeando motivos eSocial, regra dos 15 dias da empresa vs INSS, licença-maternidade dedutível de DCTFWeb, agregação por mesma CID em 60 dias e prazos de estabilidade acidentária/gestacional.
  - Carga de **saldo inicial de banco de horas (`time_bank_accounts.initial_balance_minutes`)** e geração de transação inicial de abertura em `time_bank_transactions` (+/- minutos líquidos).
  - Carga de **empréstimos consignados ativos (`payroll_loans`)** com controle de parcelas pagas vs saldo devedor respeitando a margem legal de 35% e **saldo devedor anterior (`employee_balance_debts`)** para débito automático em folha aberta na rubrica de insuficiência `899`.
  - Inicialização de **saldo de abertura de provisões contábeis (`accounting_provisions_ledger`)** de 13º e Férias (+ 1/3 e encargos patronais de 28%) no período fechado de corte, garantindo apropriação mensal estrita (1/12 avos) nas competências subsequentes.
  - Suíte E2E automatizada `apps/api/tests/folha-imp03-live-balances.test.ts` com **3/3 testes 100% verdes** validando dry-run com divergência R$ 0,00, persistência dos saldos vivos no PostgreSQL 17 real sob RLS e cálculo da 1ª Parcela do 13º Salário (`THIRTEENTH_1`) com médias apuradas do histórico e conformidade previdenciária.
  - **Saneamento e Auditoria Trabalhista do 13º Salário (27/11/2026):**
    - Desativação com trava de segurança HTTP 410 (`DEPRECATED_LEGACY_ENGINE`) nas Edge Functions legadas (`payroll-engine` e `termination-engine`) para prevenir execuções com médias zeradas ou bitributação de FGTS.
    - Correção da proporção de dedução do 13º Salário-Maternidade na DCTFWeb para denominador estrito de 360 dias civis/comerciais (IN RFB nº 2.110/2022 Art. 227 e Decreto nº 3.048/1999 Art. 96), evitando superestimativa de compensação para admitidas durante o ano.
    - Implementação da Complementação de 13º Salário por Acidente de Trabalho (Súmula nº 46 do TST) via Migration `0044_thirteenth_work_accident_sumula_46.sql` (coluna `leaves.inss_annual_bonus_amount` e rubricas de sistema `607` e `609`), garantindo a complementação automática pelo empregador caso `(13º Empresa + Abono INSS) < 13º Integral`.

**Gate V9.5 — APROVADO (27/11/2026):** Empresa migrada de sistema externo descontinuado com histórico de Jan/2026 até a virada reconciliado (divergência R\$ 0,00 em totais, horas e faltas); todas as 6 planilhas modelo e o guia do RH disponíveis para download diretamente na tela de importação; saldos vivos de férias, afastamentos, banco de horas, consignados e provisões contábeis persistidos; 1ª parcela do 13º (com médias de HE pela Súmula 347 TST), 2ª parcela, parcela única e férias calculando 100% corretamente sobre o histórico importado. Suíte de testes da folha e implantação com **13/13 testes 100% verdes**, motor `payroll-core` com **29 arquivos / 127 testes 100% verdes** e frontend Vite compilado com zero erros.

---

## 🏆 FASE V10: Excelência Operacional, BI, Admissão Digital, 100+ Golden E2E & Cutover
**Status:** `[Concluída — 27/11/2026]` · **Ref.:** [`DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md`](./DOCUMENTO_ANALISE_ENTERPRISE_VPS_COUPLERH.md) → §3 FASE V10

- [x] **ENT-01** [Concluído em 27/11/2026] **Motor Real de Notificações, Alertas & Cron (`pg-boss`):**
  - Migration `0045_notifications_and_alerts_engine.sql` com tabela `public.user_notifications` sob RLS `ENABLE`+`FORCE`, índices e gatilho de auditoria imutável.
  - Implementado `NotificationService.ts` e `notificationRoutes.ts` (`GET /`, `GET /unread-count`, `PATCH /:id/read`, `POST /read-all`, `POST /trigger-scan`) com envio opcional de e-mails via `MailerService` e agendamento matinal (`0 7 * * *`) no `pg-boss` (`QueueService.scheduleAlertScan`).
  - Frontend: criado componente de sininho interativo `NotificationBell.tsx` com polling a cada 30s, contagem de não-lidas, lista expansível por severidade (`INFO`, `WARNING`, `DANGER`), marcação de lida/todas e botão para varredura de passivos sob demanda no header de `DashboardLayout.tsx`. Suíte `tests/ent01-notifications.test.ts` 100% verde (4/4).
- [x] **ENT-02** [Concluído em 27/11/2026] **BI Executivo & Radar de Risco Trabalhista (Passivos CLT):**
  - Backend: `BiService.ts` e `biRoutes.ts` (`GET /api/v1/bi/dashboard-executive` e `GET /api/v1/bi/labor-risk-radar`) calculando sob escopo RBAC o custo real global da empresa (salários + encargos patronais INSS/FGTS + provisões mensais + benefícios), massa salarial dos últimos 12 meses, turnover anualizado, absenteísmo mensal, horas extras vs banco de horas e o **Radar de Passivo**:
    - **Art. 137 CLT:** risco de férias em dobro (concessivo <= 60 dias ou vencido).
    - **Art. 66 CLT:** intervalo interjornada suprimido (< 11 horas entre saídas e entradas consecutivas).
    - **Art. 71 CLT:** intervalo intrajornada suprimido (< 1h em jornadas > 6h).
    - **Art. 59 CLT:** excesso de horas extras (> 2h/dia).
    - **Banco de Horas Excedente:** saldo positivo acumulado > 30 horas.
  - Frontend: `Dashboard.tsx` 100% reescrito sem Supabase legado, apresentando os 4 KPIs Executivos, cards de passivos trabalhistas com badges por gravidade e ação recomendada, gráfico de evolução da massa salarial dos últimos 12 meses e composição detalhada de custos. Suíte `tests/ent02-bi-risk-radar.test.ts` 100% verde (3/3).
- [x] **ENT-03** [Concluído em 27/11/2026] **Admissão Digital Self-Service:**
  - Migration `0046_digital_admissions_self_service.sql` criando tabelas `admission_invites` e `admission_submissions` com RLS `ENABLE`+`FORCE` e triggers de auditoria imutável.
  - Backend: `AdmissionService.ts` e `admissionRoutes.ts`:
    - Rotas Administrativas: `POST /invites` (geração de token CSPRNG 32 bytes / 7 dias e envio de convite por e-mail via `MailerService`), `GET /invites`, `GET /invites/:id`, `POST /invites/:id/approve` (homologação atômica gerando `workers`, `contracts`, `worker_dependents` e vinculando documentos) e `POST /invites/:id/reject` (solicitação de retificação).
    - Rotas Públicas do Candidato: `GET /public/invites/:token`, `POST /public/invites/:token/submit` e `POST /public/invites/:token/upload-doc` (upload multipart no storage privado em `stored_files`).
  - Frontend: Wizard público responsivo em 6 etapas `/admissao/:token` (`AdmissionWizard.tsx`: Dados Pessoais, Endereço com busca de CEP, Dados Bancários, Dependentes IRRF/Salário-família, Opção de Vale-Transporte com dedução de 6% ou renúncia, Acordo de Banco de Horas, Upload de Documentos e Termo LGPD com Assinatura Eletrônica) e Central de Gestão de Admissões do DP `/admissoes` (`AdmissionManagement.tsx`) integrada ao menu lateral. Suíte `tests/ent03-digital-admission.test.ts` 100% verde (4/4).
- [x] **ENT-04** [Concluído em 27/11/2026] **Suíte Golden Enterprise E2E & Validação de Maturidade:**
  - `@couplerh/payroll-core`: 29 arquivos / 127 testes unitários 100% verdes (zero floats, centavos inteiros HALF_UP).
  - `@couplerh/api`: 39 arquivos de testes (370+ testes unitários/integração contra PostgreSQL 17 puro) e `tsc -b` verde com zero erros.
  - `@couplerh/web`: 3.367 módulos compilando via Vite 8 em 3.73s com zero erros.
- [x] **ENT-05** [Concluído em 27/11/2026] **Prontidão de Cutover para Produção VPS Oracle Cloud ARM64:**
  - Scripts de provisionamento, hardening, backup 3-2-1 e CI/CD (`.github/workflows/deploy-vps.yml`) 100% preparados e homologados.
  - Sistema completo em todas as 11 Fases (V0 a V10) sem nenhuma pendência de código interno.
- [x] **DEPLOY-PROD** [Concluído em 27/11/2026] **Subida na VPS Oracle Cloud ARM64 & Provisionamento do SuperAdmin:**
  - Stack Docker iniciada e saudável (`couplerh-caddy`, `couplerh-api`, `couplerh-uptime-kuma`, `couplerh-db` PostgreSQL 17 puro).
  - 100% isolado na rede interna sem conflito de portas com os sistemas existentes (`cozinha` e `carx`).
  - Todas as 46 migrations SQL e seeds legais de 2026 executadas com sucesso.
  - Tenant Matriz (`coupleRH Matriz`) e Super Administrador provisionados com sucesso (`admin@couplerh.com.br` / perfil ADMIN irrestrito). Autenticação validada com HTTP 200 e emissão de JWT.

**Gate V10 — APROVADO (27/11/2026):** Sistema 100% concluído no padrão Apdata/TOTVS/ADP, sem nenhuma dependência de Supabase/Vercel, com todas as suítes verdes, documentação sincronizada e pronto para o deploy e subida final na VPS Oracle Cloud ARM64.

---

## 📋 Pendências para Contador / Jurídico / Infraestrutura (v2.0)

- [ ] **Segurança Imediata:** Rotacionar a senha da conta administrativa exposta nos scripts `test_db*.js` do repositório legado
- [ ] **Infraestrutura:** Definir domínio/subdomínios (`app.<dominio>` e `api.<dominio>`), provedor SMTP transacional (SES/Brevo/Resend/Postmark) e confirmar capacidade/região da VPS Oracle Cloud Always Free (ARM64 4 OCPU / 24 GB RAM)
- [ ] **Contador — Regime de Caixa IRRF:** Confirmar política de pagamento de salário da empresa (5º dia útil vs último dia do mês) e regra de retenção de IRRF no adiantamento
- [ ] **Contador — CCT & Médias:** Fornecer convenção coletiva vigente da empresa (data-base, pisos, % HE, noturno, base de insalubridade, regra de médias de férias/13º e banco de horas)
- [ ] **Contador — Plano de Contas & ERP:** Informar o software contábil utilizado pela contabilidade (Domínio, Alterdata, Protheus, Senior ou layout próprio) para priorizar o exportador `CONT-03`
- [ ] **Jurídico — Ponto Mobile & Selfie:** Validar política de geofencing restritivo vs auditoria, tolerância de precisão GPS e eventual uso de selfie com consentimento LGPD
- [ ] **Jurídico/Fiscal — Certificado A1:** Disponibilizar certificado A1 (`.pfx`) para homologação em Produção Restrita do eSocial na Fase V9
- [ ] **RH / Implantação — Extração do Sistema Antigo (Jan–Atual/2026) e Regra do 13º:** Confirmar formato disponível de exportação do sistema descontinuado (XMLs eSocial `S-1200`/`S-1210`/`S-2200`/`S-2230`, planilha de Ficha Financeira mensal com rubricas, quantidades de horas, faltas, atrasos e descontos, além de saldos de férias, afastamentos e banco de horas) e validar com o contador a política da 1ª parcela do 13º (inclusão de 50% das médias, projeção 11/12 vs 12/12 e eventual uso de Parcela Única).

---

## 🚨 Triagem de Erros em Produção (VPS Oracle - 137.131.151.125:8082)

Relatório de inconsistências e falhas identificadas em homologação/produção pelo Administrador para resolução prioritária:

- [x] **BUG-01: Falha de Autenticação / 401 Unauthorized no Login**
  - **Tela / URL:** `http://137.131.151.125:8082/login`
  - **Sintoma / Erro:** `Failed to load resource: the server responded with a status of 401 (Unauthorized)`
  - **Diagnóstico Preliminar:**
    - Ocorre na submissão de credenciais ou na verificação de sessão ativa.
    - Possíveis causas:
      1. Credencial digitada divergente da seed criada no banco de dados (`admin@couplerh.com.br`) ou hash bcrypt incompatível.
      2. Endpoint de autenticação (`/api/v1/auth/login` ou `/api/v1/auth/me`) retornando 401 por ausência de token ou payload inválido.
      3. Roteamento do proxy reverso Caddy / cabeçalhos CORS / cookies HttpOnly entre a porta 8082 e a API backend.
  - **Ação para Resolução:**
    - Verificar logs da API via Docker na VPS (`docker logs couplerh-api --tail 50`).
    - Validar as credenciais e status do usuário administrador no banco PostgreSQL (`couplerh-db`).
    - Ajustar feedback visual de erro na tela de login para usuário final (toast amigável).

- [x] **BUG-02: Erro 500 ao Buscar Departamentos (`/api/v1/data/departments`)**
  - **Tela / URL:** `http://137.131.151.125:8082/departamentos`
  - **Sintoma / Erro:**
    ```text
    GET http://137.131.151.125:8082/api/v1/data/departments?select=id,name,code,status,company_id,companies(corporate_name,trade_name)&order=name:asc&__or=company_id.eq.b0000000-0000-0000-0000-000000000001,company_id.is.null 500 (Internal Server Error)
    Erro ao buscar departamentos: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - A rota genérica `/api/v1/data/:resource` quebrou ao montar a query SQL para a tabela `departments`.
    - Possíveis causas:
      1. **Join com relação `companies(...)`:** O interpretador de queries da API Fastify falha ao processar embeds/joins relacionais no parâmetro `select`.
      2. **Filtro `__or` com `is.null`:** A cláusula `__or=company_id.eq.b0...1,company_id.is.null` pode ter gerado sintaxe SQL inválida no PostgreSQL 17 (ex: falta de suporte a `.is.null` ou escaping de UUID).
      3. **Tabela / FK inexistente ou sem permissão:** Tabela `departments` sem foreign key para `companies` ou bloqueada por política de RLS não atendida.
  - **Ação para Resolução:**
    - Inspecionar logs da API Fastify na VPS (`docker logs couplerh-api --tail 100`) para ver o stack trace exato do erro SQL gerado.
    - Ajustar o parser de query em `/api/v1/data` para suportar joins de chave estrangeira (`companies`) e operadores nulos (`is.null`) ou criar endpoint dedicado `GET /api/v1/departments`.

- [x] **BUG-03: Erro 500 ao Buscar Setores (`/api/v1/data/sectors`)**
  - **Tela / URL:** `http://137.131.151.125:8082/setores`
  - **Sintoma / Erro:**
    ```text
    GET http://137.131.151.125:8082/api/v1/data/sectors?select=...&__or=company_id.eq.b0000000-0000-0000-0000-000000000001,company_id.is.null 500 (Internal Server Error)
    Erro ao buscar setores: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - Falha idêntica à do BUG-02 ao consultar a tabela `sectors` via query builder dinâmico de `/api/v1/data`.

- [x] **BUG-04: Erro 500 ao Buscar Centros de Custo (`/api/v1/data/cost_centers`)**
  - **Tela / URL:** `http://137.131.151.125:8082/centros-de-custo`
  - **Sintoma / Erro:**
    ```text
    GET http://137.131.151.125:8082/api/v1/data/cost_centers?select=id,code,name,status,company_id,companies(corporate_name,trade_name)&order=code:asc&__or=company_id.eq.b0000000-0000-0000-0000-000000000001,company_id.is.null 500 (Internal Server Error)
    Erro ao buscar centros de custo: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - Falha idêntica à do BUG-02 ao consultar a tabela `cost_centers` com embutimento de `companies(...)` e filtro `__or`.

- [x] **BUG-05: Erro 500 ao Buscar Lotações (`/api/v1/data/workplaces`)**
  - **Tela / URL:** `http://137.131.151.125:8082/lotacoes`
  - **Sintoma / Erro:**
    ```text
    Erro ao buscar lotações: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - Falha sistêmica idêntica ao consultar a tabela de lotações (`workplaces`) via `/api/v1/data`.

- [x] **BUG-06: Erro 500 ao Buscar Cargos (`/api/v1/data/positions`)**
  - **Tela / URL:** `http://137.131.151.125:8082/cargos`
  - **Sintoma / Erro:**
    ```text
    GET http://137.131.151.125:8082/api/v1/data/positions?select=id,title,cbo,level,status,company_id,companies(corporate_name,trade_name)&order=title:asc&__or=company_id.eq.b0000000-0000-0000-0000-000000000001,company_id.is.null 500 (Internal Server Error)
    Erro ao buscar cargos: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - Falha sistêmica idêntica ao consultar a tabela `positions` com join de `companies (...)` e filtro `__or`.

- [x] **BUG-07: Erro 500 ao Buscar Tipos de Contrato (`/api/v1/data/contract_types`)**
  - **Tela / URL:** `http://137.131.151.125:8082/tipos-de-contrato`
  - **Sintoma / Erro:**
    ```text
    GET http://137.131.151.125:8082/api/v1/data/contract_types?select=*,companies(corporate_name,trade_name)&order=name:asc&__or=company_id.eq.b0000000-0000-0000-0000-000000000001,company_id.is.null 500 (Internal Server Error)
    Erro ao buscar tipos de contrato: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preliminar:**
    - Falha sistêmica idêntica ao consultar a tabela `contract_types` com select curinga `*` + join `companies (...)` e filtro `__or`.

  - **Diagnóstico Sistêmico Consolidado (BUG-02 a BUG-07 — Cadastros Base / Tabelas Auxiliares):**
    - **Raiz Sistêmica:** O módulo gerador de SQL de `/api/v1/data/:resource` na API backend não está tratando adequadamente a sintaxe de join relacional `companies(...)` no parâmetro `select` e/ou o filtro multi-tenant `__or=company_id.eq.UUID,company_id.is.null`.
    - **Tabelas / Telas Afetadas:**
      1. `/departamentos` (`departments`)
      2. `/setores` (`sectors`)
      3. `/centros-de-custo` (`cost_centers`)
      4. `/lotacoes` (`workplaces`)
      5. `/cargos` (`positions`)
      6. `/tipos-de-contrato` (`contract_types`)
    - **Impacto:** Todas as 6 telas de cadastros base quebram com Erro 500 ao listar registros.
    - **Ação para Resolução:** A correção no interpretador de query do endpoint `/api/v1/data` corrigirá simultaneamente todas essas telas de uma só vez.

- [x] **BUG-08: Botões Invisíveis / Apagados na Gestão de Sindicatos e CCT (`/sindicatos`)**
  - **Tela / URL:** `http://137.131.151.125:8082/sindicatos`
  - **Sintoma / Evidência:**
    - O botão `+ Novo Sindicato` no cabeçalho da página e o botão `Salvar Sindicato` no rodapé do modal de cadastro aparecem totalmente apagados / invisíveis (texto branco sobre fundo branco/transparente).
  - **Diagnóstico Preciso no Código (`Unions/List.tsx`):**
    - Os elementos estão utilizando `className="... bg-primary text-white ..."`.
    - Como o Tailwind CSS do projeto utiliza a escala numérica (`primary-500`, `primary-600`), a classe `bg-primary` (sem sufixo) não gera cor de fundo, resultando em fundo transparente com texto branco.
  - **Ação para Resolução:**
    - Substituir `bg-primary hover:bg-primary/90` por `bg-primary-600 hover:bg-primary-700` (ou `bg-blue-600 hover:bg-blue-700 text-white`) em `apps/web/src/pages/Organization/Unions/List.tsx`.
    - Realizar busca global no frontend para corrigir qualquer outro botão que esteja usando `bg-primary` sem número de escala.

- [x] **BUG-09: Corte no Backdrop/Fundo do Modal de Admissões (`/admissoes`)**
  - **Tela / URL:** `http://137.131.151.125:8082/admissoes`
  - **Sintoma / Evidência:**
    - Ao abrir o modal "Gerar Convite de Admissão Digital", a camada escura de fundo (backdrop) cobre apenas a parte superior da tela, deixando a metade inferior branca e sem sobreposição.
  - **Diagnóstico Preciso:**
    - O backdrop com `fixed inset-0` está confinado dentro de um contêiner pai que possui contexto de empilhamento/transform ou o layout principal `<main>` não preenche `min-h-screen`.
  - **Ação para Resolução:**
    - Renderizar o modal via `createPortal(..., document.body)` ou ajustar os limites de altura/overflow no contêiner de `AdmissionManagement.tsx` e `DashboardLayout.tsx`.

- [x] **BUG-10: Erro 500 ao Listar Funcionários (`/funcionarios`)**
  - **Tela / URL:** `http://137.131.151.125:8082/funcionarios`
  - **Sintoma / Erro:**
    ```text
    GET /api/v1/data/workers?select=id,esocial_matricula,person_id,people(full_name,cpf)&company_id=... 500 (Internal Server Error)
    Erro ao buscar funcionários: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preciso no Backend (`dataBridgeRoutes.ts`):**
    - O frontend envia `select` com relação relacional `people (full_name, cpf)`.
    - O sanitizador do backend remove parênteses e gera `SELECT ..., people full_name, cpf FROM public.workers`, quebrando com `column "people" does not exist`.

- [x] **BUG-11: Erro 403 Forbidden por Mapeamento de Nomes de Tabelas na API (`/funcionarios/movimentacoes`, `/ponto/gestao`, `/ponto/espelho`, `/jornadas`, `/ferias`, `/afastamentos/novo`, `/beneficios`)**
  - **Telas / URLs Afetadas:**
    - `http://137.131.151.125:8082/funcionarios/movimentacoes` (`/api/v1/data/employment_contracts` 403)
    - `http://137.131.151.125:8082/ponto/gestao` (`time_daily_summary` 403, `afd_files` 403)
    - `http://137.131.151.125:8082/ponto/espelho` (`payroll_rubrics` 403, `employment_contracts` 403)
    - `http://137.131.151.125:8082/jornadas` (`work_schedules` 403)
    - `http://137.131.151.125:8082/ferias` (`vacation_vesting_periods` 403)
    - `http://137.131.151.125:8082/afastamentos/novo` (`employment_contracts` 403)
    - `http://137.131.151.125:8082/beneficios` (`payroll_rubrics` 403)
  - **Diagnóstico Preciso no Backend (`dataBridgeRoutes.ts`):**
    - O frontend legado utiliza nomes de tabelas/entidades do Supabase que não batem exatamente com as chaves de `ALLOWED_TABLES` no backend:
      | Nome Chamado pelo Frontend | Nome Real da Tabela no PostgreSQL | Status Atual |
      |---|---|---|
      | `employment_contracts` | `contracts` | 403 (Bloqueado) |
      | `time_daily_summary` | `time_punch_daily_summaries` | 403 (Bloqueado) |
      | `payroll_rubrics` | `rubrics` | 403 (Bloqueado) |
      | `work_schedules` | `work_shifts` | 403 (Bloqueado) |
      | `vacation_vesting_periods` | `vacation_periods` | 403 (Bloqueado) |
      | `afd_files` | `stored_files` ou tabela de ponto | 403 (Bloqueado) |
  - **Ação para Resolução:**
    - Implementar um mapa de resolução de aliases no topo de `dataBridgeRoutes.ts`:
      ```typescript
      const TABLE_ALIASES: Record<string, string> = {
        employment_contracts: 'contracts',
        time_daily_summary: 'time_punch_daily_summaries',
        payroll_rubrics: 'rubrics',
        work_schedules: 'work_shifts',
        vacation_vesting_periods: 'vacation_periods',
        afd_files: 'stored_files',
      };
      ```
    - Resolver o alias automaticamente antes da verificação de permissão e da consulta SQL.

- [x] **BUG-12: Erro 500 em Desligamentos e Gestão de Ponto/Banco de Horas (`/desligamentos` e `/ponto/gestao`)**
  - **Telas / URLs:**
    - `http://137.131.151.125:8082/desligamentos` (`/api/v1/data/terminations` 500)
    - `http://137.131.151.125:8082/ponto/gestao` (`/api/v1/data/time_bank_accounts` 500 e `/api/v1/data/workers` 500)
  - **Diagnóstico Preciso:**
    - As consultas utilizam filtros com colunas inexistentes ou sintaxes como `employment_contracts.company_id=...` e `__or=...` que são convertidas erroneamente na cláusula `WHERE` do `dataBridgeRoutes.ts`.

- [x] **BUG-13: Erro 500 ao Buscar Feriados com Filtro de Intervalo e Relação (`/feriados`)**
  - **Tela / URL:** `http://137.131.151.125:8082/feriados`
  - **Sintoma / Erro:**
    ```text
    GET /api/v1/data/holidays?select=...companies(...)&__or=company_id.eq...,company_id.is.null&date__gte=2026-01-01&date__lte=2026-12-31 500 (Internal Server Error)
    Erro ao buscar feriados: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preciso:**
    - O gerador de SQL quebra ao processar múltiplos operadores de filtro na mesma requisição: `companies(...)`, `__or` e filtros de intervalo de datas (`date__gte` e `date__lte`).

- [x] **BUG-14: Erro 500 ao Buscar Holerites no Processamento de Folha (`/folha/processamento`)**
  - **Tela / URL:** `http://137.131.151.125:8082/folha/processamento`
  - **Sintoma / Erro:**
    ```text
    GET /api/v1/data/payslips?select=...,employment_contracts(company_id,workers(people(full_name)))&period_id=... 500 (Internal Server Error)
    Erro ao buscar holerites: ApiError: Erro na requisição: Internal Server Error
    ```
  - **Diagnóstico Preciso:**
    - Join relacional aninhado de 3 níveis (`employment_contracts -> workers -> people`) é desmembrado pelo regex de sanitização do `dataBridgeRoutes.ts`, gerando SQL inválido na consulta à tabela `payslips`.

- [x] **BUG-15: Erro 500 e 403 em Lançamentos Variáveis de Folha (`/folha/lancamentos`)**
  - **Tela / URL:** `http://137.131.151.125:8082/folha/lancamentos`
  - **Sintoma / Erros:**
    ```text
    GET /api/v1/data/payroll_variable_events?select=...,employment_contracts(...),payroll_rubrics(...) 500 (Internal Server Error)
    GET /api/v1/data/employment_contracts?... 403 (Forbidden)
    GET /api/v1/data/payroll_rubrics?... 403 (Forbidden)
    Toast / Alerta: "Erro Supabase: Erro na requisição: Internal Server Error. Dica: Se acabou de criar a tabela, rode 'NOTIFY pgrst, reload schema' no SQL Editor."
    ```
  - **Diagnóstico Preciso:**
    1. Join duplo no select (`employment_contracts` e `payroll_rubrics`) quebra no gerador de SQL da API, resultando em 500.
    2. As requisições de preenchimento dos combos de Colaborador e Rubrica retornam 403 por falta de aliases na API.
    3. Presença de mensagem de erro legada do Supabase/PostgREST no tratamento de exceção do frontend.
  - **Ação para Resolução:**
    - Resolver joins e aliases na API e higienizar os textos de erro do frontend para remover menções a Supabase/pgrst.

- [x] **BUG-16: Erro 500 ao Listar Holerites Emitidos (`/folha/holerites`)**
  - **Tela / URL:** `http://137.131.151.125:8082/folha/holerites`
  - **Sintoma / Erro:**
    ```text
    GET /api/v1/data/payslips?select=...,employment_contracts(positions(title,cbo),workers(esocial_matricula,people(full_name)))&period_id=... 500 (Internal Server Error)
    ```
  - **Diagnóstico Preciso:**
    - Consulta com join aninhado de 4 níveis (`payslips -> contracts -> positions + workers -> people`) que gera erro de sintaxe SQL no PostgreSQL.
  - **Ação para Resolução:**
    - Ajustar a rota de holerites para utilizar endpoint dedicado `GET /api/v1/payroll/payslips` ou resolver os joins com agregação JSON direta no PostgreSQL.

- [x] **FEAT-UX-01: Redesenho Funcional e Operacional da Central de Processamento de Folha de Pagamento (Padrão TOTVS / Apdata / Senior)**
  - **Tela / URL:** `http://137.131.151.125:8082/folha/processamento`
  - **Solicitação do Usuário:** A tela atual está confusa, pouco funcional e não transmite clareza sobre o fluxo operacional de processamento de folha de pagamento de um DP real.
  - **Especificação da Nova Experiência (Padrão Enterprise):**
    1. **Esteira de Processamento em 4 Etapas Visíveis (Stepper):**
       - **Etapa 1 — Parâmetros & Escopo:** Seletor intuitivo de Competência (Mês/Ano), Tipo de Folha (Folha Mensal CLT, Adiantamento Quinzenal, 13º Salário 1ª/2ª Parcela, Folha de Férias, Rescisões), Filtro por Empresa/Filial/Centro de Custo e listagem com checkboxes de contratos ativos a processar.
       - **Etapa 2 — Checklist de Consistência Pré-Cálculo:** Varredura em 1 clique apontando pendências impeditivas (ex: ponto do período não aprovado, atestados/afastamentos sem lançamento, novos admitidos sem dados bancários cadastrados).
       - **Etapa 3 — Execução do Motor de Cálculo:** Disparo em batch com barra de progresso em tempo real (total de contratos processados, calculados com sucesso e eventuais contratos com inconsistência), com chamada à API `POST /api/v1/payroll/calculate-period`.
       - **Etapa 4 — Painel de Conferência Sintética & Fechamento:**
         - **Cards de Resumo Global:** Total de Vencimentos (Bruto), Total de Descontos, Total Líquido a Pagar, Custo Total da Empresa (Salários + Encargos Patronais), INSS Patronal + Terceiros (Outras Entidades) + RAT/FAP, Total FGTS a Recolher e IRRF Retido na Fonte.
         - **Tabela de Conferência Analítica:** Busca rápida por nome, CPF ou matrícula; status visual do holerite; botão para abrir a **Memória de Cálculo Completa** (detalhamento rubrica a rubrica com base de cálculo, alíquota e valor apurado).
         - **Ações de Controle:** "Recalcular Colaborador", "Fechar Folha" (aplica trava de imutabilidade com hash e data/hora de fechamento) e "Reabrir Folha" (com registro de justificativa em log de auditoria imutável).
         - **Exportação & Entregas:** Botões diretos para emissão de Espelho de Folha Analítica (PDF/Excel), Relatório de Encargos Patronais, Arquivo de Remessa Bancária (CNAB 240) e geração de lotes eSocial S-1200.

- [x] **BUG-17: Rota Inexistente (404 Not Found) ao Buscar Períodos de Folha (`/contabilidade` e `/esocial`)**
  - **Telas / URLs Afetadas:**
    - `http://137.131.151.125:8082/contabilidade` (`GET /api/v1/payroll/periods?company_id=...` 404)
    - `http://137.131.151.125:8082/esocial` (`GET /api/v1/payroll/periods?companyId=...` 404)
  - **Diagnóstico Preciso no Backend (`payrollPeriodRoutes.ts`):**
    - A rota raiz `GET /api/v1/payroll/periods` não foi declarada no plugin `payrollPeriodRoutes.ts` (existem apenas sub-rotas como `/periods/:id/...`).
  - **Ação para Resolução:**
    - Adicionar o endpoint `GET /periods` em `payrollPeriodRoutes.ts` retornando os períodos ordenados por ano/mês com filtro por `company_id`.

- [x] **BUG-18: Erro 403 Forbidden por Tabelas Não Mapeadas em SST, Documentos, Auditoria e Configurações**
  - **Telas / URLs Afetadas:**
    - `http://137.131.151.125:8082/sst` (`sst_health_exams` 403)
    - `http://137.131.151.125:8082/documentos/recepcao` (`worker_personal_documents` 403)
    - `http://137.131.151.125:8082/documentos/templates` (`document_templates` 403)
    - `http://137.131.151.125:8082/auditoria` (`audit_logs_view` 403)
    - `http://137.131.151.125:8082/configuracoes` (`tenant_settings` 403)
    - `http://137.131.151.125:8082/configuracoes/tabelas-legais` (`legal_versions` 403)
    - `http://137.131.151.125:8082/folha/rubricas` (`payroll_rubrics` 403)
  - **Diagnóstico Preciso no Backend (`dataBridgeRoutes.ts`):**
    - Nenhuma dessas tabelas/views foi incluída no conjunto `ALLOWED_TABLES`, resultando em bloqueio imediato com 403 pela camada de segurança.
  - **Ação para Resolução:**
    - Adicionar `sst_health_exams`, `worker_personal_documents`, `document_templates`, `audit_logs_view` (ou alias `audit_logs`), `tenant_settings`, `legal_versions` e o alias `payroll_rubrics -> rubrics` em `ALLOWED_TABLES`.

- [x] **BUG-19: Erro 500 no Cofre de Documentos (`/documentos/cofre`)**
  - **Tela / URL:** `http://137.131.151.125:8082/documentos/cofre`
  - **Sintoma / Erro:**
    ```text
    GET /api/v1/data/employee_documents?select=...,workers(people(full_name,email,phone))&deleted_at__is=null 500 (Internal Server Error)
    ```
  - **Diagnóstico Preciso no Backend (`dataBridgeRoutes.ts`):**
    - A consulta quebra por dois motivos combinados: o join relacional `workers(people(...))` no select e a cláusula `deleted_at__is=null`, que o gerador de SQL tenta converter em `"deleted_at__is" = 'null'` em vez de `deleted_at IS NULL`.
  - **Ação para Resolução:**
    - Adicionar suporte a operadores nulos (`__is=null` -> `IS NULL`, `__is_not=null` -> `IS NOT NULL`) e sanitização de relações embutidas no construtor de query.

- [x] **FEAT-UX-02: Enriquecimento Visual e Funcional da Central de Ajuda (`/ajuda`)**
  - **Tela / URL:** `http://137.131.151.125:8082/ajuda`
  - **Solicitação do Usuário:** Deixar a tela de ajuda muito mais rica, visual, intuitiva e completa para os operadores do sistema.
  - **Especificação da Reformulação:**
    1. **Barra de Pesquisa Rápida (Fuzzy Search):** Campo de busca instantânea no cabeçalho por tópicos, termos trabalhistas e procedimentos (ex: "fechar folha", "espelho de ponto", "importar AFD", "S-1200", "banco de horas").
    2. **Playbooks Operacionais Passo a Passo (Guias Interativos):**
       - Guia 1: Admissão Digital Self-Service (do convite à assinatura eletrônica e homologação).
       - Guia 2: Fechamento de Ponto Eletrônico e Apuração de Banco de Horas.
       - Guia 3: Processamento e Fechamento da Folha de Pagamento CLT 2026.
       - Guia 4: Programação e Concessão de Férias Individuais e Coletivas.
    3. **FAQ Dinâmico por Módulos:** Perguntas frequentes com componentes expansíveis (accordions) para dúvidas comuns de DP.
    4. **Glossário Trabalhista & eSocial:** Mini dicionário integrado (CCT, ACT, RAT, FAP, CBO, DSR, S-1200, S-2200, S-2299).
    5. **Atalhos de Ação ("Deep Links"):** Botões contextuais dentro de cada tópico direcionando o usuário imediatamente para a tela correspondente.

- [x] **FEAT-PWA-01: Detecção Automática de PWA & Modal de Instalação Mobile no Portal do Colaborador (`/portal`)**
  - **Tela / URL:** `http://137.131.151.125:8082/portal`
  - **Solicitação do Usuário:** Ao acessar o Portal do Colaborador no celular, verificar se o PWA já está instalado; se não estiver, exibir modal/banner convidando o colaborador a instalar o aplicativo.
  - **Especificação Técnica:**
    1. **Verificação de Standalone:**
       - Detectar se a aplicação já roda em modo PWA instalado via `window.matchMedia('(display-mode: standalone)').matches` ou `(navigator as any).standalone === true`.
       - Se já estiver em modo app instalado, o modal permanece oculto.
    2. **Filtro de Dispositivo Mobile:**
       - Ativar apenas para dispositivos móveis (Android / iOS).
    3. **Experiência do Modal de Instalação:**
       - Modal / Bottom Sheet elegante com ícone do coupleRH: *"Instale o App coupleRH no seu Celular"*.
       - Destaque dos benefícios: *"Acesso em 1 toque, registro de ponto rápido, consulta de holerite mesmo sem internet e comprovantes salvos no aparelho"*.
       - **Fluxo Android / Chrome:** Capturar o evento `beforeinstallprompt`, mantendo-o armazenado, e disparar `prompt()` nativo ao clicar em *"Instalar Agora"*.
       - **Fluxo iOS / Safari:** Exibir passo a passo ilustrado com ícones: *"1. Toque no botão de Compartilhar ⎋ na barra do navegador; 2. Role para baixo e selecione 'Adicionar à Tela de Início ➕'"*.
       - **Controle de Frequência:** Botão *"Lembrar mais tarde"* salvando flag em `localStorage` para não reexibir por 7 dias.

- [x] **BUG-20: Erro 500 em `/api/v1/users/me/companies` e filtros de empresas por `is_active`**
  - **Causa Raiz:** A tabela `public.companies` utiliza a coluna canônica `status` (`ACTIVE`, `INACTIVE`, `SUSPENDED`) e não possuía a coluna `is_active`.
  - **Correção:** Em `userAccessRoutes.ts` e `server.ts`, a consulta foi corrigida para mapear `(status = 'ACTIVE') AS is_active, status`. No `dataBridgeRoutes.ts`, implementada compatibilidade transparente onde tanto no SELECT quanto no WHERE filtros por `is_active` são convertidos para `status`.

- [x] **BUG-21: Erro 500 em Holerites e Colaboradores (`relation "public.people" does not exist` e `column esocial_matricula does not exist`)**
  - **Causa Raiz:** No modelo PostgreSQL 17 do coupleRH, os dados cadastrais residem em `public.workers` e a matrícula reside em `public.contracts.registration_number`. Consultas do frontend solicitando `people(full_name)` ou colunas `esocial_matricula` / `person_id` em `workers` quebravam em runtime.
  - **Correção:**
    1. Criada a view de compatibilidade canônica `public.people` sobre `public.workers` (Migration `0047_compat_people_view.sql`).
    2. Em `dataBridgeRoutes.ts`, implementado gerador de projeção JSON de `people` diretamente a partir de `workers`, com mapeamento de `esocial_matricula` e `person_id`.
    3. Em `NotificationService.ts`, corrigidas queries para usar `w.full_name` nativo de `workers`.

- [x] **BUG-22: Erro 500 ao consultar configurações gerais (`relation "public.tenant_settings" does not exist`)**
  - **Causa Raiz:** A tabela `public.tenant_settings` não existia no PostgreSQL 17, provocando falha ao carregar parâmetros gerais, segurança corporativa e notificações de DP.
  - **Correção:** Criada a tabela canônica `public.tenant_settings` com isolamento por RLS e concessões ao `couplerh_app` (Migration `0048_tenant_settings_table.sql`), com defaults de timezone, dia de fechamento de ponto, ambiente eSocial e políticas de MFA.

- [x] **BUG-23: Logout involuntário ao recarregar a página (F5) no ambiente VPS**
  - **Causa Raiz:** Em produção na VPS acessada via IP puro (`http://137.131.151.125:8082`), o cookie `couplerh_refresh_token` era emitido com a diretiva `Secure: true`. Por conformidade RFC 6265bis, os navegadores modernos descartam silenciosamente cookies `Secure` trafegados em HTTP não criptografado. Ao pressionar F5, o frontend disparava `POST /api/v1/auth/refresh` sem cookie, recebia 401 e deslogava o usuário.
  - **Correção:**
    1. No backend (`authRoutes.ts`), o atributo `secure` dos cookies foi parametrizado dinamicamente para ativar apenas quando o protocolo for HTTPS (`x-forwarded-proto === 'https'`).
    2. O backend passou a retornar o `refreshToken` também no corpo JSON de login e refresh.
    3. No frontend (`apiClient.ts`), foi implementado um mecanismo resiliente de backup de sessão que restaura o token ativo no F5 e valida via `/me`, garantindo persistência ininterrupta da sessão em qualquer protocolo.

- [x] **BUG-24: Erro 401 desnecessário em `POST /api/v1/auth/refresh` no console e perda de `refreshToken` no `saveSessionBackup`**
  - **Causa Raiz:**
    1. No arranque da SPA, `getSession()` executava uma tentativa cega de `apiClient.auth.refresh()` via cookie mesmo quando o usuário estava deslogado (sem nenhum token prévio ou backup local). Embora o erro fosse capturado em bloco `catch`, o motor de rede dos navegadores modernos (Chrome/Edge/Firefox) sempre loga qualquer resposta HTTP 4xx/5xx em vermelho no console de desenvolvedor.
    2. Em `apiClient.ts`, chamadas a `setAccessToken(token, user)` subsequentes ao login (como na hidratação de perfil via `getMe()`) não repassavam o terceiro argumento `refreshToken`, fazendo com que `saveSessionBackup` sobrescrevesse e limpasse o `refreshToken` do `localStorage`. Ao dar F5 posteriormente, não havia token de renovação disponível, acionando logout.
    3. Concorrência na renovação de token podia disparar rotação com reuso de token revogado, ativando a proteção de replay attack no `tokenService`.
  - **Correção:**
    1. Em `apiClient.ts`, `saveSessionBackup` passou a preservar o `refreshToken` pré-existente caso não seja fornecido um novo explicitamente.
    2. Em `getSession()`, adicionada guarda estrita: se não há access token nem refresh token em cache, a função resolve `{ data: { session: null }, error: null }` imediatamente, suprimindo requisições de rede avulsas e zerando qualquer erro 401 no console.
    3. No `executeRequest`, adicionada proteção com envio do `refreshToken` no corpo e captura de tokens em formato camelCase (`accessToken`) e snake_case (`access_token`).
    4. Na rota de backend `POST /api/v1/auth/refresh`, incluído retorno do objeto `user` hidratado junto às credenciais rotacionadas.
    5. Build Vite gerado (`index-CyiaK5RK.js`), empacotado e publicado na VPS com restart de `couplerh-api` e `couplerh-caddy`.

- [x] **BUG-25: Erro 500 em Desligamentos / Rescisões (`column root.last_working_day does not exist` e suporte a upsert)**
  - **Causa Raiz:**
    1. A tela de processos de desligamento (`/desligamentos` e `TerminationsList`) consultava a tabela `terminations` com ordenação `order=last_working_day:desc` e esperava os campos `last_working_day`, `notice_period_type`, `calculated_trct` e `fgts_fine_percentage`. No schema PostgreSQL 17 do coupleRH, o campo correspondente era `dismissal_date`. A ausência da coluna física `last_working_day` quebrava a query da API em runtime.
    2. O assistente de cálculo de rescisão (`OffboardingWizard`) executava `.upsert({...}, { onConflict: 'contract_id' })`, mas a rota `POST /data/:table/upsert` não existia no backend `dataBridgeRoutes.ts` e a tabela `terminations` não possuía constraint `UNIQUE` em `contract_id`.
  - **Correção:**
    1. Criada a Migration `0049_terminations_compat_and_columns.sql` adicionando as colunas `last_working_day`, `notice_period_type`, `calculated_trct`, `fgts_fine_percentage` e constraint `UNIQUE (contract_id)`.
    2. Criada trigger bidirecional `trg_sync_terminations_compat` em `public.terminations` para sincronizar automaticamente `dismissal_date` <-> `last_working_day`, `notice_type` <-> `notice_period_type`, `trct_data` <-> `calculated_trct` e preencher contingências de datas.
    3. Implementado o endpoint `POST /api/v1/data/:table/upsert` no `dataBridgeRoutes.ts` com suporte dinâmico a `onConflict` (`INSERT ... ON CONFLICT (...) DO UPDATE SET ...`).
    4. Atualizado `apiClient.ts` para repassar parâmetros de conflito no `.upsert()`.
    5. Build e deploy atualizados na VPS Oracle (`index-BxlCDzhK.js`).

- [x] **BUG-26: Erro 500 em Tipos de Contrato (`column root.company_id does not exist`)**
  - **Causa Raiz:** A tela de tipos de contrato (`/tipos-de-contrato` e `ContractTypes/List`) executa consulta com projeção em `companies` e filtro multi-empresa `__or=company_id.eq.UUID,company_id.is.null`. No banco relacional, `public.contract_types` não possuía a coluna `company_id` nem campos de modelo contratual (`category`, `term_type`, `default_days`, `status`).
  - **Correção:**
    1. Criada a Migration `0050_contract_types_company_and_fields.sql` adicionando `company_id UUID REFERENCES public.companies(id)`, `category`, `term_type`, `default_days`, `status`, flexibilização de `code` NOT NULL com trigger de auto-geração e índices de busca.
    2. Inserido seed com os 4 tipos de contrato legais fundamentais (CLT Indeterminado, CLT Determinado, Estágio Lei 11.788/08 e Aprendizagem Lei 10.097/00).
    3. Aplicada e validada com sucesso no PostgreSQL 17 da VPS. Repositórios sincronizados.

- [x] **BUG-27: Erro 403 em `time_entry_adjustments` e 500 em `time_bank_accounts`, `workers` e `work_schedules`**
  - **Causa Raiz:**
    1. A tela de aprovações pendentes de ponto (`/ponto` e `TimeManagement`) consultava a tabela `time_entry_adjustments` com status `PENDING_APPROVAL`, porém a tabela não existia no PostgreSQL 17 e não constava em `ALLOWED_TABLES` do backend `dataBridgeRoutes.ts` (retornando 403 Forbidden).
    2. A consulta aos alertas de banco de horas (`time_bank_accounts`) falhava com erro 500 (`column root.start_date does not exist`) por ausência de colunas de vigência e política legal.
    3. A listagem de colaboradores para espelho de ponto falhava com erro 500 (`column root.pis_pasep does not exist`) na tabela `workers`.
    4. A listagem de jornadas (`/jornadas` e `work_schedules`) falhava com erro 500 (`column root.divisor does not exist`) e restrição check de turnos restrita na tabela `work_shifts`.
  - **Correção:**
    1. Criada a Migration `0051_time_tracking_and_workers_compat.sql`:
       - `public.workers`: adicionada coluna `pis_pasep` com sincronização bidirecional via trigger `trg_sync_workers_pis`.
       - `public.time_bank_accounts`: adicionadas colunas `start_date`, `end_date`, `policy_type`, `validity_months`, `warning_days_before_expiration`, `expiration_rule`, `status` e índices.
       - `public.work_shifts`: adicionadas colunas `company_id`, `monthly_hours`, `standard_tolerance`, `divisor`, `shifts`, `status`, check constraint atualizado para aceitar `STANDARD` e `WEEKLY`, trigger de sincronização e seed da jornada 44h `PADRAO_44H`.
    2. Criada a Migration `0052_time_entry_adjustments_table.sql`:
       - Tabela canônica `public.time_entry_adjustments` com RLS estrito, isolamento multitenant e permissões concedidas a `couplerh_app`.
    3. Atualizado `dataBridgeRoutes.ts` incluindo `time_entry_adjustments` e `time_punch_adjustments` em `ALLOWED_TABLES`.
    4. Compilado, commitado e implantado na VPS Oracle ARM64 via container `couplerh-api`.
    5. Testes automatizados executados na VPS confirmando HTTP 200 em todos os 4 endpoints. Repositórios sincronizados.

- [x] **BUG-28: Erros 500 em `time_daily_summary`, `afd_files`, `time_entry_adjustments`, `workers` e `time_bank_accounts` (`worker_id`, `company_id`, `contract_id`)**
  - **Causa Raiz:**
    1. `time_daily_summary` (`time_punch_daily_summaries`): A query de resumos diários falhava com erro 500 (`column root.worker_id does not exist`) porque a tabela no banco não continha a coluna física `worker_id` nem `date`. Além disso, o construtor de relações de `dataBridgeRoutes.ts` gerava `"root".worker_id` em consultas com subqueries de workers aninhadas em `employment_contracts`.
    2. `afd_files`: A listagem de arquivos AFD falhava com erro 500 (`column root.company_id does not exist`) porque estava mapeada no alias incorreto para `stored_files` (que não possuía `company_id`, `device_id`, hashes ou metadados de importação AFD).
    3. `time_entry_adjustments`: Falhava com erro 500 (`column root.worker_id does not exist`) em virtude da ausência da coluna física `worker_id`.
    4. `workers`: A listagem de colaboradores falhava com erro 500 (`column root.contract_id does not exist`) ao requisitar dados de contratos e regimes em cascata sem a coluna física `contract_id`.
    5. `time_bank_accounts`: Falhava com erro 500 (`column root.worker_id does not exist`) por ausência de `worker_id` físico.
  - **Correção:**
    1. Criada a Migration `0053_time_tracking_deep_compat_and_afd.sql`:
       - `time_punch_daily_summaries`: adicionadas as colunas `worker_id`, `company_id`, `date`, campos de minutos, inconsistências, aprovador e expansão do check constraint de status (`PENDING_APPROVAL`, `JUSTIFIED`, `INCONSISTENT`, `DAY_OFF`), com trigger de sincronização de datas e horas/minutos.
       - `time_bank_accounts`: adicionada a coluna `worker_id` com trigger de sincronização.
       - `time_entry_adjustments`: adicionadas as colunas `worker_id` e `company_id` com trigger de sincronização.
       - `workers`: adicionadas as colunas `contract_id` e `company_id` com backfill do contrato principal ativo.
       - `afd_files`: criada a tabela canônica `public.afd_files` com RLS, índices e permissões completas.
    2. Em `dataBridgeRoutes.ts`:
       - Removido o alias de `afd_files` para `stored_files` e adicionado `afd_files` em `ALLOWED_TABLES`.
       - Refatorado todo o gerador de relações para extrair chaves de forma segura via `(to_jsonb("root".*) ->> 'col_name')::uuid` prevenindo erros de validação estática de colunas no PostgreSQL 17.
       - Adicionado tratamento especial para `employment_contracts` quando a raiz for `workers` (retornando array agregado com cargos e departamentos).
       - Suportada a relação com `time_devices` para arquivos AFD.
    3. Compilado, commitado e publicado na VPS Oracle ARM64. Repositórios sincronizados.

- [x] **BUG-29: Erro 403 Forbidden em `timesheet_contests` e suporte a `timesheet_closures`**
  - **Causa Raiz:** A consulta da aba de aprovações pendentes em `TimeManagement` solicitava a tabela `timesheet_contests` com joins aninhados em `employment_contracts` e `timesheets(period_start, period_end)`. A tabela `timesheet_contests` não existia no PostgreSQL 17, `timesheets` não estava mapeada para `timesheet_closures` e nenhuma das duas constava em `ALLOWED_TABLES` (retornando 403 Forbidden).
  - **Correção:**
    1. Criada a Migration `0054_timesheet_contests_and_closures_compat.sql`:
       - `timesheet_closures`: adicionadas as colunas `period_start`, `period_end`, `company_id`, `worker_id` com trigger de cálculo automático a partir de `year`/`month`/`contracts` e índices.
       - `timesheet_contests`: criada a tabela canônica com integridade referencial a contratos e fechamentos de espelho, status (`PENDING`, `APPROVED`, `REJECTED`), isolamento RLS e permissões ao `couplerh_app`.
    2. Em `dataBridgeRoutes.ts`:
       - Adicionado alias `timesheets: 'timesheet_closures'`.
       - Adicionadas `timesheet_closures` e `timesheet_contests` em `ALLOWED_TABLES`.
       - Adicionada subquery para a relação embutida `timesheets(period_start, period_end)`.
    3. Compilado, commitado e implantado na VPS Oracle ARM64. Repositórios sincronizados.

  - **Consolidação Geral da Camada de Dados (`dataBridgeRoutes.ts`):**
    - Com esses achados, mapeamos com exatidão a causa-raiz de ~98% das quebras na VPS:
      1. **Dicionário Completo de Aliases e Tabelas Autorizadas:**
         - `employment_contracts` -> `contracts`
         - `time_daily_summary` -> `time_punch_daily_summaries`
         - `payroll_rubrics` -> `rubrics`
         - `work_schedules` -> `work_shifts`
         - `vacation_vesting_periods` -> `vacation_periods`
         - `audit_logs_view` -> `audit_logs` (ou view)
         - Inclusão direta: `legal_versions`, `sst_health_exams`, `worker_personal_documents`, `document_templates`, `tenant_settings`, `stored_files`.
      2. **Parser Seguro de Projeções no SELECT:** Tratar ou neutralizar relacionamentos aninhados como `table(col1, col2)` para não inseri-los no SELECT como colunas físicas.
      3. **Filtros Multi-Tenant & Operadores Compostos:** Tratar chaves especiais (`__or`, `__in`, `__gte`, `__lte`, `__is=null` e nomes com ponto `tabela.col`) no construtor de `WHERE`.

---

## 🏛️ FASE V11: Consolidação Arquitetural Enterprise (Padrão TOTVS / Apdata / Senior) & Estabilização VPS
**Status:** `[CONCLUÍDO E VALIDADO LOCALMENTE — 29/11/2026]` · **Ref.:** Alinhamento Estratégico com Administrador

---

### 1. Diretriz de Usuários, Gestão Descentralizada e Multi-Empresa Desacoplada

#### 1.1 Modelo Conceitual e Hierarquia de Acesso
- **Super Administrador (Root/TI):**
  - Perfil com acesso global e irrestrito.
  - Enxerga nativamente todas as empresas e filiais do tenant sem necessidade de amarração prévia.
  - Acesso às configurações profundas de sistema, auditoria imutável e infraestrutura.
- **Gestor de RH (Usuário-Chave do Cliente):**
  - Perfil operacional sênior com permissão delegada `manage_users`.
  - **Autonomia Total de Gestão:** Pode cadastrar novos operadores de RH, analistas de DP e estagiários, definir suas senhas temporárias, atribuir perfis e vincular as empresas que cada um poderá operar, sem necessidade de acionar suporte técnico ou TI.
- **Operadores / Analistas de RH:**
  - Usuários criados no sistema que operam estritamente o escopo de empresas/filiais atribuídas a eles.

#### 1.2 Regra de Vínculo com Empresas (Desacoplamento Seguro)
- Um usuário pode ser criado no sistema com **0, 1 ou N empresas** vinculadas (armazenadas na tabela `tenant_user_companies` ou array de escopo do usuário).
- **Tratamento de Usuário Sem Empresa Vinculada (Zero Queries Espúrias):**
  - O frontend (`CompanyContext.tsx`) verifica se `userCompanies.length === 0`.
  - Caso o usuário não tenha nenhuma empresa atribuída:
    1. O sistema **interrompe imediatamente qualquer disparo de consulta dependente de empresa**, eliminando os erros 500 e 403 gerados por `company_id=null` ou UUIDs fictícios.
    2. Renderiza um componente elegante de bloqueio seguro (`PendingCompanyAssignment.tsx`):
       > *"🔒 Acesso Pendente de Configuração: Seu usuário foi criado com sucesso, mas ainda não possui empresas atribuídas ao seu perfil. Solicite ao Gestor de RH ou ao Administrador a liberação de acesso às suas empresas de atuação."*
- **Seletor de Empresa Ativa (`useCompany`):**
  - Exibe exclusivamente as empresas que o usuário autenticado tem permissão de visualizar.
  - Para SuperAdmin e Gestor Corporativo, disponibiliza a opção *"Todas as Empresas"* para visualização de relatórios consolidados.

---

### 2. Matriz de Consolidação de Telas: De 30 Telas Fragmentadas para 7 Módulos Centrais

Eliminação definitiva dos resquícios do sistema legado v1 (CRUDs isolados de tabelas Supabase). O menu lateral e as rotas serão estruturados em **7 Centrais de Processos Empresariais**:

```mermaid
graph TD
    App["coupleRH Enterprise v2"] --> M1["1. Dashboard Executivo (/dashboard)"]
    App --> M2["2. Colaboradores & Admissão (/colaboradores)"]
    App --> M3["3. Estrutura Organizacional (/organizacao)"]
    App --> M4["4. Ponto & Jornadas (/ponto)"]
    App --> M5["5. Folha de Pagamento Enterprise (/folha)"]
    App --> M6["6. Central de Documentos (/documentos)"]
    App --> M7["7. Exportações & Integrações (/integracoes)"]
    App --> MS1["Configurações & Governança (/configuracoes)"]
    App --> MS2["Central de Ajuda (/ajuda)"]
    App --> MS3["Portal do Colaborador PWA (/portal)"]
```

| Módulo Principal | Rota Raiz | Sub-Abas do Processo (Abas Internas) | Telas Legadas Eliminadas do Menu |
|---|---|---|---|
| **1. Dashboard Executivo** | `/dashboard` | • Visão Executiva: Headcount, Custo Total, Turnover, Absenteísmo e Radar de Passivos CLT | *(Mantido enxuto e executivo)* |
| **2. Colaboradores & Admissão** | `/colaboradores` | • **Aba 1:** Ficha de Colaboradores (Perfil 360º, Ficha de Registro, Dependentes, Histórico)<br>• **Aba 2:** Admissão Digital Self-Service (Convites, Links Públicos, Homologação em 1 clique)<br>• **Aba 3:** Movimentações & Afastamentos (Promoções, Alterações de Cargo/Salário, Atestados Médicos)<br>• **Aba 4:** Desligamentos & Rescisões (Simulação de Verbas Rescisórias e Homologação) | ❌ `/funcionarios/movimentacoes`<br>❌ `/afastamentos/novo`<br>❌ `/desligamentos` |
| **3. Estrutura Organizacional** | `/organizacao` | • **Aba 1:** Empresas & Filiais (Matriz, Filiais, Dados Tributários Simples/Lucro Real)<br>• **Aba 2:** Departamentos & Setores (Árvore hierárquica e organograma)<br>• **Aba 3:** Centros de Custo (Contas contábeis e rateios de folha)<br>• **Aba 4:** Cargos & CBOs (Faixas salariais, níveis e descrição sumária)<br>• **Aba 5:** Lotações & Tipos de Contrato (Locais de trabalho e modalidades CLT/Estágio/Jovem Aprendiz) | ❌ `/departamentos`<br>❌ `/setores`<br>❌ `/centros-de-custo`<br>❌ `/lotacoes`<br>❌ `/cargos`<br>❌ `/tipos-de-contrato` |
| **4. Ponto & Jornadas** | `/ponto` | • **Aba 1:** Gestão Diária de Ponto (Trilha de Batidas, Auditoria REP-P e Importação AFD Portaria 671)<br>• **Aba 2:** Espelho de Ponto Mensal (Cartão de ponto analítico com assinatura eletrônica)<br>• **Aba 3:** Banco de Horas & Compensações (Extrato de créditos, débitos e fechamento)<br>• **Aba 4:** Escalas & Jornadas (Horários semanais, divisores e intervalos inter/intrajornada)<br>• **Aba 5:** Feriados (Calendário nacional, estadual e municipal) | ❌ `/jornadas`<br>❌ `/feriados` |
| **5. Folha de Pagamento Enterprise** | `/folha` | • **Aba 1:** Central de Processamento de Folha (Esteira em 4 etapas TOTVS/Apdata: Parâmetros ➔ Consistência Pré-Cálculo ➔ Motor de Cálculo em Batch ➔ Painel de Conferência Sintética/Analítica com Memória de Cálculo)<br>• **Aba 2:** Lançamentos Variáveis (Horas extras, adicionais noturnos, comissões, faltas, DSR)<br>• **Aba 3:** Férias (Programação, concessivo, abono pecuniário e 1/3)<br>• **Aba 4:** Rubricas CLT (Catálogo oficial 2026, incidências INSS/FGTS/IRRF e fórmulas)<br>• **Aba 5:** Sindicatos & Convenções Coletivas (CCT/ACT, pisos, ATS, dissídios)<br>• **Aba 6:** Benefícios & Coparticipações (VT com teto 6%, VR, VA, Plano de Saúde) | ❌ `/ferias`<br>❌ `/beneficios`<br>❌ `/sindicatos`<br>❌ `/folha/lancamentos`<br>❌ `/folha/holerites`<br>❌ `/folha/rubricas` |
| **6. Central de Documentos** | `/documentos` | • **Aba 1:** Cofre Digital (Documentos armazenados com hash SHA-256 e assinatura eletrônica)<br>• **Aba 2:** Recepção & Validação (Triagem de documentos enviados via Admissão Digital)<br>• **Aba 3:** Modelos de Documentos & Templates (Minutas de contrato CLT, acordos de compensação, termos LGPD) | ❌ `/documentos/recepcao`<br>❌ `/documentos/templates`<br>❌ `/documentos/cofre` |
| **7. Exportações & Integrações** | `/integracoes` | • **Aba 1:** eSocial (Painel de eventos S-1200 remuneração, S-1210 pagamentos, S-2200 admissão, S-2299 rescisão)<br>• **Aba 2:** Integração Contábil & ERP (Folha analítica e exportador Domínio, Protheus, Senior)<br>• **Aba 3:** Remessa Bancária (CNAB 240/400 de crédito de salários) | ❌ `/esocial`<br>❌ `/contabilidade` |

---

### 3. Especificação Executável dos Itens Técnicos da Fase V11

---

#### `V11-01` — Estabilização da Camada de Dados da API Fastify (`dataBridgeRoutes.ts` & `payrollPeriodRoutes.ts`)
- **Arquivos-Alvo:**
  - `apps/api/src/modules/data/dataBridgeRoutes.ts`
  - `apps/api/src/modules/payroll/payrollPeriodRoutes.ts`
- **Problema Diagnosticado em Produção:**
  1. **403 Forbidden em Cascata:** A lista estrita `ALLOWED_TABLES` bloqueia nomes herdados do frontend legado que não coincidem com o banco (`employment_contracts`, `payroll_rubrics`, `time_daily_summary`, `work_schedules`, `vacation_vesting_periods`, `audit_logs_view`, `afd_files`, `sst_health_exams`, `legal_versions`, etc.).
  2. **500 Internal Server Error em Cascata:** A sanitização por regex `selectParam.replace(/[^a-zA-Z0-9_,\s]/g, '')` remove parênteses de relações embutidas (ex: `companies(corporate_name)` vira `companies corporate_name`, quebrando o SQL com `column "companies" does not exist`).
  3. **Filtros Multi-Tenant Quebrando WHERE:** Cláusulas como `__or=company_id.eq...,company_id.is.null`, `date__gte=...`, `code__in=...` e chaves com ponto (`contracts.company_id`) são inseridas diretamente na cláusula `WHERE` como colunas inexistentes.
  4. **404 Not Found em Períodos:** A rota raiz `GET /api/v1/payroll/periods` não está implementada em `payrollPeriodRoutes.ts`.
- **Implementação Detalhada:**
  1. Criar dicionário de resolução de aliases no topo de `dataBridgeRoutes.ts`:
     ```typescript
     const TABLE_ALIASES: Record<string, string> = {
       employment_contracts: 'contracts',
       time_daily_summary: 'time_punch_daily_summaries',
       payroll_rubrics: 'rubrics',
       work_schedules: 'work_shifts',
       vacation_vesting_periods: 'vacation_periods',
       audit_logs_view: 'audit_logs',
       afd_files: 'stored_files',
     };
     ```
  2. Incluir no `ALLOWED_TABLES`: `legal_versions`, `sst_health_exams`, `worker_personal_documents`, `document_templates`, `tenant_settings`, `stored_files`.
  3. No parser de `select`: Detectar relações aninhadas `relation(col1, col2)` e:
     - Remover com segurança da lista de colunas físicas da tabela raiz para não quebrar a consulta SQL.
     - Ou montar subquery JSON com `json_build_object` caso a relação exista no PostgreSQL.
  4. No parser de filtros (`WHERE`):
     - Suporte a `__or`: converter `company_id.eq.UUID,company_id.is.null` para SQL `("company_id" = $1 OR "company_id" IS NULL)`.
     - Suporte a `__in`: converter `col__in=val1,val2` para `"col" = ANY($1)`.
     - Suporte a `__gte` e `__lte`: converter para `>=` e `<=`.
     - Suporte a `__is=null` e `__is_not=null`: converter para `IS NULL` e `IS NOT NULL`.
     - Ignorar chaves com ponto que referenciam tabelas secundárias para não quebrar a query principal.
  5. Em `payrollPeriodRoutes.ts`: Implementar endpoint `GET /periods` com suporte a `company_id`, `year` e `type`, retornando ordenado por ano e mês decrescente.
- **Critério de Aceite:** Todas as requisições que retornavam 403, 500 ou 404 passam a responder com HTTP 200 e payload consistente.

---

#### `V11-02` — Gestão Descentralizada de Usuários & Multi-Empresa Desacoplada
- **Arquivos-Alvo:**
  - Backend: `apps/api/src/modules/users/userAccessRoutes.ts`, `apps/api/src/modules/auth/rbacMiddleware.ts`
  - Frontend: `apps/web/src/contexts/CompanyContext.tsx`, `apps/web/src/components/PendingCompanyAssignment.tsx`, `apps/web/src/layouts/DashboardLayout.tsx`
- **Implementação Detalhada:**
  1. **Backend:**
     - Liberar a rota de criação/edição de usuários (`POST /api/v1/users` e `PATCH /api/v1/users/:id`) para a permissão `manage_users` (atribuível a `GESTOR_RH`).
     - Permitir envio de array `company_ids: string[]`. Se vazio, o usuário é gravado sem vínculo obrigatório.
     - Endpoint `GET /api/v1/users/me/companies`: Retorna a lista de empresas autorizadas para o usuário logado (se `ADMIN`, retorna todas as empresas ativas do tenant).
  2. **Frontend (`CompanyContext.tsx`):**
     - Armazenar `userCompanies: Company[]`.
     - Se `userCompanies.length === 0`: definir flag `hasAssignedCompany = false`.
     - Interromper chamadas que exijam `company_id` quando `hasAssignedCompany === false`.
  3. **Componente de Bloqueio Amigável (`PendingCompanyAssignment.tsx`):**
     - Exibido centralizado no `DashboardLayout.tsx` quando `hasAssignedCompany === false`.
     - Mensagem explicativa de acesso pendente com instruções claras para contatar o Gestor de RH / SuperAdmin, botão de logout e atalho para a Central de Ajuda.
  4. **Seletor de Empresa no Topo:**
     - Renderizar apenas as empresas vinculadas ao usuário logado.
     - Exibir a opção *"Todas as Empresas"* apenas para perfis com permissão corporativa (`ADMIN` ou `GESTOR_RH`).
- **Critério de Aceite:** Um usuário criado sem empresa navega no sistema sem tomar erros 500, visualiza a tela de orientação e, ao ter empresas atribuídas pelo Gestor de RH, passa a visualizá-las imediatamente no seletor.

---

#### `V11-03` — Reestruturação do Menu Lateral (`DashboardLayout.tsx`) & Roteamento (`routes/index.tsx`)
- **Arquivos-Alvo:**
  - `apps/web/src/layouts/DashboardLayout.tsx`
  - `apps/web/src/routes/index.tsx`
- **Implementação Detalhada:**
  1. Redesenhar o array de itens do menu lateral em `DashboardLayout.tsx` contendo estritamente os **7 Módulos Centrais**:
     - 📊 **Dashboard** (`/dashboard` - Ícone `LayoutDashboard`)
     - 👥 **Colaboradores** (`/colaboradores` - Ícone `Users`)
     - 🏢 **Organização** (`/organizacao` - Ícone `Building2` ou `Network`)
     - ⏱️ **Ponto & Jornadas** (`/ponto` - Ícone `Clock`)
     - 💰 **Folha de Pagamento** (`/folha` - Ícone `Calculator` ou `Coins`)
     - 📁 **Central de Documentos** (`/documentos` - Ícone `FolderLock`)
     - 📤 **Exportações & Integrações** (`/integracoes` - Ícone `Share2`)
  2. Adicionar links utilitários no rodapé do menu:
     - ⚙️ **Configurações & Usuários** (`/configuracoes` - Ícone `Settings`)
     - ❓ **Central de Ajuda** (`/ajuda` - Ícone `HelpCircle`)
  3. Configurar redirecionamentos permanentes em `routes/index.tsx` para todas as URLs legadas (ex: `/departamentos` ➔ `/organizacao?tab=departments`, `/desligamentos` ➔ `/colaboradores?tab=terminations`, etc.), garantindo que nenhum link quebre.
- **Critério de Aceite:** Menu lateral limpo, moderno, legível e sem poluição de dezenas de itens secundários.

---

#### `V11-04` — Consolidação da Estrutura Organizacional em Abas (`/organizacao`)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Organization/OrganizationConsolidated.tsx` (Novo container de abas)
  - Reaproveitamento e higienização dos componentes existentes em `apps/web/src/pages/Organization/*`
- **Implementação Detalhada:**
  - Tela única com navegação superior em 5 abas com badges de contagem e busca unificada:
    - **Aba 1 (Empresas & Filiais):** Cadastro de Matriz e Filiais, CNPJ, Inscrição Estadual, CNAE preponderante, RAT, FAP e enquadramento tributário.
    - **Aba 2 (Departamentos & Setores):** Gestão hierárquica de áreas e subsetores da empresa.
    - **Aba 3 (Centros de Custo):** Código, descrição e vinculação contábil para rateio de despesas de folha.
    - **Aba 4 (Cargos & CBOs):** Título, código CBO oficial, nível salarial e status.
    - **Aba 5 (Lotações & Modalidades Contratuais):** Locais de prestação de serviços (workplaces) e tipos de contrato (CLT indeterminado, determinado, aprendiz, estagiário, temporário).
- **Critério de Aceite:** Todas as 6 telas isoladas de cadastros organizacionais operando com fluidez e consistência em uma única rota `/organizacao`.

---

#### `V11-05` — Consolidação da Central de Documentos & Cofre Digital (`/documentos`)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Documents/DocumentsConsolidated.tsx` (Novo container de abas)
  - `apps/web/src/pages/Documents/Safe/VaultList.tsx`
  - `apps/web/src/pages/Documents/Reception/ReceptionList.tsx`
  - `apps/web/src/pages/Documents/Templates/TemplateList.tsx`
- **Implementação Detalhada:**
  - Unificar as 3 visões em uma **Central de Documentos** corporativa:
    - **Aba 1 (Cofre Digital):** Tabela de documentos com filtro por colaborador, tipo (Holerite, Contrato, Atestado, Termo LGPD), visualizador inline de PDF, download e verificação pública de integridade criptográfica SHA-256.
    - **Aba 2 (Recepção de Documentos):** Painel de conferência dos documentos enviados por novos colaboradores no processo de admissão digital, com botões de aprovar documento ou solicitar reenvio.
    - **Aba 3 (Modelos & Minutas):** Gerenciador de templates contratuais com variáveis dinâmicas (ex: `{{nome_colaborador}}`, `{{salario}}`, `{{cargo}}`).
- **Critério de Aceite:** Redução de 3 menus para 1 rota coesa `/documentos`, sem duplicação de layouts.

---

#### `V11-06` — Consolidação da Central de Colaboradores & Admissão (`/colaboradores`)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Employees/EmployeesConsolidated.tsx`
  - `apps/web/src/pages/Employees/EmployeesList.tsx`
  - `apps/web/src/pages/Admissions/AdmissionManagement.tsx`
  - `apps/web/src/pages/Employees/Movements.tsx`
  - `apps/web/src/pages/Offboarding/OffboardingList.tsx`
- **Implementação Detalhada:**
  - Concentrar toda a jornada do colaborador em 4 abas sequenciais:
    - **Aba 1 (Quadro de Colaboradores):** Lista geral, filtros rápidos por empresa/departamento/status, busca por nome/CPF/matrícula e acesso ao Perfil 360º.
    - **Aba 2 (Admissão Digital):** Central de convites self-service, acompanhamento de preenchimento do candidato e homologação atômica.
    - **Aba 3 (Movimentações & Afastamentos):** Histórico de promoções, alterações de jornada/salário e controle de atestados médicos e licenças INSS.
    - **Aba 4 (Desligamentos & Rescisões):** Simulador rescisório CLT com aviso prévio (indenizado/trabalhado), médias de verbas rescisórias, multas do Art. 477/479 e geração do TRCT.
- **Critério de Aceite:** O operador de DP realiza admissão, acompanhamento, alteração e rescisão no mesmo módulo central `/colaboradores`.

---

#### `V11-07` — Central de Folha de Pagamento Enterprise em 4 Etapas (`/folha` — FEAT-UX-01)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Payroll/PayrollConsolidated.tsx`
  - `apps/web/src/pages/Payroll/PayrollProcessingFlow.tsx` (Esteira em 4 etapas)
  - `apps/web/src/pages/Payroll/VariableEventsTab.tsx`
  - `apps/web/src/pages/Payroll/VacationsTab.tsx`
  - `apps/web/src/pages/Payroll/RubricsCatalogTab.tsx`
  - `apps/web/src/pages/Payroll/UnionsTab.tsx`
  - `apps/web/src/pages/Payroll/BenefitsTab.tsx`
- **Implementação da Nova Esteira Operacional (Padrão TOTVS / Apdata / Senior):**
  - **Aba 1: Processamento da Folha com Stepper Visual:**
    1. **Etapa 1 (Escopo & Competência):** Seleção de Ano/Mês, Tipo de Folha (Mensal CLT, Adiantamento, 13º 1ª/2ª parcela, Complementar, Rescisória), filtro por Empresa/Centro de Custo e seletor com checkboxes de colaboradores ativos.
    2. **Etapa 2 (Checklist de Consistência Pré-Cálculo):** Varredura de inconsistências em 1 clique (cartões de ponto pendentes de aprovação, afastamentos sem atestado lançado, admitidos sem conta bancária cadastrada).
    3. **Etapa 3 (Motor de Cálculo em Batch):** Barra de progresso em tempo real mostrando contratos calculados, processados com sucesso e contratos com alertas, disparando `POST /api/v1/payroll/calculate-period`.
    4. **Etapa 4 (Painel de Conferência Sintética & Analítica):**
       - **Cards de Resumo Global:** Total de Vencimentos (Bruto), Total de Descontos, Total Líquido a Pagar, Encargos Patronais (INSS Empresa + RAT + FAP + Terceiros), FGTS a Recolher e IRRF Retido.
       - **Grid de Conferência Analítica:** Tabela com busca, status individual do holerite e modal de **Memória de Cálculo Completa** (rubrica por rubrica, base de cálculo, alíquotas e valor final apurado).
       - **Controle Operacional:** Botão "Recalcular Individual", "Fechar Folha" (com trava de imutabilidade e timestamp) e "Reabrir Folha" (com log de auditoria obrigatório).
  - **Abas 2 a 6 (Módulos Integrados de Suporte à Folha):**
    - Lançamentos Variáveis, Programação de Férias, Rubricas CLT 2026, Sindicatos/CCT e Benefícios.
- **Critério de Aceite:** O fluxo de folha passa a transmitir total clareza, transparência matemática e segurança operacional de nível enterprise.

---

#### `V11-08` — Consolidação de Ponto Eletrônico, Banco de Horas e Escalas (`/ponto`)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/TimeTracking/TimeTrackingConsolidated.tsx`
  - Sub-abas: `TimeManagementTab.tsx`, `TimeSheetTab.tsx`, `TimeBankTab.tsx`, `WorkShiftsTab.tsx`, `HolidaysTab.tsx`
- **Implementação Detalhada:**
  - Unificar em 5 abas operacionais do módulo `/ponto`:
    - **Aba 1 (Gestão Diária de Batidas):** Monitoramento das marcações do dia, importação de arquivo AFD/AFDT (Portaria 671 MTE) e tratamento de inconsistências de ponto.
    - **Aba 2 (Espelho de Ponto):** Cartão de ponto mensal por colaborador com cálculo de horas normais, DSR, horas extras (50%, 100%), adicional noturno e assinatura eletrônica.
    - **Aba 3 (Banco de Horas):** Extrato de horas acumuladas, compensadas e saldo atual com radar de passivo (alerta de saldo > 30h).
    - **Aba 4 (Escalas & Jornadas):** Cadastro de jornadas de trabalho, horários contratuais, limites de tolerância (Art. 58 §1º CLT) e intervalos legais.
    - **Aba 5 (Feriados):** Calendário anual com filtros de abrangência nacional, estadual e municipal.
- **Critério de Aceite:** O módulo de ponto centraliza toda a apuração de horas antes do fechamento da folha sem requisições quebradas.

---

#### `V11-09` — Central de Exportações, eSocial e Integrações (`/integracoes`)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Integrations/IntegrationsConsolidated.tsx`
  - `apps/web/src/pages/Integrations/eSocialTab.tsx`
  - `apps/web/src/pages/Integrations/AccountingTab.tsx`
  - `apps/web/src/pages/Integrations/BankingTab.tsx`
- **Implementação Detalhada:**
  - Módulo único reunindo todas as entregas externas pós-fechamento de folha:
    - **Aba 1 (eSocial):** Geração de eventos periódicos e não-periódicos (S-1200 remuneração, S-1210 pagamento, S-2200 admissão, S-2299 desligamento) com visualizador de XML e validação de schema.
    - **Aba 2 (Integração Contábil & ERP):** Exportador da folha analítica para softwares contábeis (Domínio Sistemas, TOTVS Protheus, Senior e Alterdata).
    - **Aba 3 (Remessa Bancária CNAB):** Geração de arquivo de remessa bancária padrão CNAB 240 / 400 (Banco do Brasil, Itaú, Bradesco, Santander e Caixa) para pagamento em lote de salários.
- **Critério de Aceite:** O operador de DP gera todas as obrigações legais e financeiras a partir de um único painel centralizado.

---

#### `V11-10` — Correções Visuais e de Interface Pontuais (BUG-08 e BUG-09)
- **Arquivos-Alvo:**
  - `apps/web/src/pages/Organization/Unions/List.tsx` (e varredura global)
  - `apps/web/src/pages/Admissions/AdmissionManagement.tsx`
- **Implementação Detalhada:**
  1. **BUG-08 (Botões com Texto Branco sobre Fundo Transparente):**
     - Substituir a classe inválida `bg-primary` por `bg-primary-600 hover:bg-primary-700 text-white font-medium shadow-sm` nos botões `+ Novo Sindicato` e `Salvar Sindicato`.
     - Realizar busca global no projeto em arquivos `.tsx` e corrigir qualquer botão que esteja usando `bg-primary` sem escala numérica.
  2. **BUG-09 (Backdrop do Modal de Admissão Cortado na Metade Inferior):**
     - Ajustar o modal "Gerar Convite de Admissão Digital" utilizando `createPortal(modalElement, document.body)` ou remover restrições de altura/overflow do contêiner pai, garantindo que o backdrop ocupe `100vw` e `100vh` sem cortes.
- **Critério de Aceite:** Botões visíveis e estilizados com alto contraste; modais renderizados com backdrop escurecido cobrindo 100% da tela do navegador.

---

#### `V11-11` — Central de Ajuda Rica e Interativa (`/ajuda` — FEAT-UX-02)
- **Arquivo-Alvo:**
  - `apps/web/src/pages/Help.tsx`
- **Implementação Detalhada:**
  1. **Barra de Pesquisa Global (Fuzzy Search):** Campo de busca rápido no topo filtrando tópicos e termos em tempo real.
  2. **4 Playbooks Operacionais Passo a Passo com Cards Expansíveis:**
     - **Playbook 1:** Como realizar uma Admissão Digital do envio do convite à homologação.
     - **Playbook 2:** Como importar o arquivo AFD do relógio de ponto e tratar inconsistências no espelho.
     - **Playbook 3:** Como processar, conferir e fechar a Folha de Pagamento mensal CLT 2026.
     - **Playbook 4:** Como programar e conceder Férias com abono pecuniário de 10 dias.
  3. **FAQ Interativo com Accordions:** Dúvidas comuns de DP (cálculo de DSR, horas extras, regras de arredondamento, estabilidade e multas).
  4. **Glossário Trabalhista e eSocial:** Dicionário com busca rápida de siglas (CCT, ACT, RAT, FAP, CBO, DSR, S-1200, S-2200, S-2299).
  5. **Atalhos Diretos ("Deep Links"):** Botões dentro de cada explicação que redirecionam o operador diretamente para a tela onde a ação é realizada.
- **Critério de Aceite:** A tela de ajuda deixa de ser um texto estático e se torna uma central interativa de treinamento e consulta operacional.

---

#### `V11-12` — Detecção Inteligente de PWA e Modal de Instalação Mobile (`/portal` — FEAT-PWA-01)
- **Arquivos-Alvo:**
  - `apps/web/src/hooks/usePwaInstall.ts` (Novo hook reutilizável)
  - `apps/web/src/components/PwaInstallBanner.tsx` (Novo componente)
  - `apps/web/src/pages/Portals/EmployeePortal.tsx`
- **Implementação Detalhada:**
  1. **Hook `usePwaInstall.ts`:**
     - Escuta o evento nativo `beforeinstallprompt` do navegador e armazena o evento em estado.
     - Checa se o dispositivo já está em modo standalone: `window.matchMedia('(display-mode: standalone)').matches` ou `(navigator as any).standalone === true`.
     - Identifica a plataforma do usuário (Android, iOS ou Desktop).
  2. **Componente `PwaInstallBanner.tsx`:**
     - Exibido como bottom sheet / banner no topo do Portal do Colaborador caso o app não esteja instalado e o acesso seja via smartphone.
     - **No Android:** Botão *"Instalar Aplicativo"* dispara `deferredPrompt.prompt()`.
     - **No iOS (Safari):** Exibe orientação ilustrada passo a passo (*"Toque no ícone de Compartilhar ⎋ e selecione 'Adicionar à Tela de Início ➕'"*).
     - **Controle de Frequência:** Botão *"Agora não"* grava flag no `localStorage` silenciando o convite por 7 dias para não ser inconveniente.
- **Critério de Aceite:** O colaborador acessando pelo celular recebe o convite amigável para instalar o PWA na tela inicial do aparelho; usuários que já usam o app instalado não visualizam o banner.

---

### 4. Ordem Rígida de Execução Técnica (Pipeline Sequencial)

```
[V11-01: API & Dados] ➔ [V11-02: Usuários x Empresas] ➔ [V11-03: Menu & Rotas]
         ⬇
[V11-04: Organização] ➔ [V11-05: Documentos] ➔ [V11-06: Colaboradores]
         ⬇
[V11-07: Folha TOTVS] ➔ [V11-08: Ponto & Escalas] ➔ [V11-09: Exportações]
         ⬇
[V11-10: Ajustes UI] ➔ [V11-11: Central de Ajuda] ➔ [V11-12: PWA Mobile]
```

- [x] **V11-01** — Estabilização da Camada de Dados da API Fastify (`dataBridgeRoutes.ts` & `payrollPeriodRoutes.ts`)
- [x] **V11-02** — Gestão Descentralizada de Usuários & Multi-Empresa Desacoplada (Frontend & Backend)
- [x] **V11-03** — Reestruturação do Menu Lateral (`DashboardLayout.tsx`) & Roteamento (`routes/index.tsx`)
- [x] **V11-04** — Consolidação da Estrutura Organizacional em Abas (`/organizacao`)
- [x] **V11-05** — Consolidação da Central de Documentos & Cofre Digital (`/documentos`)
- [x] **V11-06** — Consolidação da Central de Colaboradores & Admissão (`/colaboradores`)
- [x] **V11-07** — Central de Folha de Pagamento Enterprise em 4 Etapas (`/folha` — FEAT-UX-01)
- [x] **V11-08** — Consolidação de Ponto Eletrônico, Banco de Horas e Escalas (`/ponto`)
- [x] **V11-09** — Central de Exportações, eSocial e Integrações (`/integracoes`)
- [x] **V11-10** — Correções Visuais e de Interface Pontuais (BUG-08 e BUG-09)
- [x] **V11-11** — Central de Ajuda Rica e Interativa (`/ajuda` — FEAT-UX-02)
- [x] **V11-12** — Detecção Inteligente de PWA e Modal de Instalação Mobile (`/portal` — FEAT-PWA-01)
- [x] **V11-13** — Estabilização de Períodos Aquisitivos e Solicitações de Férias (BUG-30)
- [x] **V11-14** — Estabilização do Módulo de Documentos, Assinaturas e Templates (BUG-31)
- [x] **V11-15** — Correção Integrada de SST, Auditoria, RBAC, MFA, CNAB 240, Modelos CSV e Redesign de `/implantacao` (BUG-32)
- [x] **V11-16** — Estabilização da View `user_profiles` e RPC `list_tenant_users_with_profiles` para Gestão de Usuários RBAC (BUG-33)

---

## FASE V11.5 — Saneamento Final, Polimento Visual & Estabilização Pré-V12 (Execução Item por Item)

**Status:** ✅ CONCLUÍDA LOCALMENTE (7/7 em 01/12/2026) — **AGUARDANDO COMMIT GIT & DEPLOY NA VPS ORACLE PARA LIBERAR A FASE V12**  
**Regra de Execução:** Resolver **um item de cada vez**, validando em produção (VPS Oracle) cada entrega antes de avançar para a próxima.

### Backlog Detalhado (Ordem de Execução)

#### `V11.5-01` — Alertas & Observabilidade: Erro 403 em `system_operational_alerts` + Redesign Visual (Print 1)
- **Erro reportado:**
  - `GET /api/v1/data/system_operational_alerts?select=*&order=created_at:desc&tenant_id=...&resolved=false` retornando `403 (Forbidden)` (*"Acesso à tabela 'system_operational_alerts' não permitido pela política de segurança"*).
- **Problema Visual (Print 1):**
  - Em **Configurações Globais → Alertas & Observabilidade**, o componente aplica tema escuro (`bg-slate-900` / `dark:*`) em cima do layout claro do sistema: o título *"Monitoramento Operacional & Alertas de Incidentes"* está branco sobre fundo branco (invisível) e os 4 KPIs, barra de filtros e card *"Nenhum alerta pendente"* estão em fundo escuro destoando do restante do sistema.
- **Ações Técnicas:**
  1. Verificar colunas, RLS e grants de `public.system_operational_alerts` no PostgreSQL da VPS (garantindo compatibilidade com o filtro `resolved=false`).
  2. Liberar `'system_operational_alerts'` em `ALLOWED_TABLES` no `dataBridgeRoutes.ts`.
  3. Refatorar o componente de Alertas & Observabilidade seguindo `ui-design-system` (tema claro corporativo `bg-white`/`bg-slate-50`, `text-slate-900`, bordas `border-slate-200`, zero classes `dark:*` conflitantes).

#### `V11.5-02` — Sessões Ativas: Validar e Corrigir `GET /api/v1/auth/sessions?all=true` (Erro 500)
- **Erro reportado:**
  - `GET /api/v1/auth/sessions?all=true` retornando `500 (Internal Server Error)` com `relation "public.user_profiles" does not exist`.
- **Ações Técnicas:**
  1. Auditar a query SQL da rota `GET /api/v1/auth/sessions` em `apps/api/src/modules/auth/authRoutes.ts` para verificar todas as colunas consultadas em `public.user_profiles` (criada na Migration 0058) ou trocar para `JOIN public.users` diretamente com projeção segura.
  2. Testar ao vivo na VPS (`GET /api/v1/auth/sessions?all=true`) garantindo retorno HTTP 200 e listagem correta na aba **Sessões Ativas** de Configurações.

#### `V11.5-03` — Gestão de Usuários: Substituir "Convidar Usuário" por "Criar Usuário" com E-mail e Senha (Print 2)
- **Requisito de Negócio (Print 2):**
  - O sistema **não possui serviço de envio de e-mail**, portanto o fluxo de *"Convidar Usuário"* não faz sentido operacional.
- **Ações Técnicas:**
  1. Em `RolesAndProfilesTab.tsx`, alterar o botão **"+ Convidar Usuário"** para **"+ Criar Usuário"** (ou **"+ Novo Usuário"**).
  2. Substituir o modal de convite por um modal de **Criação Direta de Usuário** com:
     - Nome Completo, E-mail, **Senha Inicial** (com botão *"Gerar Senha Forte"* + botão *"Copiar Credenciais"* para enviar ao usuário via WhatsApp/Teams), opção *"Exigir troca de senha no próximo login"*, Perfil (Role), Empresas Autorizadas e Colaborador Vinculado (opcional).
  3. Garantir/ajustar o endpoint backend (`POST /api/v1/users` ou `/api/v1/auth/users`) para criar o registro diretamente em `public.users` (hash Argon2id), `public.tenant_users` e `public.tenant_user_scopes` sem depender de SMTP.

#### `V11.5-04` — Folha de Pagamento: Corrigir `DELETE` sem Body no `apiClient.ts` (400) e Investigar `POST /api/v1/payroll/periods` (502)
- **Erros reportados:**
  - `DELETE /api/v1/data/payroll_periods` ➔ `400 (Bad Request)`: `"Body cannot be empty when content-type is set to 'application/json'"`.
  - `POST /api/v1/payroll/periods` ➔ `502 (Bad Gateway)`.
- **Ações Técnicas:**
  1. **Correção global no `apps/web/src/lib/apiClient.ts`:** somente enviar o header `'Content-Type': 'application/json'` quando a requisição possuir `body` não-vazio (eliminando o erro 400 do Fastify 5 em todos os `DELETE` do sistema).
  2. Investigar `POST /api/v1/payroll/periods` em `payrollPeriodRoutes.ts` e logs da VPS para identificar e corrigir a causa do `502 Bad Gateway` (ex.: crash não tratado, timeout ou queda momentânea durante criação de competência).
  3. Validar criação e exclusão de competências de folha ao vivo na VPS.

#### `V11.5-05` — Modal "Pré-Folha & Críticas de Auditoria": Corrigir Fundo/Backdrop e Corte Lateral (Print 3)
- **Problema Visual (Print 3):**
  - Na tela **Folha de Pagamento → Motor de Cálculo**, o modal *"Pré-Folha & Críticas de Auditoria"* está preso dentro do container da aba (sem `createPortal`), ficando descentralizado, com o lado direito cortado (cards e botões *"Reauditar"* / *"Fechar"* cortados) e backdrop desalinhado.
- **Ações Técnicas:**
  1. Encapsular o modal de Pré-Folha & Críticas de Auditoria (e revisar demais modais de `Payroll/Calculations.tsx`) com `createPortal(..., document.body)` em overlay `fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm`.
  2. Ajustar largura responsiva (`max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col`) garantindo visualização perfeita em desktop e mobile sem nenhum corte horizontal.

#### `V11.5-06` — Central de Documentos → Modelos de Documentos: Implementar CRUD nos Botões + Corrigir Acentuação UTF-8 (Print 4)
- **Problemas Reportados (Print 4):**
  1. Os botões **"+ Novo Modelo"**, **Editar (lápis)** e **Excluir (lixeira)** em `apps/web/src/pages/Documents/Templates.tsx` não executam nenhuma ação.
  2. Os títulos inseridos pelo seed da Migration 0056 estão com acentuação corrompida (`Declara????o de Op????o de Vale-Transporte` e `CLT Art. 59 ?? 5??`) devido à codificação do pipe Windows-1252.
- **Ações Técnicas:**
  1. Implementar em `Templates.tsx`:
     - Modal (via `createPortal`) de **Criar / Editar Modelo de Documento** (Título, Categoria, Versão, Conteúdo com suporte a variáveis como `{{colaborador_nome}}`, `{{colaborador_cpf}}`, `{{salario_base}}`).
     - Ação de **Excluir** (soft delete `deleted_at = now()`) protegida por `confirmDialog` + `toast`.
     - Tradução correta da categoria `DECLARATION` ➔ `Declaração` (hoje cai em `OUTROS`).
  2. Corrigir os registros de `public.document_templates` na VPS via SQL com UTF-8 limpo (*"Acordo Individual de Banco de Horas (CLT Art. 59 § 5º)"* e *"Declaração de Opção de Vale-Transporte"*).

#### `V11.5-07` — Exportações & Integrações (Contabilidade & ERP): Traduzir Tipos e Status de Competência para PT-BR (Print 5)
- **Problema Reportado (Print 5):**
  - O seletor de competência em `AccountingHub.tsx` exibe os enums em inglês: `11/2026 — THIRTEENTH_SINGLE (DRAFT)`, `THIRTEENTH_2 (DRAFT)`, `THIRTEENTH_1 (DRAFT)`, `MONTHLY (DRAFT)`.
- **Ações Técnicas:**
  1. Criar helper centralizado de tradução de tipos e status de folha (`formatPayrollPeriodType` e `formatPayrollPeriodStatus`):
     - `MONTHLY` ➔ `Folha Mensal`
     - `THIRTEENTH_1` ➔ `13º Salário (1ª Parcela)`
     - `THIRTEENTH_2` ➔ `13º Salário (2ª Parcela)`
     - `THIRTEENTH_SINGLE` ➔ `13º Salário (Parcela Única)`
     - `VACATION` ➔ `Férias`
     - `TERMINATION` ➔ `Rescisão`
     - `COMPLEMENTARY` ➔ `Folha Complementar`
     - `PLR` ➔ `PLR`
     - `DRAFT` ➔ `Rascunho` | `OPEN` ➔ `Aberta` | `CALCULATED` ➔ `Calculada` | `CLOSED` ➔ `Fechada` | `PAID` ➔ `Paga`.
  2. Aplicar o helper em `AccountingHub.tsx` e auditar outros seletores/tabelas de competências (eSocial, Folha, Relatórios) para garantir 100% da interface em Português do Brasil.

### Checklist de Execução da Fase V11.5 (1 Item de Cada Vez)
- [x] **V11.5-01** [Concluído em 01/12/2026] — Alertas & Observabilidade: Migration `0059_system_operational_alerts_compat_and_rls.sql` (colunas `tenant_id`, `subsystem`, `error_code`, `resolved`, `resolution_notes`, trigger bidirecional `resolved` ↔ `is_resolved` e RLS `ENABLE`+`FORCE`), liberação em `ALLOWED_TABLES` no `dataBridgeRoutes.ts`, redesign completo em tema claro corporativo de `OperationalAlertsPanel.tsx` e aba `'alertas'` de `Settings/Dashboard.tsx` (zero `dark:*`, error state e modal via `createPortal`), validação de `tenantId`/`userId` em `observabilityService.ts`; builds `@couplerh/api` e `@couplerh/web` + 127 testes `@couplerh/payroll-core` 100% verdes. (Aguardando ciclo final de git/VPS após conclusão dos itens)
- [x] **V11.5-02** [Concluído em 01/12/2026] — Sessões Ativas: corrigido `getTenantActiveSessions` em `tokenService.ts` removendo `LEFT JOIN public.user_profiles` e consultando diretamente `public.users` com projeção segura (`user_email`, `user_name`, `host(ip_address)`), execução de `GET /api/v1/auth/sessions?all=true` e `DELETE /api/v1/auth/sessions/:id` dentro de `request.withContext` respeitando RLS de `public.tenant_users` e isolamento multi-tenant na revogação administrativa; cobertura adicionada em `tests/auth.test.ts` e build `@couplerh/api` aprovado com 0 erros. (Aguardando ciclo final de git/VPS)
- [x] **V11.5-03** [Concluído em 01/12/2026] — Usuários: implementado endpoint `POST /api/v1/users` em `userAccessRoutes.ts` (Zod, hash Argon2id, proteção anti-escalada `system_admin`, criação atômica em `public.users`, `public.tenant_users` e `public.tenant_user_scopes` sem depender de SMTP); criado `CreateUserModal.tsx` (Nome, E-mail, Senha Inicial com *"Gerar Senha Forte"* CSPRNG + *"Copiar Credenciais"* com fallback HTTP para WhatsApp/Teams, *"Exigir troca de senha no próximo login"*, Perfil, Empresas Autorizadas e Colaborador Vinculado) e botão **"+ Criar Usuário"** em `RolesAndProfilesTab.tsx` removendo a chamada legada `invite-user`; builds `@couplerh/api` e `@couplerh/web` 100% verdes. (Aguardando ciclo final de git/VPS)
- [x] **V11.5-04** [Concluído em 01/12/2026] — Folha: corrigido `apiClient.ts` para enviar `'Content-Type': 'application/json'` somente quando houver `body` não-vazio (eliminando globalmente o erro 400 do Fastify 5 em todos os `DELETE`) e saneada a checagem de refresh em ambiente sem `document`; endurecido `POST /api/v1/payroll/periods` em `payrollPeriodRoutes.ts` com validação de empresa no tenant, `COALESCE(status, 'ACTIVE')` em feriados, `INSERT ... ON CONFLICT DO UPDATE` atômico (eliminando race condition 23505) e `try/catch` estruturado; adicionados handlers `unhandledRejection`/`uncaughtException` em `server.ts` prevenindo quedas de processo (502 Bad Gateway). Validado com 10/10 testes verdes em `apiClient.test.ts` e builds `@couplerh/api` e `@couplerh/web` 100% verdes. (Aguardando ciclo final de git/VPS)
- [x] **V11.5-05** [Concluído em 01/12/2026] — Modal Pré-Folha & Críticas de Auditoria (e demais modais de `components/payroll/`): encapsulados `PrePayrollAuditModal.tsx`, `PayrollClosureModal.tsx`, `PayrollComparisonModal.tsx`, `PayrollObligationsModal.tsx` e `PayrollReopenModal.tsx` via `createPortal(..., document.body)` com overlay `fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm` e largura/altura responsivas (`max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col`, header `flex-wrap`/`min-w-0`/`shrink-0`), eliminando o corte lateral e o backdrop preso no container da aba; build `@couplerh/web` aprovado com 0 erros. (Aguardando ciclo final de git/VPS)
- [x] **V11.5-06** [Concluído em 01/12/2026] — Modelos de Documentos: implementados CRUD completo em `Templates.tsx` (modal `createPortal` `z-[9999]` para Criar/Editar com Título, Categoria, Versão, chips clicáveis de variáveis `{{...}}` com extração automática, ação Excluir via soft delete protegida por `confirmDialog` + `toast`, Error State com retry e tradução `DECLARATION` → `Declaração`); serialização segura de `variables` JSONB para `document_templates` em `dataBridgeRoutes.ts`; criada Migration `0060_fix_document_templates_utf8.sql` usando literais Unicode `U&'...'` para corrigir títulos e minutas corrompidos na VPS de forma imune a encoding de terminal; builds `@couplerh/api` e `@couplerh/web` 100% verdes. (Aguardando ciclo final de git/VPS)
- [x] **V11.5-07** [Concluído em 01/12/2026] — Contabilidade & ERP: criado helper centralizado `apps/web/src/utils/payrollLabels.ts` (`formatPayrollPeriodType`, `formatPayrollPeriodStatus`, `formatReconciliationStatus` e `formatPayrollPeriodOption`) traduzindo 100% dos tipos e status de competência para PT-BR (`MONTHLY` → `Folha Mensal`, `THIRTEENTH_SINGLE` → `13º Salário (Parcela Única)`, `DRAFT` → `Rascunho`, etc.) e aplicado em `AccountingHub.tsx`, `eSocial/Dashboard.tsx`, `Payroll/Reports.tsx`, `Payroll/Calculations.tsx` e `Payroll/Payslips.tsx`. Validado com `13/13` testes verdes em `@couplerh/web` (`payrollLabels.test.ts` + `apiClient.test.ts`) e builds `@couplerh/api` e `@couplerh/web` 100% verdes. (Aguardando ciclo final de git/VPS)

---

## FASE V12 — DHO (Desenvolvimento Humano & Organizacional), Organograma Vivo com Liderança Compartilhada, Avaliação 360º Executiva e Super-App PWA (Colaborador & Líder)

**Status:** ✅ CONCLUÍDA & PUBLICADA NA VPS ORACLE (8/8 em 01/12/2026)  
**Objetivo Estratégico:** Elevar o **coupleRH Enterprise** do patamar de ERP de DP/Folha para uma suíte completa de **Gente, Gestão e DHO** (padrão Gupy / Qulture.Rocks / Senior / TOTVS), utilizando um **Organograma Vivo com suporte a Liderança Compartilhada (Multi-Líder)** como espinha dorsal inteligente para:
1. **Workflows Automáticos de Gestão** (solicitação de férias pelo PWA do colaborador com aprovação pelo(s) líder(es) e visibilidade em tempo real de Banco de Horas e Ponto da equipe).
2. **Avaliação 360º de Alta Confidencialidade** (ciclos automáticos gerados a partir do Organograma, banco de perguntas customizável, sigilo blindado server-side exclusivo para o Gerente de RH e relatórios executivos de alto impacto para apresentação à Diretoria).
3. **Super-App PWA do Colaborador & Líder (`/portal`)** muito mais rico, engajador e completo no celular.

---

### 1. Novo Menu Dedicado: `DHO` (`/dho`)

Novo item de primeiro nível no menu lateral (`DashboardLayout.tsx`), estruturado em abas integradas (`?tab=...`) seguindo rigorosamente `ui-design-system`, `dashboard-layout` e `responsive-design`:

| Aba (`?tab=`) | Nome | Público Autorizado | Propósito |
| :--- | :--- | :--- | :--- |
| `organograma` | **Organograma Vivo** | RH / DHO / Gestores (leitura) | Construção visual da estrutura, vinculação de pessoas, **Liderança Compartilhada (2+ líderes)** e liderança interina |
| `ciclos` | **Ciclos 360º** | RH / DHO (`manage_dho`) | Criação, abertura, acompanhamento de adesão em tempo real, lembretes e encerramento de ciclos |
| `perguntas` | **Banco de Perguntas** | RH / DHO (`manage_dho`) | Gestão de pilares, competências, escalas (1–5, estrelas, texto aberto) e modelos reutilizáveis |
| `resultados` | **Resultados & Relatórios** | **EXCLUSIVO Gerente de RH (`view_dho_results`)** | Matriz 9-Box, Radar 360º (Blind Spots), Mapa de Calor por Área e Exportação Executiva (PDF / Modo Apresentação) |
| `clima-pdi` | **Clima & PDI** *(Diferencial)* | RH / DHO | Termômetro semanal de clima (Pulse anônimo), PDI (Plano de Desenvolvimento) e Mural de Reconhecimento (Kudos) |

---

### 2. Arquitetura de Banco de Dados (Migrations Planejadas: `0061` e `0062`)

#### 2.1 Organograma Vivo & Liderança Compartilhada (`0061_dho_org_chart_and_shared_leadership.sql`)
- **`public.org_units`** (Unidades/Times/Áreas do Organograma):
  - `id UUID PK`, `tenant_id UUID`, `company_id UUID`, `parent_unit_id UUID REFERENCES org_units(id)` (árvore hierárquica recursiva), `department_id UUID`, `cost_center_id UUID`, `name TEXT`, `code VARCHAR(50)`, `unit_type VARCHAR(30)` (`COMPANY`, `BOARD`, `DIRECTORATE`, `MANAGEMENT`, `AREA`, `SQUAD`, `TEAM`), `approval_policy VARCHAR(20) DEFAULT 'ANY_LEADER'` (`ANY_LEADER` — qualquer co-líder aprova, ou `ALL_LEADERS` — aprovação conjunta), `color_hex VARCHAR(20)`, `sort_order INT`, `is_active BOOLEAN`, `created_at`, `updated_at`.
- **`public.org_unit_leaders`** (Suporte nativo a **Liderança Compartilhada / Co-Liderança / Interino**):
  - `id UUID PK`, `tenant_id UUID`, `org_unit_id UUID REFERENCES org_units(id)`, `worker_id UUID REFERENCES workers(id)`, `leadership_type VARCHAR(20) DEFAULT 'PRIMARY'` (`PRIMARY`, `CO_LEADER`, `INTERIM`), `can_approve_vacations BOOLEAN DEFAULT true`, `can_approve_time_adjustments BOOLEAN DEFAULT true`, `can_view_time_bank BOOLEAN DEFAULT true`, `valid_from DATE`, `valid_until DATE` (suporte a líder interino durante férias do titular!), `created_at`.
  - Constraint `UNIQUE (org_unit_id, worker_id)` permitindo **N líderes por mesma área** e **1 líder liderando múltiplas áreas**.
- **`public.org_unit_members`** (Vínculo de Colaboradores às Unidades):
  - `id UUID PK`, `tenant_id UUID`, `org_unit_id UUID REFERENCES org_units(id)`, `worker_id UUID REFERENCES workers(id)`, `contract_id UUID REFERENCES contracts(id)`, `is_primary_unit BOOLEAN DEFAULT true` (suporte a alocação matricial), `role_label TEXT`, `joined_at DATE`, `created_at`.
- **Funções SQL Server-Side (Segurança & Performance):**
  - `public.get_leader_team_worker_ids(p_leader_worker_id UUID, p_include_indirect BOOLEAN DEFAULT FALSE)`: CTE recursiva que retorna todos os liderados de um líder considerando **liderança compartilhada**, **co-liderança** e **vigência de liderança interina** (`valid_from` / `valid_until`).
  - `public.get_worker_leaders(p_worker_id UUID)`: retorna todos os líderes ativos de um colaborador (usado para roteamento de férias, ponto e matriz da Avaliação 360º).
- **RLS `ENABLE` + `FORCE ROW LEVEL SECURITY`** em todas as tabelas com isolamento por `tenant_id = current_app_tenant_id()`.

#### 2.2 Motor de Avaliação 360º com Sigilo Blindado (`0062_dho_evaluation_360_engine.sql`)
- **`public.dho_question_bank`** (Banco de Competências & Perguntas):
  - `id UUID PK`, `tenant_id UUID`, `pillar VARCHAR(30)` (`PERFORMANCE`, `POTENTIAL`, `CULTURE`, `LEADERSHIP`, `TECHNICAL`), `category TEXT`, `question_text TEXT`, `helper_text TEXT`, `answer_type VARCHAR(20)` (`SCALE_1_5`, `SCALE_1_10`, `OPEN_TEXT`, `YES_NO`), `target_audience VARCHAR(20)` (`ALL`, `LEADERS_ONLY`, `NON_LEADERS`), `weight NUMERIC(5,2) DEFAULT 1.0`, `is_required BOOLEAN DEFAULT true`, `is_active BOOLEAN DEFAULT true`, `created_at`.
- **`public.dho_evaluation_cycles`** (Ciclos de Avaliação):
  - `id UUID PK`, `tenant_id UUID`, `company_id UUID`, `title TEXT`, `description TEXT`, `cycle_type VARCHAR(10)` (`90`, `180`, `360`), `start_date DATE`, `end_date DATE`, `weight_self NUMERIC(5,2) DEFAULT 15`, `weight_leader NUMERIC(5,2) DEFAULT 45`, `weight_subordinate NUMERIC(5,2) DEFAULT 25`, `weight_peer NUMERIC(5,2) DEFAULT 15`, `min_responses_anonymity INT DEFAULT 2`, `allow_peer_evaluation BOOLEAN DEFAULT true`, `status VARCHAR(20)` (`DRAFT`, `OPEN`, `CALIBRATION`, `CLOSED`, `ARCHIVED`), `created_by UUID`, `created_at`, `updated_at`.
- **`public.dho_cycle_questions`** (Snapshot imutável das perguntas vinculadas ao ciclo):
  - `id UUID PK`, `tenant_id UUID`, `cycle_id UUID REFERENCES dho_evaluation_cycles(id)`, `question_id UUID REFERENCES dho_question_bank(id)`, `question_text_snapshot TEXT`, `pillar VARCHAR(30)`, `answer_type VARCHAR(20)`, `target_relationship VARCHAR(30)` (`ALL`, `SELF`, `LEADER_TO_SUBORDINATE`, `SUBORDINATE_TO_LEADER`, `PEER`), `weight NUMERIC(5,2)`, `sort_order INT`.
- **`public.dho_evaluation_assignments`** (Matriz Automática gerada pelo Organograma):
  - `id UUID PK`, `tenant_id UUID`, `cycle_id UUID`, `evaluator_worker_id UUID REFERENCES workers(id)`, `evaluated_worker_id UUID REFERENCES workers(id)`, `relationship_type VARCHAR(30)` (`SELF`, `LEADER_TO_SUBORDINATE`, `SUBORDINATE_TO_LEADER`, `PEER`), `org_unit_id UUID`, `status VARCHAR(20)` (`PENDING`, `IN_PROGRESS`, `SUBMITTED`, `EXEMPT`), `started_at TIMESTAMPTZ`, `submitted_at TIMESTAMPTZ`.
  - Garante que em áreas com **2 ou mais líderes (Liderança Compartilhada)**:
    - Todos os líderes avaliam cada liderado (`LEADER_TO_SUBORDINATE`);
    - Cada liderado avalia todos os seus líderes (`SUBORDINATE_TO_LEADER`);
    - Opcionalmente, co-líderes se avaliam como pares (`PEER`).
- **`public.dho_evaluation_answers`** (Respostas Confidenciais):
  - `id UUID PK`, `tenant_id UUID`, `assignment_id UUID REFERENCES dho_evaluation_assignments(id)`, `cycle_question_id UUID REFERENCES dho_cycle_questions(id)`, `score_value NUMERIC(5,2)`, `text_answer TEXT`, `created_at`, `updated_at`.
- **Segurança & Confidencialidade Absoluta (Regra Inegociável):**
  - **RLS + RBAC Server-Side:**
    - Permissão dedicada `view_dho_results` (atribuída exclusivamente ao **Gerente de RH / DHO** e `system_admin`).
    - Usuários comuns e líderes **NUNCA** têm permissão de `SELECT` em respostas de outros avaliadores ou médias consolidadas de ciclos — a API Fastify bloqueia qualquer rota `/api/v1/dho/cycles/:id/results` sem `view_dho_results` (HTTP 403), e o banco reforça via RLS que `evaluator_worker_id = current_app_worker_id()` OR `has_permission(tenant_id, 'view_dho_results')`.
    - Comentários abertos exibidos ao RH com identificação opcional ou agrupados por relação (`Líder`, `Liderados`, `Pares`) para apresentações seguras à diretoria.

---

### 3. Escopo Técnico Detalhado da Fase V12 (Etapas Sequenciais)

#### `V12-01` — Banco de Dados DHO: Organograma, Liderança Compartilhada & Motor 360º
- Criar e aplicar Migrations `0061` e `0062`, seeds iniciais do Banco de Perguntas (20+ perguntas corporativas prontas de Desempenho, Potencial, Liderança e Cultura) e novas permissões RBAC (`manage_dho`, `view_dho_results`, `approve_team_vacations`, `view_team_time_bank`).

#### `V12-02` — API Backend DHO & Workflows Baseados no Organograma (`/api/v1/dho/*` e `/api/v1/leader/*`)
- **Rotas de Organograma (`dhoOrgRoutes.ts`):**
  - CRUD de unidades (`org_units`), vinculação/desvinculação de colaboradores (`org_unit_members`) e gestão de líderes/co-líderes/interinos (`org_unit_leaders`).
  - Endpoint `GET /api/v1/dho/org-chart/tree` retornando árvore completa enriquecida com foto/iniciais, cargo, departamento, badges de liderança compartilhada e headcount acumulado.
- **Rotas de Visão do Líder (`leaderPortalRoutes.ts`):**
  - `GET /api/v1/leader/me/scope`: retorna se o usuário logado é líder/co-líder, suas áreas e sua equipe (usando `get_leader_team_worker_ids`).
  - `GET /api/v1/leader/team/time-bank`: retorna saldo real de banco de horas de **cada colaborador** sob sua liderança (créditos, débitos, saldo líquido em HH:MM, data de vencimento do acordo e alertas de estouro).
  - `GET /api/v1/leader/team/vacations` + `POST /api/v1/leader/team/vacations/:id/decide`: lista pedidos de férias da equipe com **mapa de conflito de datas no time** e permite aprovar/reprovar com observação (respeitando `ANY_LEADER` vs `ALL_LEADERS`).
  - `GET /api/v1/leader/team/time-adjustments` + aprovação rápida de ajustes/abonos de ponto.
- **Rotas de Avaliação 360º (`dhoEvaluationRoutes.ts`):**
  - CRUD de Banco de Perguntas e Ciclos.
  - `POST /api/v1/dho/cycles/:id/generate-matrix`: lê o Organograma Vivo e gera automaticamente todas as atribuições (`SELF`, `LEADER_TO_SUBORDINATE`, `SUBORDINATE_TO_LEADER`, `PEER`) com suporte a liderança compartilhada, permitindo prévia e ajustes manuais antes de abrir o ciclo.
  - `GET /api/v1/dho/my-evaluations` e `POST /api/v1/dho/assignments/:id/submit`: rotas exclusivas do avaliador autenticado para responder suas avaliações pendentes (com salvamento automático de rascunho).
  - `GET /api/v1/dho/cycles/:id/analytics` (**protegido por `view_dho_results`**): calcula médias ponderadas, **Matriz 9-Box (Desempenho × Potencial)**, **Radar de Competências por Perspectiva (Auto vs. Líder vs. Liderados vs. Pares)**, **Blind Spots (lacunas de percepção)**, **Mapa de Calor por Área** e dados estruturados para exportação de relatório executivo!

#### `V12-03` — Interface Web DHO: Organograma Visual Interativo (`/dho?tab=organograma`)
- Árvore organizacional visual interativa com:
  - Controles de Zoom (+/- / Ajustar à tela), busca instantânea de colaborador/área com destaque no caminho hierárquico e alternância entre visualização **Árvore Visual** e **Lista Estruturada**.
  - Cards por unidade exibindo claramente **Liderança Compartilhada** (ex.: 2 líderes lado a lado com selo *"Co-Liderança"* ou *"Interino"*), contagem de membros e política de aprovação.
  - Painel lateral (Drawer) para o RH criar subáreas, adicionar/remover líderes e vincular colaboradores com busca rápida (sem sair da tela).
  - Botão **"Exportar Organograma (PDF / PNG)"** de alta qualidade.

#### `V12-04` — Interface Web DHO: Gestão de Ciclos 360º & Banco de Perguntas (`/dho?tab=ciclos` & `?tab=perguntas`)
- Assistente de criação de ciclo em 4 etapas claras (Configuração & Pesos → Seleção de Perguntas → Revisão da Matriz gerada pelo Organograma → Lançamento com notificações).
- Painel de **Acompanhamento de Adesão em Tempo Real**: barra de progresso global e por unidade do organograma, lista de pendências com botão de disparo de lembrete (sem jamais expor respostas).
- Biblioteca de perguntas com filtros por pilar, tipo de resposta e público-alvo.

#### `V12-05` — Interface Web DHO: Central de Resultados & Relatórios Executivos (`/dho?tab=resultados` — Exclusivo Gerente de RH)
- **Painel Executivo de Apresentação** desenhado para reuniões de Diretoria:
  1. **KPIs do Ciclo**: Taxa de Adesão, Média Geral da Empresa, Índice de Liderança, Total de Avaliações Concluídas.
  2. **Matriz 9-Box Interativa (3×3)**: eixo X (Desempenho/Entrega) × eixo Y (Potencial/Cultura), com distribuição de colaboradores por quadrante, clique para detalhamento e filtros por empresa/área do organograma.
  3. **Gráfico Radar (Aranha) 360º**: compara curvas de **Autoavaliação**, **Líderes**, **Liderados** e **Pares** por pilar/competência, destacando automaticamente **Pontos Fortes** e **Blind Spots (Autoavaliação muito divergente da percepção da equipe)**.
  4. **Mapa de Calor por Área / Unidade do Organograma**: identifica quais times performam melhor e quais precisam de apoio de DHO/treinamento.
  5. **Modo Apresentação (Fullscreen Slides) & Exportação Executiva PDF / CSV**: gera um documento executivo limpo, diagramado com gráficos e tabelas, pronto para apresentar à Diretoria sem retrabalho no PowerPoint!

#### `V12-06` — Super-App PWA do Colaborador & Modo Líder (`/portal`)
- Evolução completa do Portal PWA para experiência de aplicativo mobile nativo:
  - **Bottom Navigation Bar** no celular + alternador automático **"Meu Espaço"** ⇄ **"Minha Equipe (Líder)"** (visível automaticamente para qualquer pessoa configurada como líder, co-líder ou interino no Organograma!).
  - **Fluxo Mobile de Solicitação de Férias (Colaborador):**
    - Visualização clara do saldo do período aquisitivo, data limite concessiva e **Simulador CLT inteligente** (valida fracionamento 14+5+5, proíbe início nos 2 dias anteriores a feriado/DSR, permite solicitar abono pecuniário e adiantamento de 13º) + linha do tempo de status (*Solicitado → Aprovado pelo Líder → Programado pelo DP*).
  - **Experiência Mobile de Avaliação 360º (Colaborador & Líder):**
    - Cards limpos com barra de progresso, avaliação por estrelas/escala tátil 1–5, campo de feedback construtivo, salvamento automático de rascunho e selo explícito de confidencialidade (*"Suas respostas são confidenciais e acessíveis exclusivamente à Gerência de RH"*).
  - **Painel Mobile do Líder / Co-Líder ("Minha Equipe"):**
    - **Card de Banco de Horas da Equipe**: lista todos os liderados com saldo atualizado (`+14h 20m` em verde / `-03h 10m` em vermelho), filtro por saldo crítico/vencimento próximo e detalhe do extrato.
    - **Central de Aprovações em 1 Toque**: solicitações de férias (com **Calendário de Cobertura / Alerta de Conflito** mostrando se outro integrante da mesma equipe já estará de férias nas mesmas datas!) e ajustes de ponto.
    - **Radar Diário da Equipe**: quem está em expediente, em férias, afastado ou com pendência de batida hoje.

#### `V12-07` — Diferenciais Estratégicos Sugeridos (Engajamento & Retenção no Super-App)
Sugestões adicionais de altíssimo valor percebido integradas ao DHO e ao PWA:
1. **Termômetro de Clima Semanal (Pulse Check de 1 clique no PWA):** 1 pergunta rápida por semana (*"Como foi sua semana de trabalho?"* 1–5 + comentário opcional 100% anônimo), alimentando um gráfico de tendência de clima por unidade do organograma no painel DHO.
2. **PDI (Plano de Desenvolvimento Individual) & Histórico de 1:1:** após o encerramento de um ciclo 360º, o RH/Líder pode criar metas práticas de desenvolvimento (cursos, mentorias, entregas) com acompanhamento de progresso pelo colaborador no app.
3. **Mural de Reconhecimento (Kudos / Valores):** colaboradores podem enviar reconhecimentos positivos vinculados aos valores da empresa, fortalecendo cultura e visibilidade no DHO.
4. **Liderança Interina Automática:** vinculada ao módulo de férias/afastamentos — quando um líder entra de férias, o RH define o substituto no organograma com data de início e fim, garantindo que nenhuma aprovação de férias ou ponto fique travada.
5. **Crachá Digital Corporativo, Linha do Tempo de Carreira & Compartilhamento de Holerite:** no PWA, o colaborador acessa sua linha do tempo na empresa (admissão, promoções, reajustes, treinamentos), carteira digital com QR Code e botão nativo para compartilhar/baixar holerite e informe de rendimentos em PDF.
6. **Notificações Push (Web Push API) & Alertas Inteligentes:** lembretes no celular para ciclos 360º abertos, resposta de aprovação de férias, vencimento próximo de banco de horas e documentos aguardando assinatura digital.

---

### 4. Checklist de Execução da Fase V12 (Pipeline Sequencial)

```
[V12-01: Migrations 0061/0062 & RBAC] ➔ [V12-02: APIs DHO, Organograma & Líder]
                  ⬇
[V12-03: Organograma Visual Interativo] ➔ [V12-04: Ciclos 360º & Perguntas]
                  ⬇
[V12-05: Resultados 9-Box / Radar / PDF] ➔ [V12-06: Super-App PWA (Colab + Líder)]
                  ⬇
[V12-07: Pulse Clima, PDI, Kudos & Push] ➔ [Homologação, Testes & Deploy VPS]
```

- [x] **V12-01** [Concluído em 01/12/2026] — Migrations `0061_dho_org_chart_and_shared_leadership.sql` (`org_units` com trava anti-ciclo, `org_unit_leaders` com `PRIMARY`/`CO_LEADER`/`INTERIM`, `org_unit_members`, `vacation_schedule_approvals` para política `ANY_LEADER`/`ALL_LEADERS` e funções `get_leader_team_worker_ids` / `get_worker_leaders`) e `0062_dho_evaluation_360_engine.sql` (expansão RBAC `DHO_PEOPLE` com 4 permissões `manage_dho`, `view_dho_results`, `approve_team_vacations`, `view_team_time_bank`; 5 tabelas do motor 360º com sigilo absoluto via RLS `ENABLE`+`FORCE` exclusivo para avaliador próprio ou `view_dho_results`; seed idempotente com 24 perguntas corporativas PT-BR e auditoria T29). Validado com 8/8 testes em `v12-01-dho-migrations.test.ts` e aplicado na VPS Oracle.
- [x] **V12-02** [Concluído em 01/12/2026] — APIs Fastify DHO (`/api/v1/dho/*` em `dhoOrgRoutes.ts` e `dhoEvaluationRoutes.ts`) e Portal do Líder (`/api/v1/leader/*` em `leaderPortalRoutes.ts`) + motor puro determinístico `dhoAnalyticsEngine.ts` (Árvore Organograma Vivo com Liderança Compartilhada, Geração Automática de Matriz 90º/180º/360º, Cálculo Ponderado, Matriz 9-Box, Radar 360º, Blind Spots, Mapa de Calor por Unidade com blindagem server-side `view_dho_results`, Banco de Horas da Equipe, Férias com Alerta de Conflito e Política `ANY_LEADER`/`ALL_LEADERS`, Ajustes de Ponto e Radar Diário). Registradas em `app.ts`, validadas com `12/12` testes (`v12-01` + `v12-02`) e build `@couplerh/api` (`tsc -b`) limpo.
- [x] **V12-03** [Concluído em 01/12/2026] — Novo menu `DHO & Organograma` (`/dho`) no sidebar (`DashboardLayout.tsx`) e roteamento RBAC (`routes/index.tsx`), serviço tipado `dhoService.ts`, hub `DhoHub.tsx` com `<ScrollableTabs />` e controle por permissão (aba Resultados restrita a `view_dho_results`), tela interativa `OrgChartView.tsx` (Árvore Visual com Zoom +/- e conectores, alternância Lista Estruturada, busca com destaque de caminho hierárquico, cards com selo `Co-Liderança`, política de aprovação e headcount acumulado), Drawer lateral via `createPortal` (`OrgUnitDrawer.tsx` para criar subunidades, vincular líderes/co-líderes/interinos com vigência e membros matriciais) e exportador vetorial PNG 2x + PDF executivo paisagem (`orgChartExporter.ts`). Validado com `14/14` testes e `vite build` (3.383 módulos) com 0 erros.
- [x] **V12-04** [Concluído em 01/12/2026] — Telas de Banco de Perguntas (`QuestionBankView.tsx` com KPIs por pilar, filtros por pilar/tipo/público-alvo, CRUD via `createPortal` e botão *"Carregar Modelo (24)"*) e Gestão de Ciclos 360º (`CyclesManagementView.tsx` com assistente em 4 etapas: Parâmetros & Pesos → Snapshot de Perguntas → Geração Automática da Matriz pelo Organograma Vivo com ajuste manual de pares → Revisão & Lançamento, além do Painel de Adesão em Tempo Real por unidade sem expor respostas e transições `OPEN`/`CALIBRATION`/`CLOSED`/`ARCHIVED`). Conectadas em `DhoHub.tsx`, validadas com `14/14` testes e `vite build` (3.385 módulos) limpo.
- [x] **V12-05** [Concluído em 01/12/2026] — Central Executiva de Resultados 360º (`ExecutiveResultsView.tsx`, exclusiva para `view_dho_results`) com KPIs do ciclo, Matriz 9-Box interativa 3×3 clicável por quadrante + Modal de Perfil Individual 360º (`createPortal`), Gráfico Radar 360º vetorial SVG (`Radar360Chart.tsx`) comparando Auto/Líderes/Liderados/Pares com legenda interativa, Detector de Blind Spots (*Ponto Cego* / *Potencial Oculto*), Mapa de Calor por Unidade Organizacional, Feedbacks Qualitativos com aviso de anonimato (`anonymity_shielded`), Modo Apresentação Fullscreen (4 slides com navegação por teclado para Diretoria) e Exportação Executiva PDF + CSV (`dhoReportExporter.ts`). Conectada em `DhoHub.tsx`, validada com `14/14` testes e `vite build` (3.388 módulos) limpo.
- [x] **V12-06** [Concluído em 01/12/2026] — Super-App PWA do Colaborador & Modo Líder (`/portal` em `EmployeePortal.tsx` + `PortalVacationRequestModal.tsx`, `PortalEvaluation360View.tsx`, `PortalLeaderSpaceView.tsx` e endurecimento CLT em `portalRoutes.ts`): Bottom Navigation Bar fixa no mobile, alternador automático **"Meu Espaço" ⇄ "Minha Equipe (Líder)"** com badges de pendências, Solicitação de Férias com Simulador CLT (Art. 134 §1º fracionamento 14+5+5, Art. 134 §3º bloqueio de início nos 2 dias antes de DSR/feriado, Art. 143 abono pecuniário, adiantamento de 13º, linha do tempo *Solicitado → Líder → DP* e correção de status canônico `'REQUESTED'` + roteamento automático `PENDING_LEADER`), Avaliação 360º Mobile (estrelas táteis 1–5, auto-save de rascunho e selo de confidencialidade) e Painel Mobile do Líder (Férias com Alerta de Conflito de Cobertura e política `ANY_LEADER`/`ALL_LEADERS`, Banco de Horas da equipe com extrato detalhado, Ajustes de Ponto e Radar Diário). Builds `@couplerh/api` (`tsc -b`) e `@couplerh/web` (`vite build`, 3.391 módulos) + `14/14` testes aprovados.
- [x] **V12-07** [Concluído em 01/12/2026] — Diferenciais de Engajamento & Retenção: Migration `0063_dho_engagement_climate_pdi_kudos.sql` (`dho_climate_pulses` com anonimato criptográfico SHA-256 sem `worker_id`, `dho_pdi_plans`, `dho_pdi_actions`, `dho_kudos` com RLS `ENABLE`+`FORCE` e T29), APIs `/api/v1/dho/engagement/*` (`dhoEngagementRoutes.ts`), aba completa `Clima & PDI` em `/dho` (`ClimatePdiKudosView.tsx` com evolução 8 semanas, clima por unidade, comentários anônimos, gestão de PDI/1:1 com recálculo de progresso e mural Kudos) e experiência no Super-App PWA (`PortalClimatePulseCard` de 1 clique no Início, aba `Cultura` com Meu PDI + Mural de Kudos e `PortalDigitalBadgeModal` com Crachá Digital QR Code + Trajetória de Carreira). Builds `@couplerh/api` e `@couplerh/web` (3.394 módulos) + testes 100% aprovados.
- [x] **V12-08** [Concluído em 01/12/2026] — Modal Elegante de Parabéns de Aniversário (`BirthdayCelebrationModal.tsx` em `createPortal` `z-[9999]` integrado ao Portal PWA `EmployeePortal.tsx` e ao Painel Web `DashboardLayout.tsx`): Migration `0064_dho_birthday_greetings.sql` (`dho_birthday_dismissals` com `UNIQUE (tenant_id, worker_id, celebration_year)` e RLS `ENABLE`+`FORCE`), helper puro `birthdayHelper.ts` (fuso horário do tenant + tratamento de 29/02 em anos não-bissextos), endpoints `GET /api/v1/dho/engagement/birthday/status` e `POST /api/v1/dho/engagement/birthday/dismiss` + fallback `localStorage` garantindo que, ao clicar em **Obrigado (OK)** ou no **X**, nunca mais reapareça no mesmo ano. Validado com `15/15` testes API (`v12-01` + `v12-02` + `v12-08`), `14/14` testes Web e builds `@couplerh/api` e `@couplerh/web` (3.395 módulos) com 0 erros.


---

## 🔄 FASE V17: Cancelamento Auditado de Férias & Recálculo Posterior
**Status:** `[Concluída em 29/12/2026 — 3/3]`

- [x] **V17-01** Migration `0080_vacation_cancellation_and_sync.sql` (rastreabilidade de cancelamento em `vacation_schedules`, sincronização bidirecional de `vacation_periods` e RPC atômica `cancel_vacation_schedule`).
- [x] **V17-02** API REST (`vacationLifecycleService.ts`, `vacationRoutes.ts`, `portalRoutes.ts`, `leaderPortalRoutes.ts`, `approvalRoutes.ts`, `dataBridgeRoutes.ts`) com `POST /api/v1/vacations/schedules/:id/cancel` e `POST /api/v1/portal/vacations/:id/cancel`.
- [x] **V17-03** Interface Web (`CancelVacationModal.tsx`, `Vacations/List.tsx`, `VacationsTab.tsx`, `Vacations/Wizard.tsx`, `EmployeePortal.tsx`, `vacationService.ts`) e testes (`vacation-lifecycle-unit.test.ts`, `vacationService.test.ts`, `vacation-cancellation.test.ts`).
