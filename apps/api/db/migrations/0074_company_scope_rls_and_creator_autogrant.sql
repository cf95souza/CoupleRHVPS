-- ==============================================================================
-- Migration 0074: Limitador de Visão por Empresas (Scope COMPANY + Auto-Grant + RLS Hardening)
-- ==============================================================================
-- Garante que usuários com scope_mode = 'RESTRICTED' (ex.: sócios) visualizem e
-- operem exclusivamente as empresas atribuídas em public.tenant_user_scopes e as
-- novas empresas que eles próprios criarem (concedidas automaticamente ao criador,
-- enquanto administradores com scope_mode = 'ALL' continuam vendo tudo).
-- ==============================================================================

-- 1. Auditoria de criador na tabela public.companies
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_companies_created_by ON public.companies(created_by);

-- 2. Trigger BEFORE INSERT em public.companies:
--    Registra created_by e auto-concede acesso ('COMPANY') em tenant_user_scopes
--    quando o criador possui scope_mode = 'RESTRICTED', garantindo que inclusive
--    INSERT ... RETURNING * passe imediatamente pela política SELECT RLS.
CREATE OR REPLACE FUNCTION public.fn_companies_before_insert_autogrant_scope()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := public.current_app_user_id();
    v_tenant_user_id UUID;
    v_scope_mode TEXT;
BEGIN
    IF NEW.id IS NULL THEN
        NEW.id := gen_random_uuid();
    END IF;

    IF v_user_id IS NULL THEN
        RETURN NEW;
    END IF;

    NEW.created_by := COALESCE(NEW.created_by, v_user_id);

    SELECT tu.id, COALESCE(tu.scope_mode, 'ALL')
    INTO v_tenant_user_id, v_scope_mode
    FROM public.tenant_users tu
    WHERE tu.user_id = v_user_id
      AND tu.tenant_id = NEW.tenant_id
      AND tu.is_active = TRUE
    LIMIT 1;

    IF v_tenant_user_id IS NOT NULL AND v_scope_mode = 'RESTRICTED' THEN
        INSERT INTO public.tenant_user_scopes (
            tenant_id,
            tenant_user_id,
            scope_type,
            scope_target_id,
            can_view_salary,
            can_view_medical
        )
        VALUES (
            NEW.tenant_id,
            v_tenant_user_id,
            'COMPANY',
            NEW.id,
            TRUE,
            TRUE
        )
        ON CONFLICT (tenant_user_id, scope_type, scope_target_id) DO NOTHING;

        -- Torna a empresa recém-criada visível imediatamente mesmo durante INSERT ... RETURNING
        -- (antes do snapshot STABLE de RLS enxergar a linha inserida em tenant_user_scopes).
        PERFORM set_config(
            'app.newly_created_companies',
            COALESCE(NULLIF(current_setting('app.newly_created_companies', true), ''), '') || ',' || NEW.id::text,
            true
        );
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_companies_autogrant_creator_scope ON public.companies;
CREATE TRIGGER trg_companies_autogrant_creator_scope
    BEFORE INSERT ON public.companies
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_companies_before_insert_autogrant_scope();

-- 3. Correção em public.can_access_contract(p_tenant_id, p_contract_id):
--    Se scope_mode = 'RESTRICTED' e NÃO existir nenhuma linha em tenant_user_scopes,
--    deve retornar FALSE (antes caía no RETURN TRUE final).
CREATE OR REPLACE FUNCTION public.can_access_contract(p_tenant_id UUID, p_contract_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := public.current_app_user_id();
    v_role TEXT;
    v_scope_mode TEXT;
    v_user_worker_id UUID;
    v_is_active BOOLEAN;
    v_worker_id UUID;
    v_company_id UUID;
    v_establishment_id UUID;
    v_department_id UUID;
    v_sector_id UUID;
    v_cost_center_id UUID;
    v_workplace_id UUID;
    v_manager_worker_id UUID;
    v_is_confidential BOOLEAN;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT
        tu.role,
        COALESCE(tu.scope_mode, 'ALL'),
        COALESCE(tu.worker_id, (SELECT w.id FROM public.workers w WHERE w.user_id = v_user_id AND w.tenant_id = p_tenant_id LIMIT 1)),
        tu.is_active AND u.is_active
    INTO
        v_role,
        v_scope_mode,
        v_user_worker_id,
        v_is_active
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id
    WHERE tu.user_id = v_user_id
      AND tu.tenant_id = p_tenant_id
      AND u.deleted_at IS NULL;

    IF NOT FOUND OR NOT COALESCE(v_is_active, FALSE) THEN
        RETURN FALSE;
    END IF;

    IF v_role = 'system_admin' THEN
        RETURN TRUE;
    END IF;

    IF v_scope_mode = 'ALL' THEN
        IF EXISTS (
            SELECT 1 FROM public.contracts c
            WHERE c.id = p_contract_id AND c.tenant_id = p_tenant_id AND c.is_confidential_payroll = TRUE
        ) THEN
            RETURN public.has_permission(p_tenant_id, 'view_executive_payroll');
        END IF;
        RETURN TRUE;
    END IF;

    SELECT
        c.worker_id, c.company_id, c.establishment_id, c.department_id,
        c.sector_id, c.cost_center_id, c.workplace_id, c.manager_worker_id,
        COALESCE(c.is_confidential_payroll, FALSE)
    INTO
        v_worker_id, v_company_id, v_establishment_id, v_department_id,
        v_sector_id, v_cost_center_id, v_workplace_id, v_manager_worker_id,
        v_is_confidential
    FROM public.contracts c
    WHERE c.id = p_contract_id AND c.tenant_id = p_tenant_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF v_is_confidential THEN
        IF NOT public.has_permission(p_tenant_id, 'view_executive_payroll') THEN
            RETURN FALSE;
        END IF;
    END IF;

    IF v_scope_mode = 'SELF_ONLY' THEN
        RETURN v_user_worker_id IS NOT NULL AND v_worker_id = v_user_worker_id;
    END IF;

    IF v_scope_mode = 'OWN_TEAM' THEN
        IF v_user_worker_id IS NULL THEN
            RETURN FALSE;
        END IF;

        IF v_worker_id = v_user_worker_id OR v_manager_worker_id = v_user_worker_id THEN
            RETURN TRUE;
        END IF;

        IF v_department_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.departments d
            WHERE d.id = v_department_id AND d.manager_worker_id = v_user_worker_id
        ) THEN
            RETURN TRUE;
        END IF;

        IF v_sector_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.sectors s
            WHERE s.id = v_sector_id AND s.manager_worker_id = v_user_worker_id
        ) THEN
            RETURN TRUE;
        END IF;

        RETURN FALSE;
    END IF;

    IF v_scope_mode = 'RESTRICTED' THEN
        -- Se RESTRICTED não possui nenhum escopo concedido ainda, bloqueia tudo
        IF NOT EXISTS (
            SELECT 1
            FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
        ) THEN
            RETURN FALSE;
        END IF;

        -- Filtro COMPANY
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'COMPANY'
        ) THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'COMPANY' AND tus.scope_target_id = v_company_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        -- Filtro ESTABLISHMENT
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'ESTABLISHMENT'
        ) THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'ESTABLISHMENT' AND tus.scope_target_id = v_establishment_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        -- Filtro DEPARTMENT
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'DEPARTMENT'
        ) THEN
            IF v_department_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'DEPARTMENT' AND tus.scope_target_id = v_department_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        -- Filtro SECTOR
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'SECTOR'
        ) THEN
            IF v_sector_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'SECTOR' AND tus.scope_target_id = v_sector_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        -- Filtro COST_CENTER
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'COST_CENTER'
        ) THEN
            IF v_cost_center_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'COST_CENTER' AND tus.scope_target_id = v_cost_center_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        -- Filtro WORKPLACE
        IF EXISTS (
            SELECT 1 FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id AND tus.scope_type = 'WORKPLACE'
        ) THEN
            IF v_workplace_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.tenant_user_scopes tus
                JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
                WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
                  AND tus.scope_type = 'WORKPLACE' AND tus.scope_target_id = v_workplace_id
            ) THEN
                RETURN FALSE;
            END IF;
        END IF;

        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$;

