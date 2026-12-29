import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { dbPool } from '../src/shared/db/pool.js';
import { hashPassword } from '../src/shared/security/passwordHasher.js';
import { TokenService } from '../src/modules/auth/tokenService.js';

describe('Portal do Dono — Somente Leitura, Visualização, Download & Escopo (V14-03)', () => {
  let app: FastifyInstance;
  let tokenService: TokenService;

  const tenantId = 'f3000000-0000-0000-0000-000000000001';
  const companyAId = 'f3000000-0000-0000-0000-000000000011';
  const companyBId = 'f3000000-0000-0000-0000-000000000012';
  const ownerUserId = 'f3000000-0000-0000-0000-000000000101';
  const employeeUserId = 'f3000000-0000-0000-0000-000000000102';

  let ownerToken: string;
  let employeeToken: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    tokenService = new TokenService(dbPool);

    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
      await client.query("SELECT set_config('app.current_user_id', $1, true);", [ownerUserId]);

      const hash = await hashPassword('SenhaForte#2026');
      await client.query(`
        INSERT INTO public.tenants (id, name, status, settings)
        VALUES ('${tenantId}', 'Empresa Portal Dono LTDA', 'ACTIVE', '{}'::jsonb)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.users (id, full_name, email, password_hash, is_active, email_verified_at)
        VALUES
          ('${ownerUserId}', 'Dono Visao Executiva', 'dono@ownerportal.test', '${hash}', TRUE, NOW()),
          ('${employeeUserId}', 'Colaborador Comum', 'colab@ownerportal.test', '${hash}', TRUE, NOW())
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.tenant_users (tenant_id, user_id, role, scope_mode, is_active)
        VALUES
          ('${tenantId}', '${ownerUserId}', 'company_owner', 'RESTRICTED', TRUE),
          ('${tenantId}', '${employeeUserId}', 'employee', 'SELF_ONLY', TRUE)
        ON CONFLICT (tenant_id, user_id) DO NOTHING;

        INSERT INTO public.companies (id, tenant_id, corporate_name, cnpj, status)
        VALUES
          ('${companyAId}', '${tenantId}', 'Empresa A do Dono LTDA', '88111111000188', 'ACTIVE'),
          ('${companyBId}', '${tenantId}', 'Empresa B Fora Escopo LTDA', '88222222000188', 'ACTIVE')
        ON CONFLICT (id) DO NOTHING;
      `);

      const { rows: tuRows } = await client.query(
        `SELECT id FROM public.tenant_users WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, ownerUserId]
      );
      await client.query(
        `INSERT INTO public.tenant_user_scopes (tenant_id, tenant_user_id, scope_type, scope_target_id, can_view_salary, can_view_medical)
         VALUES ($1, $2, 'COMPANY', $3, TRUE, FALSE)
         ON CONFLICT DO NOTHING;`,
        [tenantId, tuRows[0].id, companyAId]
      );

      await client.query('COMMIT;');
    } catch (e) {
      await client.query('ROLLBACK;');
      throw e;
    } finally {
      client.release();
    }

    ownerToken = await tokenService.generateAccessToken({
      sub: ownerUserId,
      tenant_id: tenantId,
      role: 'company_owner',
      aal: 'aal1',
      session_id: 'f9200000-0000-0000-0000-000000000001',
    });

    employeeToken = await tokenService.generateAccessToken({
      sub: employeeUserId,
      tenant_id: tenantId,
      role: 'employee',
      aal: 'aal1',
      session_id: 'f9200000-0000-0000-0000-000000000002',
    });
  });

  afterAll(async () => {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query(`DELETE FROM public.tenant_user_scopes WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.companies WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_users WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.users WHERE id IN ($1, $2)`, [ownerUserId, employeeUserId]);
      await client.query(`DELETE FROM public.tenants WHERE id = $1`, [tenantId]);
      await client.query('COMMIT;');
    } catch {
      await client.query('ROLLBACK;');
    } finally {
      client.release();
    }
    await app.close();
  });

  it('Dono acessa GET /api/v1/owner/overview e /employees restritos apenas à sua empresa autorizada', async () => {
    const resOverview = await app.inject({
      method: 'GET',
      url: '/api/v1/owner/overview',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(resOverview.statusCode).toBe(200);
    const ids = resOverview.json().data.companies.map((c: any) => c.id);
    expect(ids).toEqual([companyAId]);
    expect(ids).not.toContain(companyBId);

    const resEmployees = await app.inject({
      method: 'GET',
      url: '/api/v1/owner/employees',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(resEmployees.statusCode).toBe(200);
  });

  it('Dono é bloqueado (403) em qualquer operação de escrita (dataBridge, folha e usuários)', async () => {
    const postCompany = await app.inject({
      method: 'POST',
      url: '/api/v1/data/companies',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      payload: { corporate_name: 'Tentativa Escrita', cnpj: '00000000000100' },
    });
    expect(postCompany.statusCode).toBe(403);

    const postPeriod = await app.inject({
      method: 'POST',
      url: '/api/v1/payroll/periods',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      payload: { company_id: companyAId, year: 2026, month: 12, type: 'MONTHLY' },
    });
    expect(postPeriod.statusCode).toBe(403);

    const postUser = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      payload: { full_name: 'Teste', email: 'teste@x.com', password: 'Password@123' },
    });
    expect(postUser.statusCode).toBe(403);
  });

  it('Colaborador comum não acessa rotas do Portal do Dono (403)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/owner/overview',
      headers: { Authorization: `Bearer ${employeeToken}` },
    });
    expect(res.statusCode).toBe(403);
  });
});
