-- ==============================================================================
-- Migration 0062: DHO — Motor de Avaliação 360º com Sigilo Blindado & RBAC (V12-01)
-- ==============================================================================
-- 1. Expansão de public.permissions (categoria DHO_PEOPLE) e 4 novas permissões RBAC:
--    manage_dho, view_dho_results, approve_team_vacations, view_team_time_bank
-- 2. Tabelas do Motor 360º:
--    - public.dho_question_bank (Banco de Competências e Perguntas)
--    - public.dho_evaluation_cycles (Ciclos 90º / 180º / 360º com pesos configuráveis)
--    - public.dho_cycle_questions (Snapshot imutável das perguntas do ciclo)
--    - public.dho_evaluation_assignments (Matriz automática gerada pelo Organograma)
--    - public.dho_evaluation_answers (Respostas confidenciais)
-- 3. RLS ENABLE + FORCE com sigilo absoluto server-side (view_dho_results exclusivo RH)
-- 4. Seed inicial idempotente de 24 perguntas corporativas para todos os tenants
-- 5. Auditoria T29 e Grants para couplerh_app
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EVOLUÇÃO DO CATÁLOGO RBAC (Permissões DHO & Liderança)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    FOR v_constraint_name IN
        SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'permissions'
          AND con.contype = 'c'
          AND pg_get_constraintdef(con.oid) LIKE '%category%'
    LOOP
        EXECUTE format('ALTER TABLE public.permissions DROP CONSTRAINT %I', v_constraint_name);
    END LOOP;
END $$;

ALTER TABLE public.permissions
    ADD CONSTRAINT permissions_category_check
    CHECK (category IN (
        'ORGANIZATION', 'COMPENSATION_PAYROLL', 'ACCOUNTING_FISCAL',
        'TIME_TRACKING', 'OCCUPATIONAL_HEALTH_SST', 'GOVERNANCE_SYSTEM',
        'DHO_PEOPLE'
    ));

INSERT INTO public.permissions (name, slug, category, module, description) VALUES
    ('Gerenciar DHO, Organograma e Ciclos 360º', 'manage_dho', 'DHO_PEOPLE', 'DHO & Gestão de Pessoas',
     'Construir organograma vivo, liderança compartilhada, banco de perguntas e abertura/adesão de ciclos 360º'),
    ('Visualizar Resultados Executivos 360º (Sigiloso)', 'view_dho_results', 'DHO_PEOPLE', 'DHO & Gestão de Pessoas',
     'Acesso exclusivo da Gerência de RH aos resultados consolidados, Matriz 9-Box, Radar 360º e respostas confidenciais'),
    ('Aprovar Férias da Equipe', 'approve_team_vacations', 'DHO_PEOPLE', 'DHO & Gestão de Pessoas',
     'Aprovar ou recusar solicitações de férias dos colaboradores vinculados ao líder no organograma'),
    ('Visualizar Banco de Horas da Equipe', 'view_team_time_bank', 'DHO_PEOPLE', 'DHO & Gestão de Pessoas',
     'Consultar saldos e extratos de banco de horas dos colaboradores sob sua liderança no organograma')
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    module = EXCLUDED.module,
    description = EXCLUDED.description;

-- Atribuição padrão aos papéis de sistema:
-- 1.1 tenant_admin (Gerência/Administração da Empresa): recebe todas as 4 permissões DHO
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'tenant_admin'
  AND r.tenant_id IS NULL
  AND p.slug IN ('manage_dho', 'view_dho_results', 'approve_team_vacations', 'view_team_time_bank')
ON CONFLICT DO NOTHING;

-- 1.2 dp_analyst: recebe operação de organograma/ciclos (manage_dho), SEM view_dho_results (sigilo exclusivo Gerente de RH)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'dp_analyst'
  AND r.tenant_id IS NULL
  AND p.slug IN ('manage_dho')
ON CONFLICT DO NOTHING;

