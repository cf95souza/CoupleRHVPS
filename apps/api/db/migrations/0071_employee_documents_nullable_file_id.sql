-- ==============================================================================
-- COUPLE RH v2.0 - DOCUMENTOS ELETRÔNICOS SEM FILE_ID PRÉVIO
-- Migration 0071: Permite file_id NULL em public.employee_documents para
-- documentos gerados dinamicamente (ex: Aviso e Recibo de Férias).
-- ==============================================================================

ALTER TABLE public.employee_documents
  ALTER COLUMN file_id DROP NOT NULL;
