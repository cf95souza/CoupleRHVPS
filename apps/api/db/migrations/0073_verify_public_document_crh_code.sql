-- ==============================================================================
-- COUPLE RH v2.0 - VERIFICAÇÃO PÚBLICA POR CÓDIGO CRH-XXXX-XXXX
-- Migration 0073:
-- 1. Gera automaticamente verification_code (CRH-XXXX-XXXX) em employee_documents
-- 2. Backfill dos documentos existentes sem verification_code
-- 3. Atualiza public.verify_public_document(TEXT) para buscar por verification_code,
--    prefixo CRH-XXXX-XXXX ou UUID, mantendo mascaramento LGPD estrito.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.fn_sync_employee_documents()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.id IS NULL THEN
        NEW.id := gen_random_uuid();
    END IF;

    -- Normaliza status legado 'PENDING_SIGNATURE' para 'PENDING'
    IF NEW.status = 'PENDING_SIGNATURE' THEN
        NEW.status := 'PENDING';
    END IF;

    -- Gera verification_code determinístico amigável caso não informado
    IF NEW.verification_code IS NULL OR trim(NEW.verification_code) = '' THEN
        NEW.verification_code := 'CRH-' || upper(substr(NEW.id::text, 1, 4)) || '-' || upper(substr(NEW.id::text, 5, 4));
    END IF;

    -- Sincroniza categoria e tipos de documento
    IF NEW.document_type IS NULL THEN
        NEW.document_type := COALESCE(NEW.doc_type, NEW.category, 'OTHER');
    END IF;
    IF NEW.doc_type IS NULL THEN
        NEW.doc_type := NEW.document_type;
    END IF;
    IF NEW.category IS NULL THEN
        NEW.category := NEW.document_type;
    END IF;

    -- Sincroniza flags de assinatura
    IF NEW.requires_employee_signature IS NULL THEN
        NEW.requires_employee_signature := COALESCE(NEW.requires_signature, true);
    END IF;
    IF NEW.requires_signature IS NULL THEN
        NEW.requires_signature := NEW.requires_employee_signature;
    END IF;

    -- Sincroniza hashes
    IF NEW.document_hash IS NULL AND NEW.hash_original IS NOT NULL THEN
        NEW.document_hash := NEW.hash_original;
    ELSIF NEW.hash_original IS NULL AND NEW.document_hash IS NOT NULL THEN
        NEW.hash_original := NEW.document_hash;
    END IF;

    -- Preenchimento de company_id e contract_id caso nulos
    IF NEW.worker_id IS NOT NULL AND (NEW.company_id IS NULL OR NEW.contract_id IS NULL) THEN
        SELECT ct.id, ct.company_id INTO NEW.contract_id, NEW.company_id
        FROM public.contracts ct
        WHERE ct.worker_id = NEW.worker_id
        ORDER BY ct.admission_date DESC
        LIMIT 1;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Backfill nos documentos já gravados sem verification_code
UPDATE public.employee_documents
SET verification_code = 'CRH-' || upper(substr(id::text, 1, 4)) || '-' || upper(substr(id::text, 5, 4))
WHERE verification_code IS NULL OR trim(verification_code) = '';