-- 1.3 manager: recebe aprovação de férias da equipe e visão de banco de horas da equipe (NUNCA view_dho_results)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.slug = 'manager'
  AND r.tenant_id IS NULL
  AND p.slug IN ('approve_team_vacations', 'view_team_time_bank')
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. BANCO DE PERGUNTAS & COMPETÊNCIAS (public.dho_question_bank)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_question_bank (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    pillar VARCHAR(30) NOT NULL
        CHECK (pillar IN ('PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL')),
    category TEXT NOT NULL,
    question_text TEXT NOT NULL,
    helper_text TEXT,
    answer_type VARCHAR(20) NOT NULL DEFAULT 'SCALE_1_5'
        CHECK (answer_type IN ('SCALE_1_5', 'SCALE_1_10', 'OPEN_TEXT', 'YES_NO')),
    target_audience VARCHAR(20) NOT NULL DEFAULT 'ALL'
        CHECK (target_audience IN ('ALL', 'LEADERS_ONLY', 'NON_LEADERS')),
    weight NUMERIC(5,2) NOT NULL DEFAULT 1.00 CHECK (weight > 0),
    is_required BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_system_template BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dho_question_bank_tenant_pillar
    ON public.dho_question_bank (tenant_id, is_active, pillar);

-- ------------------------------------------------------------------------------
-- 3. CICLOS DE AVALIAÇÃO (public.dho_evaluation_cycles)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_evaluation_cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    cycle_type VARCHAR(10) NOT NULL DEFAULT '360'
        CHECK (cycle_type IN ('90', '180', '360')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    weight_self NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (weight_self >= 0),
    weight_leader NUMERIC(5,2) NOT NULL DEFAULT 45.00 CHECK (weight_leader >= 0),
    weight_subordinate NUMERIC(5,2) NOT NULL DEFAULT 25.00 CHECK (weight_subordinate >= 0),
    weight_peer NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (weight_peer >= 0),
    min_responses_anonymity INT NOT NULL DEFAULT 2 CHECK (min_responses_anonymity >= 1),
    allow_peer_evaluation BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'OPEN', 'CALIBRATION', 'CLOSED', 'ARCHIVED')),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    opened_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_dho_cycle_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_dho_cycles_tenant_status
    ON public.dho_evaluation_cycles (tenant_id, status, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_dho_cycles_company
    ON public.dho_evaluation_cycles (tenant_id, company_id);

-- ------------------------------------------------------------------------------
-- 4. SNAPSHOT IMUTÁVEL DE PERGUNTAS DO CICLO (public.dho_cycle_questions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_cycle_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    cycle_id UUID NOT NULL REFERENCES public.dho_evaluation_cycles(id) ON DELETE CASCADE,
    question_id UUID REFERENCES public.dho_question_bank(id) ON DELETE SET NULL,
    question_text_snapshot TEXT NOT NULL,
    helper_text_snapshot TEXT,
    pillar VARCHAR(30) NOT NULL
        CHECK (pillar IN ('PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL')),
    category_snapshot TEXT NOT NULL,
    answer_type VARCHAR(20) NOT NULL DEFAULT 'SCALE_1_5'
        CHECK (answer_type IN ('SCALE_1_5', 'SCALE_1_10', 'OPEN_TEXT', 'YES_NO')),
    target_relationship VARCHAR(30) NOT NULL DEFAULT 'ALL'
        CHECK (target_relationship IN ('ALL', 'SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER')),
    weight NUMERIC(5,2) NOT NULL DEFAULT 1.00 CHECK (weight > 0),
    is_required BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dho_cycle_questions_cycle
    ON public.dho_cycle_questions (tenant_id, cycle_id, sort_order);

-- ------------------------------------------------------------------------------
-- 5. MATRIZ DE ATRIBUIÇÕES DO CICLO (public.dho_evaluation_assignments)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_evaluation_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    cycle_id UUID NOT NULL REFERENCES public.dho_evaluation_cycles(id) ON DELETE CASCADE,
    evaluator_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    evaluated_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    relationship_type VARCHAR(30) NOT NULL
        CHECK (relationship_type IN ('SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER')),
    org_unit_id UUID REFERENCES public.org_units(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'IN_PROGRESS', 'SUBMITTED', 'EXEMPT')),
    started_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_dho_assignment_cycle_pair
        UNIQUE (cycle_id, evaluator_worker_id, evaluated_worker_id, relationship_type),
    CONSTRAINT chk_dho_assignment_self_consistency CHECK (
        (relationship_type = 'SELF' AND evaluator_worker_id = evaluated_worker_id)
        OR (relationship_type <> 'SELF' AND evaluator_worker_id <> evaluated_worker_id)
    )
);

CREATE INDEX IF NOT EXISTS idx_dho_assignments_cycle_status
    ON public.dho_evaluation_assignments (tenant_id, cycle_id, status);
