-- ==============================================================================
-- Migration 0061: DHO — Organograma Vivo & Liderança Compartilhada (FASE V12-01)
-- ==============================================================================
-- 1. Tabela public.org_units (Árvore hierárquica recursiva com trava anti-ciclo)
-- 2. Tabela public.org_unit_leaders (Liderança Compartilhada: PRIMARY / CO_LEADER / INTERIM)
-- 3. Tabela public.org_unit_members (Alocação de colaboradores com suporte matricial)
-- 4. Tabela public.vacation_schedule_approvals + colunas de workflow em vacation_schedules
-- 5. Funções SQL server-side: get_leader_team_worker_ids() e get_worker_leaders()
-- 6. RLS ENABLE + FORCE, Auditoria T29 e Grants para couplerh_app
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. UNIDADES DO ORGANOGRAMA (public.org_units)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.org_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    parent_unit_id UUID REFERENCES public.org_units(id) ON DELETE SET NULL,
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    code VARCHAR(50),
    description TEXT,
    unit_type VARCHAR(30) NOT NULL DEFAULT 'AREA'
        CHECK (unit_type IN ('COMPANY', 'BOARD', 'DIRECTORATE', 'MANAGEMENT', 'AREA', 'SQUAD', 'TEAM')),
    approval_policy VARCHAR(20) NOT NULL DEFAULT 'ANY_LEADER'
        CHECK (approval_policy IN ('ANY_LEADER', 'ALL_LEADERS')),
    color_hex VARCHAR(20) NOT NULL DEFAULT '#3366ff',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_org_units_not_self_parent CHECK (parent_unit_id IS NULL OR parent_unit_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_org_units_tenant_active
    ON public.org_units (tenant_id, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_org_units_tenant_parent
    ON public.org_units (tenant_id, parent_unit_id);
CREATE INDEX IF NOT EXISTS idx_org_units_company
    ON public.org_units (tenant_id, company_id);

-- Trava anti-ciclo hierárquico (impede A -> B -> A)
CREATE OR REPLACE FUNCTION public.fn_prevent_org_unit_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_has_cycle BOOLEAN := FALSE;
BEGIN
    IF NEW.parent_unit_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF NEW.parent_unit_id = NEW.id THEN
        RAISE EXCEPTION 'Uma unidade organizacional nao pode ser subordinada a si mesma.';
    END IF;

    -- Verifica se o tenant do pai coincide com o tenant do filho
    IF NOT EXISTS (
        SELECT 1 FROM public.org_units p
        WHERE p.id = NEW.parent_unit_id AND p.tenant_id = NEW.tenant_id
    ) THEN
        RAISE EXCEPTION 'Unidade superior (parent_unit_id) invalida ou pertencente a outro tenant.';
    END IF;

    -- Detecta ciclo subindo pelos ancestrais a partir do novo pai
    WITH RECURSIVE ancestors AS (
        SELECT id, parent_unit_id, 1 AS depth
        FROM public.org_units
        WHERE id = NEW.parent_unit_id
        UNION ALL
        SELECT u.id, u.parent_unit_id, a.depth + 1
        FROM public.org_units u
        JOIN ancestors a ON a.parent_unit_id = u.id
        WHERE a.depth < 50
    )
    SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = NEW.id) INTO v_has_cycle;

    IF v_has_cycle THEN
        RAISE EXCEPTION 'Hierarquia invalida: operacao criaria referencia circular no organograma.';
    END IF;

    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_org_unit_cycle ON public.org_units;
CREATE TRIGGER trg_prevent_org_unit_cycle
    BEFORE INSERT OR UPDATE OF parent_unit_id ON public.org_units
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_org_unit_cycle();

-- ------------------------------------------------------------------------------
-- 2. LÍDERES DAS UNIDADES (public.org_unit_leaders — Liderança Compartilhada)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.org_unit_leaders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    org_unit_id UUID NOT NULL REFERENCES public.org_units(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    leadership_type VARCHAR(20) NOT NULL DEFAULT 'PRIMARY'
        CHECK (leadership_type IN ('PRIMARY', 'CO_LEADER', 'INTERIM')),
    can_approve_vacations BOOLEAN NOT NULL DEFAULT TRUE,
    can_approve_time_adjustments BOOLEAN NOT NULL DEFAULT TRUE,
    can_view_time_bank BOOLEAN NOT NULL DEFAULT TRUE,
    valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
    valid_until DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_org_unit_leader UNIQUE (org_unit_id, worker_id),
    CONSTRAINT chk_org_unit_leader_dates CHECK (valid_until IS NULL OR valid_until >= valid_from)
);

CREATE INDEX IF NOT EXISTS idx_org_unit_leaders_tenant_unit
    ON public.org_unit_leaders (tenant_id, org_unit_id);
CREATE INDEX IF NOT EXISTS idx_org_unit_leaders_tenant_worker
    ON public.org_unit_leaders (tenant_id, worker_id);
CREATE INDEX IF NOT EXISTS idx_org_unit_leaders_validity
    ON public.org_unit_leaders (tenant_id, valid_from, valid_until);

-- ------------------------------------------------------------------------------
-- 3. MEMBROS DAS UNIDADES (public.org_unit_members)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.org_unit_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    org_unit_id UUID NOT NULL REFERENCES public.org_units(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
    is_primary_unit BOOLEAN NOT NULL DEFAULT TRUE,
    role_label TEXT,
    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_org_unit_member UNIQUE (org_unit_id, worker_id)
);

CREATE INDEX IF NOT EXISTS idx_org_unit_members_tenant_unit
    ON public.org_unit_members (tenant_id, org_unit_id);
CREATE INDEX IF NOT EXISTS idx_org_unit_members_tenant_worker
    ON public.org_unit_members (tenant_id, worker_id);

-- ------------------------------------------------------------------------------
-- 4. WORKFLOW DE APROVAÇÃO MULTI-LÍDER DE FÉRIAS (ANY_LEADER / ALL_LEADERS)
-- ------------------------------------------------------------------------------
ALTER TABLE public.vacation_schedules
    ADD COLUMN IF NOT EXISTS requested_by_worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS leader_status VARCHAR(25) NOT NULL DEFAULT 'NOT_REQUIRED'
        CHECK (leader_status IN ('NOT_REQUIRED', 'PENDING_LEADER', 'APPROVED_BY_LEADER', 'REJECTED_BY_LEADER')),
    ADD COLUMN IF NOT EXISTS leader_decision_notes TEXT,
    ADD COLUMN IF NOT EXISTS leader_decided_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS employee_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_vacation_schedules_leader_status
    ON public.vacation_schedules (tenant_id, leader_status, start_date);

CREATE TABLE IF NOT EXISTS public.vacation_schedule_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    vacation_schedule_id UUID NOT NULL REFERENCES public.vacation_schedules(id) ON DELETE CASCADE,
    org_unit_id UUID REFERENCES public.org_units(id) ON DELETE SET NULL,
    leader_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
    notes TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_vacation_schedule_leader_decision UNIQUE (vacation_schedule_id, leader_worker_id)
);