-- 4. Função oficial public.can_access_company(p_tenant_id, p_company_id)
CREATE OR REPLACE FUNCTION public.can_access_company(p_tenant_id UUID, p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := public.current_app_user_id();
    v_tenant_user_id UUID;
    v_role TEXT;
    v_scope_mode TEXT;
    v_user_worker_id UUID;
    v_is_active BOOLEAN;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT
        tu.id,
        tu.role,
        COALESCE(tu.scope_mode, 'ALL'),
        COALESCE(tu.worker_id, (SELECT w.id FROM public.workers w WHERE w.user_id = v_user_id AND w.tenant_id = p_tenant_id LIMIT 1)),
        tu.is_active AND u.is_active
    INTO
        v_tenant_user_id,
        v_role,
        v_scope_mode,
        v_user_worker_id,
        v_is_active
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id
    WHERE tu.user_id = v_user_id
      AND tu.tenant_id = p_tenant_id
      AND u.deleted_at IS NULL;

    IF NOT FOUND OR NOT COALESCE(v_is_active, FALSE) THEN
        RETURN FALSE;
    END IF;

    IF v_role = 'system_admin' OR v_scope_mode = 'ALL' THEN
        RETURN TRUE;
    END IF;

    IF p_company_id IS NULL THEN
        RETURN FALSE;
    END IF;

    IF v_scope_mode = 'RESTRICTED' THEN
        -- Acesso explícito via scope_type = 'COMPANY'
        IF EXISTS (
            SELECT 1
            FROM public.tenant_user_scopes tus
            WHERE tus.tenant_user_id = v_tenant_user_id
              AND tus.tenant_id = p_tenant_id
              AND tus.scope_type = 'COMPANY'
              AND tus.scope_target_id = p_company_id
        ) THEN
            RETURN TRUE;
        END IF;

        -- Se não houver escopo COMPANY explícito, infere empresa apenas a partir de sub-escopos granulares
        IF NOT EXISTS (
            SELECT 1
            FROM public.tenant_user_scopes tus
            WHERE tus.tenant_user_id = v_tenant_user_id
              AND tus.tenant_id = p_tenant_id
              AND tus.scope_type = 'COMPANY'
        ) THEN
            RETURN (
                EXISTS (
                    SELECT 1 FROM public.tenant_user_scopes tus
                    JOIN public.establishments e ON e.id = tus.scope_target_id AND e.tenant_id = p_tenant_id
                    WHERE tus.tenant_user_id = v_tenant_user_id AND tus.scope_type = 'ESTABLISHMENT' AND e.company_id = p_company_id
                )
                OR EXISTS (
                    SELECT 1 FROM public.tenant_user_scopes tus
                    JOIN public.departments d ON d.id = tus.scope_target_id AND d.tenant_id = p_tenant_id
                    WHERE tus.tenant_user_id = v_tenant_user_id AND tus.scope_type = 'DEPARTMENT' AND d.company_id = p_company_id
                )
                OR EXISTS (
                    SELECT 1 FROM public.tenant_user_scopes tus
                    JOIN public.sectors s ON s.id = tus.scope_target_id AND s.tenant_id = p_tenant_id
                    WHERE tus.tenant_user_id = v_tenant_user_id AND tus.scope_type = 'SECTOR' AND s.company_id = p_company_id
                )
                OR EXISTS (
                    SELECT 1 FROM public.tenant_user_scopes tus
                    JOIN public.cost_centers cc ON cc.id = tus.scope_target_id AND cc.tenant_id = p_tenant_id
                    WHERE tus.tenant_user_id = v_tenant_user_id AND tus.scope_type = 'COST_CENTER' AND cc.company_id = p_company_id
                )
                OR EXISTS (
                    SELECT 1 FROM public.tenant_user_scopes tus
                    JOIN public.workplaces wp ON wp.id = tus.scope_target_id AND wp.tenant_id = p_tenant_id
                    WHERE tus.tenant_user_id = v_tenant_user_id AND tus.scope_type = 'WORKPLACE' AND wp.company_id = p_company_id
                )
            );
        END IF;

        RETURN FALSE;
    END IF;

    IF v_scope_mode IN ('SELF_ONLY', 'OWN_TEAM') THEN
        IF v_user_worker_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.workers w
            WHERE w.id = v_user_worker_id
              AND w.tenant_id = p_tenant_id
              AND w.company_id = p_company_id
        ) THEN
            RETURN TRUE;
        END IF;

        RETURN EXISTS (
            SELECT 1
            FROM public.contracts c
            WHERE c.tenant_id = p_tenant_id
              AND c.company_id = p_company_id
              AND public.can_access_contract(p_tenant_id, c.id)
        );
    END IF;

    RETURN FALSE;
