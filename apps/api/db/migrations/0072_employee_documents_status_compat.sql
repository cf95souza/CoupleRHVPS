-- ==============================================================================
-- COUPLE RH v2.0 - COMPATIBILIDADE DE STATUS EM EMPLOYEE_DOCUMENTS
-- Migration 0072: Normaliza 'PENDING_SIGNATURE' -> 'PENDING' no trigger
-- trg_sync_employee_documents para manter compatibilidade com employee_documents_status_check.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.fn_sync_employee_documents()
RETURNS TRIGGER AS $$
BEGIN
    -- Normaliza status legado 'PENDING_SIGNATURE' para 'PENDING'
    IF NEW.status = 'PENDING_SIGNATURE' THEN
        NEW.status := 'PENDING';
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