CREATE INDEX IF NOT EXISTS idx_vacation_approvals_schedule
    ON public.vacation_schedule_approvals (tenant_id, vacation_schedule_id);
CREATE INDEX IF NOT EXISTS idx_vacation_approvals_leader
    ON public.vacation_schedule_approvals (tenant_id, leader_worker_id);

-- ------------------------------------------------------------------------------
-- 5. FUNÇÕES SQL SERVER-SIDE DO ORGANOGRAMA (Liderança Compartilhada & Interina)
-- ------------------------------------------------------------------------------

-- 5.1 Retorna todos os liderados de um líder (com suporte a liderança compartilhada,
--     vigência interina e profundidade direta ou recursiva indireta)
CREATE OR REPLACE FUNCTION public.get_leader_team_worker_ids(
    p_leader_worker_id UUID,
    p_include_indirect BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    worker_id UUID,
    org_unit_id UUID,
    org_unit_name TEXT,
    depth INT,
    leadership_type VARCHAR(20)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH RECURSIVE leader_units AS (
        -- Unidades lideradas diretamente pelo trabalhador na data atual
        SELECT
            u.id AS unit_id,
            u.name AS unit_name,
            0 AS depth,
            l.leadership_type,
            u.tenant_id,
            ARRAY[u.id] AS visited_path
        FROM public.org_unit_leaders l
        JOIN public.org_units u ON u.id = l.org_unit_id
        WHERE l.worker_id = p_leader_worker_id
          AND u.is_active = TRUE
          AND (public.current_app_tenant_id() IS NULL OR u.tenant_id = public.current_app_tenant_id())
          AND l.valid_from <= CURRENT_DATE
          AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE)

        UNION ALL

        -- Subunidades (quando p_include_indirect = TRUE)
        SELECT
            child.id AS unit_id,
            child.name AS unit_name,
            lu.depth + 1 AS depth,
            lu.leadership_type,
            child.tenant_id,
            lu.visited_path || child.id
        FROM public.org_units child
        JOIN leader_units lu ON child.parent_unit_id = lu.unit_id
        WHERE p_include_indirect = TRUE
          AND child.is_active = TRUE
          AND child.tenant_id = lu.tenant_id
          AND NOT (child.id = ANY(lu.visited_path))
          AND lu.depth < 25
    ),
    direct_sub_unit_leaders AS (
        -- Líderes de subunidades imediatamente filhas reportam-se aos líderes da unidade superior
        SELECT
            sl.worker_id,
            child.id AS org_unit_id,
            child.name AS org_unit_name,
            1 AS depth,
            lu.leadership_type
        FROM leader_units lu
        JOIN public.org_units child
          ON child.parent_unit_id = lu.unit_id
         AND child.is_active = TRUE
         AND child.tenant_id = lu.tenant_id
        JOIN public.org_unit_leaders sl
          ON sl.org_unit_id = child.id
         AND sl.valid_from <= CURRENT_DATE
         AND (sl.valid_until IS NULL OR sl.valid_until >= CURRENT_DATE)
        WHERE lu.depth = 0
          AND sl.worker_id <> p_leader_worker_id
    ),
    unit_members AS (
        -- Membros das unidades lideradas (diretas ou indiretas)
        SELECT
            m.worker_id,
            lu.unit_id AS org_unit_id,
            lu.unit_name AS org_unit_name,
            lu.depth,
            lu.leadership_type
        FROM leader_units lu
        JOIN public.org_unit_members m
          ON m.org_unit_id = lu.unit_id
         AND m.tenant_id = lu.tenant_id
        WHERE m.worker_id <> p_leader_worker_id
    ),
    sub_unit_leaders_indirect AS (
        -- Líderes de todas as subunidades quando modo indireto estiver ativo
        SELECT
            sl.worker_id,
            lu.unit_id AS org_unit_id,
            lu.unit_name AS org_unit_name,
            lu.depth,
            lu.leadership_type
        FROM leader_units lu
        JOIN public.org_unit_leaders sl
          ON sl.org_unit_id = lu.unit_id
         AND sl.valid_from <= CURRENT_DATE
         AND (sl.valid_until IS NULL OR sl.valid_until >= CURRENT_DATE)
        WHERE p_include_indirect = TRUE
          AND lu.depth > 0
          AND sl.worker_id <> p_leader_worker_id
    ),
    combined AS (
        SELECT * FROM unit_members
        UNION ALL
        SELECT * FROM direct_sub_unit_leaders
        UNION ALL
        SELECT * FROM sub_unit_leaders_indirect
    )
    SELECT DISTINCT ON (c.worker_id)
        c.worker_id,
        c.org_unit_id,
        c.org_unit_name,
        c.depth,
        c.leadership_type
    FROM combined c
    ORDER BY c.worker_id, c.depth ASC;
