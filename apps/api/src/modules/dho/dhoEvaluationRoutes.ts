import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import pg from 'pg';
import { authenticate, requireAnyPermission, requirePermission } from '../auth/authMiddleware.js';
import {
  computeCycle360Analytics,
  EvaluationCycleType,
  generate360MatrixFromOrg,
  OrgUnitLeaderRow,
  OrgUnitMemberRow,
  OrgUnitRow,
  QuestionAnswerType,
  QuestionPillar,
  RelationshipType,
} from './dhoAnalyticsEngine.js';

const questionSchema = z.object({
  pillar: z.enum(['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL']),
  category: z.string().trim().min(2).max(120),
  question_text: z.string().trim().min(5).max(800),
  helper_text: z.string().trim().max(500).nullable().optional(),
  answer_type: z.enum(['SCALE_1_5', 'SCALE_1_10', 'OPEN_TEXT', 'YES_NO']).default('SCALE_1_5'),
  target_audience: z.enum(['ALL', 'LEADERS_ONLY', 'NON_LEADERS']).default('ALL'),
  weight: z.number().positive().max(10).default(1),
  is_required: z.boolean().default(true),
  is_active: z.boolean().optional(),
});

const createCycleSchema = z.object({
  company_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3, 'Informe um título para o ciclo.').max(180),
  description: z.string().trim().max(1000).nullable().optional(),
  cycle_type: z.enum(['90', '180', '360']).default('360'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inicial inválida.'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data final inválida.'),
  weight_self: z.number().min(0).max(100).default(15),
  weight_leader: z.number().min(0).max(100).default(45),
  weight_subordinate: z.number().min(0).max(100).default(25),
  weight_peer: z.number().min(0).max(100).default(15),
  min_responses_anonymity: z.number().int().min(1).max(10).default(2),
  allow_peer_evaluation: z.boolean().default(true),
});

const updateCycleSchema = createCycleSchema.partial();

const setCycleQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        question_id: z.string().uuid(),
        target_relationship: z
          .enum(['ALL', 'SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER'])
          .optional()
          .default('ALL'),
        weight: z.number().positive().max(10).optional(),
        is_required: z.boolean().optional(),
        sort_order: z.number().int().min(0).optional(),
      })
    )
    .min(1, 'Selecione ao menos uma pergunta para o ciclo.'),
});

const generateMatrixSchema = z.object({
  preview_only: z.boolean().optional().default(false),
  replace_existing: z.boolean().optional().default(true),
  include_peers: z.boolean().optional(),
});

const manualAssignmentSchema = z.object({
  evaluator_worker_id: z.string().uuid(),
  evaluated_worker_id: z.string().uuid(),
  relationship_type: z.enum(['SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER']),
  org_unit_id: z.string().uuid().nullable().optional(),
});

const cycleStatusSchema = z.object({
  status: z.enum(['DRAFT', 'OPEN', 'CALIBRATION', 'CLOSED', 'ARCHIVED']),
});

const saveAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        cycle_question_id: z.string().uuid(),
        score_value: z.number().min(0).max(10).nullable().optional(),
        text_answer: z.string().max(4000).nullable().optional(),
      })
    )
    .min(1),
});

