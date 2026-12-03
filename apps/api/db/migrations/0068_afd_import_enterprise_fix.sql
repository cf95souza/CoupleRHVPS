-- ==============================================================================
-- Migration 0068: Correção Integral da Importação AFD (Portaria MTP 671/2021)
-- 1. Colunas de rastreabilidade AFD em time_punch_records (cpf, pis, raw_line, crc_ok)
-- 2. Coluna last_sync_at em time_devices
-- 3. Índice único parcial (tenant_id, device_id, nsr) para idempotência real
-- 4. Trigger trg_block_time_punch_tampering permitindo apenas conciliação inicial
--    de worker_id/contract_id sem alterar nenhum dado imutável da batida
-- 5. Função public.import_afd_punch_records blindada contra vazamento multi-tenant,
--    aproveitando vínculos resolvidos + fallback por CPF/PIS/PIS_PASEP e sha256 nativo
-- ==============================================================================

-- 1. public.time_devices: coluna last_sync_at
ALTER TABLE public.time_devices
    ADD COLUMN IF NOT EXISTS last_sync_at TIMESTAMPTZ;

-- 2. public.time_punch_records: colunas de auditoria e conciliação AFD
ALTER TABLE public.time_punch_records
    ADD COLUMN IF NOT EXISTS cpf VARCHAR(14),
    ADD COLUMN IF NOT EXISTS pis VARCHAR(20),
    ADD COLUMN IF NOT EXISTS raw_line TEXT,
    ADD COLUMN IF NOT EXISTS crc_ok BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Idempotência real por (tenant_id, device_id, nsr) para batidas de REP/AFD
CREATE UNIQUE INDEX IF NOT EXISTS uq_time_punch_tenant_device_nsr
    ON public.time_punch_records (tenant_id, device_id, nsr)
    WHERE device_id IS NOT NULL AND nsr > 0;

-- 4. Imutabilidade estrita (Portaria MTP 671/2021) permitindo exclusivamente a
--    conciliação inicial (worker_id NULL -> NOT NULL) mantendo 100% dos dados originais intocados
CREATE OR REPLACE FUNCTION public.trg_block_time_punch_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
       AND OLD.worker_id IS NULL
       AND NEW.worker_id IS NOT NULL
       AND NEW.id = OLD.id
       AND NEW.tenant_id = OLD.tenant_id
       AND NEW.device_id IS NOT DISTINCT FROM OLD.device_id
       AND NEW.nsr = OLD.nsr
       AND NEW.record_type = OLD.record_type
       AND NEW.punched_at = OLD.punched_at
       AND NEW.punch_type IS NOT DISTINCT FROM OLD.punch_type
       AND NEW.source = OLD.source
       AND NEW.sha256_hash = OLD.sha256_hash
       AND NEW.raw_line IS NOT DISTINCT FROM OLD.raw_line
       AND NEW.cpf IS NOT DISTINCT FROM OLD.cpf
       AND NEW.pis IS NOT DISTINCT FROM OLD.pis
       AND NEW.crc_ok IS NOT DISTINCT FROM OLD.crc_ok
    THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Operacao Proibida: time_punch_records e estritamente imutavel (Portaria MTP 671/2021). Alteracoes ou exclusoes sao vedadas por lei.';
END;
$$;