END;
$$;

-- 5. Função oficial public.can_access_worker(p_tenant_id, p_worker_id)
CREATE OR REPLACE FUNCTION public.can_access_worker(p_tenant_id UUID, p_worker_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := public.current_app_user_id();
    v_role TEXT;
    v_scope_mode TEXT;
    v_user_worker_id UUID;
    v_is_active BOOLEAN;
    v_w_company_id UUID;
    v_w_user_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT
        tu.role,
        COALESCE(tu.scope_mode, 'ALL'),
        COALESCE(tu.worker_id, (SELECT w.id FROM public.workers w WHERE w.user_id = v_user_id AND w.tenant_id = p_tenant_id LIMIT 1)),
        tu.is_active AND u.is_active
    INTO
        v_role,
        v_scope_mode,
        v_user_worker_id,
        v_is_active
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id
    WHERE tu.user_id = v_user_id
      AND tu.tenant_id = p_tenant_id
      AND u.deleted_at IS NULL;

    IF NOT FOUND OR NOT COALESCE(v_is_active, FALSE) THEN
        RETURN FALSE;
    END IF;

    IF v_role = 'system_admin' OR v_scope_mode = 'ALL' THEN
        RETURN TRUE;
    END IF;

    SELECT w.company_id, w.user_id
    INTO v_w_company_id, v_w_user_id
    FROM public.workers w
    WHERE w.id = p_worker_id
      AND w.tenant_id = p_tenant_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF v_scope_mode = 'RESTRICTED' THEN
        IF v_w_company_id IS NOT NULL AND public.can_access_company(p_tenant_id, v_w_company_id) THEN
            RETURN TRUE;
        END IF;

        RETURN EXISTS (
            SELECT 1 FROM public.contracts c
            WHERE c.tenant_id = p_tenant_id
              AND c.worker_id = p_worker_id
              AND public.can_access_contract(p_tenant_id, c.id)
        );
    END IF;

    IF v_scope_mode IN ('SELF_ONLY', 'OWN_TEAM') THEN
        RETURN (
            (v_user_worker_id IS NOT NULL AND p_worker_id = v_user_worker_id)
            OR (v_w_user_id IS NOT NULL AND v_w_user_id = v_user_id)
            OR EXISTS (
                SELECT 1 FROM public.contracts c
                WHERE c.tenant_id = p_tenant_id
                  AND c.worker_id = p_worker_id
                  AND public.can_access_contract(p_tenant_id, c.id)
            )
        );
    END IF;

    RETURN FALSE;
END;
$$;

-- 6. Blindagem anti-escalada em update_tenant_user_access e filtro em list_tenant_users_with_profiles
CREATE OR REPLACE FUNCTION public.update_tenant_user_access(
    p_tenant_user_id UUID,
    p_role TEXT,
    p_worker_id UUID DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_role_id UUID DEFAULT NULL,
    p_scope_mode TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := public.current_app_user_id();
    v_target_tenant_id UUID;
    v_target_user_id UUID;
    v_target_role TEXT;
    v_target_role_id UUID;
    v_target_scope_mode TEXT;
    v_caller_actual_role TEXT;
    v_caller_scope_mode TEXT;
    v_caller_tu_id UUID;
    v_caller_active BOOLEAN;
    v_resolved_role_id UUID;
    v_resolved_role_slug TEXT;
    v_effective_scope_mode TEXT;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Acesso nao autorizado: usuario nao autenticado.' USING ERRCODE = '42501';
    END IF;

    SELECT tenant_id, user_id, role, role_id, COALESCE(scope_mode, 'ALL')
    INTO v_target_tenant_id, v_target_user_id, v_target_role, v_target_role_id, v_target_scope_mode
    FROM public.tenant_users
    WHERE id = p_tenant_user_id;

    IF v_target_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Usuario do tenant nao encontrado.' USING ERRCODE = 'P0002';
    END IF;

    SELECT tu.id, tu.role, COALESCE(tu.scope_mode, 'ALL'), tu.is_active
    INTO v_caller_tu_id, v_caller_actual_role, v_caller_scope_mode, v_caller_active
    FROM public.tenant_users tu
    WHERE tu.user_id = v_caller_id AND tu.tenant_id = v_target_tenant_id;

    IF v_caller_active IS NULL OR NOT v_caller_active THEN
        RAISE EXCEPTION 'Acesso negado: sua conta ou vinculo com a empresa esta inativo.' USING ERRCODE = '42501';
    END IF;

    IF v_caller_actual_role NOT IN ('system_admin', 'tenant_admin') THEN
        RAISE EXCEPTION 'Acesso negado: Perfil % nao possui permissao para gerenciar usuarios ou alterar acessos.', COALESCE(v_caller_actual_role, 'Sem Perfil') USING ERRCODE = '42501';
    END IF;

    IF p_role_id IS NOT NULL THEN
        SELECT r.id, r.slug
        INTO v_resolved_role_id, v_resolved_role_slug
        FROM public.roles r
        WHERE r.id = p_role_id
          AND (r.tenant_id = v_target_tenant_id OR (r.is_system = TRUE AND r.tenant_id IS NULL))
        LIMIT 1;

        IF v_resolved_role_id IS NULL THEN
            RAISE EXCEPTION 'Perfil de acesso (role_id) nao encontrado nesta organizacao.' USING ERRCODE = '22023';
        END IF;
    ELSE
        SELECT r.id, r.slug
        INTO v_resolved_role_id, v_resolved_role_slug
        FROM public.roles r
        WHERE r.slug = p_role
          AND (r.tenant_id = v_target_tenant_id OR (r.is_system = TRUE AND r.tenant_id IS NULL))
        ORDER BY (r.tenant_id IS NOT NULL) DESC
        LIMIT 1;

        IF v_resolved_role_slug IS NULL THEN
            IF p_role IN ('system_admin', 'tenant_admin', 'dp_analyst', 'manager', 'accountant', 'employee', 'sst_specialist', 'auditor') THEN
                v_resolved_role_slug := p_role;
            ELSE
                RAISE EXCEPTION 'Papel de acesso invalido: %', p_role USING ERRCODE = '22023';
            END IF;
        END IF;
    END IF;

    IF v_resolved_role_slug = 'system_admin' AND v_caller_actual_role != 'system_admin' THEN
        RAISE EXCEPTION 'Escalada de privilegio bloqueada: Apenas administradores do sistema podem conceder o perfil system_admin.' USING ERRCODE = '42501';
    END IF;

    IF v_target_role = 'system_admin' AND v_caller_actual_role != 'system_admin' THEN
        RAISE EXCEPTION 'Operacao proibida: Apenas administradores do sistema podem alterar o perfil de outro system_admin.' USING ERRCODE = '42501';
    END IF;

    IF v_caller_id = v_target_user_id AND (v_resolved_role_slug != v_target_role OR p_is_active = FALSE) THEN
        RAISE EXCEPTION 'Operacao proibida: Um administrador nao pode desativar ou rebaixar seu proprio acesso.' USING ERRCODE = '42501';
    END IF;

    v_effective_scope_mode := COALESCE(p_scope_mode, v_target_scope_mode, 'ALL');
    IF v_effective_scope_mode NOT IN ('ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY') THEN
        RAISE EXCEPTION 'Modo de escopo invalido: %', v_effective_scope_mode USING ERRCODE = '22023';
    END IF;

    -- Bloqueio de escalada de escopo: operador com escopo restrito não pode promover a ALL nem editar usuário ALL
    IF v_caller_actual_role != 'system_admin' AND v_caller_scope_mode != 'ALL' THEN
        IF v_target_scope_mode = 'ALL' AND p_tenant_user_id != v_caller_tu_id THEN
            RAISE EXCEPTION 'Escalada de privilegio bloqueada: Usuario com visao restrita nao pode alterar acessos de usuario com visao global.' USING ERRCODE = '42501';
        END IF;
        IF v_effective_scope_mode = 'ALL' THEN
            RAISE EXCEPTION 'Escalada de privilegio bloqueada: Usuario com visao restrita nao pode conceder escopo global (ALL).' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF p_worker_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.workers WHERE id = p_worker_id AND tenant_id = v_target_tenant_id) THEN
            RAISE EXCEPTION 'Colaborador selecionado nao pertence a esta empresa/tenant.' USING ERRCODE = '23503';
        END IF;
        IF v_caller_actual_role != 'system_admin' AND v_caller_scope_mode != 'ALL' AND NOT public.can_access_worker(v_target_tenant_id, p_worker_id) THEN
            RAISE EXCEPTION 'Acesso negado: Colaborador fora das suas empresas autorizadas.' USING ERRCODE = '42501';
        END IF;
    END IF;

    UPDATE public.tenant_users SET
        role = v_resolved_role_slug,
        role_id = v_resolved_role_id,
        worker_id = p_worker_id,
        scope_mode = v_effective_scope_mode,
        is_active = p_is_active,
        updated_at = NOW()
    WHERE id = p_tenant_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'tenant_user_id', p_tenant_user_id,
        'role', v_resolved_role_slug,
        'role_id', v_resolved_role_id,
        'worker_id', p_worker_id,
        'scope_mode', v_effective_scope_mode,
        'is_active', p_is_active,
        'updated_at', NOW()
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.list_tenant_users_with_profiles()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID := public.current_app_tenant_id();
    v_user_id UUID := public.current_app_user_id();
    v_caller_role TEXT;
    v_caller_scope_mode TEXT;
    v_caller_tu_id UUID;
    v_result JSONB;
BEGIN
    IF v_tenant_id IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    IF v_user_id IS NOT NULL THEN
        SELECT tu.id, tu.role, COALESCE(tu.scope_mode, 'ALL')
        INTO v_caller_tu_id, v_caller_role, v_caller_scope_mode
        FROM public.tenant_users tu
        WHERE tu.user_id = v_user_id AND tu.tenant_id = v_tenant_id
        LIMIT 1;
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'tenant_user_id', tu.id,
                'user_id', tu.user_id,
                'tenant_id', tu.tenant_id,
                'role', COALESCE(tu.role, 'employee'),
                'role_id', tu.role_id,
                'role_name', COALESCE(r.name, tu.role, 'Colaborador'),
                'worker_id', tu.worker_id,
                'worker_name', w.full_name,
                'worker_cpf', w.cpf,
                'full_name', COALESCE(u.full_name, w.full_name, 'Usuário do Sistema'),
                'email', COALESCE(u.email::text, ''),
                'scope_mode', COALESCE(tu.scope_mode, 'ALL'),
                'is_active', COALESCE(tu.is_active, true),
                'created_at', tu.created_at,
                'company_ids', COALESCE((
                    SELECT jsonb_agg(tus.scope_target_id)
                    FROM public.tenant_user_scopes tus
                    WHERE tus.tenant_user_id = tu.id
                      AND tus.scope_type = 'COMPANY'
                ), '[]'::jsonb)
            )
            ORDER BY COALESCE(u.full_name, w.full_name, u.email::text) ASC
        ),
        '[]'::jsonb
    )
    INTO v_result
    FROM public.tenant_users tu
    JOIN public.users u ON u.id = tu.user_id AND u.deleted_at IS NULL
    LEFT JOIN public.roles r ON r.id = tu.role_id
    LEFT JOIN public.workers w ON w.id = tu.worker_id
    WHERE tu.tenant_id = v_tenant_id
      AND (
          v_user_id IS NULL
          OR v_caller_role = 'system_admin'
          OR COALESCE(v_caller_scope_mode, 'ALL') = 'ALL'
          OR tu.id = v_caller_tu_id
          OR (
              COALESCE(tu.scope_mode, 'ALL') != 'ALL'
              AND tu.role != 'system_admin'
              AND (
                  (tu.worker_id IS NOT NULL AND public.can_access_worker(v_tenant_id, tu.worker_id))
                  OR EXISTS (
                      SELECT 1
                      FROM public.tenant_user_scopes tus_t
                      JOIN public.tenant_user_scopes tus_c
                        ON tus_c.tenant_user_id = v_caller_tu_id
                       AND tus_c.scope_type = tus_t.scope_type
                       AND tus_c.scope_target_id = tus_t.scope_target_id
                      WHERE tus_t.tenant_user_id = tu.id
                  )
              )
          )
      );

    RETURN v_result;