async function resolveCurrentWorkerId(
  client: pg.PoolClient,
  user: { sub?: string; worker_id?: string | null; tenant_id?: string | null }
): Promise<string | null> {
  if (user.worker_id) return user.worker_id;
  if (!user.sub || !user.tenant_id) return null;
  const { rows } = await client.query(
    `SELECT id FROM public.workers WHERE tenant_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
    [user.tenant_id, user.sub]
  );
  return rows[0]?.id ?? null;
}

export const dhoEvaluationRoutes: FastifyPluginAsync = async (app) => {
  const manageDhoGuard = [authenticate, requirePermission('manage_dho')];
  const readDhoGuard = [
    authenticate,
    requireAnyPermission(['manage_dho', 'view_dho_results']),
  ];
  const confidentialResultsGuard = [authenticate, requirePermission('view_dho_results')];

  // ============================================================================
  // 1. BANCO DE PERGUNTAS (/api/v1/dho/questions)
  // ============================================================================

  app.get('/questions', { preHandler: readDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const query = (request.query || {}) as {
      pillar?: string;
      include_inactive?: string;
      search?: string;
    };
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }

    try {
      const rows = await request.withContext(async (client) => {
        const params: any[] = [tenantId];
        const filters = ['tenant_id = $1::uuid'];
        if (query.include_inactive !== 'true') filters.push('is_active = TRUE');
        if (query.pillar && ['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'].includes(query.pillar)) {
          params.push(query.pillar);
          filters.push(`pillar = $${params.length}`);
        }
        if (query.search && query.search.trim().length > 0) {
          params.push(`%${query.search.trim()}%`);
          filters.push(`(question_text ILIKE $${params.length} OR category ILIKE $${params.length})`);
        }
        const res = await client.query(
          `SELECT * FROM public.dho_question_bank
           WHERE ${filters.join(' AND ')}
           ORDER BY pillar ASC, category ASC, created_at ASC`,
          params
        );
        return res.rows;
      });
      return reply.send({ success: true, data: rows });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao listar banco de perguntas');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao listar perguntas.' });
    }
  });

  app.post('/questions', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }
    const parsed = questionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para pergunta.',
      });
    }
    const d = parsed.data;
    try {
      const created = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.dho_question_bank (
             tenant_id, pillar, category, question_text, helper_text,
             answer_type, target_audience, weight, is_required, is_active
           ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)
           RETURNING *`,
          [
            tenantId,
            d.pillar,
            d.category,
            d.question_text,
            d.helper_text ?? null,
            d.answer_type,
            d.target_audience,
            d.weight,
            d.is_required,
          ]
        );
        return rows[0];
      });
      return reply.status(201).send({ success: true, data: created });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao criar pergunta');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao criar pergunta.' });
    }
  });

  app.patch('/questions/:id', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    const parsed = questionSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: parsed.error.issues[0]?.message || 'Dados inválidos.' });
    }
    const entries = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return reply.status(400).send({ success: false, error: 'Nenhum campo informado.' });
    }
    try {
      const updated = await request.withContext(async (client) => {
        const sets = entries.map(([col], i) => `"${col}" = $${i + 3}`);
        sets.push('updated_at = NOW()');
        const { rows } = await client.query(
          `UPDATE public.dho_question_bank
           SET ${sets.join(', ')}
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [id, tenantId, ...entries.map(([, v]) => v)]
        );
        return rows[0] || null;
      });
      if (!updated) return reply.status(404).send({ success: false, error: 'Pergunta não encontrada.' });
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao atualizar pergunta');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao atualizar pergunta.' });
    }
  });

  app.delete('/questions/:id', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    try {
      const updated = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `UPDATE public.dho_question_bank
           SET is_active = FALSE, updated_at = NOW()
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [id, tenantId]
        );
        return rows[0] || null;
      });
      if (!updated) return reply.status(404).send({ success: false, error: 'Pergunta não encontrada.' });
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao desativar pergunta');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao remover pergunta.' });
    }
  });

  app.post('/questions/seed-defaults', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }
    try {
      const insertedCount = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT public.seed_default_dho_questions_for_tenant($1::uuid) AS inserted_count`,
          [tenantId]
        );
        return Number(rows[0]?.inserted_count ?? 0);
      });
      return reply.send({ success: true, data: { inserted_count: insertedCount } });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao popular perguntas padrão');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao popular perguntas.' });
    }
  });

  // ============================================================================
  // 2. CICLOS DE AVALIAÇÃO 360º (/api/v1/dho/cycles)
  // ============================================================================

  app.get('/cycles', { preHandler: readDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }
    try {
      const cycles = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT c.*,
                  comp.trade_name AS company_name,
                  (SELECT COUNT(*)::int FROM public.dho_cycle_questions q WHERE q.cycle_id = c.id) AS questions_count,
                  (SELECT COUNT(*)::int FROM public.dho_evaluation_assignments a WHERE a.cycle_id = c.id AND a.status <> 'EXEMPT') AS total_assignments,
                  (SELECT COUNT(*)::int FROM public.dho_evaluation_assignments a WHERE a.cycle_id = c.id AND a.status = 'SUBMITTED') AS submitted_assignments
           FROM public.dho_evaluation_cycles c
           LEFT JOIN public.companies comp ON comp.id = c.company_id
           WHERE c.tenant_id = $1::uuid
           ORDER BY c.created_at DESC`,
          [tenantId]
        );
        return rows.map((r) => ({
          ...r,
          adherence_rate:
            r.total_assignments > 0
              ? Math.round((r.submitted_assignments / r.total_assignments) * 10000) / 100
              : 0,
        }));
      });
      return reply.send({ success: true, data: cycles });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao listar ciclos 360º');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao listar ciclos.' });
    }
  });

  app.get('/cycles/:id', { preHandler: readDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    try {
      const detail = await request.withContext(async (client) => {
        const cycleRes = await client.query(
          `SELECT * FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId]
        );
        if (cycleRes.rowCount === 0) return null;
        const questionsRes = await client.query(
          `SELECT * FROM public.dho_cycle_questions
           WHERE cycle_id = $1::uuid AND tenant_id = $2::uuid
           ORDER BY sort_order ASC, created_at ASC`,
          [id, tenantId]
        );
        return {
          ...cycleRes.rows[0],
          questions: questionsRes.rows,
        };
      });
      if (!detail) return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      return reply.send({ success: true, data: detail });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao detalhar ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar ciclo.' });
    }
  });

  app.post('/cycles', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const userId = request.user?.sub;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }
    const parsed = createCycleSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para criação do ciclo.',
      });
    }
    const d = parsed.data;
    if (d.end_date < d.start_date) {
      return reply.status(400).send({
        success: false,
        error: 'A data de encerramento deve ser igual ou posterior à data de início.',
      });
    }

    try {
      const created = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.dho_evaluation_cycles (
             tenant_id, company_id, title, description, cycle_type,
             start_date, end_date, weight_self, weight_leader,
             weight_subordinate, weight_peer, min_responses_anonymity,
             allow_peer_evaluation, status, created_by
           ) VALUES (
             $1::uuid, $2::uuid, $3, $4, $5,
             $6::date, $7::date, $8, $9,
             $10, $11, $12,
             $13, 'DRAFT', $14::uuid
           )
           RETURNING *`,
          [
            tenantId,
            d.company_id ?? null,
            d.title,
            d.description ?? null,
            d.cycle_type,
            d.start_date,
            d.end_date,
            d.weight_self,
            d.weight_leader,
            d.weight_subordinate,
            d.weight_peer,
            d.min_responses_anonymity,
            d.allow_peer_evaluation,
            userId ?? null,
          ]
        );
        return rows[0];
      });
      return reply.status(201).send({ success: true, data: created });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao criar ciclo 360º');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao criar ciclo.' });
    }
  });

  app.patch('/cycles/:id', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    const parsed = updateCycleSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: parsed.error.issues[0]?.message || 'Dados inválidos.' });
    }
    const entries = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return reply.status(400).send({ success: false, error: 'Nenhum campo informado.' });
    }

    try {
      const updated = await request.withContext(async (client) => {
        const sets = entries.map(([col], i) => `"${col}" = $${i + 3}`);
        sets.push('updated_at = NOW()');
        const { rows } = await client.query(
          `UPDATE public.dho_evaluation_cycles
           SET ${sets.join(', ')}
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [id, tenantId, ...entries.map(([, v]) => v)]
        );
        return rows[0] || null;
      });
      if (!updated) return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao atualizar ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao atualizar ciclo.' });
    }
  });

  app.delete('/cycles/:id', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    try {
      const res = await request.withContext(async (client) => {
        const cur = await client.query(
          `SELECT status FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId]
        );
        if (cur.rowCount === 0) return 'NOT_FOUND';
        if (cur.rows[0].status !== 'DRAFT') return 'NOT_DRAFT';
        await client.query(
          `DELETE FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId]
        );
        return 'DELETED';
      });
      if (res === 'NOT_FOUND') return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      if (res === 'NOT_DRAFT') {
        return reply.status(409).send({
          success: false,
          error: 'Somente ciclos em Rascunho (DRAFT) podem ser excluídos. Arquive ciclos já abertos.',
        });
      }
      return reply.send({ success: true });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao excluir ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao excluir ciclo.' });
    }
  });

  /**
   * PUT /api/v1/dho/cycles/:id/questions
   * Grava o snapshot imutável das perguntas selecionadas para o ciclo.
   */
  app.put('/cycles/:id/questions', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID do ciclo inválido.' });
    }
    const parsed = setCycleQuestionsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Lista de perguntas inválida.',
      });
    }

    try {
      const saved = await request.withContext(async (client) => {
        const cycleRes = await client.query(
          `SELECT status FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );
        if (cycleRes.rowCount === 0) throw new Error('NAO_ENCONTRADO');
        if (cycleRes.rows[0].status !== 'DRAFT') throw new Error('CICLO_NAO_DRAFT');

        const qIds = parsed.data.questions.map((q) => q.question_id);
        const bankRes = await client.query(
          `SELECT * FROM public.dho_question_bank WHERE tenant_id = $1::uuid AND id = ANY($2::uuid[])`,
          [tenantId, qIds]
        );
        const bankMap = new Map(bankRes.rows.map((r) => [r.id, r]));

        await client.query(
          `DELETE FROM public.dho_cycle_questions WHERE cycle_id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );

        const inserted: any[] = [];
        for (let idx = 0; idx < parsed.data.questions.length; idx++) {
          const item = parsed.data.questions[idx];
          const bankQ = bankMap.get(item.question_id);
          if (!bankQ) continue;

          // Se a pergunta do banco for exclusiva para líderes e não foi especificado target_relationship,
          // vincula automaticamente a SUBORDINATE_TO_LEADER (ou mantém o informado)
          const targetRel =
            item.target_relationship !== 'ALL'
              ? item.target_relationship
              : bankQ.target_audience === 'LEADERS_ONLY'
                ? 'SUBORDINATE_TO_LEADER'
                : 'ALL';

          const { rows } = await client.query(
            `INSERT INTO public.dho_cycle_questions (
               tenant_id, cycle_id, question_id, question_text_snapshot,
               helper_text_snapshot, pillar, category_snapshot, answer_type,
               target_relationship, weight, is_required, sort_order
             ) VALUES (
               $1::uuid, $2::uuid, $3::uuid, $4,
               $5, $6, $7, $8,
               $9, $10, $11, $12
             )
             RETURNING *`,
            [
              tenantId,
              cycleId,
              bankQ.id,
              bankQ.question_text,
              bankQ.helper_text ?? null,
              bankQ.pillar,
              bankQ.category,
              bankQ.answer_type,
              targetRel,
              item.weight ?? bankQ.weight,
              item.is_required ?? bankQ.is_required,
              item.sort_order ?? idx,
            ]
          );
          inserted.push(rows[0]);
        }
        return inserted;
      });
      return reply.send({ success: true, data: saved });
    } catch (err: any) {
      if (err.message === 'NAO_ENCONTRADO') {
        return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      }
      if (err.message === 'CICLO_NAO_DRAFT') {
        return reply.status(409).send({
          success: false,
          error: 'As perguntas só podem ser alteradas enquanto o ciclo estiver em Rascunho (DRAFT).',
        });
      }
      request.log.error(err, '[DHO] Erro ao vincular perguntas ao ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao salvar perguntas.' });
    }
  });

  /**
   * POST /api/v1/dho/cycles/:id/generate-matrix
   * Lê o Organograma Vivo (com suporte a Liderança Compartilhada) e gera
   * automaticamente a matriz de atribuições do ciclo (ou retorna prévia).
   */
  app.post('/cycles/:id/generate-matrix', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID do ciclo inválido.' });
    }

    const parsed = generateMatrixSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
    }

    try {
      const result = await request.withContext(async (client) => {
        const cycleRes = await client.query(
          `SELECT * FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );
        if (cycleRes.rowCount === 0) throw new Error('NAO_ENCONTRADO');
        const cycle = cycleRes.rows[0];
        if (!parsed.data.preview_only && cycle.status !== 'DRAFT') {
          throw new Error('CICLO_NAO_DRAFT');
        }

        const unitParams: any[] = [tenantId];
        const unitWhere = ['tenant_id = $1::uuid', 'is_active = TRUE'];
        if (cycle.company_id) {
          unitParams.push(cycle.company_id);
          unitWhere.push(`(company_id = $${unitParams.length}::uuid OR company_id IS NULL)`);
        }

        const unitsRes = await client.query<OrgUnitRow>(
          `SELECT id, tenant_id, company_id, parent_unit_id, department_id, cost_center_id,
                  name, code, description, unit_type, approval_policy, color_hex, sort_order, is_active
           FROM public.org_units WHERE ${unitWhere.join(' AND ')}`,
          unitParams
        );
        const unitIds = unitsRes.rows.map((u) => u.id);
        const leadersRes =
          unitIds.length > 0
            ? await client.query<OrgUnitLeaderRow>(
                `SELECT id, org_unit_id, worker_id, leadership_type,
                        can_approve_vacations, can_approve_time_adjustments, can_view_time_bank,
                        valid_from::text AS valid_from, valid_until::text AS valid_until
                 FROM public.org_unit_leaders
                 WHERE tenant_id = $1::uuid AND org_unit_id = ANY($2::uuid[])`,
                [tenantId, unitIds]
              )
            : { rows: [] as OrgUnitLeaderRow[] };

        const membersRes =
          unitIds.length > 0
            ? await client.query<OrgUnitMemberRow>(
                `SELECT id, org_unit_id, worker_id, contract_id, is_primary_unit, role_label,
                        joined_at::text AS joined_at
                 FROM public.org_unit_members
                 WHERE tenant_id = $1::uuid AND org_unit_id = ANY($2::uuid[])`,
                [tenantId, unitIds]
              )
            : { rows: [] as OrgUnitMemberRow[] };

        const drafts = generate360MatrixFromOrg({
          units: unitsRes.rows,
          leaders: leadersRes.rows,
          members: membersRes.rows,
          cycleType: cycle.cycle_type as EvaluationCycleType,
          allowPeerEvaluation: parsed.data.include_peers ?? Boolean(cycle.allow_peer_evaluation),
        });

        const byRelationship: Record<RelationshipType, number> = {
          SELF: 0,
          LEADER_TO_SUBORDINATE: 0,
          SUBORDINATE_TO_LEADER: 0,
          PEER: 0,
        };
        for (const d of drafts) byRelationship[d.relationship_type]++;

        if (!parsed.data.preview_only) {
          if (parsed.data.replace_existing) {
            await client.query(
              `DELETE FROM public.dho_evaluation_assignments
               WHERE cycle_id = $1::uuid AND tenant_id = $2::uuid AND status = 'PENDING'`,
              [cycleId, tenantId]
            );
          }
          for (const d of drafts) {
            await client.query(
              `INSERT INTO public.dho_evaluation_assignments (
                 tenant_id, cycle_id, evaluator_worker_id, evaluated_worker_id,
                 relationship_type, org_unit_id, status
               ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6::uuid, 'PENDING')
               ON CONFLICT (cycle_id, evaluator_worker_id, evaluated_worker_id, relationship_type) DO NOTHING`,
              [
                tenantId,
                cycleId,
                d.evaluator_worker_id,
                d.evaluated_worker_id,
                d.relationship_type,
                d.org_unit_id,
              ]
            );
          }
        }

        return {
          preview_only: parsed.data.preview_only,
          total_generated: drafts.length,
          by_relationship: byRelationship,
          unique_participants: new Set([
            ...drafts.map((d) => d.evaluator_worker_id),
            ...drafts.map((d) => d.evaluated_worker_id),
          ]).size,
        };
      });

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      if (err.message === 'NAO_ENCONTRADO') {
        return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      }
      if (err.message === 'CICLO_NAO_DRAFT') {
        return reply.status(409).send({
          success: false,
          error: 'A geração automática em massa só pode ser executada com o ciclo em Rascunho (DRAFT).',
        });
      }
      request.log.error(err, '[DHO] Erro ao gerar matriz 360º a partir do organograma');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao gerar matriz.' });
    }
  });

  /**
   * GET /api/v1/dho/cycles/:id/assignments
   * Acompanhamento de adesão e revisão da matriz (JAMAIS expõe notas/respostas).
   */
  app.get('/cycles/:id/assignments', { preHandler: readDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT a.id, a.cycle_id, a.evaluator_worker_id, a.evaluated_worker_id,
                  a.relationship_type, a.org_unit_id, a.status,
                  a.started_at, a.submitted_at,
                  ev.full_name AS evaluator_name,
                  ee.full_name AS evaluated_name,
                  u.name AS org_unit_name
           FROM public.dho_evaluation_assignments a
           JOIN public.workers ev ON ev.id = a.evaluator_worker_id
           JOIN public.workers ee ON ee.id = a.evaluated_worker_id
           LEFT JOIN public.org_units u ON u.id = a.org_unit_id
           WHERE a.tenant_id = $1::uuid AND a.cycle_id = $2::uuid
           ORDER BY (a.status = 'PENDING') DESC, u.name ASC, ev.full_name ASC`,
          [tenantId, cycleId]
        );

        const active = rows.filter((r) => r.status !== 'EXEMPT');
        const submitted = active.filter((r) => r.status === 'SUBMITTED');
        const byUnitMap = new Map<string, { org_unit_id: string | null; org_unit_name: string; total: number; submitted: number }>();

        for (const r of active) {
          const key = r.org_unit_id || 'sem-unidade';
          const cur = byUnitMap.get(key) ?? {
            org_unit_id: r.org_unit_id,
            org_unit_name: r.org_unit_name || 'Sem Unidade',
            total: 0,
            submitted: 0,
          };
          cur.total++;
          if (r.status === 'SUBMITTED') cur.submitted++;
          byUnitMap.set(key, cur);
        }

        return {
          items: rows,
          adherence: {
            total: active.length,
            submitted: submitted.length,
            pending: active.filter((r) => r.status === 'PENDING').length,
            in_progress: active.filter((r) => r.status === 'IN_PROGRESS').length,
            rate: active.length > 0 ? Math.round((submitted.length / active.length) * 10000) / 100 : 0,
            by_unit: Array.from(byUnitMap.values()).map((u) => ({
              ...u,
              rate: u.total > 0 ? Math.round((u.submitted / u.total) * 10000) / 100 : 0,
            })),
          },
        };
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao consultar atribuições do ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar matriz.' });
    }
  });

  app.post('/cycles/:id/assignments', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    const parsed = manualAssignmentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Dados inválidos para atribuição.' });
    }
    const d = parsed.data;
    try {
      const created = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.dho_evaluation_assignments (
             tenant_id, cycle_id, evaluator_worker_id, evaluated_worker_id,
             relationship_type, org_unit_id, status
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6::uuid, 'PENDING')
           ON CONFLICT (cycle_id, evaluator_worker_id, evaluated_worker_id, relationship_type) DO UPDATE
             SET org_unit_id = EXCLUDED.org_unit_id, updated_at = NOW()
           RETURNING *`,
          [
            tenantId,
            cycleId,
            d.evaluator_worker_id,
            d.evaluated_worker_id,
            d.relationship_type,
            d.org_unit_id ?? null,
          ]
        );
        return rows[0];
      });
      return reply.status(201).send({ success: true, data: created });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao criar atribuição manual');
      return reply.status(400).send({ success: false, error: err.message || 'Erro ao adicionar avaliação.' });
    }
  });

  app.delete(
    '/cycles/:id/assignments/:assignmentId',
    { preHandler: manageDhoGuard },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: cycleId, assignmentId } = request.params as { id: string; assignmentId: string };
      if (
        !tenantId ||
        !request.withContext ||
        !z.string().uuid().safeParse(cycleId).success ||
        !z.string().uuid().safeParse(assignmentId).success
      ) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }
      try {
        const res = await request.withContext(async (client) => {
          const cur = await client.query(
            `SELECT status FROM public.dho_evaluation_assignments
             WHERE id = $1::uuid AND cycle_id = $2::uuid AND tenant_id = $3::uuid`,
            [assignmentId, cycleId, tenantId]
          );
          if (cur.rowCount === 0) return 'NOT_FOUND';
          if (cur.rows[0].status === 'SUBMITTED') return 'SUBMITTED';
          await client.query(
            `DELETE FROM public.dho_evaluation_assignments
             WHERE id = $1::uuid AND cycle_id = $2::uuid AND tenant_id = $3::uuid`,
            [assignmentId, cycleId, tenantId]
          );
          return 'DELETED';
        });
        if (res === 'NOT_FOUND') return reply.status(404).send({ success: false, error: 'Atribuição não encontrada.' });
        if (res === 'SUBMITTED') {
          return reply.status(409).send({
            success: false,
            error: 'Não é possível remover uma avaliação já submetida.',
          });
        }
        return reply.send({ success: true });
      } catch (err: any) {
        request.log.error(err, '[DHO] Erro ao remover atribuição');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao remover.' });
      }
    }
  );

  /**
   * POST /api/v1/dho/cycles/:id/status
   * Transição controlada de estado do ciclo (DRAFT -> OPEN -> CALIBRATION -> CLOSED -> ARCHIVED).
   */
  app.post('/cycles/:id/status', { preHandler: manageDhoGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    const parsed = cycleStatusSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Status de ciclo inválido.' });
    }
    const nextStatus = parsed.data.status;

    try {
      const updated = await request.withContext(async (client) => {
        const curRes = await client.query(
          `SELECT * FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );
        if (curRes.rowCount === 0) throw new Error('NAO_ENCONTRADO');

        if (nextStatus === 'OPEN') {
          const qCount = await client.query(
            `SELECT COUNT(*)::int AS total FROM public.dho_cycle_questions WHERE cycle_id = $1::uuid`,
            [cycleId]
          );
          if ((qCount.rows[0]?.total ?? 0) === 0) throw new Error('SEM_PERGUNTAS');

          const aCount = await client.query(
            `SELECT COUNT(*)::int AS total FROM public.dho_evaluation_assignments WHERE cycle_id = $1::uuid`,
            [cycleId]
          );
          if ((aCount.rows[0]?.total ?? 0) === 0) throw new Error('SEM_MATRIZ');
        }

        const { rows } = await client.query(
          `UPDATE public.dho_evaluation_cycles
           SET status = $3,
               opened_at = CASE WHEN $3 = 'OPEN' AND opened_at IS NULL THEN NOW() ELSE opened_at END,
               closed_at = CASE WHEN $3 = 'CLOSED' THEN NOW() ELSE closed_at END,
               updated_at = NOW()
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [cycleId, tenantId, nextStatus]
        );
        return rows[0];
      });

      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      if (err.message === 'NAO_ENCONTRADO') {
        return reply.status(404).send({ success: false, error: 'Ciclo não encontrado.' });
      }
      if (err.message === 'SEM_PERGUNTAS') {
        return reply.status(400).send({
          success: false,
          error: 'Adicione ao menos uma pergunta ao ciclo antes de abri-lo para respostas.',
        });
      }
      if (err.message === 'SEM_MATRIZ') {
        return reply.status(400).send({
          success: false,
          error: 'Gere a matriz de participantes pelo Organograma antes de abrir o ciclo.',
        });
      }
      request.log.error(err, '[DHO] Erro ao alterar status do ciclo');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao atualizar status.' });
    }
  });

  // ============================================================================
  // 3. FLUXO DO AVALIADOR AUTENTICADO (PWA & Web — /api/v1/dho/my-evaluations)
  // ============================================================================

  app.get('/my-evaluations', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }
    try {
      const items = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) return [];

        const { rows } = await client.query(
          `SELECT a.id AS assignment_id,
                  a.cycle_id,
                  a.evaluated_worker_id,
                  a.relationship_type,
                  a.status,
                  a.started_at,
                  a.submitted_at,
                  c.title AS cycle_title,
                  c.cycle_type,
                  c.end_date::text AS cycle_end_date,
                  c.status AS cycle_status,
                  ee.full_name AS evaluated_name,
                  pos.title AS evaluated_position,
                  u.name AS org_unit_name,
                  (
                    SELECT COUNT(*)::int FROM public.dho_cycle_questions q
                    WHERE q.cycle_id = a.cycle_id
                      AND (q.target_relationship = 'ALL' OR q.target_relationship = a.relationship_type)
                  ) AS total_questions,
                  (
                    SELECT COUNT(*)::int FROM public.dho_evaluation_answers ans
                    WHERE ans.assignment_id = a.id
                  ) AS answered_questions
           FROM public.dho_evaluation_assignments a
           JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
           JOIN public.workers ee ON ee.id = a.evaluated_worker_id
           LEFT JOIN public.org_units u ON u.id = a.org_unit_id
           LEFT JOIN LATERAL (
             SELECT ct.position_id FROM public.contracts ct
             WHERE ct.worker_id = ee.id AND ct.tenant_id = $1::uuid
             ORDER BY (ct.status = 'ACTIVE') DESC, ct.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           WHERE a.tenant_id = $1::uuid
             AND a.evaluator_worker_id = $2::uuid
             AND a.status <> 'EXEMPT'
             AND c.status IN ('OPEN', 'CALIBRATION', 'CLOSED')
           ORDER BY (c.status = 'OPEN' AND a.status <> 'SUBMITTED') DESC,
                    c.end_date ASC, ee.full_name ASC`,
          [tenantId, workerId]
        );
        return rows;
      });
      return reply.send({ success: true, data: items });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao carregar avaliações do colaborador');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar avaliações.' });
    }
  });

  app.get('/assignments/:id/form', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: assignmentId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(assignmentId).success) {
      return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
    }

    try {
      const form = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) throw new Error('FORBIDDEN');

        const assignRes = await client.query(
          `SELECT a.*, c.title AS cycle_title, c.end_date::text AS cycle_end_date, c.status AS cycle_status,
                  ee.full_name AS evaluated_name, u.name AS org_unit_name
           FROM public.dho_evaluation_assignments a
           JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
           JOIN public.workers ee ON ee.id = a.evaluated_worker_id
           LEFT JOIN public.org_units u ON u.id = a.org_unit_id
           WHERE a.id = $1::uuid AND a.tenant_id = $2::uuid`,
          [assignmentId, tenantId]
        );
        if (assignRes.rowCount === 0) throw new Error('NOT_FOUND');
        const assignment = assignRes.rows[0];
        if (assignment.evaluator_worker_id !== workerId) throw new Error('FORBIDDEN');

        const questionsRes = await client.query(
          `SELECT * FROM public.dho_cycle_questions
           WHERE cycle_id = $1::uuid AND tenant_id = $2::uuid
             AND (target_relationship = 'ALL' OR target_relationship = $3)
           ORDER BY sort_order ASC, created_at ASC`,
          [assignment.cycle_id, tenantId, assignment.relationship_type]
        );

        const answersRes = await client.query(
          `SELECT cycle_question_id, score_value, text_answer
           FROM public.dho_evaluation_answers
           WHERE assignment_id = $1::uuid AND tenant_id = $2::uuid`,
          [assignmentId, tenantId]
        );

        return {
          assignment,
          questions: questionsRes.rows,
          answers: answersRes.rows,
          confidentiality_notice:
            'Suas respostas são 100% confidenciais e protegidas no servidor. Apenas a Gerência de RH possui acesso aos resultados consolidados.',
        };
      });

      return reply.send({ success: true, data: form });
    } catch (err: any) {
      if (err.message === 'FORBIDDEN') {
        return reply.status(403).send({ success: false, error: 'Acesso negado a esta avaliação.' });
      }
      if (err.message === 'NOT_FOUND') {
        return reply.status(404).send({ success: false, error: 'Avaliação não encontrada.' });
      }
      request.log.error(err, '[DHO] Erro ao abrir formulário 360º');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar formulário.' });
    }
  });

  app.post('/assignments/:id/answers', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: assignmentId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(assignmentId).success) {
      return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
    }
    const parsed = saveAnswersSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Respostas inválidas.' });
    }

    try {
      const savedCount = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) throw new Error('FORBIDDEN');

        const assignRes = await client.query(
          `SELECT a.id, a.evaluator_worker_id, a.status, c.status AS cycle_status
           FROM public.dho_evaluation_assignments a
           JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
           WHERE a.id = $1::uuid AND a.tenant_id = $2::uuid`,
          [assignmentId, tenantId]
        );
        if (assignRes.rowCount === 0) throw new Error('NOT_FOUND');
        const assign = assignRes.rows[0];
        if (assign.evaluator_worker_id !== workerId) throw new Error('FORBIDDEN');
        if (assign.cycle_status !== 'OPEN') throw new Error('CYCLE_CLOSED');
        if (assign.status === 'SUBMITTED') throw new Error('ALREADY_SUBMITTED');

        let count = 0;
        for (const ans of parsed.data.answers) {
          const hasScore = ans.score_value !== null && ans.score_value !== undefined;
          const trimmedText = ans.text_answer ? ans.text_answer.trim() : null;
          if (!hasScore && (!trimmedText || trimmedText.length === 0)) continue;

          await client.query(
            `INSERT INTO public.dho_evaluation_answers (
               tenant_id, assignment_id, cycle_question_id, score_value, text_answer
             ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5)
             ON CONFLICT (assignment_id, cycle_question_id) DO UPDATE SET
               score_value = EXCLUDED.score_value,
               text_answer = EXCLUDED.text_answer,
               updated_at = NOW()`,
            [tenantId, assignmentId, ans.cycle_question_id, hasScore ? ans.score_value : null, trimmedText]
          );
          count++;
        }

        if (assign.status === 'PENDING') {
          await client.query(
            `UPDATE public.dho_evaluation_assignments
             SET status = 'IN_PROGRESS', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
             WHERE id = $1::uuid AND tenant_id = $2::uuid`,
            [assignmentId, tenantId]
          );
        }
        return count;
      });

      return reply.send({ success: true, data: { saved_count: savedCount } });
    } catch (err: any) {
      if (err.message === 'FORBIDDEN') return reply.status(403).send({ success: false, error: 'Acesso negado.' });
      if (err.message === 'NOT_FOUND') return reply.status(404).send({ success: false, error: 'Avaliação não encontrada.' });
      if (err.message === 'CYCLE_CLOSED') {
        return reply.status(409).send({ success: false, error: 'Este ciclo de avaliação não está mais aberto.' });
      }
      if (err.message === 'ALREADY_SUBMITTED') {
        return reply.status(409).send({ success: false, error: 'Esta avaliação já foi enviada e selada.' });
      }
      request.log.error(err, '[DHO] Erro ao salvar rascunho de respostas');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao salvar respostas.' });
    }
  });

  app.post('/assignments/:id/submit', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: assignmentId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(assignmentId).success) {
      return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
    }
    const bodyObj = (request.body || {}) as { answers?: any[] };
    const optionalParsed = bodyObj.answers
      ? saveAnswersSchema.safeParse({ answers: bodyObj.answers })
      : null;

    if (optionalParsed && !optionalParsed.success) {
      return reply.status(400).send({ success: false, error: 'Formato de respostas inválido.' });
    }

    try {
      const submitted = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) throw new Error('FORBIDDEN');

        const assignRes = await client.query(
          `SELECT a.*, c.status AS cycle_status
           FROM public.dho_evaluation_assignments a
           JOIN public.dho_evaluation_cycles c ON c.id = a.cycle_id
           WHERE a.id = $1::uuid AND a.tenant_id = $2::uuid`,
          [assignmentId, tenantId]
        );
        if (assignRes.rowCount === 0) throw new Error('NOT_FOUND');
        const assign = assignRes.rows[0];
        if (assign.evaluator_worker_id !== workerId) throw new Error('FORBIDDEN');
        if (assign.cycle_status !== 'OPEN') throw new Error('CYCLE_CLOSED');
        if (assign.status === 'SUBMITTED') throw new Error('ALREADY_SUBMITTED');

        if (optionalParsed?.success) {
          for (const ans of optionalParsed.data.answers) {
            const hasScore = ans.score_value !== null && ans.score_value !== undefined;
            const trimmedText = ans.text_answer ? ans.text_answer.trim() : null;
            if (!hasScore && (!trimmedText || trimmedText.length === 0)) continue;
            await client.query(
              `INSERT INTO public.dho_evaluation_answers (
                 tenant_id, assignment_id, cycle_question_id, score_value, text_answer
               ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5)
               ON CONFLICT (assignment_id, cycle_question_id) DO UPDATE SET
                 score_value = EXCLUDED.score_value,
                 text_answer = EXCLUDED.text_answer,
                 updated_at = NOW()`,
              [tenantId, assignmentId, ans.cycle_question_id, hasScore ? ans.score_value : null, trimmedText]
            );
          }
        }

        // Valida se todas as perguntas obrigatórias foram respondidas
        const missingRes = await client.query(
          `SELECT q.id, q.question_text_snapshot
           FROM public.dho_cycle_questions q
           LEFT JOIN public.dho_evaluation_answers ans
             ON ans.cycle_question_id = q.id AND ans.assignment_id = $1::uuid
           WHERE q.cycle_id = $2::uuid
             AND q.tenant_id = $3::uuid
             AND q.is_required = TRUE
             AND (q.target_relationship = 'ALL' OR q.target_relationship = $4)
             AND ans.id IS NULL`,
          [assignmentId, assign.cycle_id, tenantId, assign.relationship_type]
        );

        if ((missingRes.rowCount ?? 0) > 0) {
          const err: any = new Error('MISSING_REQUIRED');
          err.missingCount = missingRes.rowCount;
          throw err;
        }

        const { rows } = await client.query(
          `UPDATE public.dho_evaluation_assignments
           SET status = 'SUBMITTED',
               started_at = COALESCE(started_at, NOW()),
               submitted_at = NOW(),
               updated_at = NOW()
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [assignmentId, tenantId]
        );
        return rows[0];
      });

      return reply.send({ success: true, data: submitted });
    } catch (err: any) {
      if (err.message === 'FORBIDDEN') return reply.status(403).send({ success: false, error: 'Acesso negado.' });
      if (err.message === 'NOT_FOUND') return reply.status(404).send({ success: false, error: 'Avaliação não encontrada.' });
      if (err.message === 'CYCLE_CLOSED') {
        return reply.status(409).send({ success: false, error: 'O ciclo de avaliação não está aberto.' });
      }
      if (err.message === 'ALREADY_SUBMITTED') {
        return reply.status(409).send({ success: false, error: 'Avaliação já enviada anteriormente.' });
      }
      if (err.message === 'MISSING_REQUIRED') {
        return reply.status(400).send({
          success: false,
          error: `Responda todas as perguntas obrigatórias antes de concluir (${err.missingCount} pendente(s)).`,
        });
      }
      request.log.error(err, '[DHO] Erro ao submeter avaliação 360º');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao enviar avaliação.' });
    }
  });

  // ============================================================================
  // 4. RESULTADOS EXECUTIVOS 360º — EXCLUSIVO GERENTE DE RH (view_dho_results)
  // ============================================================================

  /**
   * GET /api/v1/dho/cycles/:id/analytics
   * Proteção dupla: RBAC server-side (view_dho_results) + RLS FORCE no PostgreSQL.
   */
  app.get('/cycles/:id/analytics', { preHandler: confidentialResultsGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: cycleId } = request.params as { id: string };
    const query = (request.query || {}) as { org_unit_id?: string };

    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(cycleId).success) {
      return reply.status(400).send({ success: false, error: 'ID do ciclo inválido.' });
    }

    try {
      const payload = await request.withContext(async (client) => {
        const cycleRes = await client.query(
          `SELECT * FROM public.dho_evaluation_cycles WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );
        if (cycleRes.rowCount === 0) return null;
        const cycle = cycleRes.rows[0];

        const questionsRes = await client.query(
          `SELECT id, pillar, category_snapshot, question_text_snapshot, answer_type, weight
           FROM public.dho_cycle_questions
           WHERE cycle_id = $1::uuid AND tenant_id = $2::uuid`,
          [cycleId, tenantId]
        );

        const assignParams: any[] = [tenantId, cycleId];
        const assignFilters = ['tenant_id = $1::uuid', 'cycle_id = $2::uuid'];
        if (query.org_unit_id && z.string().uuid().safeParse(query.org_unit_id).success) {
          assignParams.push(query.org_unit_id);
          assignFilters.push(`org_unit_id = $${assignParams.length}::uuid`);
        }

        const assignmentsRes = await client.query(
          `SELECT id, evaluator_worker_id, evaluated_worker_id, relationship_type, org_unit_id, status
           FROM public.dho_evaluation_assignments
           WHERE ${assignFilters.join(' AND ')}`,
          assignParams
        );

        const assignmentIds = assignmentsRes.rows.map((a) => a.id);
        const answersRes =
          assignmentIds.length > 0
            ? await client.query(
                `SELECT assignment_id, cycle_question_id, score_value, text_answer
                 FROM public.dho_evaluation_answers
                 WHERE tenant_id = $1::uuid AND assignment_id = ANY($2::uuid[])`,
                [tenantId, assignmentIds]
              )
            : { rows: [] };

        const workerIds = Array.from(
          new Set<string>([
            ...assignmentsRes.rows.map((a) => a.evaluated_worker_id),
            ...assignmentsRes.rows.map((a) => a.evaluator_worker_id),
          ])
        );

        const workersMap = new Map<
          string,
          {
            worker_id: string;
            full_name: string;
            position_title: string | null;
            org_unit_id: string | null;
            org_unit_name: string | null;
            is_leader: boolean;
          }
        >();

        if (workerIds.length > 0) {
          const workersRes = await client.query(
            `SELECT w.id AS worker_id,
                    w.full_name,
                    pos.title AS position_title,
                    COALESCE(pm.org_unit_id, pl.org_unit_id) AS org_unit_id,
                    u.name AS org_unit_name,
                    (pl.org_unit_id IS NOT NULL) AS is_leader
             FROM public.workers w
             LEFT JOIN LATERAL (
               SELECT c.position_id FROM public.contracts c
               WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
               ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
               LIMIT 1
             ) ct ON TRUE
             LEFT JOIN public.positions pos ON pos.id = ct.position_id
             LEFT JOIN LATERAL (
               SELECT m.org_unit_id FROM public.org_unit_members m
               WHERE m.worker_id = w.id AND m.tenant_id = $1::uuid
               ORDER BY m.is_primary_unit DESC, m.created_at ASC
               LIMIT 1
             ) pm ON TRUE
             LEFT JOIN LATERAL (
               SELECT l.org_unit_id FROM public.org_unit_leaders l
               WHERE l.worker_id = w.id AND l.tenant_id = $1::uuid
                 AND l.valid_from <= CURRENT_DATE
                 AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE)
               ORDER BY (l.leadership_type = 'PRIMARY') DESC
               LIMIT 1
             ) pl ON TRUE
             LEFT JOIN public.org_units u ON u.id = COALESCE(pm.org_unit_id, pl.org_unit_id)
             WHERE w.tenant_id = $1::uuid AND w.id = ANY($2::uuid[])`,
            [tenantId, workerIds]
          );

          for (const w of workersRes.rows) {
            workersMap.set(w.worker_id, w);
          }
        }

        const unitsRes = await client.query(
          `SELECT id, name, color_hex FROM public.org_units WHERE tenant_id = $1::uuid`,
          [tenantId]
        );
        const unitsMap = new Map(unitsRes.rows.map((u) => [u.id, u]));

        const analytics = computeCycle360Analytics({
          cycle: {
            id: cycle.id,
            title: cycle.title,
            cycle_type: cycle.cycle_type as EvaluationCycleType,
            status: cycle.status,
            weight_self: Number(cycle.weight_self),
            weight_leader: Number(cycle.weight_leader),
            weight_subordinate: Number(cycle.weight_subordinate),
            weight_peer: Number(cycle.weight_peer),
            min_responses_anonymity: Number(cycle.min_responses_anonymity) || 2,
          },
          questions: questionsRes.rows.map((q) => ({
            id: q.id,
            pillar: q.pillar as QuestionPillar,
            category_snapshot: q.category_snapshot,
            question_text_snapshot: q.question_text_snapshot,
            answer_type: q.answer_type as QuestionAnswerType,
            weight: Number(q.weight) || 1,
          })),
          assignments: assignmentsRes.rows,
          answers: answersRes.rows.map((a) => ({
            assignment_id: a.assignment_id,
            cycle_question_id: a.cycle_question_id,
            score_value: a.score_value !== null ? Number(a.score_value) : null,
            text_answer: a.text_answer,
          })),
          workers: workersMap,
          units: unitsMap,
        });

        return {
          cycle: {
            id: cycle.id,
            title: cycle.title,
            description: cycle.description,
            cycle_type: cycle.cycle_type,
            status: cycle.status,
            start_date: cycle.start_date,
            end_date: cycle.end_date,
          },
          ...analytics,
        };
      });

      if (!payload) {
        return reply.status(404).send({ success: false, error: 'Ciclo de avaliação não encontrado.' });
      }
      return reply.send({ success: true, data: payload });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao gerar analytics executivos 360º');
      return reply.status(500).send({
        success: false,
        error: err.message || 'Erro ao calcular resultados executivos 360º.',
      });
    }
  });
};
