-- ==============================================================================
-- COUPLE RH v2.0 - INCIDÊNCIA DE IRRF POR TIPO DE CONTRATO
-- Migration 0070: Adiciona coluna has_irrf em public.contract_types
-- ==============================================================================

ALTER TABLE public.contract_types
  ADD COLUMN IF NOT EXISTS has_irrf BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.contract_types.has_irrf IS
  'Indica se há incidência e retenção de IRRF na fonte para este modelo de contrato.';
