import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const MIGRATIONS_DIR = resolve(__dirname, '../db/migrations');

describe('FASE V12-01 — Validação Estrutural e de Segurança das Migrations DHO (0061 & 0062)', () => {
  const sql0061 = readFileSync(
    resolve(MIGRATIONS_DIR, '0061_dho_org_chart_and_shared_leadership.sql'),
    'utf-8'
  );
  const sql0062 = readFileSync(
    resolve(MIGRATIONS_DIR, '0062_dho_evaluation_360_engine.sql'),
    'utf-8'
  );

  describe('Migration 0061 — Organograma Vivo & Liderança Compartilhada', () => {
    const tables0061 = [
      'org_units',
      'org_unit_leaders',
      'org_unit_members',
      'vacation_schedule_approvals',
    ];

    it('cria todas as tabelas de Organograma, Co-Liderança e Aprovação Multi-Líder', () => {
      for (const table of tables0061) {
        expect(sql0061).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      }
    });

    it('aplica ENABLE e FORCE ROW LEVEL SECURITY + auditoria T29 + grants para couplerh_app em todas as tabelas', () => {
      for (const table of tables0061) {
        expect(sql0061).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
        expect(sql0061).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
        expect(sql0061).toContain(`ON public.${table}\n            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();`);
        expect(sql0061).toContain(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.${table} TO couplerh_app;`);
      }
    });

    it('define trava anti-ciclo hierárquico e suporte a liderança compartilhada/interina', () => {
      expect(sql0061).toContain('CREATE OR REPLACE FUNCTION public.fn_prevent_org_unit_cycle()');
      expect(sql0061).toContain("CHECK (leadership_type IN ('PRIMARY', 'CO_LEADER', 'INTERIM'))");
      expect(sql0061).toContain("CHECK (approval_policy IN ('ANY_LEADER', 'ALL_LEADERS'))");
      expect(sql0061).toContain('CONSTRAINT uq_org_unit_leader UNIQUE (org_unit_id, worker_id)');
      expect(sql0061).toContain('CREATE OR REPLACE FUNCTION public.get_leader_team_worker_ids(');
      expect(sql0061).toContain('CREATE OR REPLACE FUNCTION public.get_worker_leaders(');
    });
  });

  describe('Migration 0062 — Motor de Avaliação 360º com Sigilo Blindado & RBAC', () => {
    const tables0062 = [
      'dho_question_bank',
      'dho_evaluation_cycles',
      'dho_cycle_questions',
      'dho_evaluation_assignments',
      'dho_evaluation_answers',
    ];

    it('cria todas as 5 tabelas do motor de Avaliação 360º', () => {
      for (const table of tables0062) {
        expect(sql0062).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      }
    });

    it('registra as 4 permissões DHO e mantém view_dho_results fora de manager e dp_analyst', () => {
      expect(sql0062).toContain("'manage_dho'");
      expect(sql0062).toContain("'view_dho_results'");
      expect(sql0062).toContain("'approve_team_vacations'");
      expect(sql0062).toContain("'view_team_time_bank'");
      // Confirma que dp_analyst recebe apenas manage_dho (sem view_dho_results)
      expect(sql0062).toMatch(/WHERE r\.slug = 'dp_analyst'[\s\S]*?AND p\.slug IN \('manage_dho'\)/);
      // Confirma que manager recebe apenas approve_team_vacations e view_team_time_bank
      expect(sql0062).toMatch(
        /WHERE r\.slug = 'manager'[\s\S]*?AND p\.slug IN \('approve_team_vacations', 'view_team_time_bank'\)/
      );
    });

    it('blinda dho_evaluation_answers exclusivamente para avaliador próprio ou view_dho_results', () => {
      expect(sql0062).toContain('CREATE POLICY dho_answers_select_confidential ON public.dho_evaluation_answers');
      expect(sql0062).toContain("public.has_permission(tenant_id, 'view_dho_results')");
      expect(sql0062).toContain('a.evaluator_worker_id = public.current_app_worker_id()');
      // Nenhuma policy de escrita em dho_evaluation_answers permite forjar resposta de terceiro
      expect(sql0062).toContain('CREATE POLICY dho_answers_insert_self_only ON public.dho_evaluation_answers');
      expect(sql0062).toContain('CREATE POLICY dho_answers_update_self_only ON public.dho_evaluation_answers');
    });

    it('aplica ENABLE e FORCE ROW LEVEL SECURITY + auditoria T29 + grants para couplerh_app em todas as tabelas', () => {
      for (const table of tables0062) {
        expect(sql0062).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
        expect(sql0062).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
        expect(sql0062).toContain(`ON public.${table}\n            FOR EACH ROW EXECUTE FUNCTION audit.audit_trigger_func();`);
        expect(sql0062).toContain(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.${table} TO couplerh_app;`);
      }
    });

    it('popula seed idempotente com 24 perguntas corporativas em UTF-8 limpo (sem caracteres corrompidos)', () => {
      expect(sql0062).toContain('CREATE OR REPLACE FUNCTION public.seed_default_dho_questions_for_tenant(p_tenant_id UUID)');
      expect(sql0062).not.toContain('????');
      expect(sql0062).not.toContain('\uFFFD');
      const questionRows = sql0062.match(/\(p_tenant_id, '(PERFORMANCE|POTENTIAL|CULTURE|LEADERSHIP|TECHNICAL)'/g) || [];
      expect(questionRows.length).toBe(24);
    });
  });
});