END;
$$;

-- 7. Atualização das Políticas RLS para isolamento real por empresa e contrato

-- 7.1 companies
DROP POLICY IF EXISTS tenant_isolation_policy ON public.companies;
DROP POLICY IF EXISTS companies_select_policy ON public.companies;
DROP POLICY IF EXISTS companies_insert_policy ON public.companies;
DROP POLICY IF EXISTS companies_update_policy ON public.companies;
DROP POLICY IF EXISTS companies_delete_policy ON public.companies;

CREATE POLICY companies_select_policy ON public.companies
    FOR SELECT
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR public.can_access_company(tenant_id, id)
            OR (
                created_by = public.current_app_user_id()
                AND POSITION(id::text IN COALESCE(current_setting('app.newly_created_companies', true), '')) > 0
            )
        )
    );

CREATE POLICY companies_insert_policy ON public.companies
    FOR INSERT
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR public.has_permission(tenant_id, 'manage_companies')
        )
    );

CREATE POLICY companies_update_policy ON public.companies
    FOR UPDATE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.has_permission(tenant_id, 'manage_companies') AND public.can_access_company(tenant_id, id))
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.has_permission(tenant_id, 'manage_companies') AND public.can_access_company(tenant_id, id))
        )
    );

CREATE POLICY companies_delete_policy ON public.companies
    FOR DELETE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.has_permission(tenant_id, 'manage_companies') AND public.can_access_company(tenant_id, id))
        )
    );