CREATE INDEX IF NOT EXISTS idx_dho_assignments_evaluator
    ON public.dho_evaluation_assignments (tenant_id, evaluator_worker_id, status);
CREATE INDEX IF NOT EXISTS idx_dho_assignments_evaluated
    ON public.dho_evaluation_assignments (tenant_id, cycle_id, evaluated_worker_id);

-- ------------------------------------------------------------------------------
-- 6. RESPOSTAS CONFIDENCIAIS (public.dho_evaluation_answers)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dho_evaluation_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    assignment_id UUID NOT NULL REFERENCES public.dho_evaluation_assignments(id) ON DELETE CASCADE,
    cycle_question_id UUID NOT NULL REFERENCES public.dho_cycle_questions(id) ON DELETE CASCADE,
    score_value NUMERIC(5,2),
    text_answer TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_dho_answer_assignment_question UNIQUE (assignment_id, cycle_question_id),
    CONSTRAINT chk_dho_answer_not_empty CHECK (score_value IS NOT NULL OR (text_answer IS NOT NULL AND LENGTH(TRIM(text_answer)) > 0))
);

CREATE INDEX IF NOT EXISTS idx_dho_answers_assignment
    ON public.dho_evaluation_answers (tenant_id, assignment_id);
CREATE INDEX IF NOT EXISTS idx_dho_answers_question
    ON public.dho_evaluation_answers (tenant_id, cycle_question_id);

-- ------------------------------------------------------------------------------
-- 7. SEGURANÇA & SIGILO ABSOLUTO SERVER-SIDE (RLS ENABLE + FORCE)
-- ------------------------------------------------------------------------------
ALTER TABLE public.dho_question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_question_bank FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_evaluation_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_evaluation_cycles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_cycle_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_cycle_questions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_evaluation_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_evaluation_assignments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.dho_evaluation_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dho_evaluation_answers FORCE ROW LEVEL SECURITY;

-- 7.1 Banco de Perguntas
DROP POLICY IF EXISTS dho_question_bank_select ON public.dho_question_bank;
CREATE POLICY dho_question_bank_select ON public.dho_question_bank
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_question_bank_write ON public.dho_question_bank;
CREATE POLICY dho_question_bank_write ON public.dho_question_bank
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    );

-- 7.2 Ciclos de Avaliação
DROP POLICY IF EXISTS dho_cycles_select ON public.dho_evaluation_cycles;
CREATE POLICY dho_cycles_select ON public.dho_evaluation_cycles
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_cycles_write ON public.dho_evaluation_cycles;
CREATE POLICY dho_cycles_write ON public.dho_evaluation_cycles
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    );

-- 7.3 Perguntas do Ciclo
DROP POLICY IF EXISTS dho_cycle_questions_select ON public.dho_cycle_questions;
CREATE POLICY dho_cycle_questions_select ON public.dho_cycle_questions
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS dho_cycle_questions_write ON public.dho_cycle_questions;
CREATE POLICY dho_cycle_questions_write ON public.dho_cycle_questions
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    );

-- 7.4 Atribuições da Matriz (O avaliado NUNCA lista quem o avalia!)
DROP POLICY IF EXISTS dho_assignments_select ON public.dho_evaluation_assignments;
CREATE POLICY dho_assignments_select ON public.dho_evaluation_assignments
    FOR SELECT
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            evaluator_worker_id = public.current_app_worker_id()
            OR public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'view_dho_results')
        )
    );

DROP POLICY IF EXISTS dho_assignments_insert ON public.dho_evaluation_assignments;
CREATE POLICY dho_assignments_insert ON public.dho_evaluation_assignments
    FOR INSERT
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    );

DROP POLICY IF EXISTS dho_assignments_update ON public.dho_evaluation_assignments;
CREATE POLICY dho_assignments_update ON public.dho_evaluation_assignments
    FOR UPDATE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            evaluator_worker_id = public.current_app_worker_id()
            OR public.has_permission(tenant_id, 'manage_dho')
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            evaluator_worker_id = public.current_app_worker_id()
            OR public.has_permission(tenant_id, 'manage_dho')
        )
    );

DROP POLICY IF EXISTS dho_assignments_delete ON public.dho_evaluation_assignments;
CREATE POLICY dho_assignments_delete ON public.dho_evaluation_assignments
    FOR DELETE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND public.has_permission(tenant_id, 'manage_dho')
    );

