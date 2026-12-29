import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import pg from 'pg';
import { authenticate } from '../auth/authMiddleware.js';
import {
  detectVacationConflicts,
  formatMinutesToHHMM,
  VacationIntervalItem,
} from './dhoAnalyticsEngine.js';
import { ensureVacationBalanceDeducted } from '../vacations/vacationLifecycleService.js';

const vacationDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().trim().max(500).optional().default(''),
});

const timeAdjustmentDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  review_notes: z.string().trim().max(500).optional().default(''),
});

async function resolveCurrentWorkerId(
  client: pg.PoolClient,
  user: { sub?: string; worker_id?: string | null; tenant_id?: string | null }
): Promise<string | null> {
  if (user.worker_id) return user.worker_id;
  if (!user.sub || !user.tenant_id) return null;

  const { rows } = await client.query(
    `SELECT id FROM public.workers
     WHERE tenant_id = $1::uuid AND user_id = $2::uuid
     LIMIT 1`,
    [user.tenant_id, user.sub]
  );
  return rows[0]?.id ?? null;
}

export const leaderPortalRoutes: FastifyPluginAsync = async (app) => {
  /**
   * GET /api/v1/leader/me/scope
   * Identifica automaticamente se o colaborador/usuário logado é líder, co-líder ou interino
   * no Organograma Vivo, retornando suas unidades, equipe direta/indireta e contadores de pendências.
   */
  app.get('/me/scope', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const workerId = await resolveCurrentWorkerId(client, request.user!);
        if (!workerId) {
          return {
            is_leader: false,
            worker_id: null,
            led_units: [],
            team_size: 0,
            indirect_team_size: 0,
            pending_vacations_count: 0,
            pending_time_adjustments_count: 0,
            team_members: [],
          };
        }

        const ledUnitsRes = await client.query(
          `SELECT u.id AS org_unit_id,
                  u.name AS org_unit_name,
                  u.unit_type,
                  u.approval_policy,
                  u.color_hex,
                  l.leadership_type,
                  l.can_approve_vacations,
                  l.can_approve_time_adjustments,
                  l.can_view_time_bank,
                  l.valid_from::text AS valid_from,
                  l.valid_until::text AS valid_until,
                  (
                    SELECT COUNT(*)::int
                    FROM public.org_unit_leaders col
                    WHERE col.org_unit_id = u.id
                      AND col.valid_from <= CURRENT_DATE
                      AND (col.valid_until IS NULL OR col.valid_until >= CURRENT_DATE)
                  ) AS active_leaders_count
           FROM public.org_unit_leaders l
           JOIN public.org_units u ON u.id = l.org_unit_id
           WHERE l.tenant_id = $1::uuid
             AND l.worker_id = $2::uuid
             AND u.is_active = TRUE
             AND l.valid_from <= CURRENT_DATE
             AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE)
           ORDER BY u.sort_order ASC, u.name ASC`,
          [tenantId, workerId]
        );

        if (ledUnitsRes.rowCount === 0) {
          return {
            is_leader: false,
            worker_id: workerId,
            led_units: [],
            team_size: 0,
            indirect_team_size: 0,
            pending_vacations_count: 0,
            pending_time_adjustments_count: 0,
            team_members: [],
          };
        }

        const directTeamRes = await client.query(
          `SELECT t.worker_id, t.org_unit_id, t.org_unit_name, t.depth, t.leadership_type,
                  w.full_name, w.email, pos.title AS position_title
           FROM public.get_leader_team_worker_ids($1::uuid, FALSE) t
           JOIN public.workers w ON w.id = t.worker_id
           LEFT JOIN LATERAL (
             SELECT c.position_id FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $2::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           ORDER BY w.full_name ASC`,
          [workerId, tenantId]
        );

        const indirectTeamRes = await client.query(
          `SELECT COUNT(*)::int AS total FROM public.get_leader_team_worker_ids($1::uuid, TRUE)`,
          [workerId]
        );

        const teamWorkerIds = directTeamRes.rows.map((r) => r.worker_id);
        let pendingVacationsCount = 0;
        let pendingAdjustmentsCount = 0;

        if (teamWorkerIds.length > 0) {
          const vacRes = await client.query(
            `SELECT COUNT(*)::int AS total
             FROM public.vacation_schedules vs
             WHERE vs.tenant_id = $1::uuid
               AND vs.worker_id = ANY($2::uuid[])
               AND vs.status = 'REQUESTED'
               AND vs.leader_status IN ('PENDING_LEADER', 'NOT_REQUIRED')`,
            [tenantId, teamWorkerIds]
          );
          pendingVacationsCount = vacRes.rows[0]?.total ?? 0;

          const adjRes = await client.query(
            `SELECT COUNT(*)::int AS total
             FROM public.time_entry_adjustments a
             WHERE a.tenant_id = $1::uuid
               AND a.worker_id = ANY($2::uuid[])
               AND a.status IN ('PENDING', 'PENDING_APPROVAL')`,
            [tenantId, teamWorkerIds]
          );
          pendingAdjustmentsCount = adjRes.rows[0]?.total ?? 0;
        }

        return {
          is_leader: true,
          worker_id: workerId,
          led_units: ledUnitsRes.rows,
          team_size: directTeamRes.rows.length,
          indirect_team_size: indirectTeamRes.rows[0]?.total ?? directTeamRes.rows.length,
          pending_vacations_count: pendingVacationsCount,
          pending_time_adjustments_count: pendingAdjustmentsCount,
          team_members: directTeamRes.rows,
        };
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      request.log.error(err, '[LEADER] Erro ao consultar escopo de liderança');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar escopo.' });
    }
  });

  /**
   * GET /api/v1/leader/team/time-bank
   * Saldo real de banco de horas de cada colaborador liderado pelo usuário autenticado.
   */
  app.get('/team/time-bank', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const query = (request.query || {}) as { include_indirect?: string };
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const result = await request.withContext(async (client) => {
        const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
        if (!leaderWorkerId) return { allowed: false, items: [], summary: null };

        // Confirma que o líder tem ao menos uma unidade ativa com can_view_time_bank = TRUE
        const permCheck = await client.query(
          `SELECT 1 FROM public.org_unit_leaders l
           JOIN public.org_units u ON u.id = l.org_unit_id
           WHERE l.tenant_id = $1::uuid
             AND l.worker_id = $2::uuid
             AND l.can_view_time_bank = TRUE
             AND u.is_active = TRUE
             AND l.valid_from <= CURRENT_DATE
             AND (l.valid_until IS NULL OR l.valid_until >= CURRENT_DATE)
           LIMIT 1`,
          [tenantId, leaderWorkerId]
        );
        if (permCheck.rowCount === 0) {
          return { allowed: false, items: [], summary: null };
        }

        const includeIndirect = query.include_indirect === 'true';
        const { rows } = await client.query(
          `WITH team AS (
             SELECT worker_id, org_unit_id, org_unit_name, depth
             FROM public.get_leader_team_worker_ids($1::uuid, $2::boolean)
           )
           SELECT t.worker_id,
                  t.org_unit_id,
                  t.org_unit_name,
                  t.depth,
                  w.full_name,
                  pos.title AS position_title,
                  ct.id AS contract_id,
                  tba.id AS account_id,
                  COALESCE(tba.balance_minutes, 0)::int AS balance_minutes,
                  COALESCE(tba.initial_balance_minutes, 0)::int AS initial_balance_minutes,
                  tba.policy_type,
                  tba.start_date::text AS start_date,
                  tba.end_date::text AS end_date,
                  tba.warning_days_before_expiration,
                  COALESCE(tx.credits_month_minutes, 0)::int AS credits_month_minutes,
                  COALESCE(tx.debits_month_minutes, 0)::int AS debits_month_minutes,
                  tx.last_transaction_date::text AS last_transaction_date
           FROM team t
           JOIN public.workers w ON w.id = t.worker_id
           LEFT JOIN LATERAL (
             SELECT c.id, c.position_id
             FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $3::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           LEFT JOIN public.time_bank_accounts tba
             ON tba.contract_id = ct.id AND tba.tenant_id = $3::uuid
           LEFT JOIN LATERAL (
             SELECT
               SUM(CASE WHEN tr.transaction_type IN ('CREDIT', 'INITIAL_BALANCE') THEN GREATEST(tr.minutes, 0) ELSE 0 END) AS credits_month_minutes,
               SUM(CASE WHEN tr.transaction_type IN ('DEBIT', 'COMPENSATION', 'COMPENSATION_DELAY', 'COMPENSATION_ABSENCE') THEN ABS(tr.minutes) ELSE 0 END) AS debits_month_minutes,
               MAX(tr.reference_date) AS last_transaction_date
             FROM public.time_bank_transactions tr
             WHERE tr.account_id = tba.id
               AND tr.reference_date >= date_trunc('month', CURRENT_DATE)::date
           ) tx ON TRUE
           ORDER BY ABS(COALESCE(tba.balance_minutes, 0)) DESC, w.full_name ASC`,
          [leaderWorkerId, includeIndirect, tenantId]
        );

        const todayMs = Date.now();
        const items = rows.map((r) => {
          const bal = Number(r.balance_minutes) || 0;
          const absHours = Math.abs(bal) / 60;
          let daysToExpire: number | null = null;
          if (r.end_date) {
            const endMs = new Date(`${r.end_date}T23:59:59Z`).getTime();
            daysToExpire = Math.ceil((endMs - todayMs) / 86_400_000);
          }
          const warnDays = Number(r.warning_days_before_expiration) || 30;
          let alert_level: 'OK' | 'WARNING' | 'CRITICAL' = 'OK';
          if (absHours >= 30 || (daysToExpire !== null && daysToExpire <= 7)) {
            alert_level = 'CRITICAL';
          } else if (absHours >= 15 || (daysToExpire !== null && daysToExpire <= warnDays)) {
            alert_level = 'WARNING';
          }

          return {
            ...r,
            balance_formatted: formatMinutesToHHMM(bal),
            credits_month_formatted: formatMinutesToHHMM(Number(r.credits_month_minutes) || 0),
            debits_month_formatted: formatMinutesToHHMM(-(Number(r.debits_month_minutes) || 0)),
            days_to_expire: daysToExpire,
            alert_level,
          };
        });

        const totalPositiveMinutes = items
          .filter((i) => i.balance_minutes > 0)
          .reduce((acc, i) => acc + i.balance_minutes, 0);
        const totalNegativeMinutes = items
          .filter((i) => i.balance_minutes < 0)
          .reduce((acc, i) => acc + i.balance_minutes, 0);

        return {
          allowed: true,
          items,
          summary: {
            team_count: items.length,
            critical_alerts: items.filter((i) => i.alert_level === 'CRITICAL').length,
            warning_alerts: items.filter((i) => i.alert_level === 'WARNING').length,
            total_positive_formatted: formatMinutesToHHMM(totalPositiveMinutes),
            total_negative_formatted: formatMinutesToHHMM(totalNegativeMinutes),
          },
        };
      });

      if (!result.allowed) {
        return reply.status(403).send({
          success: false,
          error: 'Você não possui atribuição ativa de liderança com acesso ao banco de horas da equipe.',
        });
      }

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      request.log.error(err, '[LEADER] Erro ao consultar banco de horas da equipe');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar banco de horas.' });
    }
  });

  /**
   * GET /api/v1/leader/team/time-bank/:workerId/transactions
   * Extrato detalhado do banco de horas de um liderado específico.
   */
  app.get(
    '/team/time-bank/:workerId/transactions',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { workerId } = request.params as { workerId: string };
      if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(workerId).success) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      try {
        const rows = await request.withContext(async (client) => {
          const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
          if (!leaderWorkerId) return null;

          const teamCheck = await client.query(
            `SELECT 1 FROM public.get_leader_team_worker_ids($1::uuid, TRUE) WHERE worker_id = $2::uuid LIMIT 1`,
            [leaderWorkerId, workerId]
          );
          if (teamCheck.rowCount === 0) return null;

          const { rows: txRows } = await client.query(
            `SELECT tr.id, tr.transaction_type, tr.minutes,
                    tr.reference_date::text AS reference_date,
                    tr.description, tr.created_at
             FROM public.time_bank_transactions tr
             JOIN public.time_bank_accounts tba ON tba.id = tr.account_id
             JOIN public.contracts c ON c.id = tba.contract_id
             WHERE tr.tenant_id = $1::uuid AND c.worker_id = $2::uuid
             ORDER BY tr.reference_date DESC, tr.created_at DESC
             LIMIT 60`,
            [tenantId, workerId]
          );
          return txRows.map((t) => ({
            ...t,
            minutes_formatted: formatMinutesToHHMM(Number(t.minutes) || 0),
          }));
        });

        if (rows === null) {
          return reply.status(403).send({
            success: false,
            error: 'Colaborador não pertence à sua equipe no organograma.',
          });
        }
        return reply.send({ success: true, data: rows });
      } catch (err: any) {
        request.log.error(err, '[LEADER] Erro ao consultar extrato de banco de horas');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao buscar extrato.' });
      }
    }
  );

  /**
   * GET /api/v1/leader/team/vacations
   * Lista pedidos de férias dos liderados com mapa automático de conflitos de datas
   * no mesmo time e histórico de aprovações de co-líderes (ANY_LEADER vs ALL_LEADERS).
   */
  app.get('/team/vacations', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const data = await request.withContext(async (client) => {
        const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
        if (!leaderWorkerId) return { allowed: false, items: [] };

        const teamRes = await client.query(
          `SELECT worker_id, org_unit_id, org_unit_name
           FROM public.get_leader_team_worker_ids($1::uuid, FALSE)`,
          [leaderWorkerId]
        );
        const teamWorkerIds = teamRes.rows.map((r) => r.worker_id);
        const unitByWorker = new Map(teamRes.rows.map((r) => [r.worker_id, r]));

        if (teamWorkerIds.length === 0) {
          return { allowed: true, items: [] };
        }

        const vacRes = await client.query(
          `SELECT vs.id,
                  vs.worker_id,
                  vs.contract_id,
                  vs.vacation_period_id,
                  vs.start_date::text AS start_date,
                  vs.end_date::text AS end_date,
                  vs.days_count,
                  vs.sell_days_count,
                  vs.wants_thirteenth_advance,
                  vs.status,
                  vs.leader_status,
                  vs.leader_decision_notes,
                  vs.leader_decided_at,
                  vs.employee_notes,
                  vs.created_at,
                  w.full_name AS worker_name,
                  pos.title AS position_title,
                  vp.acquisition_start::text AS acquisition_start,
                  vp.acquisition_end::text AS acquisition_end,
                  vp.concessive_end::text AS concessive_end,
                  vp.days_remaining
           FROM public.vacation_schedules vs
           JOIN public.workers w ON w.id = vs.worker_id
           LEFT JOIN public.vacation_periods vp ON vp.id = vs.vacation_period_id
           LEFT JOIN public.contracts ct ON ct.id = vs.contract_id
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           WHERE vs.tenant_id = $1::uuid
             AND vs.worker_id = ANY($2::uuid[])
           ORDER BY (vs.leader_status = 'PENDING_LEADER' OR vs.status = 'REQUESTED') DESC,
                    vs.start_date ASC`,
          [tenantId, teamWorkerIds]
        );

        const scheduleIds = vacRes.rows.map((v) => v.id);
        const approvalsBySchedule = new Map<string, any[]>();
        if (scheduleIds.length > 0) {
          const appRes = await client.query(
            `SELECT a.vacation_schedule_id, a.leader_worker_id, a.decision, a.notes, a.decided_at,
                    w.full_name AS leader_name
             FROM public.vacation_schedule_approvals a
             JOIN public.workers w ON w.id = a.leader_worker_id
             WHERE a.tenant_id = $1::uuid AND a.vacation_schedule_id = ANY($2::uuid[])
             ORDER BY a.decided_at ASC`,
            [tenantId, scheduleIds]
          );
          for (const row of appRes.rows) {
            const arr = approvalsBySchedule.get(row.vacation_schedule_id) ?? [];
            arr.push(row);
            approvalsBySchedule.set(row.vacation_schedule_id, arr);
          }
        }

        const intervals: VacationIntervalItem[] = vacRes.rows.map((r) => ({
          id: r.id,
          worker_id: r.worker_id,
          worker_name: r.worker_name,
          start_date: r.start_date,
          end_date: r.end_date,
          status: r.status,
          leader_status: r.leader_status,
        }));

        const items = vacRes.rows.map((v) => {
          const unitInfo = unitByWorker.get(v.worker_id);
          const approvals = approvalsBySchedule.get(v.id) ?? [];
          const myApproval = approvals.find((a) => a.leader_worker_id === leaderWorkerId) || null;
          return {
            ...v,
            org_unit_id: unitInfo?.org_unit_id ?? null,
            org_unit_name: unitInfo?.org_unit_name ?? null,
            approvals,
            my_decision: myApproval?.decision ?? null,
            conflicts: detectVacationConflicts(
              {
                id: v.id,
                worker_id: v.worker_id,
                start_date: v.start_date,
                end_date: v.end_date,
              },
              intervals
            ),
          };
        });

        return { allowed: true, items };
      });

      if (!data.allowed) {
        return reply.status(403).send({ success: false, error: 'Acesso restrito a líderes ativos.' });
      }
      return reply.send({ success: true, data: data.items });
    } catch (err: any) {
      request.log.error(err, '[LEADER] Erro ao listar férias da equipe');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar férias.' });
    }
  });

  /**
   * POST /api/v1/leader/team/vacations/:id/decide
   * Aprova ou recusa solicitação de férias respeitando ANY_LEADER vs ALL_LEADERS.
   */
  app.post(
    '/team/vacations/:id/decide',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: scheduleId } = request.params as { id: string };
      if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(scheduleId).success) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      const parsed = vacationDecisionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: parsed.error.issues[0]?.message || 'Decisão inválida.',
        });
      }
      const { decision, notes } = parsed.data;
      if (decision === 'REJECTED' && notes.trim().length < 3) {
        return reply.status(400).send({
          success: false,
          error: 'Informe uma justificativa ao recusar a solicitação de férias.',
        });
      }

      try {
        const result = await request.withContext(async (client) => {
          const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
          if (!leaderWorkerId) throw new Error('NAO_LIDER');

          const schedRes = await client.query(
            `SELECT id, worker_id, status, leader_status
             FROM public.vacation_schedules
             WHERE id = $1::uuid AND tenant_id = $2::uuid`,
            [scheduleId, tenantId]
          );
          if (schedRes.rowCount === 0) throw new Error('NAO_ENCONTRADO');
          const sched = schedRes.rows[0];

          if (sched.status !== 'REQUESTED') {
            throw new Error('JA_PROCESSADO');
          }

          // Verifica todos os líderes ativos do solicitante e se o usuário atual pode aprovar férias
          const leadersRes = await client.query(
            `SELECT leader_worker_id, org_unit_id, approval_policy, can_approve_vacations
             FROM public.get_worker_leaders($1::uuid)
             WHERE can_approve_vacations = TRUE`,
            [sched.worker_id]
          );
          const matchingLeader = leadersRes.rows.find(
            (l) => l.leader_worker_id === leaderWorkerId
          );
          if (!matchingLeader) {
            throw new Error('SEM_PERMISSAO_APROVAR');
          }

          // Grava ou atualiza decisão individual deste líder
          await client.query(
            `INSERT INTO public.vacation_schedule_approvals (
               tenant_id, vacation_schedule_id, org_unit_id, leader_worker_id, decision, notes, decided_at
             ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, NOW())
             ON CONFLICT (vacation_schedule_id, leader_worker_id) DO UPDATE SET
               decision = EXCLUDED.decision,
               notes = EXCLUDED.notes,
               decided_at = NOW()`,
            [tenantId, scheduleId, matchingLeader.org_unit_id, leaderWorkerId, decision, notes || null]
          );

          if (decision === 'REJECTED') {
            const { rows } = await client.query(
              `UPDATE public.vacation_schedules
               SET leader_status = 'REJECTED_BY_LEADER',
                   leader_decision_notes = $3,
                   leader_decided_at = NOW(),
                   updated_at = NOW()
               WHERE id = $1::uuid AND tenant_id = $2::uuid
               RETURNING *`,
              [scheduleId, tenantId, notes]
            );
            return { schedule: rows[0], finalized: true, pending_co_leaders: 0 };
          }

          // Política de aprovação da unidade: ANY_LEADER vs ALL_LEADERS
          const unitLeaders = leadersRes.rows.filter(
            (l) => l.org_unit_id === matchingLeader.org_unit_id
          );
          let shouldFinalizeApproval = matchingLeader.approval_policy !== 'ALL_LEADERS';
          let pendingCoLeaders = 0;

          if (matchingLeader.approval_policy === 'ALL_LEADERS' && unitLeaders.length > 1) {
            const approvedRes = await client.query(
              `SELECT leader_worker_id FROM public.vacation_schedule_approvals
               WHERE tenant_id = $1::uuid AND vacation_schedule_id = $2::uuid AND decision = 'APPROVED'`,
              [tenantId, scheduleId]
            );
            const approvedSet = new Set(approvedRes.rows.map((r) => r.leader_worker_id));
            pendingCoLeaders = unitLeaders.filter(
              (l) => !approvedSet.has(l.leader_worker_id)
            ).length;
            shouldFinalizeApproval = pendingCoLeaders === 0;
          }

          if (shouldFinalizeApproval) {
            await ensureVacationBalanceDeducted(client, scheduleId, tenantId);
            const { rows } = await client.query(
              `UPDATE public.vacation_schedules
               SET status = 'APPROVED',
                   leader_status = 'APPROVED_BY_LEADER',
                   leader_decision_notes = COALESCE(NULLIF($3, ''), leader_decision_notes),
                   leader_decided_at = NOW(),
                   updated_at = NOW()
               WHERE id = $1::uuid AND tenant_id = $2::uuid
               RETURNING *`,
              [scheduleId, tenantId, notes]
            );
            return { schedule: rows[0], finalized: true, pending_co_leaders: 0 };
          }

          const { rows } = await client.query(
            `UPDATE public.vacation_schedules
             SET leader_status = 'PENDING_LEADER', updated_at = NOW()
             WHERE id = $1::uuid AND tenant_id = $2::uuid
             RETURNING *`,
            [scheduleId, tenantId]
          );
          return { schedule: rows[0], finalized: false, pending_co_leaders: pendingCoLeaders };
        });

        return reply.send({ success: true, data: result });
      } catch (err: any) {
        if (err.message === 'NAO_LIDER' || err.message === 'SEM_PERMISSAO_APROVAR') {
          return reply.status(403).send({
            success: false,
            error: 'Você não está autorizado no organograma a aprovar férias deste colaborador.',
          });
        }
        if (err.message === 'NAO_ENCONTRADO') {
          return reply.status(404).send({ success: false, error: 'Solicitação de férias não encontrada.' });
        }
        if (err.message === 'JA_PROCESSADO') {
          return reply.status(409).send({
            success: false,
            error: 'Esta solicitação de férias já foi aprovada, calculada ou cancelada.',
          });
        }
        request.log.error(err, '[LEADER] Erro ao decidir férias da equipe');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao registrar decisão.' });
      }
    }
  );

  /**
   * GET /api/v1/leader/team/time-adjustments
   * Lista solicitações de ajuste/abono de ponto da equipe.
   */
  app.get('/team/time-adjustments', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const items = await request.withContext(async (client) => {
        const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
        if (!leaderWorkerId) return [];

        const teamRes = await client.query(
          `SELECT worker_id, org_unit_name FROM public.get_leader_team_worker_ids($1::uuid, FALSE)`,
          [leaderWorkerId]
        );
        const teamWorkerIds = teamRes.rows.map((r) => r.worker_id);
        if (teamWorkerIds.length === 0) return [];
        const unitByWorker = new Map(teamRes.rows.map((r) => [r.worker_id, r.org_unit_name]));

        const { rows } = await client.query(
          `SELECT a.id, a.worker_id, a.contract_id, a.requested_timestamp, a.entry_type,
                  a.adjustment_reason, a.status, a.review_notes, a.created_at,
                  w.full_name AS worker_name
           FROM public.time_entry_adjustments a
           JOIN public.workers w ON w.id = a.worker_id
           WHERE a.tenant_id = $1::uuid
             AND a.worker_id = ANY($2::uuid[])
           ORDER BY (a.status IN ('PENDING', 'PENDING_APPROVAL')) DESC, a.created_at DESC
           LIMIT 100`,
          [tenantId, teamWorkerIds]
        );

        return rows.map((r) => ({
          ...r,
          org_unit_name: unitByWorker.get(r.worker_id) ?? null,
        }));
      });

      return reply.send({ success: true, data: items });
    } catch (err: any) {
      request.log.error(err, '[LEADER] Erro ao listar ajustes de ponto da equipe');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar ajustes.' });
    }
  });

  /**
   * POST /api/v1/leader/team/time-adjustments/:id/decide
   */
  app.post(
    '/team/time-adjustments/:id/decide',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: adjId } = request.params as { id: string };
      if (!tenantId || !request.withContext || !request.user || !z.string().uuid().safeParse(adjId).success) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      const parsed = timeAdjustmentDecisionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ success: false, error: 'Dados inválidos.' });
      }

      try {
        const updated = await request.withContext(async (client) => {
          const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
          if (!leaderWorkerId) throw new Error('SEM_PERMISSAO');

          const adjRes = await client.query(
            `SELECT id, worker_id FROM public.time_entry_adjustments
             WHERE id = $1::uuid AND tenant_id = $2::uuid`,
            [adjId, tenantId]
          );
          if (adjRes.rowCount === 0) throw new Error('NAO_ENCONTRADO');

          const leadersRes = await client.query(
            `SELECT 1 FROM public.get_worker_leaders($1::uuid)
             WHERE leader_worker_id = $2::uuid AND can_approve_time_adjustments = TRUE
             LIMIT 1`,
            [adjRes.rows[0].worker_id, leaderWorkerId]
          );
          if (leadersRes.rowCount === 0) throw new Error('SEM_PERMISSAO');

          const { rows } = await client.query(
            `UPDATE public.time_entry_adjustments
             SET status = $3,
                 approved_by = $4,
                 review_notes = $5,
                 updated_at = NOW()
             WHERE id = $1::uuid AND tenant_id = $2::uuid
             RETURNING *`,
            [
              adjId,
              tenantId,
              parsed.data.decision,
              request.user?.email || request.user?.sub || leaderWorkerId,
              parsed.data.review_notes || null,
            ]
          );
          return rows[0];
        });

        return reply.send({ success: true, data: updated });
      } catch (err: any) {
        if (err.message === 'SEM_PERMISSAO') {
          return reply.status(403).send({
            success: false,
            error: 'Você não possui permissão de liderança para aprovar ajustes deste colaborador.',
          });
        }
        if (err.message === 'NAO_ENCONTRADO') {
          return reply.status(404).send({ success: false, error: 'Solicitação de ajuste não encontrada.' });
        }
        request.log.error(err, '[LEADER] Erro ao decidir ajuste de ponto');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao decidir ajuste.' });
      }
    }
  );

  /**
   * GET /api/v1/leader/team/today-radar
   * Radar diário da equipe: em expediente, de férias, afastado ou sem batida registrada hoje.
   */
  app.get('/team/today-radar', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext || !request.user) {
      return reply.status(400).send({ success: false, error: 'Sessão inválida.' });
    }

    try {
      const items = await request.withContext(async (client) => {
        const leaderWorkerId = await resolveCurrentWorkerId(client, request.user!);
        if (!leaderWorkerId) return [];

        const { rows } = await client.query(
          `WITH team AS (
             SELECT worker_id, org_unit_name
             FROM public.get_leader_team_worker_ids($1::uuid, FALSE)
           )
           SELECT t.worker_id,
                  t.org_unit_name,
                  w.full_name,
                  pos.title AS position_title,
                  EXISTS (
                    SELECT 1 FROM public.vacation_schedules vs
                    WHERE vs.tenant_id = $2::uuid
                      AND vs.worker_id = t.worker_id
                      AND vs.status IN ('APPROVED', 'CALCULATED', 'PAID')
                      AND CURRENT_DATE BETWEEN vs.start_date AND vs.end_date
                  ) AS on_vacation,
                  (
                    SELECT COUNT(*)::int FROM public.time_punch_records pr
                    JOIN public.contracts c ON c.id = pr.contract_id
                    WHERE pr.tenant_id = $2::uuid
                      AND c.worker_id = t.worker_id
                      AND pr.punched_at::date = CURRENT_DATE
                  ) AS punches_today
           FROM team t
           JOIN public.workers w ON w.id = t.worker_id
           LEFT JOIN LATERAL (
             SELECT c.position_id FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $2::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           ORDER BY w.full_name ASC`,
          [leaderWorkerId, tenantId]
        );

        return rows.map((r) => {
          let daily_status: 'WORKING' | 'ON_VACATION' | 'NO_PUNCH_YET' = 'NO_PUNCH_YET';
          if (r.on_vacation) daily_status = 'ON_VACATION';
          else if ((Number(r.punches_today) || 0) > 0) daily_status = 'WORKING';
          return { ...r, daily_status };
        });
      });

      return reply.send({ success: true, data: items });
    } catch (err: any) {
      request.log.error(err, '[LEADER] Erro ao consultar radar diário da equipe');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao carregar radar.' });
    }
  });
};