-- 7.2 Tabelas organizacionais e operacionais diretamente ligadas a company_id
DROP POLICY IF EXISTS tenant_isolation_policy ON public.establishments;
DROP POLICY IF EXISTS establishments_company_scope_policy ON public.establishments;
CREATE POLICY establishments_company_scope_policy ON public.establishments
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.departments;
DROP POLICY IF EXISTS departments_company_scope_policy ON public.departments;
CREATE POLICY departments_company_scope_policy ON public.departments
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.sectors;
DROP POLICY IF EXISTS sectors_company_scope_policy ON public.sectors;
CREATE POLICY sectors_company_scope_policy ON public.sectors
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.cost_centers;
DROP POLICY IF EXISTS cost_centers_company_scope_policy ON public.cost_centers;
CREATE POLICY cost_centers_company_scope_policy ON public.cost_centers
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.positions;
DROP POLICY IF EXISTS positions_company_scope_policy ON public.positions;
CREATE POLICY positions_company_scope_policy ON public.positions
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.workplaces;
DROP POLICY IF EXISTS workplaces_company_scope_policy ON public.workplaces;
CREATE POLICY workplaces_company_scope_policy ON public.workplaces
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_periods;
DROP POLICY IF EXISTS payroll_periods_company_scope_policy ON public.payroll_periods;
CREATE POLICY payroll_periods_company_scope_policy ON public.payroll_periods
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_company_taxes;
DROP POLICY IF EXISTS payroll_company_taxes_company_scope_policy ON public.payroll_company_taxes;
CREATE POLICY payroll_company_taxes_company_scope_policy ON public.payroll_company_taxes
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS afd_files_isolation_policy ON public.afd_files;
CREATE POLICY afd_files_isolation_policy ON public.afd_files
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS cnab_remittances_isolation_policy ON public.cnab_remittances;
CREATE POLICY cnab_remittances_isolation_policy ON public.cnab_remittances
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS cnab_return_imports_isolation_policy ON public.cnab_return_imports;
CREATE POLICY cnab_return_imports_isolation_policy ON public.cnab_return_imports
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tax_reconciliation_isolation_policy ON public.tax_reconciliation_snapshots;
CREATE POLICY tax_reconciliation_isolation_policy ON public.tax_reconciliation_snapshots
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.time_devices;
DROP POLICY IF EXISTS time_devices_company_scope_policy ON public.time_devices;
CREATE POLICY time_devices_company_scope_policy ON public.time_devices
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS accounting_batches_isolation_policy ON public.accounting_export_batches;
CREATE POLICY accounting_batches_isolation_policy ON public.accounting_export_batches
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS benefit_import_batches_isolation_policy ON public.benefit_import_batches;
CREATE POLICY benefit_import_batches_isolation_policy ON public.benefit_import_batches
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_admission_invites ON public.admission_invites;
CREATE POLICY tenant_isolation_admission_invites ON public.admission_invites
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

-- 7.3 Políticas que combinavam has_permission(...) sem interseção com empresa
DROP POLICY IF EXISTS collective_vacation_batches_isolation_policy ON public.collective_vacation_batches;
CREATE POLICY collective_vacation_batches_isolation_policy ON public.collective_vacation_batches
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND (public.has_permission(tenant_id, 'view_vacations') OR public.has_permission(tenant_id, 'manage_vacations'))
            )
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND public.has_permission(tenant_id, 'manage_vacations')
            )
        )
    );

DROP POLICY IF EXISTS retroactive_adjustments_isolation_policy ON public.retroactive_adjustments;
CREATE POLICY retroactive_adjustments_isolation_policy ON public.retroactive_adjustments
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND (public.has_permission(tenant_id, 'view_payslips') OR public.has_permission(tenant_id, 'calculate_payroll'))
            )
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND public.has_permission(tenant_id, 'calculate_payroll')
            )
        )
    );

DROP POLICY IF EXISTS accounting_provisions_ledger_isolation_policy ON public.accounting_provisions_ledger;
CREATE POLICY accounting_provisions_ledger_isolation_policy ON public.accounting_provisions_ledger
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND (
                    public.has_permission(tenant_id, 'view_payroll_accounting')
                    OR public.has_permission(tenant_id, 'calculate_payroll')
                    OR (contract_id IS NOT NULL AND public.can_access_contract(tenant_id, contract_id))
                )
            )
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND (public.has_permission(tenant_id, 'view_payroll_accounting') OR public.has_permission(tenant_id, 'calculate_payroll'))
            )
        )
    );