CREATE OR REPLACE FUNCTION public.verify_public_document(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_code TEXT := trim(p_code);
    v_hex TEXT;
    v_doc RECORD;
    v_masked_cpf TEXT;
    v_masked_name TEXT;
    v_name_parts TEXT[];
    v_raw_name TEXT;
    v_raw_cpf TEXT;
BEGIN
    IF v_clean_code IS NULL OR v_clean_code = '' THEN
        RETURN jsonb_build_object('valid', false, 'error', 'Codigo de verificacao obrigatorio.');
    END IF;

    v_hex := regexp_replace(upper(v_clean_code), '^CRH-|-', '', 'g');

    SELECT
        d.id,
        d.title,
        COALESCE(d.document_type, d.doc_type, d.category, 'OTHER') AS category,
        d.status,
        d.created_at,
        COALESCE(
            NULLIF(trim(d.verification_code), ''),
            'CRH-' || upper(substr(d.id::text, 1, 4)) || '-' || upper(substr(d.id::text, 5, 4))
        ) AS verification_code,
        COALESCE(d.hash_original, d.document_hash) AS hash_original,
        COALESCE(s.signed_hash_sha256, d.hash_signed) AS hash_signed,
        COALESCE(s.signed_at, d.signed_at) AS signed_at,
        s.signer_name,
        s.signer_cpf,
        w.full_name AS worker_name,
        w.cpf AS worker_cpf,
        COALESCE(c.trade_name, c.corporate_name) AS company_name,
        c.cnpj AS company_cnpj
    INTO v_doc
    FROM public.employee_documents d
    LEFT JOIN public.document_signatures s ON s.document_id = d.id AND s.status = 'COMPLETED'
    LEFT JOIN public.workers w ON w.id = d.worker_id
    LEFT JOIN public.companies c ON c.id = COALESCE(
        d.company_id,
        (SELECT ct.company_id FROM public.contracts ct WHERE ct.id = d.contract_id LIMIT 1),
        (SELECT ct.company_id FROM public.contracts ct WHERE ct.worker_id = d.worker_id ORDER BY ct.admission_date DESC LIMIT 1)
    )
    WHERE d.deleted_at IS NULL
      AND (
        upper(COALESCE(d.verification_code, '')) = upper(v_clean_code)
        OR d.id::text = v_clean_code
        OR d.id::text ILIKE (v_clean_code || '%')
        OR (length(v_hex) >= 8 AND replace(upper(d.id::text), '-', '') LIKE (v_hex || '%'))
      )
    LIMIT 1;

    IF v_doc.id IS NULL THEN
        RETURN jsonb_build_object('valid', false, 'error', 'Documento trabalhista nao localizado ou chancela invalida.');
    END IF;

    v_raw_cpf := COALESCE(v_doc.signer_cpf, v_doc.worker_cpf);
    IF v_raw_cpf IS NOT NULL AND length(regexp_replace(v_raw_cpf, '\D', '', 'g')) >= 11 THEN
        v_raw_cpf := regexp_replace(v_raw_cpf, '\D', '', 'g');
        v_masked_cpf := substr(v_raw_cpf, 1, 3) || '.***.***-' || substr(v_raw_cpf, 10, 2);
    ELSE
        v_masked_cpf := '***.***.***-**';
    END IF;

    v_raw_name := COALESCE(v_doc.signer_name, v_doc.worker_name);
    IF v_raw_name IS NOT NULL AND trim(v_raw_name) <> '' THEN
        v_name_parts := string_to_array(trim(v_raw_name), ' ');
        IF array_length(v_name_parts, 1) > 1 THEN
            v_masked_name := v_name_parts[1] || ' ' || substr(v_name_parts[array_length(v_name_parts, 1)], 1, 1) || '***';
        ELSE
            v_masked_name := substr(v_raw_name, 1, 3) || '***';
        END IF;
    ELSE
        v_masked_name := 'Colaborador Homologado';
    END IF;

    RETURN jsonb_build_object(
        'valid', true,
        'document_id', v_doc.id,
        'verification_code', v_doc.verification_code,
        'title', v_doc.title,
        'category', v_doc.category,
        'status', v_doc.status,
        'created_at', v_doc.created_at,
        'company_name', COALESCE(v_doc.company_name, 'Empresa Empregadora'),
        'company_cnpj', v_doc.company_cnpj,
        'signer_name_masked', v_masked_name,
        'signer_cpf_masked', v_masked_cpf,
        'signed_at', v_doc.signed_at,
        'hash_original', v_doc.hash_original,
        'sha256_hash', v_doc.hash_signed
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_public_document(TEXT) TO couplerh_app;