$$;

-- 5.2 Retorna todos os líderes ativos de um colaborador (considerando Co-Liderança,
--     Liderança Interina e escalonamento para unidade pai quando o colaborador é líder)
CREATE OR REPLACE FUNCTION public.get_worker_leaders(
    p_worker_id UUID
)
RETURNS TABLE (
    leader_worker_id UUID,
    org_unit_id UUID,
    org_unit_name TEXT,
    leadership_type VARCHAR(20),
    approval_policy VARCHAR(20),
    can_approve_vacations BOOLEAN,
    can_approve_time_adjustments BOOLEAN,
    can_view_time_bank BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH member_leaders AS (
        -- Líderes das unidades onde o colaborador é membro (excluindo o próprio colaborador)
        SELECT
            l.worker_id AS leader_worker_id,
            u.id AS org_unit_id,
            u.name AS org_unit_name,
            l.leadership_type,
            u.approval_policy,
            l.can_approve_vacations,
            l.can_approve_time_adjustments,
            l.can_view_time_bank,
            CASE WHEN m.is_primary_unit THEN 0 ELSE 1 END AS prio
        FROM public.org_unit_members m
        JOIN public.org_units u ON u.id = m.org_unit_id AND u.is_active = TRUE
        JOIN public.org_unit_leaders l ON l.org_unit_id = u.id
        WHERE m.worker_id = p_worker_id
          AND l.worker_id <> p_worker_id
          AND (public.current_app_tenant_id() IS NULL OR u.tenant_id = public.current_app_tenant_id())
          AND l.valid_from <= CURRENT_DATE
          AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE)
    ),
    parent_leaders_for_unit_leaders AS (
        -- Se o colaborador é líder de uma unidade, seus líderes são os líderes da unidade superior (parent_unit_id)
        SELECT
            pl.worker_id AS leader_worker_id,
            pu.id AS org_unit_id,
            pu.name AS org_unit_name,
            pl.leadership_type,
            pu.approval_policy,
            pl.can_approve_vacations,
            pl.can_approve_time_adjustments,
            pl.can_view_time_bank,
            2 AS prio
        FROM public.org_unit_leaders own_l
        JOIN public.org_units own_u ON own_u.id = own_l.org_unit_id AND own_u.is_active = TRUE
        JOIN public.org_units pu ON pu.id = own_u.parent_unit_id AND pu.is_active = TRUE
        JOIN public.org_unit_leaders pl ON pl.org_unit_id = pu.id
        WHERE own_l.worker_id = p_worker_id
          AND pl.worker_id <> p_worker_id
          AND (public.current_app_tenant_id() IS NULL OR pu.tenant_id = public.current_app_tenant_id())
          AND own_l.valid_from <= CURRENT_DATE
          AND (own_l.valid_until IS NULL OR own_l.valid_until >= CURRENT_DATE)
          AND pl.valid_from <= CURRENT_DATE
          AND (pl.valid_until IS NULL OR pl.valid_until >= CURRENT_DATE)
    ),
    all_leaders AS (
        SELECT * FROM member_leaders
        UNION ALL
        SELECT * FROM parent_leaders_for_unit_leaders
    )
    SELECT DISTINCT ON (al.leader_worker_id, al.org_unit_id)
        al.leader_worker_id,
        al.org_unit_id,
        al.org_unit_name,
        al.leadership_type,
        al.approval_policy,
        al.can_approve_vacations,
        al.can_approve_time_adjustments,
        al.can_view_time_bank
    FROM all_leaders al
    ORDER BY al.leader_worker_id, al.org_unit_id, al.prio ASC;