DROP POLICY IF EXISTS payroll_calc_jobs_select_policy ON public.payroll_calculation_jobs;
DROP POLICY IF EXISTS payroll_calc_jobs_insert_policy ON public.payroll_calculation_jobs;
DROP POLICY IF EXISTS payroll_calc_jobs_update_policy ON public.payroll_calculation_jobs;
DROP POLICY IF EXISTS payroll_calc_jobs_delete_policy ON public.payroll_calculation_jobs;

CREATE POLICY payroll_calc_jobs_select_policy ON public.payroll_calculation_jobs
    FOR SELECT
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_company(tenant_id, company_id)
                AND (public.has_permission(tenant_id, 'calculate_payroll') OR public.has_permission(tenant_id, 'view_payslips'))
            )
        )
    );

CREATE POLICY payroll_calc_jobs_insert_policy ON public.payroll_calculation_jobs
    FOR INSERT
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'calculate_payroll'))
        )
    );

CREATE POLICY payroll_calc_jobs_update_policy ON public.payroll_calculation_jobs
    FOR UPDATE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'calculate_payroll'))
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'calculate_payroll'))
        )
    );

CREATE POLICY payroll_calc_jobs_delete_policy ON public.payroll_calculation_jobs
    FOR DELETE
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'calculate_payroll'))
        )
    );

-- eSocial (escopo de empresa + manage_esocial)
DROP POLICY IF EXISTS esocial_batches_rls_policy ON public.esocial_batches;
CREATE POLICY esocial_batches_rls_policy ON public.esocial_batches
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))));

DROP POLICY IF EXISTS esocial_certificates_rls_policy ON public.esocial_certificates;
CREATE POLICY esocial_certificates_rls_policy ON public.esocial_certificates
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))));

DROP POLICY IF EXISTS esocial_events_rls_policy ON public.esocial_events;
CREATE POLICY esocial_events_rls_policy ON public.esocial_events
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))));

DROP POLICY IF EXISTS esocial_homologation_cycles_rls_policy ON public.esocial_homologation_cycles;
CREATE POLICY esocial_homologation_cycles_rls_policy ON public.esocial_homologation_cycles
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))));

DROP POLICY IF EXISTS esocial_totalizers_rls_policy ON public.esocial_totalizers;
CREATE POLICY esocial_totalizers_rls_policy ON public.esocial_totalizers
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_esocial'))));

-- 7.4 Catálogos compartilháveis (NULL company_id legível por todos do tenant, escrita apenas na própria empresa ou por escopo ALL)
DROP POLICY IF EXISTS tenant_isolation_policy ON public.contract_types;
DROP POLICY IF EXISTS contract_types_select_policy ON public.contract_types;
DROP POLICY IF EXISTS contract_types_write_policy ON public.contract_types;
DROP POLICY IF EXISTS contract_types_update_policy ON public.contract_types;
DROP POLICY IF EXISTS contract_types_delete_policy ON public.contract_types;
CREATE POLICY contract_types_select_policy ON public.contract_types
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY contract_types_write_policy ON public.contract_types
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY contract_types_update_policy ON public.contract_types
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY contract_types_delete_policy ON public.contract_types
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.work_shifts;
DROP POLICY IF EXISTS work_shifts_select_policy ON public.work_shifts;
DROP POLICY IF EXISTS work_shifts_insert_policy ON public.work_shifts;
DROP POLICY IF EXISTS work_shifts_update_policy ON public.work_shifts;
DROP POLICY IF EXISTS work_shifts_delete_policy ON public.work_shifts;
CREATE POLICY work_shifts_select_policy ON public.work_shifts
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY work_shifts_insert_policy ON public.work_shifts
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY work_shifts_update_policy ON public.work_shifts
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY work_shifts_delete_policy ON public.work_shifts
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS document_templates_isolation_policy ON public.document_templates;
DROP POLICY IF EXISTS document_templates_select_policy ON public.document_templates;
DROP POLICY IF EXISTS document_templates_insert_policy ON public.document_templates;
DROP POLICY IF EXISTS document_templates_update_policy ON public.document_templates;
DROP POLICY IF EXISTS document_templates_delete_policy ON public.document_templates;
CREATE POLICY document_templates_select_policy ON public.document_templates
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY document_templates_insert_policy ON public.document_templates
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY document_templates_update_policy ON public.document_templates
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY document_templates_delete_policy ON public.document_templates
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS accounting_rules_isolation_policy ON public.accounting_mapping_rules;
DROP POLICY IF EXISTS accounting_rules_select_policy ON public.accounting_mapping_rules;
DROP POLICY IF EXISTS accounting_rules_insert_policy ON public.accounting_mapping_rules;
DROP POLICY IF EXISTS accounting_rules_update_policy ON public.accounting_mapping_rules;
DROP POLICY IF EXISTS accounting_rules_delete_policy ON public.accounting_mapping_rules;
CREATE POLICY accounting_rules_select_policy ON public.accounting_mapping_rules
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY accounting_rules_insert_policy ON public.accounting_mapping_rules
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY accounting_rules_update_policy ON public.accounting_mapping_rules
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY accounting_rules_delete_policy ON public.accounting_mapping_rules
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_company(tenant_id, company_id)));

DROP POLICY IF EXISTS org_units_tenant_select ON public.org_units;
DROP POLICY IF EXISTS org_units_tenant_write ON public.org_units;
CREATE POLICY org_units_tenant_select ON public.org_units
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY org_units_tenant_write ON public.org_units
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (public.has_permission(tenant_id, 'manage_dho') OR public.has_permission(tenant_id, 'manage_org_structure')))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (public.has_permission(tenant_id, 'manage_dho') OR public.has_permission(tenant_id, 'manage_org_structure')))));

