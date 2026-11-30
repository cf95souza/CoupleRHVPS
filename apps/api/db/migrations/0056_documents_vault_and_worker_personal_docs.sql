-- ==============================================================================
-- Migration 0056: Central de Documentos, Cofre Digital e Documentos Pessoais
-- 1. Compatibilização de public.employee_documents com campos de assinatura digital,
--    hashes, metadados forenses e soft delete
-- 2. Criação da tabela canônica public.worker_personal_documents (Recepção e Auditoria)
-- 3. Criação da tabela canônica public.document_templates (Modelos de Contratos e Termos)
-- 4. Funções RPC: update_worker_document_status e get_worker_personal_documents
-- ==============================================================================

-- -----------------------------------------------------------------------------
-- 1. public.employee_documents
-- -----------------------------------------------------------------------------
ALTER TABLE public.employee_documents
    ADD COLUMN IF NOT EXISTS document_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS doc_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS file_url TEXT,
    ADD COLUMN IF NOT EXISTS document_hash VARCHAR(128),
    ADD COLUMN IF NOT EXISTS hash_original VARCHAR(128),
    ADD COLUMN IF NOT EXISTS hash_signed VARCHAR(128),
    ADD COLUMN IF NOT EXISTS signed_file_url TEXT,
    ADD COLUMN IF NOT EXISTS verification_code VARCHAR(50),
    ADD COLUMN IF NOT EXISTS requires_employee_signature BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS requires_otp BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS signature_level VARCHAR(30) DEFAULT 'ADVANCED',
    ADD COLUMN IF NOT EXISTS source_ref VARCHAR(255),
    ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS signed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

-- Backfill de dados existentes em employee_documents
UPDATE public.employee_documents ed
SET document_type = COALESCE(ed.document_type, ed.doc_type, ed.category, 'OTHER'),
    doc_type = COALESCE(ed.doc_type, ed.document_type, ed.category, 'OTHER'),
    requires_employee_signature = COALESCE(ed.requires_employee_signature, ed.requires_signature, true),
    requires_signature = COALESCE(ed.requires_signature, ed.requires_employee_signature, true),
    company_id = COALESCE(ed.company_id, ct.company_id)
FROM public.contracts ct
WHERE ct.id = ed.contract_id OR ct.worker_id = ed.worker_id;

-- Função e Trigger de Sincronização para employee_documents
CREATE OR REPLACE FUNCTION public.fn_sync_employee_documents()
RETURNS TRIGGER AS $$
BEGIN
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

DROP TRIGGER IF EXISTS trg_sync_employee_documents ON public.employee_documents;
CREATE TRIGGER trg_sync_employee_documents
BEFORE INSERT OR UPDATE ON public.employee_documents
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_employee_documents();