$$;

-- ------------------------------------------------------------------------------
-- 6. RLS (ENABLE + FORCE), AUDITORIA T29 E GRANTS
-- ------------------------------------------------------------------------------
ALTER TABLE public.org_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_units FORCE ROW LEVEL SECURITY;

ALTER TABLE public.org_unit_leaders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_unit_leaders FORCE ROW LEVEL SECURITY;

ALTER TABLE public.org_unit_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_unit_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.vacation_schedule_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vacation_schedule_approvals FORCE ROW LEVEL SECURITY;

-- Policies: isolamento estrito por tenant + escrita protegida
DROP POLICY IF EXISTS org_units_tenant_select ON public.org_units;
CREATE POLICY org_units_tenant_select ON public.org_units
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS org_units_tenant_write ON public.org_units;
CREATE POLICY org_units_tenant_write ON public.org_units
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    );

DROP POLICY IF EXISTS org_unit_leaders_tenant_select ON public.org_unit_leaders;
CREATE POLICY org_unit_leaders_tenant_select ON public.org_unit_leaders
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS org_unit_leaders_tenant_write ON public.org_unit_leaders;
CREATE POLICY org_unit_leaders_tenant_write ON public.org_unit_leaders
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    );

DROP POLICY IF EXISTS org_unit_members_tenant_select ON public.org_unit_members;
CREATE POLICY org_unit_members_tenant_select ON public.org_unit_members
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id());

DROP POLICY IF EXISTS org_unit_members_tenant_write ON public.org_unit_members;
CREATE POLICY org_unit_members_tenant_write ON public.org_unit_members
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.has_permission(tenant_id, 'manage_dho')
            OR public.has_permission(tenant_id, 'manage_org_structure')
        )
    );

DROP POLICY IF EXISTS vacation_schedule_approvals_tenant_policy ON public.vacation_schedule_approvals;
CREATE POLICY vacation_schedule_approvals_tenant_policy ON public.vacation_schedule_approvals
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id())
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            leader_worker_id = public.current_app_worker_id()
            OR public.has_permission(tenant_id, 'manage_vacations')
            OR public.has_permission(tenant_id, 'approve_team_vacations')
        )
    );

-- Triggers de auditoria imutável (T29)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_org_units') THEN
        CREATE TRIGGER trg_audit_org_units
            AFTER INSERT OR UPDATE OR DELETE ON public.org_units
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_org_unit_leaders') THEN
        CREATE TRIGGER trg_audit_org_unit_leaders
            AFTER INSERT OR UPDATE OR DELETE ON public.org_unit_leaders
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_org_unit_members') THEN
        CREATE TRIGGER trg_audit_org_unit_members
            AFTER INSERT OR UPDATE OR DELETE ON public.org_unit_members
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.triggers WHERE trigger_name = 'trg_audit_vacation_schedule_approvals') THEN
        CREATE TRIGGER trg_audit_vacation_schedule_approvals
            AFTER INSERT OR UPDATE OR DELETE ON public.vacation_schedule_approvals
            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();
    END IF;
END $$;

-- Grants para role restrita couplerh_app
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_units TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_unit_leaders TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_unit_members TO couplerh_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.vacation_schedule_approvals TO couplerh_app;
        GRANT EXECUTE ON FUNCTION public.get_leader_team_worker_ids(UUID, BOOLEAN) TO couplerh_app;
        GRANT EXECUTE ON FUNCTION public.get_worker_leaders(UUID) TO couplerh_app;
    END IF;
END $$;