-- 7.5 Respostas Confidenciais (BLINDAGEM ABSOLUTA DE SIGILO)
-- SELECT: EXCLUSIVAMENTE o próprio avaliador OU Gerência de RH (view_dho_results)
DROP POLICY IF EXISTS dho_answers_select_confidential ON public.dho_evaluation_answers;
CREATE POLICY dho_answers_select_confidential ON public.dho_evaluation_answers
    FOR SELECT
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'view_dho_results')
            OR EXISTS (
                SELECT 1
                FROM public.dho_evaluation_assignments a
                WHERE a.id = dho_evaluation_answers.assignment_id
                  AND a.tenant_id = dho_evaluation_answers.tenant_id
                  AND a.evaluator_worker_id = public.current_app_worker_id()
            )
        )
    );

-- INSERT/UPDATE/DELETE: SOMENTE o próprio avaliador enquanto o ciclo está OPEN e a avaliação não foi submetida
DROP POLICY IF EXISTS dho_answers_insert_self_only ON public.dho_evaluation_answers;
CREATE POLICY dho_answers_insert_self_only ON public.dho_evaluation_answers
    FOR INSERT
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND EXISTS (
            SELECT 1
            FROM public.dho_evaluation_assignments a
            JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
            WHERE a.id = dho_evaluation_answers.assignment_id
              AND a.tenant_id = dho_evaluation_answers.tenant_id
              AND a.evaluator_worker_id = public.current_app_worker_id()
              AND a.status IN ('PENDING', 'IN_PROGRESS')
              AND c.status = 'OPEN'
        )
    );

DROP POLICY IF EXISTS dho_answers_update_self_only ON public.dho_evaluation_answers;
CREATE POLICY dho_answers_update_self_only ON public.dho_evaluation_answers
    FOR UPDATE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND EXISTS (
            SELECT 1
            FROM public.dho_evaluation_assignments a
            JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
            WHERE a.id = dho_evaluation_answers.assignment_id
              AND a.tenant_id = dho_evaluation_answers.tenant_id
              AND a.evaluator_worker_id = public.current_app_worker_id()
              AND a.status IN ('PENDING', 'IN_PROGRESS')
              AND c.status = 'OPEN'
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND EXISTS (
            SELECT 1
            FROM public.dho_evaluation_assignments a
            JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
            WHERE a.id = dho_evaluation_answers.assignment_id
              AND a.tenant_id = dho_evaluation_answers.tenant_id
              AND a.evaluator_worker_id = public.current_app_worker_id()
              AND a.status IN ('PENDING', 'IN_PROGRESS')
              AND c.status = 'OPEN'
        )
    );

DROP POLICY IF EXISTS dho_answers_delete_self_only ON public.dho_evaluation_answers;
CREATE POLICY dho_answers_delete_self_only ON public.dho_evaluation_answers
    FOR DELETE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND EXISTS (
            SELECT 1
            FROM public.dho_evaluation_assignments a
            JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
            WHERE a.id = dho_evaluation_answers.assignment_id
              AND a.tenant_id = dho_evaluation_answers.tenant_id
              AND a.evaluator_worker_id = public.current_app_worker_id()
              AND a.status IN ('PENDING', 'IN_PROGRESS')
              AND c.status = 'OPEN'
        )
    );

