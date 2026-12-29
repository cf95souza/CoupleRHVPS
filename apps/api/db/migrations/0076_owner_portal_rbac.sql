-- ==============================================================================
-- Migration 0076: Portal do Dono (Somente Leitura, Visualização e Download)
-- ==============================================================================
-- 1. Cria permissão 'view_owner_portal' e papel de sistema 'company_owner'.
-- 2. Garante que 'company_owner' possua apenas permissão de leitura/consulta executiva
--    (nenhuma permissão manage_*, calculate_payroll, close_* ou escrita).
-- 3. Atualiza RLS SELECT de payslips/payslip_items/contracts para permitir leitura
--    ao proprietário sob can_access_company/can_access_contract, mantendo escrita bloqueada.
-- 4. Inclui 'company_owner' no fallback de public.update_tenant_user_access.
-- ==============================================================================

-- 1. Permissão exclusiva do Portal do Dono
INSERT INTO public.permissions (name, slug, category, description)
VALUES (
    'Visualizar Portal do Dono',
    'view_owner_portal',
    'GOVERNANCE_SYSTEM',
    'Acesso executivo somente leitura para visualizar e baixar resumos financeiros, folhas, guias a pagar e colaboradores.'
)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    category = EXCLUDED.category,
    description = EXCLUDED.description;

-- 2. Papel nativo de sistema: Dono / Sócio (Somente Leitura)
INSERT INTO public.roles (tenant_id, name, slug, description, is_system)
VALUES (
    NULL,
    'Dono / Sócio (Somente Leitura)',
    'company_owner',
    'Portal do Dono restrito exclusivamente à leitura, visualização e download de folhas, guias tributárias, colaboradores e resumos.',
    TRUE
)
ON CONFLICT (slug) WHERE tenant_id IS NULL DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    is_system = TRUE;

-- 3. Matriz estrita de permissões do papel 'company_owner' (somente leitura)
DELETE FROM public.role_permissions rp
USING public.roles r
WHERE rp.role_id = r.id
  AND r.tenant_id IS NULL
  AND r.slug = 'company_owner';

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.slug IN ('view_owner_portal')
WHERE r.tenant_id IS NULL
  AND r.slug = 'company_owner'
ON CONFLICT DO NOTHING;

-- Também libera view_owner_portal para system_admin e tenant_admin visualizarem o portal
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.slug = 'view_owner_portal'
WHERE r.tenant_id IS NULL
  AND r.slug IN ('system_admin', 'tenant_admin')
ON CONFLICT DO NOTHING;

-- 4. Políticas SELECT RLS compatíveis com 'view_owner_portal' (sem abrir escrita)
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
            RETURN public.has_permission(p_tenant_id, 'view_executive_payroll')
                OR public.has_permission(p_tenant_id, 'view_owner_portal');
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
        IF NOT (
            public.has_permission(p_tenant_id, 'view_executive_payroll')
            OR public.has_permission(p_tenant_id, 'view_owner_portal')
        ) THEN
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
        IF NOT EXISTS (
            SELECT 1
            FROM public.tenant_user_scopes tus
            JOIN public.tenant_users tu ON tu.id = tus.tenant_user_id
            WHERE tu.user_id = v_user_id AND tu.tenant_id = p_tenant_id
        ) THEN
            RETURN FALSE;
        END IF;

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

DROP POLICY IF EXISTS payslips_select_policy ON public.payslips;
CREATE POLICY payslips_select_policy ON public.payslips
    FOR SELECT
    USING (
        tenant_id = public.current_app_tenant_id()
        AND (
            public.current_app_user_id() IS NULL
            OR (
                public.can_access_contract(tenant_id, contract_id)
                AND (
                    public.has_permission(tenant_id, 'view_payslips')
                    OR public.has_permission(tenant_id, 'view_owner_portal')
                    OR ((SELECT c.worker_id FROM public.contracts c WHERE c.id = payslips.contract_id) = public.current_app_worker_id())
                )
            )
        )
    );

DROP POLICY IF EXISTS payslip_items_select_policy ON public.payslip_items;
CREATE POLICY payslip_items_select_policy ON public.payslip_items
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1
            FROM public.payslips p
            WHERE p.id = payslip_items.payslip_id
              AND p.tenant_id = public.current_app_tenant_id()
              AND (
                  public.current_app_user_id() IS NULL
                  OR (
                      public.can_access_contract(p.tenant_id, p.contract_id)
                      AND (
                          public.has_permission(p.tenant_id, 'view_payslips')
                          OR public.has_permission(p.tenant_id, 'view_owner_portal')
                          OR ((SELECT c.worker_id FROM public.contracts c WHERE c.id = p.contract_id) = public.current_app_worker_id())
                      )
                  )
              )
        )
    );

-- 5. Atualizar update_tenant_user_access para contemplar 'company_owner' no fallback de papel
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
            IF p_role IN ('system_admin', 'tenant_admin', 'dp_analyst', 'manager', 'accountant', 'employee', 'sst_specialist', 'auditor', 'company_owner') THEN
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
