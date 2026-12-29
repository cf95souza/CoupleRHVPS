-- ==============================================================================
-- Migration 0079: Controle Individual de Ponto por Colaborador (requires_time_punch)
-- ==============================================================================
-- 1. Adiciona public.workers.requires_time_punch (default TRUE para preservar
--    todos os colaboradores atuais em produção).
-- 2. Atualiza public.register_mobile_punch para bloquear server-side quando o
--    colaborador estiver marcado como dispensado do ponto (requires_time_punch = FALSE).
-- ==============================================================================

ALTER TABLE public.workers
    ADD COLUMN IF NOT EXISTS requires_time_punch BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.workers.requires_time_punch IS
    'Define se o colaborador realiza marcação e controle de ponto eletrônico (TRUE) ou é dispensado (FALSE, ex.: PJ, Art. 62 CLT).';

CREATE OR REPLACE FUNCTION public.register_mobile_punch(
    p_worker_id UUID,
    p_punch_type TEXT,
    p_latitude DOUBLE PRECISION DEFAULT NULL,
    p_longitude DOUBLE PRECISION DEFAULT NULL,
    p_accuracy DOUBLE PRECISION DEFAULT NULL,
    p_is_mock BOOLEAN DEFAULT FALSE,
    p_device_fp TEXT DEFAULT NULL,
    p_sha256 TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := public.current_app_user_id();
    v_tenant_id UUID := public.current_app_tenant_id();
    v_user_role TEXT := public.current_app_role();
    v_worker_user_id UUID;
    v_requires_time_punch BOOLEAN := TRUE;
    v_contract_id UUID;
    v_company_id UUID;
    v_allow_portal_punch BOOLEAN := TRUE;
    v_next_nsr BIGINT;
    v_device_id UUID;
    v_punch_id UUID;
    v_final_hash TEXT;
BEGIN
    IF v_user_id IS NULL OR v_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Acesso nao autorizado: sessao sem contexto ativo.' USING ERRCODE = '42501';
    END IF;

    -- Localiza o trabalhador no tenant
    SELECT user_id, COALESCE(requires_time_punch, TRUE)
    INTO v_worker_user_id, v_requires_time_punch
    FROM public.workers
    WHERE id = p_worker_id AND tenant_id = v_tenant_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Colaborador nao localizado no tenant ativo.' USING ERRCODE = 'P0002';
    END IF;

    -- Bloqueio IDOR: se o usuário logado for colaborador, DEVE ser o próprio dono do registro
    IF v_user_role = 'employee' AND (v_worker_user_id IS NULL OR v_worker_user_id != v_user_id) THEN
        RAISE EXCEPTION 'Acesso negado: Nao e permitido registrar ponto para outro colaborador.' USING ERRCODE = '42501';
    END IF;

    -- Bloqueio individual: colaborador marcado como dispensado do ponto no cadastro
    IF NOT COALESCE(v_requires_time_punch, TRUE) THEN
        RAISE EXCEPTION 'Este colaborador esta dispensado do registro de ponto eletronico.' USING ERRCODE = '42501';
    END IF;

    -- Valida se o trabalhador possui contrato de trabalho ACTIVE
    SELECT id, company_id INTO v_contract_id, v_company_id
    FROM public.contracts
    WHERE worker_id = p_worker_id
      AND tenant_id = v_tenant_id
      AND status = 'ACTIVE'
      AND deleted_at IS NULL
    ORDER BY admission_date DESC
    LIMIT 1;

    IF v_contract_id IS NULL THEN
        RAISE EXCEPTION 'Registro de ponto bloqueado: Colaborador nao possui contrato de trabalho ativo.' USING ERRCODE = '23503';
    END IF;

    -- Verifica se a empresa permite marcação de ponto pelo Portal/Mobile
    SELECT COALESCE(c.allow_portal_time_punch, TRUE)
    INTO v_allow_portal_punch
    FROM public.companies c
    WHERE c.id = v_company_id
      AND c.tenant_id = v_tenant_id;

    IF NOT COALESCE(v_allow_portal_punch, TRUE) THEN
        RAISE EXCEPTION 'A marcacao de ponto eletronico pelo portal esta desabilitada para esta empresa.' USING ERRCODE = '42501';
    END IF;

    -- Obtém ou provisiona dispositivo virtual mobile para o tenant
    SELECT id INTO v_device_id
    FROM public.time_devices
    WHERE tenant_id = v_tenant_id AND kind = 'REP_P_MOBILE' AND status = 'ACTIVE'
    LIMIT 1;

    IF v_device_id IS NULL THEN
        INSERT INTO public.time_devices (tenant_id, company_id, name, kind, status)
        VALUES (v_tenant_id, v_company_id, 'App Mobile Colaborador', 'REP_P_MOBILE', 'ACTIVE')
        RETURNING id INTO v_device_id;
    END IF;

    -- Incrementa sequencial NSR do dispositivo
    UPDATE public.time_devices
    SET last_nsr = last_nsr + 1, updated_at = NOW()
    WHERE id = v_device_id
    RETURNING last_nsr INTO v_next_nsr;

    v_final_hash := COALESCE(p_sha256, encode(sha256((v_tenant_id::text || v_next_nsr::text || NOW()::text)::bytea), 'hex'));

    -- Insere batida oficial
    INSERT INTO public.time_punch_records (
        tenant_id,
        company_id,
        contract_id,
        worker_id,
        device_id,
        nsr,
        record_type,
        punched_at,
        punch_type,
        source,
        latitude,
        longitude,
        accuracy,
        is_mock_location,
        device_fingerprint,
        sha256_hash
    ) VALUES (
        v_tenant_id,
        v_company_id,
        v_contract_id,
        p_worker_id,
        v_device_id,
        v_next_nsr,
        3,
        NOW(),
        COALESCE(p_punch_type, 'ENTRY'),
        'MOBILE',
        p_latitude,
        p_longitude,
        p_accuracy,
        COALESCE(p_is_mock, FALSE),
        p_device_fp,
        v_final_hash
    )
    RETURNING id INTO v_punch_id;

    RETURN jsonb_build_object(
        'success', true,
        'punch_id', v_punch_id,
        'nsr', v_next_nsr,
        'punched_at', NOW(),
        'sha256_hash', v_final_hash
    );
END;
$$;
