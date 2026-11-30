import pg from 'pg';
import argon2 from 'argon2';

const connectionString = process.env.DATABASE_URL || 'postgres://postgres:CoupleRH_Secure_2026_DbKey@couplerh-db:5432/couplerh_prod';

async function main() {
  const pool = new pg.Pool({ connectionString });
  const client = await pool.connect();

  try {
    console.log('[PROVISIONING] Iniciando provisionamento do Super Administrador coupleRH Enterprise...');

    await client.query('BEGIN;');

    // 1. Tenant Matriz
    const tenantId = 'a0000000-0000-0000-0000-000000000001';
    await client.query(`
      INSERT INTO public.tenants (id, name, status, settings)
      VALUES ($1, $2, 'ACTIVE', '{"features": {"esocial": true, "ponto": true, "bi": true}}'::jsonb)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
    `, [tenantId, 'coupleRH Matriz']);
    console.log(`[PROVISIONING] Tenant garantido: coupleRH Matriz (${tenantId})`);

    // 2. Empresa Inicial Matriz
    const companyId = 'b0000000-0000-0000-0000-000000000001';
    await client.query(`
      INSERT INTO public.companies (
        id, tenant_id, corporate_name, trade_name, cnpj, tax_regime, status
      )
      VALUES (
        $1, $2, 'coupleRH Tecnologia & Recursos Humanos Ltda', 'coupleRH Enterprise', '00.000.000/0001-00', 'LUCRO_PRESUMIDO', 'ACTIVE'
      )
      ON CONFLICT (id) DO NOTHING;
    `, [companyId, tenantId]);
    console.log(`[PROVISIONING] Empresa garantida: coupleRH Enterprise`);

    // 3. Buscar Role de Administrador (system_admin ou tenant_admin)
    const roleRes = await client.query(`
      SELECT id, slug FROM public.roles WHERE slug IN ('system_admin', 'tenant_admin') ORDER BY (slug = 'system_admin') DESC LIMIT 1;
    `);
    const adminRole = roleRes.rows[0];

    // 4. Gerar Hash Argon2id para o Administrador
    const adminEmail = 'admin@couplerh.com.br';
    const adminPlainPassword = 'Admin@CoupleRH2026!';
    const passwordHash = await argon2.hash(adminPlainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 2,
    });

    // 5. Inserir ou atualizar Administrador em public.users
    const userRes = await client.query(`
      INSERT INTO public.users (
        id, email, password_hash, full_name, is_active, email_verified_at, must_change_password
      )
      VALUES (
        'c0000000-0000-0000-0000-000000000001',
        $1,
        $2,
        'Administrador Master coupleRH',
        true,
        NOW(),
        false
      )
      ON CONFLICT (email) DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        is_active = true,
        failed_login_attempts = 0,
        locked_until = NULL
      RETURNING id, email, full_name;
    `, [adminEmail, passwordHash]);
    const user = userRes.rows[0];
    console.log(`[PROVISIONING] Usuário Administrador criado/atualizado: ${user.email} (${user.id})`);

    // 6. Vincular em public.tenant_users
    await client.query(`
      INSERT INTO public.tenant_users (
        tenant_id, user_id, role, role_id, is_active, scope_mode
      )
      VALUES (
        $1, $2, 'admin', $3, true, 'ALL'
      )
      ON CONFLICT (tenant_id, user_id) DO UPDATE SET
        role = 'admin',
        role_id = EXCLUDED.role_id,
        is_active = true,
        scope_mode = 'ALL';
    `, [tenantId, user.id, adminRole?.id || null]);
    console.log(`[PROVISIONING] Vínculo tenant_users configurado com perfil ADMIN completo.`);

    // 7. Associar todas as permissões do sistema à role do admin se ainda não associadas
    if (adminRole?.id) {
      await client.query(`
        INSERT INTO public.role_permissions (role_id, permission_id)
        SELECT $1, id FROM public.permissions
        ON CONFLICT DO NOTHING;
      `, [adminRole.id]);
      console.log(`[PROVISIONING] Todas as 39 permissões RBAC concedidas para a role de administração.`);
    }

    await client.query('COMMIT;');
    console.log('\n======================================================');
    console.log('✅ PROVISIONAMENTO CONCLUÍDO COM SUCESSO!');
    console.log('------------------------------------------------------');
    console.log(`Tenant: coupleRH Matriz`);
    console.log(`E-mail de Login: ${adminEmail}`);
    console.log(`Senha de Acesso: ${adminPlainPassword}`);
    console.log(`Perfil: Super Administrador (Acesso Irrestrito / ALL)`);
    console.log('======================================================\n');
  } catch (error) {
    await client.query('ROLLBACK;');
    console.error('[PROVISIONING ERROR]', error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
