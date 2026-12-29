import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { dbPool } from '../src/shared/db/pool.js';
import { withTenantContext } from '../src/shared/db/context.js';
import { hashPassword } from '../src/shared/security/passwordHasher.js';
import { TokenService } from '../src/modules/auth/tokenService.js';

describe('Limitador de Visão por Empresas e Auto-Grant de Criação (Passo 1)', () => {
  let app: FastifyInstance;
  let tokenService: TokenService;

  const tenantId = 'f1000000-0000-0000-0000-000000000001';
  const companyAId = 'f1000000-0000-0000-0000-000000000011';
  const companyBId = 'f1000000-0000-0000-0000-000000000012';
  const companyCId = 'f1000000-0000-0000-0000-000000000013';
  const estabAId = 'f1000000-0000-0000-0000-000000000021';
  const estabBId = 'f1000000-0000-0000-0000-000000000022';
  const posAId = 'f1000000-0000-0000-0000-000000000031';
  const posBId = 'f1000000-0000-0000-0000-000000000032';
  let partnerCreatedCompanyId: string | null = null;

  const workerAId = 'f1000000-0000-0000-0000-000000000201';
  const workerBId = 'f1000000-0000-0000-0000-000000000202';
  const contractAId = 'f1000000-0000-0000-0000-000000000301';
  const contractBId = 'f1000000-0000-0000-0000-000000000302';

  const ownerUserId = 'f1000000-0000-0000-0000-000000000101';
  const partnerAUserId = 'f1000000-0000-0000-0000-000000000102';
  const partnerBUserId = 'f1000000-0000-0000-0000-000000000103';

  let ownerToken: string;
  let partnerAToken: string;
  let partnerBToken: string;
  let partnerBTenantUserId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    tokenService = new TokenService(dbPool);

    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
      await client.query("SELECT set_config('app.current_user_id', $1, true);", [ownerUserId]);

      await client.query(`
        INSERT INTO public.tenants (id, name, status, settings)
        VALUES ('${tenantId}', 'Sociedade Multi-Empresas LTDA', 'ACTIVE', '{}'::jsonb)
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
      `);

      const defaultHash = await hashPassword('SenhaForte#2026');

      await client.query(`
        INSERT INTO public.users (id, full_name, email, password_hash, is_active, email_verified_at)
        VALUES
          ('${ownerUserId}', 'Dono Global', 'dono.global@companyscope.test', '${defaultHash}', TRUE, NOW()),
          ('${partnerAUserId}', 'Sócio Alpha', 'socio.alpha@companyscope.test', '${defaultHash}', TRUE, NOW()),
          ('${partnerBUserId}', 'Sócio Beta', 'socio.beta@companyscope.test', '${defaultHash}', TRUE, NOW())
        ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, is_active = TRUE;
      `);

      await client.query(`
        INSERT INTO public.tenant_users (tenant_id, user_id, role, scope_mode, is_active)
        VALUES
          ('${tenantId}', '${ownerUserId}', 'tenant_admin', 'ALL', TRUE),
          ('${tenantId}', '${partnerAUserId}', 'tenant_admin', 'RESTRICTED', TRUE),
          ('${tenantId}', '${partnerBUserId}', 'dp_analyst', 'RESTRICTED', TRUE)
        ON CONFLICT (tenant_id, user_id) DO UPDATE
        SET role = EXCLUDED.role, scope_mode = EXCLUDED.scope_mode, is_active = TRUE;
      `);

      await client.query(`
        INSERT INTO public.companies (id, tenant_id, corporate_name, trade_name, cnpj, status)
        VALUES
          ('${companyAId}', '${tenantId}', 'Empresa Alpha LTDA', 'Alpha', '11111111000101', 'ACTIVE'),
          ('${companyBId}', '${tenantId}', 'Empresa Beta LTDA', 'Beta', '22222222000102', 'ACTIVE'),
          ('${companyCId}', '${tenantId}', 'Empresa Privada do Dono LTDA', 'Privada Dono', '33333333000103', 'ACTIVE')
        ON CONFLICT (id) DO UPDATE SET corporate_name = EXCLUDED.corporate_name;

        INSERT INTO public.establishments (id, tenant_id, company_id, name, cnpj)
        VALUES
          ('${estabAId}', '${tenantId}', '${companyAId}', 'Matriz Alpha', '11111111000101'),
          ('${estabBId}', '${tenantId}', '${companyBId}', 'Matriz Beta', '22222222000102')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.positions (id, tenant_id, company_id, title, cbo)
        VALUES
          ('${posAId}', '${tenantId}', '${companyAId}', 'Analista Alpha', '252105'),
          ('${posBId}', '${tenantId}', '${companyBId}', 'Analista Beta', '252105')
        ON CONFLICT (id) DO NOTHING;
      `);

      // Escopos iniciais: Sócio Alpha vê Empresa A; Sócio Beta vê Empresa B; ninguém vê Empresa C além do Dono
      const tuARes = await client.query(
        `SELECT id FROM public.tenant_users WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, partnerAUserId]
      );
      const tuBRes = await client.query(
        `SELECT id FROM public.tenant_users WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, partnerBUserId]
      );
      const partnerATenantUserId = tuARes.rows[0].id;
      partnerBTenantUserId = tuBRes.rows[0].id;

      await client.query(`DELETE FROM public.tenant_user_scopes WHERE tenant_user_id IN ($1, $2);`, [
        partnerATenantUserId,
        partnerBTenantUserId,
      ]);

      await client.query(
        `INSERT INTO public.tenant_user_scopes (tenant_id, tenant_user_id, scope_type, scope_target_id, can_view_salary, can_view_medical)
         VALUES
           ($1, $2, 'COMPANY', $4, TRUE, TRUE),
           ($1, $3, 'COMPANY', $5, TRUE, TRUE);`,
        [tenantId, partnerATenantUserId, partnerBTenantUserId, companyAId, companyBId]
      );

      await client.query(`
        INSERT INTO public.workers (id, tenant_id, company_id, full_name, cpf)
        VALUES
          ('${workerAId}', '${tenantId}', '${companyAId}', 'Colaborador Alpha', '11122233301'),
          ('${workerBId}', '${tenantId}', '${companyBId}', 'Colaborador Beta', '11122233302')
        ON CONFLICT (id) DO UPDATE SET company_id = EXCLUDED.company_id;
      `);

      await client.query(`
        INSERT INTO public.contracts (id, tenant_id, company_id, establishment_id, position_id, worker_id, registration_number, admission_date, status)
        VALUES
          ('${contractAId}', '${tenantId}', '${companyAId}', '${estabAId}', '${posAId}', '${workerAId}', 'MAT-A-01', '2025-01-10', 'ACTIVE'),
          ('${contractBId}', '${tenantId}', '${companyBId}', '${estabBId}', '${posBId}', '${workerBId}', 'MAT-B-01', '2025-01-10', 'ACTIVE')
        ON CONFLICT (id) DO UPDATE SET company_id = EXCLUDED.company_id;
      `);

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
      role: 'tenant_admin',
      aal: 'aal1',
      session_id: 'f9000000-0000-0000-0000-000000000001',
    });
    partnerAToken = await tokenService.generateAccessToken({
      sub: partnerAUserId,
      tenant_id: tenantId,
      role: 'tenant_admin',
      aal: 'aal1',
      session_id: 'f9000000-0000-0000-0000-000000000002',
    });
    partnerBToken = await tokenService.generateAccessToken({
      sub: partnerBUserId,
      tenant_id: tenantId,
      role: 'dp_analyst',
      aal: 'aal1',
      session_id: 'f9000000-0000-0000-0000-000000000003',
    });
  });

  afterAll(async () => {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN;');
      await client.query(`DELETE FROM public.contracts WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.workers WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.positions WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.establishments WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_user_scopes WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.companies WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.tenant_users WHERE tenant_id = $1`, [tenantId]);
      await client.query(`DELETE FROM public.users WHERE id IN ($1, $2, $3)`, [
        ownerUserId,
        partnerAUserId,
        partnerBUserId,
      ]);
      await client.query(`DELETE FROM public.tenants WHERE id = $1`, [tenantId]);
      await client.query('COMMIT;');
    } catch {
      await client.query('ROLLBACK;');
    } finally {
      client.release();
    }
    await app.close();
  });

  it('Sócio RESTRICTED (mesmo com perfil tenant_admin) vê APENAS suas empresas autorizadas em /me/companies e no dataBridge', async () => {
    const resPartnerA = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/companies',
      headers: { Authorization: `Bearer ${partnerAToken}` },
    });
    expect(resPartnerA.statusCode).toBe(200);
    const idsA = resPartnerA.json().data.map((c: any) => c.id);
    expect(idsA).toEqual([companyAId]);
    expect(idsA).not.toContain(companyBId);
    expect(idsA).not.toContain(companyCId);

    const resWorkersA = await app.inject({
      method: 'GET',
      url: '/api/v1/data/workers?select=id,company_id',
      headers: { Authorization: `Bearer ${partnerAToken}` },
    });
    expect(resWorkersA.statusCode).toBe(200);
    const workerIdsA = resWorkersA.json().data.map((w: any) => w.id);
    expect(workerIdsA).toContain(workerAId);
    expect(workerIdsA).not.toContain(workerBId);
  });

  it('Sócio RESTRICTED ao criar nova empresa recebe acesso automático (trigger), o Dono (ALL) também vê, e Sócio Beta NÃO vê', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/data/companies',
      headers: {
        Authorization: `Bearer ${partnerAToken}`,
        'Content-Type': 'application/json',
      },
      payload: {
        corporate_name: 'Nova Empresa do Sócio Alpha LTDA',
        trade_name: 'Nova Alpha',
        cnpj: '44444444000104',
        tax_regime: 'SIMPLES_NACIONAL',
        status: 'ACTIVE',
      },
    });

    expect([200, 201]).toContain(createRes.statusCode);
    const createdCompany = createRes.json().data;
    expect(createdCompany?.id).toBeTruthy();
    partnerCreatedCompanyId = createdCompany.id;

    // Sócio Alpha vê Empresa A + Nova Empresa
    const listAlpha = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/companies',
      headers: { Authorization: `Bearer ${partnerAToken}` },
    });
    const idsAlpha = listAlpha.json().data.map((c: any) => c.id);
    expect(idsAlpha).toContain(companyAId);
    expect(idsAlpha).toContain(partnerCreatedCompanyId);
    expect(idsAlpha).not.toContain(companyBId);

    // Dono (ALL) também vê a Nova Empresa do Sócio Alpha + todas as demais
    const listOwner = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/companies',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const idsOwner = listOwner.json().data.map((c: any) => c.id);
    expect(idsOwner).toContain(companyAId);
    expect(idsOwner).toContain(companyBId);
    expect(idsOwner).toContain(companyCId);
    expect(idsOwner).toContain(partnerCreatedCompanyId);

    // Sócio Beta NÃO vê a Nova Empresa do Sócio Alpha
    const listBeta = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/companies',
      headers: { Authorization: `Bearer ${partnerBToken}` },
    });
    const idsBeta = listBeta.json().data.map((c: any) => c.id);
    expect(idsBeta).toEqual([companyBId]);
    expect(idsBeta).not.toContain(partnerCreatedCompanyId);
  });

  it('Blindagem anti-escalada impede sócio RESTRICTED de atribuir escopo ALL ou empresa fora de seu escopo', async () => {
    const escalateScopeRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/users/tenant-access/${partnerBTenantUserId}/scopes`,
      headers: {
        Authorization: `Bearer ${partnerAToken}`,
        'Content-Type': 'application/json',
      },
      payload: {
        scopeMode: 'ALL',
        scopes: [],
      },
    });
    expect(escalateScopeRes.statusCode).toBe(403);

    const assignOtherCompanyRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/users/tenant-access/${partnerBTenantUserId}/scopes`,
      headers: {
        Authorization: `Bearer ${partnerAToken}`,
        'Content-Type': 'application/json',
      },
      payload: {
        scopeMode: 'RESTRICTED',
        scopes: [
          {
            scopeType: 'COMPANY',
            scopeTargetId: companyCId,
            canViewSalary: true,
            canViewMedical: true,
          },
        ],
      },
    });
    expect(assignOtherCompanyRes.statusCode).toBe(403);
  });

  it('Função can_access_company retorna FALSE para RESTRICTED com 0 empresas e TRUE após liberação', async () => {
    await withTenantContext(tenantId, ownerUserId, async (client) => {
      const { rows } = await client.query(`SELECT public.can_access_company($1::uuid, $2::uuid) AS allowed`, [
        tenantId,
        companyCId,
      ]);
      expect(rows[0].allowed).toBe(true);
    });

    await withTenantContext(tenantId, partnerBUserId, async (client) => {
      const resA = await client.query(`SELECT public.can_access_company($1::uuid, $2::uuid) AS allowed`, [
        tenantId,
        companyAId,
      ]);
      const resB = await client.query(`SELECT public.can_access_company($1::uuid, $2::uuid) AS allowed`, [
        tenantId,
        companyBId,
      ]);
      expect(resA.rows[0].allowed).toBe(false);
      expect(resB.rows[0].allowed).toBe(true);
    });
  });
});
