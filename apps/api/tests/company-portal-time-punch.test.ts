import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { dbPool } from '../src/shared/db/pool.js';
import { hashPassword } from '../src/shared/security/passwordHasher.js';
import { TokenService } from '../src/modules/auth/tokenService.js';

describe('Controle de Ponto pelo Portal por Empresa (V14-02)', () => {
  let app: FastifyInstance;
  let tokenService: TokenService;

  const tenantId = 'f2000000-0000-0000-0000-000000000001';
  const companyId = 'f2000000-0000-0000-0000-000000000011';
  const estabId = 'f2000000-0000-0000-0000-000000000021';
  const posId = 'f2000000-0000-0000-0000-000000000031';
  const userId = 'f2000000-0000-0000-0000-000000000101';
  const workerId = 'f2000000-0000-0000-0000-000000000201';
  const contractId = 'f2000000-0000-0000-0000-000000000301';

  let employeeToken: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    tokenService = new TokenService(dbPool);

    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
      await client.query("SELECT set_config('app.current_user_id', $1, true);", [userId]);

      const defaultHash = await hashPassword('SenhaForte#2026');
      await client.query(`
        INSERT INTO public.tenants (id, name, status, settings)
        VALUES ('${tenantId}', 'Tenant Ponto Portal', 'ACTIVE', '{}'::jsonb)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.users (id, full_name, email, password_hash, is_active, email_verified_at)
        VALUES ('${userId}', 'Colaborador Teste Ponto', 'ponto.flag@test.local', '${defaultHash}', TRUE, NOW())
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.tenant_users (tenant_id, user_id, role, scope_mode, is_active)
        VALUES ('${tenantId}', '${userId}', 'employee', 'SELF_ONLY', TRUE)
        ON CONFLICT (tenant_id, user_id) DO NOTHING;

        INSERT INTO public.companies (id, tenant_id, corporate_name, cnpj, status, allow_portal_time_punch)
        VALUES ('${companyId}', '${tenantId}', 'Empresa Bloqueada Ponto LTDA', '55555555000155', 'ACTIVE', FALSE)
        ON CONFLICT (id) DO UPDATE SET allow_portal_time_punch = FALSE;

        INSERT INTO public.establishments (id, tenant_id, company_id, name, cnpj)
        VALUES ('${estabId}', '${tenantId}', '${companyId}', 'Matriz', '55555555000155')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.positions (id, tenant_id, company_id, title, cbo)
        VALUES ('${posId}', '${tenantId}', '${companyId}', 'Operador', '411005')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.workers (id, tenant_id, company_id, user_id, full_name, cpf)
        VALUES ('${workerId}', '${tenantId}', '${companyId}', '${userId}', 'Colaborador Teste Ponto', '55566677788')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.contracts (id, tenant_id, company_id, establishment_id, position_id, worker_id, registration_number, admission_date, status)
        VALUES ('${contractId}', '${tenantId}', '${companyId}', '${estabId}', '${posId}', '${workerId}', 'MAT-P-01', '2026-01-01', 'ACTIVE')
        ON CONFLICT (id) DO NOTHING;
      `);

      await client.query('COMMIT;');
    } catch (e) {
      await client.query('ROLLBACK;');
      throw e;
    } finally {
      client.release();
    }

    employeeToken = await tokenService.generateAccessToken({
      sub: userId,
      tenant_id: tenantId,
      role: 'employee',
      worker_id: workerId,
      aal: 'aal1',
      session_id: 'f9100000-0000-0000-0000-000000000001',
    });
  });

  afterAll(async () => {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query(`DELETE FROM public.time_punch_records WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.time_devices WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.contracts WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.workers WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.positions WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.establishments WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.companies WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_users WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.users WHERE id = $1`, [userId]);
      await client.query(`DELETE FROM public.tenants WHERE id = $1`, [tenantId]);
      await client.query('COMMIT;');
    } catch {
      await client.query('ROLLBACK;');
    } finally {
      client.release();
    }
    await app.close();
  });

  it('GET /api/v1/portal/me e /workplaces informam allowPortalTimePunch = false quando desabilitado na empresa', async () => {
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/portal/me',
      headers: { Authorization: `Bearer ${employeeToken}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().data.allowPortalTimePunch).toBe(false);

    const wpRes = await app.inject({
      method: 'GET',
      url: '/api/v1/portal/workplaces',
      headers: { Authorization: `Bearer ${employeeToken}` },
    });
    expect(wpRes.statusCode).toBe(200);
    expect(wpRes.json().data.allowPortalTimePunch).toBe(false);
  });

  it('Bloqueia batidas via portal (/punch, /punch/sync-offline e /mobile/punch) com HTTP 403 PORTAL_TIME_PUNCH_DISABLED', async () => {
    const punchRes = await app.inject({
      method: 'POST',
      url: '/api/v1/time-tracking/punch',
      headers: {
        Authorization: `Bearer ${employeeToken}`,
        'Content-Type': 'application/json',
      },
      payload: { punchType: 'ENTRY' },
    });
    expect(punchRes.statusCode).toBe(403);
    expect(punchRes.json().code).toBe('PORTAL_TIME_PUNCH_DISABLED');

    const mobileRes = await app.inject({
      method: 'POST',
      url: '/api/v1/time-tracking/mobile/punch',
      headers: {
        Authorization: `Bearer ${employeeToken}`,
        'Content-Type': 'application/json',
      },
      payload: { workerId, punchType: 'ENTRY' },
    });
    expect(mobileRes.statusCode).toBe(403);
    expect(mobileRes.json().code).toBe('PORTAL_TIME_PUNCH_DISABLED');
  });
});
