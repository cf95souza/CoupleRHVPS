import crypto from 'crypto';
import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import pg from 'pg';
import { authenticate, requireAnyPermission } from '../auth/authMiddleware.js';
import { getDatePartsInTimeZone, isBirthdayOnDate } from './birthdayHelper.js';

const pulseSchema = z.object({
  mood_score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(600).optional().nullable(),
});

const createPdiSchema = z.object({
  worker_id: z.string().uuid('Colaborador inválido.'),
  cycle_id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3, 'Informe um título para o PDI.').max(180),
  focus_pillar: z
    .enum(['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'])
    .default('POTENTIAL'),
  description: z.string().trim().max(1000).nullable().optional(),
  mentor_notes: z.string().trim().max(1000).nullable().optional(),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  actions: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        action_type: z
          .enum(['COURSE', 'MENTORING', 'PROJECT', 'READING', 'ONE_ON_ONE'])
          .default('COURSE'),
        due_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
      })
    )
    .optional()
    .default([]),
});

const createPdiActionSchema = z.object({
  title: z.string().trim().min(2).max(200),
  action_type: z
    .enum(['COURSE', 'MENTORING', 'PROJECT', 'READING', 'ONE_ON_ONE'])
    .default('COURSE'),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

const createKudosSchema = z.object({
  to_worker_id: z.string().uuid('Selecione o colega que receberá o reconhecimento.'),
  company_value: z
    .enum(['COLABORACAO', 'EXCELENCIA', 'DONO', 'INOVACAO', 'LIDERANCA', 'CLIENTE'])
    .default('COLABORACAO'),
  message: z.string().trim().min(5, 'Escreva uma mensagem de reconhecimento (mín. 5 caracteres).').max(500),
});

function getCurrentWeekStartIso(date = new Date()): string {
  const dt = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = dt.getUTCDay(); // 0=Dom..6=Sab
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function buildAnonymousResponderHash(tenantId: string, workerOrUserId: string, weekStart: string): string {
  return crypto
    .createHash('sha256')
    .update(`${tenantId}:${workerOrUserId}:${weekStart}:couplerh-pulse-v1`)
    .digest('hex');
}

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

async function recalculatePdiProgress(client: pg.PoolClient, tenantId: string, planId: string) {
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE is_completed = TRUE)::int AS done
     FROM public.dho_pdi_actions
     WHERE tenant_id = $1::uuid AND plan_id = $2::uuid`,
    [tenantId, planId]
  );
  const total = Number(rows[0]?.total ?? 0);
  const done = Number(rows[0]?.done ?? 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const status = total > 0 && done === total ? 'COMPLETED' : 'ACTIVE';

  await client.query(
    `UPDATE public.dho_pdi_plans
     SET progress_percent = $3,
         status = CASE WHEN status IN ('ACTIVE', 'COMPLETED') THEN $4 ELSE status END,
         updated_at = NOW()
     WHERE id = $1::uuid AND tenant_id = $2::uuid`,
    [planId, tenantId, pct, status]
  );
  return { progress_percent: pct, status };
}

export const dhoEngagementRoutes: FastifyPluginAsync = async (app) => {
  const dhoReadGuard = [authenticate, requireAnyPermission(['manage_dho', 'view_dho_results'])];

  // ============================================================================
  // 1. TERMÔMETRO DE CLIMA SEMANAL (PULSE CHECK ANÔNIMO)
  // ============================================================================

  app.get('/climate/my-status', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }
    const weekStart = getCurrentWeekStartIso();

    try {
      const answered = await request.withContext(async (client) => {
        const workerId = (await resolveCurrentWorkerId(client, request.user!)) || request.user!.sub;
        const hash = buildAnonymousResponderHash(tenantId, workerId, weekStart);
        const res = await client.query(
          `SELECT 1 FROM public.dho_climate_pulses
           WHERE tenant_id = $1::uuid AND week_start_date = $2::date AND responder_hash = $3
           LIMIT 1`,
          [tenantId, weekStart, hash]
        );
        return (res.rowCount ?? 0) > 0;
      });
      return reply.send({ success: true, data: { week_start_date: weekStart, answered_this_week: answered } });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao consultar status do Pulse de Clima');
      return reply.status(500).send({ success: false, error: 'Erro ao consultar Pulse de Clima.' });
    }
  });

  app.post('/climate/pulse', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }
    const parsed = pulseSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Selecione uma nota de 1 a 5.' });
    }
    const weekStart = getCurrentWeekStartIso();

    try {
      await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        const identity = workerId || request.user!.sub;
        const hash = buildAnonymousResponderHash(tenantId, identity, weekStart);

        let orgUnitId: string | null = null;
        if (workerId) {
          const unitRes = await client.query(
            `SELECT org_unit_id FROM public.org_unit_members
             WHERE tenant_id = $1::uuid AND worker_id = $2::uuid
             ORDER BY is_primary_unit DESC, created_at ASC LIMIT 1`,
            [tenantId, workerId]
          );
          orgUnitId = unitRes.rows[0]?.org_unit_id ?? null;
        }

        await client.query(
          `INSERT INTO public.dho_climate_pulses (
             tenant_id, org_unit_id, week_start_date, mood_score, comment, responder_hash
           ) VALUES ($1::uuid, $2::uuid, $3::date, $4, $5, $6)
           ON CONFLICT (tenant_id, week_start_date, responder_hash) DO UPDATE SET
             mood_score = EXCLUDED.mood_score,
             comment = EXCLUDED.comment`,
          [tenantId, orgUnitId, weekStart, parsed.data.mood_score, parsed.data.comment || null, hash]
        );
      });

      return reply.status(201).send({
        success: true,
        message: 'Termômetro semanal registrado de forma 100% anônima!',
      });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao registrar Pulse de Clima');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao registrar pulse.' });
    }
  });

  app.get('/climate/analytics', { preHandler: dhoReadGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const weeklyRes = await client.query(
          `SELECT week_start_date::text AS week_start_date,
                  COUNT(*)::int AS responses_count,
                  ROUND(AVG(mood_score)::numeric, 2) AS avg_score
           FROM public.dho_climate_pulses
           WHERE tenant_id = $1::uuid
             AND week_start_date >= (CURRENT_DATE - INTERVAL '8 weeks')::date
           GROUP BY week_start_date
           ORDER BY week_start_date ASC`,
          [tenantId]
        );

        const byUnitRes = await client.query(
          `SELECT COALESCE(u.name, 'Geral / Sem Unidade') AS org_unit_name,
                  COALESCE(u.color_hex, '#3366ff') AS color_hex,
                  COUNT(*)::int AS responses_count,
                  ROUND(AVG(p.mood_score)::numeric, 2) AS avg_score
           FROM public.dho_climate_pulses p
           LEFT JOIN public.org_units u ON u.id = p.org_unit_id
           WHERE p.tenant_id = $1::uuid
             AND p.week_start_date >= (CURRENT_DATE - INTERVAL '4 weeks')::date
           GROUP BY u.name, u.color_hex
           ORDER BY avg_score DESC`,
          [tenantId]
        );

        const commentsRes = await client.query(
          `SELECT p.week_start_date::text AS week_start_date,
                  p.mood_score,
                  p.comment,
                  COALESCE(u.name, 'Geral') AS org_unit_name
           FROM public.dho_climate_pulses p
           LEFT JOIN public.org_units u ON u.id = p.org_unit_id
           WHERE p.tenant_id = $1::uuid
             AND p.comment IS NOT NULL
             AND LENGTH(TRIM(p.comment)) > 0
             AND (
               SELECT COUNT(*) FROM public.dho_climate_pulses p2
               WHERE p2.tenant_id = p.tenant_id AND p2.week_start_date = p.week_start_date
             ) >= 2
           ORDER BY p.created_at DESC
           LIMIT 30`,
          [tenantId]
        );

        const weekly = weeklyRes.rows.map((r) => ({
          ...r,
          avg_score: Number(r.avg_score),
        }));
        const latest = weekly.length > 0 ? weekly[weekly.length - 1] : null;
        const previous = weekly.length > 1 ? weekly[weekly.length - 2] : null;
        const trendDelta =
          latest && previous
            ? Math.round((latest.avg_score - previous.avg_score) * 100) / 100
            : null;

        return {
          current_week_avg: latest?.avg_score ?? null,
          current_week_responses: latest?.responses_count ?? 0,
          trend_delta: trendDelta,
          total_responses_8w: weekly.reduce((acc, w) => acc + Number(w.responses_count), 0),
          weekly_series: weekly,
          by_unit: byUnitRes.rows.map((r) => ({ ...r, avg_score: Number(r.avg_score) })),
          anonymous_comments: commentsRes.rows,
        };
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao gerar analytics de clima');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar clima.' });
    }
  });

  // ============================================================================
  // 2. PDI (PLANO DE DESENVOLVIMENTO INDIVIDUAL) & 1:1
  // ============================================================================

  app.get('/pdi', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const query = (request.query || {}) as { mine_only?: string; worker_id?: string };
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const plans = await request.withContext(async (client) => {
        const currentWorkerId = await resolveCurrentWorkerId(client, request.user!);
        const params: any[] = [tenantId];
        const where = ['p.tenant_id = $1::uuid'];

        if (query.mine_only === 'true') {
          if (!currentWorkerId) return [];
          params.push(currentWorkerId);
          where.push(`p.worker_id = $${params.length}::uuid`);
        } else if (query.worker_id && z.string().uuid().safeParse(query.worker_id).success) {
          params.push(query.worker_id);
          where.push(`p.worker_id = $${params.length}::uuid`);
        }

        const plansRes = await client.query(
          `SELECT p.*,
                  w.full_name AS worker_name,
                  pos.title AS position_title
           FROM public.dho_pdi_plans p
           JOIN public.workers w ON w.id = p.worker_id
           LEFT JOIN LATERAL (
             SELECT c.position_id FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           WHERE ${where.join(' AND ')}
           ORDER BY (p.status = 'ACTIVE') DESC, p.created_at DESC`,
          params
        );

        const planIds = plansRes.rows.map((p) => p.id);
        const actionsByPlan = new Map<string, any[]>();
        if (planIds.length > 0) {
          const actionsRes = await client.query(
            `SELECT * FROM public.dho_pdi_actions
             WHERE tenant_id = $1::uuid AND plan_id = ANY($2::uuid[])
             ORDER BY is_completed ASC, due_date ASC NULLS LAST, created_at ASC`,
            [tenantId, planIds]
          );
          for (const a of actionsRes.rows) {
            const arr = actionsByPlan.get(a.plan_id) ?? [];
            arr.push(a);
            actionsByPlan.set(a.plan_id, arr);
          }
        }

        return plansRes.rows.map((p) => ({
          ...p,
          actions: actionsByPlan.get(p.id) ?? [],
        }));
      });

      return reply.send({ success: true, data: plans });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao listar PDIs');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar PDIs.' });
    }
  });

  app.post('/pdi', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }
    const parsed = createPdiSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para criação do PDI.',
      });
    }
    const d = parsed.data;

    try {
      const created = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.dho_pdi_plans (
             tenant_id, worker_id, cycle_id, created_by_user_id,
             title, focus_pillar, description, mentor_notes, target_date, status
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9::date, 'ACTIVE')
           RETURNING *`,
          [
            tenantId,
            d.worker_id,
            d.cycle_id ?? null,
            request.user!.sub ?? null,
            d.title,
            d.focus_pillar,
            d.description ?? null,
            d.mentor_notes ?? null,
            d.target_date ?? null,
          ]
        );
        const plan = rows[0];

        const actions: any[] = [];
        for (const act of d.actions) {
          const aRes = await client.query(
            `INSERT INTO public.dho_pdi_actions (
               tenant_id, plan_id, title, action_type, due_date
             ) VALUES ($1::uuid, $2::uuid, $3, $4, $5::date)
             RETURNING *`,
            [tenantId, plan.id, act.title, act.action_type, act.due_date ?? null]
          );
          actions.push(aRes.rows[0]);
        }
        return { ...plan, actions };
      });
      return reply.status(201).send({ success: true, data: created });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao criar PDI');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao criar PDI.' });
    }
  });

  app.post('/pdi/:id/actions', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: planId } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(planId).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    const parsed = createPdiActionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: 'Dados inválidos para meta do PDI.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.dho_pdi_actions (
             tenant_id, plan_id, title, action_type, due_date, notes
           ) VALUES ($1::uuid, $2::uuid, $3, $4, $5::date, $6)
           RETURNING *`,
          [
            tenantId,
            planId,
            parsed.data.title,
            parsed.data.action_type,
            parsed.data.due_date ?? null,
            parsed.data.notes ?? null,
          ]
        );
        const prog = await recalculatePdiProgress(client, tenantId, planId);
        return { action: rows[0], ...prog };
      });
      return reply.status(201).send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao adicionar ação ao PDI');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao adicionar ação.' });
    }
  });

  app.patch('/pdi/actions/:actionId/toggle', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { actionId } = request.params as { actionId: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(actionId).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `UPDATE public.dho_pdi_actions
           SET is_completed = NOT is_completed,
               completed_at = CASE WHEN NOT is_completed THEN NOW() ELSE NULL END,
               updated_at = NOW()
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [actionId, tenantId]
        );
        if (rows.length === 0) return null;
        const action = rows[0];
        const prog = await recalculatePdiProgress(client, tenantId, action.plan_id);
        return { action, ...prog };
      });
      if (!data) return reply.status(404).send({ success: false, error: 'Ação não encontrada.' });
      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao alternar conclusão de meta PDI');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao atualizar ação.' });
    }
  });

  app.delete('/pdi/:id', { preHandler: dhoReadGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };
    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }
    try {
      await request.withContext(async (client) => {
        await client.query(
          `DELETE FROM public.dho_pdi_plans WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId]
        );
      });
      return reply.send({ success: true });
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao excluir PDI.' });
    }
  });

  // ============================================================================
  // 3. MURAL DE RECONHECIMENTO (KUDOS / VALORES)
  // ============================================================================

  app.get('/kudos', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Tenant não identificado.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const feedRes = await client.query(
          `SELECT k.id, k.from_worker_id, k.to_worker_id, k.company_value, k.message, k.created_at,
                  fw.full_name AS from_worker_name,
                  tw.full_name AS to_worker_name
           FROM public.dho_kudos k
           JOIN public.workers fw ON fw.id = k.from_worker_id
           JOIN public.workers tw ON tw.id = k.to_worker_id
           WHERE k.tenant_id = $1::uuid AND k.is_public = TRUE
           ORDER BY k.created_at DESC
           LIMIT 50`,
          [tenantId]
        );

        const colleaguesRes = await client.query(
          `SELECT w.id AS worker_id, w.full_name, pos.title AS position_title
           FROM public.workers w
           LEFT JOIN LATERAL (
             SELECT c.position_id, c.status FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           WHERE w.tenant_id = $1::uuid AND (ct.status IS NULL OR ct.status <> 'TERMINATED')
           ORDER BY w.full_name ASC
           LIMIT 300`,
          [tenantId]
        );

        const byValue: Record<string, number> = {};
        for (const r of feedRes.rows) {
          byValue[r.company_value] = (byValue[r.company_value] || 0) + 1;
        }

        return {
          items: feedRes.rows,
          colleagues: colleaguesRes.rows,
          by_value: byValue,
        };
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao carregar mural de Kudos');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar Kudos.' });
    }
  });

  app.post('/kudos', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }
    const parsed = createKudosSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para enviar Kudos.',
      });
    }

    try {
      const created = await request.withContext(async (client) => {
        const fromWorkerId = await resolveCurrentWorkerId(client, request.user!);
        if (!fromWorkerId) throw new Error('SEM_WORKER');
        if (fromWorkerId === parsed.data.to_worker_id) throw new Error('AUTO_KUDOS');

        const { rows } = await client.query(
          `INSERT INTO public.dho_kudos (
             tenant_id, from_worker_id, to_worker_id, company_value, message, is_public
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, TRUE)
           RETURNING *`,
          [
            tenantId,
            fromWorkerId,
            parsed.data.to_worker_id,
            parsed.data.company_value,
            parsed.data.message,
          ]
        );
        return rows[0];
      });
      return reply.status(201).send({ success: true, data: created });
    } catch (err: any) {
      if (err.message === 'SEM_WORKER') {
        return reply.status(400).send({
          success: false,
          error: 'Sua conta precisa estar vinculada a um colaborador para enviar reconhecimentos.',
        });
      }
      if (err.message === 'AUTO_KUDOS') {
        return reply.status(400).send({
          success: false,
          error: 'Você não pode enviar um reconhecimento para si mesmo.',
        });
      }
      request.log.error(err, '[DHO] Erro ao enviar Kudos');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao enviar Kudos.' });
    }
  });

  // ============================================================================
  // 4. MODAL CELEBRATIVO DE ANIVERSÁRIO (V12-08)
  // ============================================================================

  app.get('/birthday/status', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const result = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) {
          return { show_modal: false };
        }

        const tzRes = await client.query(
          `SELECT timezone FROM public.tenant_settings WHERE tenant_id = $1::uuid LIMIT 1`,
          [tenantId]
        );
        const timeZone = tzRes.rows[0]?.timezone || 'America/Sao_Paulo';
        const today = getDatePartsInTimeZone(new Date(), timeZone);

        const workerRes = await client.query(
          `SELECT w.id, w.full_name, w.birth_date::text AS birth_date,
                  COALESCE(comp.trade_name, comp.corporate_name, t.name) AS company_name
           FROM public.workers w
           JOIN public.tenants t ON t.id = w.tenant_id
           LEFT JOIN LATERAL (
             SELECT c.company_id FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.companies comp ON comp.id = ct.company_id
           WHERE w.id = $2::uuid AND w.tenant_id = $1::uuid
           LIMIT 1`,
          [tenantId, workerId]
        );

        if (workerRes.rowCount === 0) return { show_modal: false };
        const worker = workerRes.rows[0];
        if (!isBirthdayOnDate(worker.birth_date, today)) {
          return { show_modal: false };
        }

        const dismissedRes = await client.query(
          `SELECT 1 FROM public.dho_birthday_dismissals
           WHERE tenant_id = $1::uuid AND worker_id = $2::uuid AND celebration_year = $3
           LIMIT 1`,
          [tenantId, workerId, today.year]
        );
        if ((dismissedRes.rowCount ?? 0) > 0) {
          return { show_modal: false };
        }

        const fullName = String(worker.full_name || '').trim();
        const firstName = fullName.split(/\s+/)[0] || fullName;

        return {
          show_modal: true,
          worker_id: worker.id,
          first_name: firstName,
          full_name: fullName,
          company_name: worker.company_name || 'Nossa Equipe',
          celebration_year: today.year,
        };
      });

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao consultar status de aniversário');
      return reply.send({ success: true, data: { show_modal: false } });
    }
  });

  app.post('/birthday/dismiss', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    const body = (request.body || {}) as { celebration_year?: number };
    const requestedYear =
      typeof body.celebration_year === 'number' &&
      body.celebration_year >= 2000 &&
      body.celebration_year <= 2150
        ? Math.trunc(body.celebration_year)
        : null;

    try {
      await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) return;

        let year = requestedYear;
        if (!year) {
          const tzRes = await client.query(
            `SELECT timezone FROM public.tenant_settings WHERE tenant_id = $1::uuid LIMIT 1`,
            [tenantId]
          );
          year = getDatePartsInTimeZone(new Date(), tzRes.rows[0]?.timezone || 'America/Sao_Paulo').year;
        }

        await client.query(
          `INSERT INTO public.dho_birthday_dismissals (tenant_id, worker_id, celebration_year)
           VALUES ($1::uuid, $2::uuid, $3)
           ON CONFLICT (tenant_id, worker_id, celebration_year) DO NOTHING`,
          [tenantId, workerId, year]
        );
      });

      return reply.send({ success: true });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao registrar descarte de aniversário');
      return reply.status(500).send({ success: false, error: 'Erro ao registrar confirmação.' });
    }
  });
};
