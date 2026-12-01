-- ==============================================================================
-- Migration 0060: Correção definitiva de acentuação UTF-8 em document_templates
-- Item V11.5-06:
-- Utiliza literais Unicode padrão SQL (U&'...') para ser 100% imune à
-- codificação de pipe/terminal (Windows-1252 vs UTF-8) ao restaurar títulos e
-- minutas padrão inseridos pela Migration 0056.
-- ==============================================================================

-- 1. Acordo Individual de Banco de Horas (CLT Art. 59 § 5º)
UPDATE public.document_templates
SET
    title = U&'Acordo Individual de Banco de Horas (CLT Art. 59 \00A7 5\00BA)',
    content = CASE
        WHEN content IS NULL OR content LIKE '%?%' THEN
            U&'Acordo individual escrito para compensa\00E7\00E3o de jornada de trabalho atrav\00E9s de regime de Banco de Horas, nos termos do Art. 59, \00A7 5\00BA da CLT, firmado entre {{empresa_razao_social}} e {{colaborador_nome}} (CPF {{colaborador_cpf}}).'
        ELSE content
    END,
    updated_at = now()
WHERE title LIKE 'Acordo Individual de Banco de Horas%'
  AND (title LIKE '%?%' OR content LIKE '%?%');

-- 2. Declaração de Opção de Vale-Transporte
UPDATE public.document_templates
SET
    title = U&'Declara\00E7\00E3o de Op\00E7\00E3o de Vale-Transporte',
    category = 'DECLARATION',
    content = CASE
        WHEN content IS NULL OR content LIKE '%?%' THEN
            U&'Declara\00E7\00E3o formal de solicita\00E7\00E3o ou ren\00FAncia do benef\00EDcio de Vale-Transporte institu\00EDdo pela Lei n\00BA 7.418/1985 e regulamentado pelo Decreto n\00BA 95.247/1987, assinada por {{colaborador_nome}} (CPF {{colaborador_cpf}}).'
        ELSE content
    END,
    updated_at = now()
WHERE (title LIKE 'Declara%Vale-Transporte%' OR (category = 'DECLARATION' AND title LIKE '%?%'))
  AND (title LIKE '%?%' OR content LIKE '%?%');

-- 3. Contrato Individual de Trabalho (Prazo Indeterminado)
UPDATE public.document_templates
SET
    content = U&'Pelo presente instrumento particular de Contrato Individual de Trabalho, de um lado {{empresa_razao_social}} (EMPREGADOR) e de outro {{colaborador_nome}}, CPF {{colaborador_cpf}} (EMPREGADO), celebram este pacto laboral para o cargo de {{cargo}}, com sal\00E1rio base de {{salario_base}}, regido pela Consolida\00E7\00E3o das Leis do Trabalho (CLT).',
    updated_at = now()
WHERE title LIKE 'Contrato Individual de Trabalho%'
  AND content LIKE '%?%';

-- 4. Termo de Consentimento para Tratamento de Dados Pessoais (LGPD)
UPDATE public.document_templates
SET
    content = U&'Em conformidade com a Lei Geral de Prote\00E7\00E3o de Dados (Lei n\00BA 13.709/2018 - LGPD), o titular {{colaborador_nome}} (CPF {{colaborador_cpf}}) consente que a organiza\00E7\00E3o realize o tratamento de seus dados pessoais para finalidades vinculadas \00E0 rela\00E7\00E3o de emprego.',
    updated_at = now()
WHERE title LIKE 'Termo de Consentimento%LGPD%'
  AND content LIKE '%?%';