DROP POLICY IF EXISTS dho_cycles_select ON public.dho_evaluation_cycles;
DROP POLICY IF EXISTS dho_cycles_write ON public.dho_evaluation_cycles;
CREATE POLICY dho_cycles_select ON public.dho_evaluation_cycles
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR company_id IS NULL OR public.can_access_company(tenant_id, company_id)));
CREATE POLICY dho_cycles_write ON public.dho_evaluation_cycles
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_dho'))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.has_permission(tenant_id, 'manage_dho'))));

-- 7.5 Workers e tabelas filhas de colaborador/contrato
DROP POLICY IF EXISTS tenant_isolation_policy ON public.workers;
DROP POLICY IF EXISTS workers_select_policy ON public.workers;
DROP POLICY IF EXISTS workers_insert_policy ON public.workers;
DROP POLICY IF EXISTS workers_update_policy ON public.workers;
DROP POLICY IF EXISTS workers_delete_policy ON public.workers;
CREATE POLICY workers_select_policy ON public.workers
    FOR SELECT
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_worker(tenant_id, id)));
CREATE POLICY workers_insert_policy ON public.workers
    FOR INSERT
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (company_id IS NOT NULL AND public.can_access_company(tenant_id, company_id))));
CREATE POLICY workers_update_policy ON public.workers
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_worker(tenant_id, id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (company_id IS NOT NULL AND public.can_access_company(tenant_id, company_id))));
CREATE POLICY workers_delete_policy ON public.workers
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_worker(tenant_id, id)));

-- Contratos: reforçar escrita por empresa
DROP POLICY IF EXISTS contracts_insert_policy ON public.contracts;
DROP POLICY IF EXISTS contracts_update_policy ON public.contracts;
DROP POLICY IF EXISTS contracts_delete_policy ON public.contracts;
CREATE POLICY contracts_insert_policy ON public.contracts
    FOR INSERT
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_employees') AND public.can_access_company(tenant_id, company_id))));
CREATE POLICY contracts_update_policy ON public.contracts
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_employees') AND public.can_access_contract(tenant_id, id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_employees') AND public.can_access_company(tenant_id, company_id))));
CREATE POLICY contracts_delete_policy ON public.contracts
    FOR DELETE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_employees') AND public.can_access_contract(tenant_id, id))));

-- Dependentes, exames e documentos pessoais
DROP POLICY IF EXISTS tenant_isolation_policy ON public.dependents;
DROP POLICY IF EXISTS dependents_worker_scope_policy ON public.dependents;
CREATE POLICY dependents_worker_scope_policy ON public.dependents
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_worker(tenant_id, worker_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_worker(tenant_id, worker_id)));

DROP POLICY IF EXISTS worker_personal_docs_isolation_policy ON public.worker_personal_documents;
CREATE POLICY worker_personal_docs_isolation_policy ON public.worker_personal_documents
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.can_access_worker(tenant_id, worker_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND public.can_access_worker(tenant_id, worker_id))));

DROP POLICY IF EXISTS sst_health_exams_isolation_policy ON public.sst_health_exams;
CREATE POLICY sst_health_exams_isolation_policy ON public.sst_health_exams
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

-- Tabelas de contrato e folha antes só com tenant_isolation_policy
DROP POLICY IF EXISTS contract_salaries_tenant_policy ON public.contract_salaries;
DROP POLICY IF EXISTS tenant_isolation_policy ON public.contract_salaries;
DROP POLICY IF EXISTS contract_salaries_scope_policy ON public.contract_salaries;
CREATE POLICY contract_salaries_scope_policy ON public.contract_salaries
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.contract_work_shifts;
DROP POLICY IF EXISTS contract_work_shifts_scope_policy ON public.contract_work_shifts;
CREATE POLICY contract_work_shifts_scope_policy ON public.contract_work_shifts
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.employee_benefits;
DROP POLICY IF EXISTS employee_benefits_scope_policy ON public.employee_benefits;
CREATE POLICY employee_benefits_scope_policy ON public.employee_benefits
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.employee_deductions;
DROP POLICY IF EXISTS employee_deductions_scope_policy ON public.employee_deductions;
CREATE POLICY employee_deductions_scope_policy ON public.employee_deductions
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.leaves;
DROP POLICY IF EXISTS leaves_scope_policy ON public.leaves;
CREATE POLICY leaves_scope_policy ON public.leaves
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_fixed_events;
DROP POLICY IF EXISTS payroll_fixed_events_scope_policy ON public.payroll_fixed_events;
CREATE POLICY payroll_fixed_events_scope_policy ON public.payroll_fixed_events
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_variable_events;
DROP POLICY IF EXISTS payroll_variable_events_scope_policy ON public.payroll_variable_events;
CREATE POLICY payroll_variable_events_scope_policy ON public.payroll_variable_events
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR public.can_access_contract(tenant_id, contract_id)));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_memory_calc;
DROP POLICY IF EXISTS payroll_memory_calc_scope_policy ON public.payroll_memory_calc;
CREATE POLICY payroll_memory_calc_scope_policy ON public.payroll_memory_calc
    FOR ALL
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR EXISTS (
                SELECT 1 FROM public.payslips p
                WHERE p.id = payroll_memory_calc.payslip_id
                  AND p.tenant_id = payroll_memory_calc.tenant_id
                  AND public.can_access_contract(p.tenant_id, p.contract_id)
            )
        )
    )
    WITH CHECK (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR EXISTS (
                SELECT 1 FROM public.payslips p
                WHERE p.id = payroll_memory_calc.payslip_id
                  AND p.tenant_id = payroll_memory_calc.tenant_id
                  AND public.can_access_contract(p.tenant_id, p.contract_id)
            )
        )
    );

DROP POLICY IF EXISTS tenant_isolation_policy ON public.payroll_loans;
DROP POLICY IF EXISTS payroll_loans_scope_policy ON public.payroll_loans;
CREATE POLICY payroll_loans_scope_policy ON public.payroll_loans
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

-- Ponto Eletrônico com company_id e contract_id
DROP POLICY IF EXISTS tenant_isolation_policy ON public.time_bank_accounts;
DROP POLICY IF EXISTS time_bank_accounts_scope_policy ON public.time_bank_accounts;
CREATE POLICY time_bank_accounts_scope_policy ON public.time_bank_accounts
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

