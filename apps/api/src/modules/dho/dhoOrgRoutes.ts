import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { authenticate, requireAnyPermission } from '../auth/authMiddleware.js';
import {
  buildOrgTree,
  OrgUnitLeaderRow,
  OrgUnitMemberRow,
  OrgUnitRow,
} from './dhoAnalyticsEngine.js';

const createOrgUnitSchema = z.object({
  company_id: z.string().uuid().nullable().optional(),
  parent_unit_id: z.string().uuid().nullable().optional(),
  department_id: z.string().uuid().nullable().optional(),
  cost_center_id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, 'O nome da unidade deve ter ao menos 2 caracteres.').max(140),
  code: z.string().trim().max(50).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  unit_type: z
    .enum(['COMPANY', 'BOARD', 'DIRECTORATE', 'MANAGEMENT', 'AREA', 'SQUAD', 'TEAM'])
    .default('AREA'),
  approval_policy: z.enum(['ANY_LEADER', 'ALL_LEADERS']).default('ANY_LEADER'),
  color_hex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Cor hexadecimal inválida.')
    .default('#3366ff'),
  sort_order: z.number().int().min(0).max(9999).default(0),
});

const updateOrgUnitSchema = createOrgUnitSchema.partial().extend({
  is_active: z.boolean().optional(),
});

const upsertLeaderSchema = z.object({
  worker_id: z.string().uuid('Colaborador inválido.'),
  leadership_type: z.enum(['PRIMARY', 'CO_LEADER', 'INTERIM']).default('PRIMARY'),
  can_approve_vacations: z.boolean().default(true),
  can_approve_time_adjustments: z.boolean().default(true),
  can_view_time_bank: z.boolean().default(true),
  valid_from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inicial deve estar no formato YYYY-MM-DD.')
    .optional(),
  valid_until: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data final deve estar no formato YYYY-MM-DD.')
    .nullable()
    .optional(),
});

const updateLeaderSchema = upsertLeaderSchema.omit({ worker_id: true }).partial();

const upsertMemberSchema = z.object({
  worker_id: z.string().uuid('Colaborador inválido.'),
  is_primary_unit: z.boolean().default(true),
  role_label: z.string().trim().max(120).nullable().optional(),
  joined_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de ingresso deve estar no formato YYYY-MM-DD.')
    .optional(),
});