-- ------------------------------------------------------------------------------
-- 8. SEED IDEMPOTENTE DO BANCO DE PERGUNTAS (24 Perguntas Corporativas PT-BR)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_default_dho_questions_for_tenant(p_tenant_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_inserted INT := 0;
BEGIN
    IF p_tenant_id IS NULL THEN
        RETURN 0;
    END IF;

    -- Só popula se o tenant ainda não tiver perguntas template do sistema
    IF EXISTS (
        SELECT 1 FROM public.dho_question_bank
        WHERE tenant_id = p_tenant_id AND is_system_template = TRUE
    ) THEN
        RETURN 0;
    END IF;

    INSERT INTO public.dho_question_bank (
        tenant_id, pillar, category, question_text, helper_text,
        answer_type, target_audience, weight, is_required, is_active, is_system_template
    ) VALUES
    -- PILAR 1: DESEMPENHO / ENTREGA (5 perguntas)
    (p_tenant_id, 'PERFORMANCE', 'Qualidade de Entrega',
     'Entrega suas atividades com alto padrão de qualidade, precisão e baixo índice de retrabalho?',
     'Considere a consistência das entregas nos últimos 6 meses.', 'SCALE_1_5', 'ALL', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'PERFORMANCE', 'Cumprimento de Prazos',
     'Cumpre os prazos combinados e sinaliza riscos com antecedência quando há imprevistos?',
     'Avalie previsibilidade, organização e comprometimento com acordos.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'PERFORMANCE', 'Foco em Resultados',
     'Direciona seus esforços para prioridades que realmente geram impacto positivo para a área e para a empresa?',
     'Considere a capacidade de distinguir urgência de relevância.', 'SCALE_1_5', 'ALL', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'PERFORMANCE', 'Autonomia e Produtividade',
     'Executa suas responsabilidades com autonomia adequada ao cargo, mantendo ritmo produtivo sustentável?',
     'Avalie o grau de independência e gestão do próprio tempo.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),
    (p_tenant_id, 'PERFORMANCE', 'Orientação ao Cliente',
     'Compreende as necessidades dos clientes internos ou externos e busca soluções práticas e ágeis?',
     'Considere postura resolutiva e clareza no atendimento.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),

    -- PILAR 2: POTENCIAL & EVOLUÇÃO (5 perguntas)
    (p_tenant_id, 'POTENTIAL', 'Aprendizado Contínuo',
     'Demonstra curiosidade ativa para aprender novas habilidades, ferramentas e aplicar conhecimentos na rotina?',
     'Avalie a velocidade de absorção e aplicação prática de novidades.', 'SCALE_1_5', 'ALL', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'POTENTIAL', 'Adaptabilidade a Mudanças',
     'Lida de forma construtiva com mudanças de cenário, novas prioridades e ambientes dinâmicos?',
     'Considere resiliência e flexibilidade diante de ajustes de rota.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'POTENTIAL', 'Visão Sistêmica',
     'Enxerga como o seu trabalho impacta outras áreas e propõe melhorias além do escopo imediato?',
     'Avalie maturidade para conectar processos entre departamentos.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'POTENTIAL', 'Resolução de Problemas Complexos',
     'Analisa causas-raiz com método e propõe soluções estruturadas diante de desafios inéditos?',
     'Considere pensamento crítico e tomada de decisão baseada em dados.', 'SCALE_1_5', 'ALL', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'POTENTIAL', 'Abertura a Feedback',
     'Recebe feedbacks com maturidade emocional e transforma orientações em evolução visível?',
     'Avalie receptividade e mudança concreta de comportamento.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),

    -- PILAR 3: CULTURA & COLABORAÇÃO (5 perguntas)
    (p_tenant_id, 'CULTURE', 'Trabalho em Equipe',
     'Colabora ativamente com colegas, compartilha conhecimento e contribui para um ambiente de confiança?',
     'Considere cooperação genuína no dia a dia da unidade.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'CULTURE', 'Comunicação Clara e Respeitosa',
     'Comunica-se de forma objetiva, empática e transparente com pares, líderes e demais áreas?',
     'Avalie clareza verbal, escrita e escuta ativa.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),
    (p_tenant_id, 'CULTURE', 'Ética e Integridade',
     'Age com ética, respeito às normas internas, confidencialidade e coerência entre discurso e prática?',
     'Considere aderência aos valores e políticas da organização.', 'SCALE_1_5', 'ALL', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'CULTURE', 'Senso de Dono (Accountability)',
     'Assume responsabilidade pelos resultados, reconhece erros com transparência e atua para corrigi-los?',
     'Avalie protagonismo sem transferência de culpa.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'CULTURE', 'Inteligência Emocional',
     'Mantém equilíbrio e postura profissional mesmo em períodos de pressão ou conflito?',
     'Considere autocontrole e mediação saudável de divergências.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),

    -- PILAR 4: LIDERANÇA (5 perguntas — Exclusivas para Líderes / Co-Líderes)
    (p_tenant_id, 'LEADERSHIP', 'Clareza de Direcionamento',
     'Define metas, prioridades e expectativas claras para a equipe, garantindo alinhamento estratégico?',
     'Aplicável à avaliação de líderes, co-líderes e gestores.', 'SCALE_1_5', 'LEADERS_ONLY', 1.30, TRUE, TRUE, TRUE),
    (p_tenant_id, 'LEADERSHIP', 'Feedback e Desenvolvimento',
     'Oferece feedbacks frequentes, construtivos e apoia ativamente o desenvolvimento profissional dos liderados?',
     'Considere acompanhamentos 1:1, delegação e mentoria.', 'SCALE_1_5', 'LEADERS_ONLY', 1.30, TRUE, TRUE, TRUE),
    (p_tenant_id, 'LEADERSHIP', 'Segurança Psicológica e Escuta',
     'Cria um ambiente seguro onde a equipe se sente à vontade para opinar, errar aprendendo e trazer alertas?',
     'Avalie abertura ao diálogo e respeito às opiniões divergentes.', 'SCALE_1_5', 'LEADERS_ONLY', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'LEADERSHIP', 'Gestão Justa e Alinhamento entre Líderes',
     'Atua com justiça nas decisões, reconhece méritos e mantém alinhamento consistente com pares e co-líderes?',
     'Considere coerência nas diretrizes e gestão de conflitos.', 'SCALE_1_5', 'LEADERS_ONLY', 1.20, TRUE, TRUE, TRUE),
    (p_tenant_id, 'LEADERSHIP', 'Gestão de Recursos e Carga de Trabalho',
     'Distribui demandas de forma equilibrada, remove bloqueios e zela pela saúde e produtividade do time?',
     'Avalie prevenção de sobrecarga e remoção de gargalos.', 'SCALE_1_5', 'LEADERS_ONLY', 1.00, TRUE, TRUE, TRUE),

    -- PILAR 5: DOMÍNIO TÉCNICO (2 perguntas)
    (p_tenant_id, 'TECHNICAL', 'Conhecimento Técnico da Função',
     'Domina os processos, ferramentas e requisitos técnicos necessários para o excelente exercício da função?',
     'Considere profundidade técnica compatível com a senioridade.', 'SCALE_1_5', 'ALL', 1.10, TRUE, TRUE, TRUE),
    (p_tenant_id, 'TECHNICAL', 'Melhoria Contínua e Inovação',
     'Identifica gargalos operacionais e sugere melhorias práticas que elevam eficiência ou reduzem custos?',
     'Avalie iniciativa para otimizar rotinas e padrões.', 'SCALE_1_5', 'ALL', 1.00, TRUE, TRUE, TRUE),

    -- PERGUNTAS ABERTAS QUALITATIVAS (2 perguntas)
    (p_tenant_id, 'CULTURE', 'Pontos Fortes (Qualitativo)',
     'Quais são os principais pontos fortes desta pessoa que devem ser mantidos e potencializados?',
     'Escreva exemplos objetivos observados no período. Resposta confidencial visível apenas ao RH.', 'OPEN_TEXT', 'ALL', 1.00, FALSE, TRUE, TRUE),
    (p_tenant_id, 'POTENTIAL', 'Oportunidades de Desenvolvimento (Qualitativo)',
     'Quais comportamentos, habilidades ou entregas representam as maiores oportunidades de evolução para o próximo ciclo?',
     'Seja construtivo e específico para apoiar o PDI. Resposta confidencial visível apenas ao RH.', 'OPEN_TEXT', 'ALL', 1.00, FALSE, TRUE, TRUE);

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    RETURN v_inserted;
END;
$$;

-- Executa seed inicial para todos os tenants ativos existentes
DO $$
DECLARE
    v_tenant RECORD;
BEGIN
    FOR v_tenant IN SELECT id FROM public.tenants WHERE deleted_at IS NULL LOOP
        PERFORM public.seed_default_dho_questions_for_tenant(v_tenant.id);
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 9. AUDITORIA IMUTÁVEL (T29) E GRANTS PARA couplerh_app
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_question_bank') THEN
        CREATE TRIGGER trg_audit_dho_question_bank
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_question_bank
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_evaluation_cycles') THEN
        CREATE TRIGGER trg_audit_dho_evaluation_cycles
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_evaluation_cycles
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_cycle_questions') THEN
        CREATE TRIGGER trg_audit_dho_cycle_questions
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_cycle_questions
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_evaluation_assignments') THEN
        CREATE TRIGGER trg_audit_dho_evaluation_assignments
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_evaluation_assignments
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_dho_evaluation_answers') THEN
        CREATE TRIGGER trg_audit_dho_evaluation_answers
            AFTER INSERT OR UPDATE OR DELETE ON public.dho_evaluation_answers
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_question_bank TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_evaluation_cycles TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_cycle_questions TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_evaluation_assignments TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_evaluation_answers TO couplerh_app;
        GRANT EXECUTE ON FUNCTION public.seed_default_dho_questions_for_tenant(UUID) TO couplerh_app;
    END IF;
END $$;
