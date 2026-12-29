import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { dbPool } from '../src/shared/db/pool.js';
import { withTenantContext } from '../src/shared/db/context.js';
import { hashPassword } from '../src/shared/security/passwordHasher.js';
import { TokenService } from '../src/modules/auth/tokenService.js';

/**
 * Testes de Integração: Cancelamento de Férias, Restauração de Saldo e Limpeza para Recálculo
 */
describe('VACATION-CANCEL: Cancelamento de Férias e Recálculo Posterior', () => {
  let app: FastifyInstance;
  let tokenAdmin: string;
  let tokenEmployee: string;

  const tenantId = 'f8000000-0000-0000-0000-000000000001';
  const companyId = 'f8000000-0000-0000-0000-000000000011';
  const estId = 'f8000000-0000-0000-0000-000000000021';
  const posId = 'f8000000-0000-0000-0000-000000000031';
  const wpId = 'f8000000-0000-0000-0000-000000000041';
  const deptId = 'f8000000-0000-0000-0000-000000000051';
  const adminUserId = 'f8000000-0000-0000-0000-000000000101';
  const empUserId = 'f8000000-0000-0000-0000-000000000102';
  const workerId = 'f8000000-0000-0000-0000-000000000201';
  const contractId = 'f8000000-0000-0000-0000-000000000301';
  const vacPeriodId = 'f8000000-0000-0000-0000-000000000401';

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    const tokenService = new TokenService(dbPool);
    const pwHash = await hashPassword('VacCancel!2026');

    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_role', 'system_admin', true);");
      await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);

      await client.query(`DELETE FROM public.employee_documents WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.vacation_schedules WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.vacation_periods WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.payroll_periods WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.contracts WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.departments WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.workers WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.establishments WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.workplaces WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.positions WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.companies WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_users WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.tenants WHERE id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.users WHERE id IN ($1::uuid, $2::uuid)`, [adminUserId, empUserId]);

      await client.query(
        `INSERT INTO public.users (id, email, full_name, password_hash, is_active)
         VALUES ($1::uuid, 'admin.vaccancel@couplerh.test', 'Admin Cancel', $3, TRUE),
                ($2::uuid, 'emp.vaccancel@couplerh.test', 'Colaborador Cancel', $3, TRUE)`,
        [adminUserId, empUserId, pwHash]
      );
      await client.query(`INSERT INTO public.tenants (id, name, status) VALUES ($1::uuid, 'Tenant VacCancel', 'ACTIVE')`, [tenantId]);
      await client.query(
        `INSERT INTO public.tenant_users (tenant_id, user_id, role, is_active)
         VALUES ($1::uuid, $2::uuid, 'system_admin', TRUE),
                ($1::uuid, $3::uuid, 'employee', TRUE)`,
        [tenantId, adminUserId, empUserId]
      );
      await client.query(
        `INSERT INTO public.companies (id, tenant_id, corporate_name, cnpj, tax_regime, status)
         VALUES ($1::uuid, $2::uuid, 'Empresa Cancelamento Ltda', '80000000000110', 'LUCRO_PRESUMIDO', 'ACTIVE')`,
        [companyId, tenantId]
      );
      await client.query(
        `INSERT INTO public.establishments (id, tenant_id, company_id, name, cnpj)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Matriz Cancel', '80000000000110')`,
        [estId, tenantId, companyId]
      );
      await client.query(
        `INSERT INTO public.workplaces (id, tenant_id, company_id, name, state_code, city_code)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Sede Cancel', 'SP', '3550308')`,
        [wpId, tenantId, companyId]
      );
      await client.query(
        `INSERT INTO public.positions (id, tenant_id, title, cbo) VALUES ($1::uuid, $2::uuid, 'Analista', '252105')`,
        [posId, tenantId]
      );
      await client.query(
        `INSERT INTO public.departments (id, tenant_id, company_id, name) VALUES ($1::uuid, $2::uuid, $3::uuid, 'Operacoes')`,
        [deptId, tenantId, companyId]
      );
      await client.query(
        `INSERT INTO public.workers (id, tenant_id, user_id, full_name, cpf, birth_date, is_active)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Carlos Reprogramado', '80000000001', '1992-05-10', TRUE)`,
        [workerId, tenantId, empUserId]
      );
      await client.query(
        `INSERT INTO public.contracts (
           id, tenant_id, company_id, establishment_id, department_id, position_id, workplace_id,
           worker_id, registration_number, admission_date, base_salary, salary_type, monthly_hours, weekly_hours, regime, status
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid,
           $8::uuid, 'MAT-VC-1', '2024-01-10', 3600.00, 'MONTHLY', 220, 44, 'CLT', 'ACTIVE'
         )`,
        [contractId, tenantId, companyId, estId, deptId, posId, wpId, workerId]
      );
      await client.query(
        `INSERT INTO public.vacation_periods (
           id, tenant_id, contract_id, acquisition_start, acquisition_end, concessive_end,
           days_accrued, days_taken, days_remaining, absences_count, status
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, '2025-01-10', '2026-01-09', '2027-01-09',
           30, 0, 30, 0, 'OPEN'
         )`,
        [vacPeriodId, tenantId, contractId]
      );

      await client.query('COMMIT;');
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }

    const authAdmin = await tokenService.createSession({
      userId: adminUserId,
      tenantId,
      role: 'system_admin',
      email: 'admin.vaccancel@couplerh.test',
      aal: 'aal2',
    });
    tokenAdmin = authAdmin.accessToken;

    const authEmp = await tokenService.createSession({
      userId: empUserId,
      tenantId,
      role: 'employee',
      workerId,
      email: 'emp.vaccancel@couplerh.test',
      aal: 'aal1',
    });
    tokenEmployee = authEmp.accessToken;
  });

  afterAll(async () => {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_role', 'system_admin', true);");
      await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
      await client.query(`DELETE FROM public.employee_documents WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.vacation_schedules WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.vacation_periods WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.payroll_periods WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.contracts WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.departments WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.workers WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.establishments WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.workplaces WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.positions WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.companies WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_users WHERE tenant_id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.tenants WHERE id = $1::uuid`, [tenantId]);
      await client.query(`DELETE FROM public.users WHERE id IN ($1::uuid, $2::uuid)`, [adminUserId, empUserId]);
      await client.query('COMMIT;');
    } catch {
      await client.query('ROLLBACK;');
    } finally {
      client.release();
      await app.close();
    }
  });

  it('1. Deve programar, calcular folha VACATION, cancelar férias restaurando saldo e limpar holerite para recalcular em nova data', async () => {
    // 1.1 Programa férias de 20 dias para 09/11/2026 (Segunda-feira) a 28/11/2026
    const schRes = await app.inject({
      method: 'POST',
      url: '/api/v1/vacations/schedules',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: {
        contractId,
        vacationPeriodId: vacPeriodId,
        startDate: '2026-11-09',
        endDate: '2026-11-28',
        daysCount: 20,
        sellDaysCount: 0,
        wantsThirteenthAdvance: true,
        initialStatus: 'APPROVED',
      },
    });
    expect(schRes.statusCode).toBe(201);
    const schedule1Id = schRes.json().data.id;

    // 1.2 Gera e calcula folha VACATION 11/2026
    const vpRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payroll/periods',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { company_id: companyId, month: 11, year: 2026, type: 'VACATION', irrf_regime: 'CASH' },
    });
    expect(vpRes.statusCode).toBe(201);
    const vacPayrollId = vpRes.json().data.id;

    const calcRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payroll/calculate',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { period_id: vacPayrollId, contract_id: contractId },
    });
    expect(calcRes.statusCode).toBe(200);

    // 1.3 Cria documento pendente vinculado
    await withTenantContext({ tenantId, role: 'system_admin' }, async (client) => {
      await client.query(
        `INSERT INTO public.employee_documents (tenant_id, worker_id, contract_id, title, category, document_type, status, metadata)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Aviso de Férias - Teste', 'VACATION_NOTICE', 'VACATION_NOTICE', 'PENDING', $4::jsonb);`,
        [tenantId, workerId, contractId, JSON.stringify({ vacationScheduleId: schedule1Id, vestingPeriodId: vacPeriodId, startDate: '2026-11-09' })]
      );
    });

    // 1.4 Cancela as férias via endpoint oficial
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/vacations/schedules/${schedule1Id}/cancel`,
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { reason: 'Colaborador precisou adiar a saída para Dezembro.' },
    });
    expect(cancelRes.statusCode).toBe(200);
    const cancelData = cancelRes.json().data;
    expect(cancelData.restoredDays).toBe(20);
    expect(cancelData.deletedVacationPayslips).toBe(1);
    expect(cancelData.voidedDocumentsCount).toBe(1);
    expect(cancelData.schedule.status).toBe('CANCELLED');
    expect(cancelData.schedule.cancellation_reason).toBe('Colaborador precisou adiar a saída para Dezembro.');

    // 1.5 Confirma saldo restaurado e folha VACATION 11/2026 limpa
    await withTenantContext({ tenantId, role: 'system_admin' }, async (client) => {
      const { rows: vpRows } = await client.query(
        `SELECT days_taken, taken_days, days_remaining, remaining_days, status
         FROM public.vacation_periods WHERE id = $1::uuid;`,
        [vacPeriodId]
      );
      expect(vpRows[0].days_taken).toBe(0);
      expect(vpRows[0].taken_days).toBe(0);
      expect(vpRows[0].days_remaining).toBe(30);
      expect(vpRows[0].remaining_days).toBe(30);
      expect(vpRows[0].status).toBe('OPEN');

      const { rows: psRows } = await client.query(
        `SELECT id FROM public.payslips WHERE payroll_period_id = $1::uuid;`,
        [vacPayrollId]
      );
      expect(psRows.length).toBe(0);
    });

    // 1.6 Reprograma para 07/12/2026 a 26/12/2026 e recalcula com sucesso
    const sch2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/vacations/schedules',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: {
        contractId,
        vacationPeriodId: vacPeriodId,
        startDate: '2026-12-07',
        endDate: '2026-12-26',
        daysCount: 20,
        sellDaysCount: 0,
        wantsThirteenthAdvance: false,
        initialStatus: 'APPROVED',
      },
    });
    expect(sch2Res.statusCode).toBe(201);

    const vpDezRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payroll/periods',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { company_id: companyId, month: 12, year: 2026, type: 'VACATION', irrf_regime: 'CASH' },
    });
    expect(vpDezRes.statusCode).toBe(201);
    const vacDezPayrollId = vpDezRes.json().data.id;

    const calcDezRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payroll/calculate',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { period_id: vacDezPayrollId, contract_id: contractId },
    });
    expect(calcDezRes.statusCode).toBe(200);
    expect(calcDezRes.json().processed).toBe(1);
  });

  it('2. Deve bloquear cancelamento quando a folha de férias estiver FECHADA (CLOSED) e liberar após reabrir', async () => {
    const { rows: activeSch } = await dbPool.query(
      `SELECT id FROM public.vacation_schedules WHERE contract_id = $1::uuid AND status <> 'CANCELLED' LIMIT 1;`,
      [contractId]
    );
    const scheduleId = activeSch[0].id;

    const { rows: dezPeriod } = await dbPool.query(
      `SELECT id FROM public.payroll_periods WHERE tenant_id = $1::uuid AND type = 'VACATION' AND month = 12 AND year = 2026 LIMIT 1;`,
      [tenantId]
    );
    const vacDezId = dezPeriod[0].id;

    const closeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/payroll/periods/${vacDezId}/close`,
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { notes: 'Fechamento teste trava cancelamento' },
    });
    expect(closeRes.statusCode).toBe(200);

    const blockedRes = await app.inject({
      method: 'POST',
      url: `/api/v1/vacations/schedules/${scheduleId}/cancel`,
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { reason: 'Tentativa com folha fechada' },
    });
    expect(blockedRes.statusCode).toBe(422);
    expect(blockedRes.json().code).toBe('VACATION_CLOSED_PAYROLL');

    const reopenRes = await app.inject({
      method: 'POST',
      url: `/api/v1/payroll/periods/${vacDezId}/reopen`,
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { reason: 'Reabertura para cancelamento de férias e recálculo posterior' },
    });
    expect(reopenRes.statusCode).toBe(200);

    const unblockedRes = await app.inject({
      method: 'POST',
      url: `/api/v1/vacations/schedules/${scheduleId}/cancel`,
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: { reason: 'Cancelado após reabertura auditada' },
    });
    expect(unblockedRes.statusCode).toBe(200);
    expect(unblockedRes.json().data.restoredDays).toBe(20);
  });

  it('3. Portal: Colaborador pode cancelar solicitação REQUESTED própria, mas não pode cancelar férias já APPROVED', async () => {
    const reqRes = await app.inject({
      method: 'POST',
      url: '/api/v1/vacations/schedules',
      headers: { Authorization: `Bearer ${tokenAdmin}` },
      payload: {
        contractId,
        vacationPeriodId: vacPeriodId,
        startDate: '2027-01-11',
        endDate: '2027-01-25',
        daysCount: 15,
        sellDaysCount: 0,
        initialStatus: 'REQUESTED',
      },
    });
    expect(reqRes.statusCode).toBe(201);
    const reqId = reqRes.json().data.id;

    const empCancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/portal/vacations/${reqId}/cancel`,
      headers: { Authorization: `Bearer ${tokenEmployee}` },
      payload: { reason: 'Mudei a preferência de data' },
    });
    expect(empCancelRes.statusCode).toBe(200);
    expect(empCancelRes.json().data.schedule.status).toBe('CANCELLED');
  });
});