export const dhoOrgRoutes: FastifyPluginAsync = async (app) => {
  const manageOrgGuard = [
    authenticate,
    requireAnyPermission(['manage_dho', 'manage_org_structure']),
  ];
  const readOrgGuard = [
    authenticate,
    requireAnyPermission(['manage_dho', 'manage_org_structure', 'view_employees', 'view_dashboard']),
  ];

  /**
   * GET /api/v1/dho/org-chart/tree
   * Retorna a árvore hierárquica completa do Organograma Vivo, com líderes,
   * badges de liderança compartilhada, membros e headcount acumulado.
   */
  app.get('/org-chart/tree', { preHandler: readOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const query = (request.query || {}) as { company_id?: string; include_inactive?: string };

    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Contexto do tenant indisponível.' });
    }

    try {
      const result = await request.withContext(async (client) => {
        const includeInactive = query.include_inactive === 'true';
        const unitParams: any[] = [tenantId];
        const unitFilters = ['u.tenant_id = $1::uuid'];

        if (!includeInactive) {
          unitFilters.push('u.is_active = TRUE');
        }
        if (query.company_id && z.string().uuid().safeParse(query.company_id).success) {
          unitParams.push(query.company_id);
          unitFilters.push(`(u.company_id = $${unitParams.length}::uuid OR u.company_id IS NULL)`);
        }

        const unitsRes = await client.query<OrgUnitRow>(
          `SELECT u.id, u.tenant_id, u.company_id, u.parent_unit_id,
                  u.department_id, u.cost_center_id, u.name, u.code,
                  u.description, u.unit_type, u.approval_policy,
                  u.color_hex, u.sort_order, u.is_active
           FROM public.org_units u
           WHERE ${unitFilters.join(' AND ')}
           ORDER BY u.sort_order ASC, u.name ASC`,
          unitParams
        );

        const unitIds = unitsRes.rows.map((u) => u.id);
        let leadersRows: OrgUnitLeaderRow[] = [];
        let membersRows: OrgUnitMemberRow[] = [];

        if (unitIds.length > 0) {
          const leadersRes = await client.query<OrgUnitLeaderRow>(
            `SELECT l.id, l.org_unit_id, l.worker_id, l.leadership_type,
                    l.can_approve_vacations, l.can_approve_time_adjustments, l.can_view_time_bank,
                    l.valid_from::text AS valid_from,
                    l.valid_until::text AS valid_until,
                    w.full_name AS worker_name,
                    pos.title AS position_title,
                    dept.name AS department_name,
                    comp.trade_name AS company_name
             FROM public.org_unit_leaders l
             JOIN public.workers w ON w.id = l.worker_id
             LEFT JOIN LATERAL (
               SELECT c.position_id, c.department_id, c.company_id
               FROM public.contracts c
               WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
               ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
               LIMIT 1
             ) ct ON TRUE
             LEFT JOIN public.positions pos ON pos.id = ct.position_id
             LEFT JOIN public.departments dept ON dept.id = ct.department_id
             LEFT JOIN public.companies comp ON comp.id = ct.company_id
             WHERE l.tenant_id = $1::uuid
               AND l.org_unit_id = ANY($2::uuid[])`,
            [tenantId, unitIds]
          );
          leadersRows = leadersRes.rows;

          const membersRes = await client.query<OrgUnitMemberRow>(
            `SELECT m.id, m.org_unit_id, m.worker_id, m.contract_id,
                    m.is_primary_unit, m.role_label,
                    m.joined_at::text AS joined_at,
                    w.full_name AS worker_name,
                    pos.title AS position_title,
                    dept.name AS department_name,
                    ct.registration_number
             FROM public.org_unit_members m
             JOIN public.workers w ON w.id = m.worker_id
             LEFT JOIN LATERAL (
               SELECT c.id, c.position_id, c.department_id, c.registration_number
               FROM public.contracts c
               WHERE (m.contract_id IS NOT NULL AND c.id = m.contract_id)
                  OR (m.contract_id IS NULL AND c.worker_id = w.id AND c.tenant_id = $1::uuid)
               ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
               LIMIT 1
             ) ct ON TRUE
             LEFT JOIN public.positions pos ON pos.id = ct.position_id
             LEFT JOIN public.departments dept ON dept.id = ct.department_id
             WHERE m.tenant_id = $1::uuid
               AND m.org_unit_id = ANY($2::uuid[])`,
            [tenantId, unitIds]
          );
          membersRows = membersRes.rows;
        }

        const tree = buildOrgTree(unitsRes.rows, leadersRows, membersRows);
        const uniqueWorkers = new Set<string>([
          ...leadersRows.map((l) => l.worker_id),
          ...membersRows.map((m) => m.worker_id),
        ]);
        const sharedLeadershipUnits = unitsRes.rows.filter((u) => {
          const activeCount = leadersRows.filter(
            (l) =>
              l.org_unit_id === u.id &&
              (!l.valid_until || l.valid_until >= new Date().toISOString().slice(0, 10))
          ).length;
          return activeCount >= 2;
        }).length;

        return {
          tree,
          flat_units: unitsRes.rows,
          summary: {
            total_units: unitsRes.rows.length,
            total_allocated_workers: uniqueWorkers.size,
            shared_leadership_units: sharedLeadershipUnits,
            total_leader_assignments: leadersRows.length,
          },
        };
      });

      return reply.send({ success: true, data: result });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao carregar árvore do organograma');
      return reply.status(500).send({
        success: false,
        error: err.message || 'Erro ao carregar o organograma.',
      });
    }
  });

  /**
   * GET /api/v1/dho/org-chart/available-workers
   * Lista colaboradores ativos do tenant para vinculação no organograma (líderes ou membros).
   */
  app.get('/org-chart/available-workers', { preHandler: readOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const query = (request.query || {}) as { company_id?: string; search?: string };

    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Contexto do tenant indisponível.' });
    }

    try {
      const workers = await request.withContext(async (client) => {
        const params: any[] = [tenantId];
        const where: string[] = ['w.tenant_id = $1::uuid'];

        if (query.company_id && z.string().uuid().safeParse(query.company_id).success) {
          params.push(query.company_id);
          where.push(`ct.company_id = $${params.length}::uuid`);
        }
        if (query.search && query.search.trim().length > 0) {
          params.push(`%${query.search.trim()}%`);
          where.push(`(w.full_name ILIKE $${params.length} OR w.cpf LIKE $${params.length})`);
        }

        const { rows } = await client.query(
          `SELECT w.id AS worker_id,
                  w.full_name,
                  w.email,
                  ct.id AS contract_id,
                  ct.company_id,
                  ct.registration_number,
                  pos.title AS position_title,
                  dept.name AS department_name,
                  comp.trade_name AS company_name,
                  EXISTS (
                    SELECT 1 FROM public.org_unit_leaders ol
                    WHERE ol.worker_id = w.id AND ol.tenant_id = $1::uuid
                      AND (ol.valid_until IS NULL OR ol.valid_until >= CURRENT_DATE)
                  ) AS is_leader,
                  (
                    SELECT COUNT(*)::int FROM public.org_unit_members om
                    WHERE om.worker_id = w.id AND om.tenant_id = $1::uuid
                  ) AS unit_memberships_count
           FROM public.workers w
           LEFT JOIN LATERAL (
             SELECT c.id, c.company_id, c.position_id, c.department_id, c.registration_number, c.status
             FROM public.contracts c
             WHERE c.worker_id = w.id AND c.tenant_id = $1::uuid
             ORDER BY (c.status = 'ACTIVE') DESC, c.admission_date DESC
             LIMIT 1
           ) ct ON TRUE
           LEFT JOIN public.positions pos ON pos.id = ct.position_id
           LEFT JOIN public.departments dept ON dept.id = ct.department_id
           LEFT JOIN public.companies comp ON comp.id = ct.company_id
           WHERE ${where.join(' AND ')}
             AND (ct.status IS NULL OR ct.status <> 'TERMINATED')
           ORDER BY w.full_name ASC
           LIMIT 500`,
          params
        );
        return rows;
      });

      return reply.send({ success: true, data: workers });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao listar colaboradores disponíveis para o organograma');
      return reply.status(500).send({
        success: false,
        error: err.message || 'Erro ao listar colaboradores.',
      });
    }
  });

  /**
   * POST /api/v1/dho/org-units
   */
  app.post('/org-units', { preHandler: manageOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    if (!tenantId || !request.withContext) {
      return reply.status(400).send({ success: false, error: 'Contexto do tenant indisponível.' });
    }

    const parsed = createOrgUnitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para criação da unidade.',
        details: parsed.error.format(),
      });
    }

    const d = parsed.data;
    try {
      const unit = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.org_units (
             tenant_id, company_id, parent_unit_id, department_id, cost_center_id,
             name, code, description, unit_type, approval_policy, color_hex, sort_order
           ) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8, $9, $10, $11, $12)
           RETURNING *`,
          [
            tenantId,
            d.company_id ?? null,
            d.parent_unit_id ?? null,
            d.department_id ?? null,
            d.cost_center_id ?? null,
            d.name,
            d.code ?? null,
            d.description ?? null,
            d.unit_type,
            d.approval_policy,
            d.color_hex,
            d.sort_order,
          ]
        );
        return rows[0];
      });

      return reply.status(201).send({ success: true, data: unit });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao criar unidade organizacional');
      const status = err.message?.includes('circular') || err.message?.includes('parent_unit_id') ? 400 : 500;
      return reply.status(status).send({
        success: false,
        error: err.message || 'Erro ao criar unidade do organograma.',
      });
    }
  });

  /**
   * PATCH /api/v1/dho/org-units/:id
   */
  app.patch('/org-units/:id', { preHandler: manageOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };

    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Identificador da unidade inválido.' });
    }

    const parsed = updateOrgUnitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para atualização.',
      });
    }

    const fields = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
    if (fields.length === 0) {
      return reply.status(400).send({ success: false, error: 'Nenhum campo informado para atualização.' });
    }

    try {
      const updated = await request.withContext(async (client) => {
        const setClauses = fields.map(([col], idx) => `"${col}" = $${idx + 3}`);
        setClauses.push('updated_at = NOW()');
        const values = fields.map(([, val]) => val);

        const { rows } = await client.query(
          `UPDATE public.org_units
           SET ${setClauses.join(', ')}
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [id, tenantId, ...values]
        );
        return rows[0] || null;
      });

      if (!updated) {
        return reply.status(404).send({ success: false, error: 'Unidade organizacional não encontrada.' });
      }

      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao atualizar unidade organizacional');
      const status =
        err.message?.includes('circular') || err.message?.includes('subordinada') ? 400 : 500;
      return reply.status(status).send({
        success: false,
        error: err.message || 'Erro ao atualizar unidade.',
      });
    }
  });

  /**
   * DELETE /api/v1/dho/org-units/:id
   * Desativa (soft delete) a unidade e reatribui filhas para o avô (evitando órfãs quebradas).
   */
  app.delete('/org-units/:id', { preHandler: manageOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id } = request.params as { id: string };

    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'ID inválido.' });
    }

    try {
      const removed = await request.withContext(async (client) => {
        const existingRes = await client.query(
          `SELECT id, parent_unit_id FROM public.org_units WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId]
        );
        if (existingRes.rowCount === 0) return null;

        const parentId = existingRes.rows[0].parent_unit_id;
        // Sobe eventuais unidades filhas para o nível superior antes de desativar
        await client.query(
          `UPDATE public.org_units
           SET parent_unit_id = $3::uuid, updated_at = NOW()
           WHERE parent_unit_id = $1::uuid AND tenant_id = $2::uuid`,
          [id, tenantId, parentId]
        );

        const { rows } = await client.query(
          `UPDATE public.org_units
           SET is_active = FALSE, updated_at = NOW()
           WHERE id = $1::uuid AND tenant_id = $2::uuid
           RETURNING *`,
          [id, tenantId]
        );
        return rows[0];
      });

      if (!removed) {
        return reply.status(404).send({ success: false, error: 'Unidade não encontrada.' });
      }
      return reply.send({ success: true, data: removed });
    } catch (err: any) {
      request.log.error(err, '[DHO] Erro ao desativar unidade organizacional');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao remover unidade.' });
    }
  });

  /**
   * POST /api/v1/dho/org-units/:id/leaders
   * Adiciona ou atualiza um líder / co-líder / líder interino na unidade.
   */
  app.post('/org-units/:id/leaders', { preHandler: manageOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: orgUnitId } = request.params as { id: string };

    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(orgUnitId).success) {
      return reply.status(400).send({ success: false, error: 'ID da unidade inválido.' });
    }

    const parsed = upsertLeaderSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para atribuição de líder.',
      });
    }

    const d = parsed.data;
    try {
      const leader = await request.withContext(async (client) => {
        const unitCheck = await client.query(
          `SELECT id FROM public.org_units WHERE id = $1::uuid AND tenant_id = $2::uuid AND is_active = TRUE`,
          [orgUnitId, tenantId]
        );
        if (unitCheck.rowCount === 0) {
          throw new Error('UNIDADE_NAO_ENCONTRADA');
        }

        const workerCheck = await client.query(
          `SELECT id FROM public.workers WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [d.worker_id, tenantId]
        );
        if (workerCheck.rowCount === 0) {
          throw new Error('COLABORADOR_NAO_ENCONTRADO');
        }

        const { rows } = await client.query(
          `INSERT INTO public.org_unit_leaders (
             tenant_id, org_unit_id, worker_id, leadership_type,
             can_approve_vacations, can_approve_time_adjustments, can_view_time_bank,
             valid_from, valid_until
           ) VALUES (
             $1::uuid, $2::uuid, $3::uuid, $4,
             $5, $6, $7,
             COALESCE($8::date, CURRENT_DATE), $9::date
           )
           ON CONFLICT (org_unit_id, worker_id) DO UPDATE SET
             leadership_type = EXCLUDED.leadership_type,
             can_approve_vacations = EXCLUDED.can_approve_vacations,
             can_approve_time_adjustments = EXCLUDED.can_approve_time_adjustments,
             can_view_time_bank = EXCLUDED.can_view_time_bank,
             valid_from = EXCLUDED.valid_from,
             valid_until = EXCLUDED.valid_until,
             updated_at = NOW()
           RETURNING *`,
          [
            tenantId,
            orgUnitId,
            d.worker_id,
            d.leadership_type,
            d.can_approve_vacations,
            d.can_approve_time_adjustments,
            d.can_view_time_bank,
            d.valid_from ?? null,
            d.valid_until ?? null,
          ]
        );
        return rows[0];
      });

      return reply.status(201).send({ success: true, data: leader });
    } catch (err: any) {
      if (err.message === 'UNIDADE_NAO_ENCONTRADA') {
        return reply.status(404).send({ success: false, error: 'Unidade organizacional não encontrada.' });
      }
      if (err.message === 'COLABORADOR_NAO_ENCONTRADO') {
        return reply.status(404).send({ success: false, error: 'Colaborador não encontrado no tenant.' });
      }
      request.log.error(err, '[DHO] Erro ao vincular líder na unidade');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao vincular líder.' });
    }
  });

  /**
   * PATCH /api/v1/dho/org-units/:id/leaders/:leaderId
   */
  app.patch(
    '/org-units/:id/leaders/:leaderId',
    { preHandler: manageOrgGuard },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: orgUnitId, leaderId } = request.params as { id: string; leaderId: string };

      if (
        !tenantId ||
        !request.withContext ||
        !z.string().uuid().safeParse(orgUnitId).success ||
        !z.string().uuid().safeParse(leaderId).success
      ) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      const parsed = updateLeaderSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: parsed.error.issues[0]?.message || 'Dados inválidos.',
        });
      }

      const fields = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
      if (fields.length === 0) {
        return reply.status(400).send({ success: false, error: 'Nenhum campo para atualizar.' });
      }

      try {
        const updated = await request.withContext(async (client) => {
          const sets = fields.map(([col], idx) => `"${col}" = $${idx + 4}`);
          sets.push('updated_at = NOW()');
          const { rows } = await client.query(
            `UPDATE public.org_unit_leaders
             SET ${sets.join(', ')}
             WHERE id = $1::uuid AND org_unit_id = $2::uuid AND tenant_id = $3::uuid
             RETURNING *`,
            [leaderId, orgUnitId, tenantId, ...fields.map(([, v]) => v)]
          );
          return rows[0] || null;
        });

        if (!updated) {
          return reply.status(404).send({ success: false, error: 'Vínculo de liderança não encontrado.' });
        }
        return reply.send({ success: true, data: updated });
      } catch (err: any) {
        request.log.error(err, '[DHO] Erro ao atualizar vínculo de liderança');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao atualizar líder.' });
      }
    }
  );

  /**
   * DELETE /api/v1/dho/org-units/:id/leaders/:leaderId
   */
  app.delete(
    '/org-units/:id/leaders/:leaderId',
    { preHandler: manageOrgGuard },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: orgUnitId, leaderId } = request.params as { id: string; leaderId: string };

      if (
        !tenantId ||
        !request.withContext ||
        !z.string().uuid().safeParse(orgUnitId).success ||
        !z.string().uuid().safeParse(leaderId).success
      ) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      try {
        const deleted = await request.withContext(async (client) => {
          const { rowCount } = await client.query(
            `DELETE FROM public.org_unit_leaders
             WHERE id = $1::uuid AND org_unit_id = $2::uuid AND tenant_id = $3::uuid`,
            [leaderId, orgUnitId, tenantId]
          );
          return (rowCount ?? 0) > 0;
        });

        if (!deleted) {
          return reply.status(404).send({ success: false, error: 'Vínculo de liderança não encontrado.' });
        }
        return reply.send({ success: true });
      } catch (err: any) {
        request.log.error(err, '[DHO] Erro ao remover líder da unidade');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao remover líder.' });
      }
    }
  );

  /**
   * POST /api/v1/dho/org-units/:id/members
   * Vincula colaborador à unidade organizacional (com suporte a alocação matricial).
   */
  app.post('/org-units/:id/members', { preHandler: manageOrgGuard }, async (request, reply) => {
    const tenantId = request.user?.tenant_id;
    const { id: orgUnitId } = request.params as { id: string };

    if (!tenantId || !request.withContext || !z.string().uuid().safeParse(orgUnitId).success) {
      return reply.status(400).send({ success: false, error: 'ID da unidade inválido.' });
    }

    const parsed = upsertMemberSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados inválidos para vincular colaborador.',
      });
    }

    const d = parsed.data;
    try {
      const member = await request.withContext(async (client) => {
        const unitCheck = await client.query(
          `SELECT id FROM public.org_units WHERE id = $1::uuid AND tenant_id = $2::uuid AND is_active = TRUE`,
          [orgUnitId, tenantId]
        );
        if (unitCheck.rowCount === 0) throw new Error('UNIDADE_NAO_ENCONTRADA');

        const workerCheck = await client.query(
          `SELECT id FROM public.workers WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [d.worker_id, tenantId]
        );
        if (workerCheck.rowCount === 0) throw new Error('COLABORADOR_NAO_ENCONTRADO');

        // Se for marcado como unidade principal, desmarca outras unidades principais do mesmo colaborador
        if (d.is_primary_unit) {
          await client.query(
            `UPDATE public.org_unit_members
             SET is_primary_unit = FALSE, updated_at = NOW()
             WHERE tenant_id = $1::uuid AND worker_id = $2::uuid AND org_unit_id <> $3::uuid`,
            [tenantId, d.worker_id, orgUnitId]
          );
        }

        const contractRes = await client.query(
          `SELECT id FROM public.contracts
           WHERE tenant_id = $1::uuid AND worker_id = $2::uuid
           ORDER BY (status = 'ACTIVE') DESC, admission_date DESC
           LIMIT 1`,
          [tenantId, d.worker_id]
        );
        const contractId = contractRes.rows[0]?.id ?? null;

        const { rows } = await client.query(
          `INSERT INTO public.org_unit_members (
             tenant_id, org_unit_id, worker_id, contract_id,
             is_primary_unit, role_label, joined_at
           ) VALUES (
             $1::uuid, $2::uuid, $3::uuid, $4::uuid,
             $5, $6, COALESCE($7::date, CURRENT_DATE)
           )
           ON CONFLICT (org_unit_id, worker_id) DO UPDATE SET
             contract_id = COALESCE(EXCLUDED.contract_id, public.org_unit_members.contract_id),
             is_primary_unit = EXCLUDED.is_primary_unit,
             role_label = EXCLUDED.role_label,
             joined_at = EXCLUDED.joined_at,
             updated_at = NOW()
           RETURNING *`,
          [
            tenantId,
            orgUnitId,
            d.worker_id,
            contractId,
            d.is_primary_unit,
            d.role_label ?? null,
            d.joined_at ?? null,
          ]
        );
        return rows[0];
      });

      return reply.status(201).send({ success: true, data: member });
    } catch (err: any) {
      if (err.message === 'UNIDADE_NAO_ENCONTRADA') {
        return reply.status(404).send({ success: false, error: 'Unidade organizacional não encontrada.' });
      }
      if (err.message === 'COLABORADOR_NAO_ENCONTRADO') {
        return reply.status(404).send({ success: false, error: 'Colaborador não encontrado no tenant.' });
      }
      request.log.error(err, '[DHO] Erro ao vincular colaborador à unidade');
      return reply.status(500).send({ success: false, error: err.message || 'Erro ao vincular membro.' });
    }
  });

  /**
   * DELETE /api/v1/dho/org-units/:id/members/:memberId
   */
  app.delete(
    '/org-units/:id/members/:memberId',
    { preHandler: manageOrgGuard },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const { id: orgUnitId, memberId } = request.params as { id: string; memberId: string };

      if (
        !tenantId ||
        !request.withContext ||
        !z.string().uuid().safeParse(orgUnitId).success ||
        !z.string().uuid().safeParse(memberId).success
      ) {
        return reply.status(400).send({ success: false, error: 'Parâmetros inválidos.' });
      }

      try {
        const deleted = await request.withContext(async (client) => {
          const { rowCount } = await client.query(
            `DELETE FROM public.org_unit_members
             WHERE id = $1::uuid AND org_unit_id = $2::uuid AND tenant_id = $3::uuid`,
            [memberId, orgUnitId, tenantId]
          );
          return (rowCount ?? 0) > 0;
        });

        if (!deleted) {
          return reply.status(404).send({ success: false, error: 'Vínculo de colaborador não encontrado.' });
        }
        return reply.send({ success: true });
      } catch (err: any) {
        request.log.error(err, '[DHO] Erro ao remover colaborador da unidade');
        return reply.status(500).send({ success: false, error: err.message || 'Erro ao remover membro.' });
      }
    }
  );
};