-- 5. RPC Atômica de Importação AFD com validação estrita de tenant e sha256 nativo
CREATE OR REPLACE FUNCTION public.import_afd_punch_records(
    p_tenant_id UUID,
    p_company_id UUID,
    p_device_id UUID,
    p_punches JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ctx_tenant UUID := public.current_app_tenant_id();
    v_item JSONB;
    v_inserted INT := 0;
    v_skipped INT := 0;
    v_worker_id UUID;
    v_contract_id UUID;
    v_item_worker_id UUID;
    v_item_contract_id UUID;
    v_cpf_clean TEXT;
    v_pis_clean TEXT;
    v_pis_stripped TEXT;
    v_nsr BIGINT;
    v_punched_at TIMESTAMPTZ;
    v_sha256 TEXT;
    v_record_company_id UUID;
BEGIN
    -- Blindagem multi-tenant (P0): impede gravação em tenant diferente do contexto autenticado
    IF v_ctx_tenant IS NOT NULL AND p_tenant_id IS DISTINCT FROM v_ctx_tenant THEN
        RAISE EXCEPTION 'Acesso negado: violação de isolamento multi-tenant na importação AFD.';
    END IF;

    IF p_punches IS NULL OR jsonb_typeof(p_punches) <> 'array' THEN
        RETURN jsonb_build_object(
            'success', true,
            'inserted_count', 0,
            'skipped_count', 0
        );
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_punches)
    LOOP
        v_worker_id := NULL;
        v_contract_id := NULL;
        v_item_worker_id := NULLIF(BTRIM(v_item->>'worker_id'), '')::uuid;
        v_item_contract_id := NULLIF(BTRIM(v_item->>'contract_id'), '')::uuid;
        v_cpf_clean := NULLIF(regexp_replace(COALESCE(v_item->>'cpf', ''), '[^0-9]', '', 'g'), '');
        v_pis_clean := NULLIF(regexp_replace(COALESCE(v_item->>'pis', ''), '[^0-9]', '', 'g'), '');
        v_pis_stripped := CASE
            WHEN v_pis_clean IS NOT NULL AND length(v_pis_clean) = 12 AND left(v_pis_clean, 1) IN ('0', '8')
            THEN substring(v_pis_clean FROM 2)
            ELSE NULL
        END;

        -- 1) Se worker_id veio pré-resolvido (ex.: match Tipo 5), valida pertencimento ao tenant
        IF v_item_worker_id IS NOT NULL THEN
            SELECT w.id INTO v_worker_id
            FROM public.workers w
            WHERE w.id = v_item_worker_id
              AND w.tenant_id = p_tenant_id
            LIMIT 1;
        END IF;

        IF v_worker_id IS NOT NULL AND v_item_contract_id IS NOT NULL THEN
            SELECT c.id INTO v_contract_id
            FROM public.contracts c
            WHERE c.id = v_item_contract_id
              AND c.worker_id = v_worker_id
              AND c.tenant_id = p_tenant_id
            LIMIT 1;
        END IF;

        IF v_worker_id IS NOT NULL AND v_contract_id IS NULL THEN
            SELECT c.id INTO v_contract_id
            FROM public.contracts c
            WHERE c.worker_id = v_worker_id
              AND c.tenant_id = p_tenant_id
              AND c.deleted_at IS NULL
            ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
            LIMIT 1;
        END IF;

        -- 2) Fallback por CPF / PIS / PIS_PASEP (com tratamento de 12 dígitos prefixo 0 ou 8)
        IF v_worker_id IS NULL AND (v_cpf_clean IS NOT NULL OR v_pis_clean IS NOT NULL) THEN
            SELECT
                w.id,
                (
                    SELECT c.id
                    FROM public.contracts c
                    WHERE c.worker_id = w.id
                      AND c.tenant_id = p_tenant_id
                      AND c.deleted_at IS NULL
                    ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
                    LIMIT 1
                )
            INTO v_worker_id, v_contract_id
            FROM public.workers w
            WHERE w.tenant_id = p_tenant_id
              AND (
                (v_cpf_clean IS NOT NULL AND regexp_replace(COALESCE(w.cpf, ''), '[^0-9]', '', 'g') = v_cpf_clean)
                OR (v_pis_clean IS NOT NULL AND (
                    regexp_replace(COALESCE(w.pis, ''), '[^0-9]', '', 'g') = v_pis_clean
                    OR regexp_replace(COALESCE(w.pis_pasep, ''), '[^0-9]', '', 'g') = v_pis_clean
                    OR regexp_replace(COALESCE(w.cpf, ''), '[^0-9]', '', 'g') = v_pis_clean
                ))
                OR (v_pis_stripped IS NOT NULL AND (
                    regexp_replace(COALESCE(w.pis, ''), '[^0-9]', '', 'g') = v_pis_stripped
                    OR regexp_replace(COALESCE(w.pis_pasep, ''), '[^0-9]', '', 'g') = v_pis_stripped
                    OR regexp_replace(COALESCE(w.cpf, ''), '[^0-9]', '', 'g') = v_pis_stripped
                ))
              )
            LIMIT 1;
        END IF;

        v_nsr := COALESCE(NULLIF(BTRIM(v_item->>'nsr'), '')::bigint, 0);
        v_punched_at := (v_item->>'punched_at')::timestamptz;
        v_record_company_id := COALESCE(p_company_id, NULLIF(BTRIM(v_item->>'company_id'), '')::uuid);
        v_sha256 := encode(
            sha256(
                convert_to(
                    p_tenant_id::text || '|' || COALESCE(p_device_id::text, '') || '|' || v_nsr::text || '|' || v_punched_at::text,
                    'UTF8'
                )
            ),
            'hex'
        );

        BEGIN
            INSERT INTO public.time_punch_records (
                tenant_id,
                company_id,
                contract_id,
                worker_id,
                device_id,
                nsr,
                record_type,
                punched_at,
                cpf,
                pis,
                raw_line,
                crc_ok,
                source,
                sync_origin,
                sha256_hash
            ) VALUES (
                p_tenant_id,
                v_record_company_id,
                v_contract_id,
                v_worker_id,
                p_device_id,
                v_nsr,
                COALESCE(NULLIF(BTRIM(v_item->>'record_type'), '')::int, 3),
                v_punched_at,
                LEFT(v_cpf_clean, 14),
                LEFT(v_pis_clean, 20),
                v_item->>'raw_line',
                COALESCE((v_item->>'crc_ok')::boolean, TRUE),
                'IMPORT',
                'REP_AFD',
                v_sha256
            );
            v_inserted := v_inserted + 1;
        EXCEPTION WHEN unique_violation THEN
            v_skipped := v_skipped + 1;
        END;
    END LOOP;

    RETURN jsonb_build_object(
        'success', true,
        'inserted_count', v_inserted,
        'skipped_count', v_skipped
    );
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'couplerh_app') THEN
        GRANT EXECUTE ON FUNCTION public.import_afd_punch_records(UUID, UUID, UUID, JSONB) TO couplerh_app;
    END IF;
END $$;