CREATE INDEX IF NOT EXISTS idx_employee_docs_tenant_deleted
    ON public.employee_documents (tenant_id, deleted_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_docs_worker
    ON public.employee_documents (tenant_id, worker_id);
CREATE INDEX IF NOT EXISTS idx_employee_docs_status
    ON public.employee_documents (tenant_id, status);

-- -----------------------------------------------------------------------------
-- 2. public.worker_personal_documents
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_personal_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
    document_type VARCHAR(50) NOT NULL,
    document_number VARCHAR(100),
    issuer VARCHAR(100),
    issue_date DATE,
    expiration_date DATE,
    file_url TEXT,
    file_id UUID REFERENCES public.stored_files(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED',
    rejection_reason TEXT,
    reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    metadata JSONB DEFAULT '{}'::jsonb,
    deleted_at TIMESTAMPTZ DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT worker_personal_docs_status_check
        CHECK (status IN ('SUBMITTED', 'APPROVED', 'REJECTED', 'ACTIVE', 'INACTIVE', 'PENDING'))
);

CREATE INDEX IF NOT EXISTS idx_worker_personal_docs_tenant_status
    ON public.worker_personal_documents (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_worker_personal_docs_worker
    ON public.worker_personal_documents (tenant_id, worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_personal_docs_updated
    ON public.worker_personal_documents (tenant_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.fn_sync_worker_personal_documents()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.worker_id IS NOT NULL AND NEW.company_id IS NULL THEN
        SELECT ct.company_id INTO NEW.company_id
        FROM public.contracts ct
        WHERE ct.worker_id = NEW.worker_id
        ORDER BY ct.admission_date DESC
        LIMIT 1;
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_worker_personal_documents ON public.worker_personal_documents;
CREATE TRIGGER trg_sync_worker_personal_documents
BEFORE INSERT OR UPDATE ON public.worker_personal_documents
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_worker_personal_documents();

ALTER TABLE public.worker_personal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_personal_documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS worker_personal_docs_isolation_policy ON public.worker_personal_documents;
CREATE POLICY worker_personal_docs_isolation_policy ON public.worker_personal_documents
    USING (tenant_id = current_app_tenant_id())
    WITH CHECK (tenant_id = current_app_tenant_id());

-- -----------------------------------------------------------------------------
-- 3. public.document_templates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'CONTRACT',
    version INT NOT NULL DEFAULT 1,
    content TEXT,
    variables JSONB DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    deleted_at TIMESTAMPTZ DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT document_templates_category_check
        CHECK (category IN ('CONTRACT', 'POLICY', 'AGREEMENT', 'OTHER', 'DECLARATION'))
);

CREATE INDEX IF NOT EXISTS idx_document_templates_tenant_deleted
    ON public.document_templates (tenant_id, deleted_at, title);

ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS document_templates_isolation_policy ON public.document_templates;
CREATE POLICY document_templates_isolation_policy ON public.document_templates
    USING (tenant_id = current_app_tenant_id())
    WITH CHECK (tenant_id = current_app_tenant_id());

-- Seed de Templates Padrão no tenant matriz caso não existam
INSERT INTO public.document_templates (tenant_id, title, category, version, content, variables, is_active)
SELECT 
    'a0000000-0000-0000-0000-000000000001'::uuid,
    t.title,
    t.category,
    t.version,
    t.content,
    t.variables::jsonb,
    true
FROM (VALUES
    (
        'Contrato Individual de Trabalho (Prazo Indeterminado)',
        'CONTRACT',
        1,
        'Pelo presente instrumento particular de Contrato Individual de Trabalho, de um lado EMPREGADOR e de outro EMPREGADO, celebram este pacto laboral regido pela Consolidação das Leis do Trabalho (CLT)...',
        '["colaborador_nome", "colaborador_cpf", "cargo", "salario_base", "data_admissao", "empresa_razao_social"]'
    ),
    (
        'Acordo Individual de Banco de Horas (CLT Art. 59 § 5º)',
        'AGREEMENT',
        1,
        'Acordo individual escrito para compensação de jornada de trabalho através de regime de Banco de Horas, nos termos do Art. 59, § 5º da CLT...',
        '["colaborador_nome", "colaborador_cpf", "jornada_semanal", "limite_horas_banco", "vigencia_meses"]'
    ),
    (
        'Termo de Consentimento para Tratamento de Dados Pessoais (LGPD)',
        'POLICY',
        1,
        'Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 - LGPD), o titular consente que a organização realize o tratamento de seus dados pessoais para finalidades vinculadas à relação de emprego...',
        '["colaborador_nome", "colaborador_cpf", "finalidade_tratamento"]'
    ),
    (
        'Declaração de Opção de Vale-Transporte',
        'DECLARATION',
        1,
        'Declaração formal de solicitação ou renúncia do benefício de Vale-Transporte instituído pela Lei nº 7.418/1985 e regulamentado pelo Decreto nº 95.247/1987...',
        '["colaborador_nome", "colaborador_cpf", "opcao_transporte", "itinerario_linhas"]'
    )
) AS t(title, category, version, content, variables)
WHERE NOT EXISTS (
    SELECT 1 FROM public.document_templates dt
    WHERE dt.tenant_id = 'a0000000-0000-0000-0000-000000000001'::uuid
      AND dt.title = t.title
);

-- -----------------------------------------------------------------------------
-- 4. Funções RPC para Documentos
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_worker_document_status(
    p_document_id UUID,
    p_status TEXT,
    p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_doc RECORD;
BEGIN
    UPDATE public.worker_personal_documents
    SET status = p_status,
        rejection_reason = p_rejection_reason,
        reviewed_at = now(),
        updated_at = now()
    WHERE id = p_document_id
    RETURNING * INTO v_doc;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Documento não encontrado');
    END IF;

    RETURN jsonb_build_object('success', true, 'data', row_to_json(v_doc));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_worker_personal_documents(
    p_worker_id UUID
)
RETURNS SETOF public.worker_personal_documents AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.worker_personal_documents
    WHERE worker_id = p_worker_id
      AND deleted_at IS NULL
    ORDER BY created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Permissões para aplicação
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_documents TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worker_personal_documents TO couplerh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_templates TO couplerh_app;
GRANT EXECUTE ON FUNCTION public.update_worker_document_status(UUID, TEXT, TEXT) TO couplerh_app;
GRANT EXECUTE ON FUNCTION public.get_worker_personal_documents(UUID) TO couplerh_app;