DROP POLICY IF EXISTS time_entry_adjustments_isolation_policy ON public.time_entry_adjustments;
CREATE POLICY time_entry_adjustments_isolation_policy ON public.time_entry_adjustments
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

DROP POLICY IF EXISTS tenant_isolation_policy ON public.time_punch_daily_summaries;
DROP POLICY IF EXISTS time_punch_daily_summaries_scope_policy ON public.time_punch_daily_summaries;
CREATE POLICY time_punch_daily_summaries_scope_policy ON public.time_punch_daily_summaries
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

DROP POLICY IF EXISTS timesheet_contests_isolation_policy ON public.timesheet_contests;
CREATE POLICY timesheet_contests_isolation_policy ON public.timesheet_contests
    FOR ALL
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.can_access_company(tenant_id, company_id) AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)))));

-- Reforço de escrita (INSERT / UPDATE / DELETE) em payslips, payslip_items, terminations, vacation_*, employee_documents, irrf_cash_ledger
DROP POLICY IF EXISTS payslips_insert_policy ON public.payslips;
DROP POLICY IF EXISTS payslips_update_policy ON public.payslips;
DROP POLICY IF EXISTS payslips_delete_policy ON public.payslips;
CREATE POLICY payslips_insert_policy ON public.payslips
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY payslips_update_policy ON public.payslips
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY payslips_delete_policy ON public.payslips
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));

DROP POLICY IF EXISTS payslip_items_insert_policy ON public.payslip_items;
DROP POLICY IF EXISTS payslip_items_update_policy ON public.payslip_items;
DROP POLICY IF EXISTS payslip_items_delete_policy ON public.payslip_items;
CREATE POLICY payslip_items_insert_policy ON public.payslip_items
    FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.payslips p WHERE p.id = payslip_items.payslip_id AND p.tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(p.tenant_id, 'calculate_payroll') AND public.can_access_contract(p.tenant_id, p.contract_id)))));
CREATE POLICY payslip_items_update_policy ON public.payslip_items
    FOR UPDATE
    USING (EXISTS (SELECT 1 FROM public.payslips p WHERE p.id = payslip_items.payslip_id AND p.tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(p.tenant_id, 'calculate_payroll') AND public.can_access_contract(p.tenant_id, p.contract_id)))))
    WITH CHECK (EXISTS (SELECT 1 FROM public.payslips p WHERE p.id = payslip_items.payslip_id AND p.tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(p.tenant_id, 'calculate_payroll') AND public.can_access_contract(p.tenant_id, p.contract_id)))));
CREATE POLICY payslip_items_delete_policy ON public.payslip_items
    FOR DELETE USING (EXISTS (SELECT 1 FROM public.payslips p WHERE p.id = payslip_items.payslip_id AND p.tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(p.tenant_id, 'calculate_payroll') AND public.can_access_contract(p.tenant_id, p.contract_id)))));

DROP POLICY IF EXISTS terminations_insert_policy ON public.terminations;
DROP POLICY IF EXISTS terminations_update_policy ON public.terminations;
DROP POLICY IF EXISTS terminations_delete_policy ON public.terminations;
CREATE POLICY terminations_insert_policy ON public.terminations
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_terminations') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY terminations_update_policy ON public.terminations
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_terminations') AND public.can_access_contract(tenant_id, contract_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_terminations') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY terminations_delete_policy ON public.terminations
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_terminations') AND public.can_access_contract(tenant_id, contract_id))));

DROP POLICY IF EXISTS vacation_periods_insert_policy ON public.vacation_periods;
DROP POLICY IF EXISTS vacation_periods_update_policy ON public.vacation_periods;
DROP POLICY IF EXISTS vacation_periods_delete_policy ON public.vacation_periods;
CREATE POLICY vacation_periods_insert_policy ON public.vacation_periods
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY vacation_periods_update_policy ON public.vacation_periods
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY vacation_periods_delete_policy ON public.vacation_periods
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))));

DROP POLICY IF EXISTS vacation_schedules_insert_policy ON public.vacation_schedules;
DROP POLICY IF EXISTS vacation_schedules_delete_policy ON public.vacation_schedules;
CREATE POLICY vacation_schedules_insert_policy ON public.vacation_schedules
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY vacation_schedules_delete_policy ON public.vacation_schedules
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_vacations') AND public.can_access_contract(tenant_id, contract_id))));

DROP POLICY IF EXISTS employee_documents_insert_policy ON public.employee_documents;
DROP POLICY IF EXISTS employee_documents_update_policy ON public.employee_documents;
DROP POLICY IF EXISTS employee_documents_delete_policy ON public.employee_documents;
CREATE POLICY employee_documents_insert_policy ON public.employee_documents
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_documents') AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)) AND public.can_access_worker(tenant_id, worker_id))));
CREATE POLICY employee_documents_update_policy ON public.employee_documents
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_documents') AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)) AND public.can_access_worker(tenant_id, worker_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_documents') AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)) AND public.can_access_worker(tenant_id, worker_id))));
CREATE POLICY employee_documents_delete_policy ON public.employee_documents
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'manage_documents') AND (contract_id IS NULL OR public.can_access_contract(tenant_id, contract_id)) AND public.can_access_worker(tenant_id, worker_id))));

DROP POLICY IF EXISTS irrf_cash_ledger_insert_policy ON public.irrf_cash_ledger;
DROP POLICY IF EXISTS irrf_cash_ledger_update_policy ON public.irrf_cash_ledger;
DROP POLICY IF EXISTS irrf_cash_ledger_delete_policy ON public.irrf_cash_ledger;
CREATE POLICY irrf_cash_ledger_insert_policy ON public.irrf_cash_ledger
    FOR INSERT WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY irrf_cash_ledger_update_policy ON public.irrf_cash_ledger
    FOR UPDATE
    USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))))
    WITH CHECK (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));
CREATE POLICY irrf_cash_ledger_delete_policy ON public.irrf_cash_ledger
    FOR DELETE USING (tenant_id = public.current_app_tenant_id() AND (public.current_app_user_id() IS NULL OR (public.has_permission(tenant_id, 'calculate_payroll') AND public.can_access_contract(tenant_id, contract_id))));
