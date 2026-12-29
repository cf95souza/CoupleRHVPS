import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { authenticate, requireAdminRole, requirePermission } from '../auth/authMiddleware.js';
import { hashPassword } from '../../shared/security/passwordHasher.js';

const createUserSchema = z.object({
  full_name: z.string().trim().min(2, 'O nome completo deve ter ao menos 2 caracteres.').max(180),
  email: z
    .string()
    .trim()
    .email('Informe um endereço de e-mail válido.')
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'A senha inicial deve ter no mínimo 8 caracteres.')
    .max(128, 'A senha inicial deve ter no máximo 128 caracteres.'),
  must_change_password: z.boolean().optional().default(true),
  role_id: z.string().uuid('Perfil de acesso inválido.').nullable().optional(),
  role: z.string().min(1).max(60).optional(),
  worker_id: z.string().uuid('Colaborador inválido.').nullable().optional(),
  company_ids: z.array(z.string().uuid('ID de empresa inválido.')).optional().default([]),
  scope_mode: z.enum(['ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY']).optional(),
});

const updateAccessSchema = z.object({
  role: z.string().min(1, 'O papel é obrigatório.'),
  roleId: z.string().uuid().nullable().optional(),
  workerId: z.string().uuid().nullable().optional(),
  scopeMode: z.enum(['ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY']).optional(),
  isActive: z.boolean().default(true),
});

const resetPasswordSchema = z.object({
  new_password: z
    .string()
    .min(8, 'A nova senha deve ter no mínimo 8 caracteres.')
    .max(128, 'A nova senha deve ter no máximo 128 caracteres.'),
  must_change_password: z.boolean().optional().default(true),
  revoke_sessions: z.boolean().optional().default(true),
});

const updateUserProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'O nome completo deve ter ao menos 2 caracteres.').max(180),
  email: z
    .string()
    .trim()
    .email('Informe um endereço de e-mail válido.')
    .max(254)
    .transform((v) => v.toLowerCase()),
});

const uuidParamSchema = z.string().uuid('Identificador de usuário inválido.');

const updateScopesSchema = z.object({
  scopeMode: z.enum(['ALL', 'RESTRICTED', 'OWN_TEAM', 'SELF_ONLY']),
  workerId: z.string().uuid().nullable().optional(),
  scopes: z
    .array(
      z.object({
        scopeType: z.enum([
          'COMPANY',
          'ESTABLISHMENT',
          'DEPARTMENT',
          'SECTOR',
          'COST_CENTER',
          'WORKPLACE',
          'TEAM',
        ]),
        scopeTargetId: z.string().uuid('ID do alvo do escopo inválido.'),
        canViewSalary: z.boolean().default(false),
        canViewMedical: z.boolean().default(false),
      })
    )
    .optional()
    .default([]),
});

export const userAccessRoutes: FastifyPluginAsync = async (app) => {
  /**
   * POST /api/v1/users
   * Criação direta de usuário com E-mail e Senha (Argon2id) sem dependência de SMTP (V11.5-03)
   * Cria atomicamente public.users, public.tenant_users e public.tenant_user_scopes (empresas autorizadas)
   */
  app.post(
    '/',
    { preHandler: [authenticate, requirePermission('manage_users')] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const actorRole = request.user?.role || '';

      if (!tenantId) {
        return reply.status(400).send({
          success: false,
          error: 'Contexto de organização (tenant) obrigatório.',
        });
      }

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      const parseResult = createUserSchema.safeParse(request.body);
      if (!parseResult.success) {
        const firstIssue = parseResult.error.issues[0]?.message || 'Dados inválidos para criação do usuário.';
        return reply.status(400).send({
          success: false,
          error: firstIssue,
          details: parseResult.error.format(),
        });
      }

      const {
        full_name,
        email,
        password,
        must_change_password,
        role_id,
        role: rawRole,
        worker_id,
        company_ids,
        scope_mode,
      } = parseResult.data;

      // Gera hash Argon2id antes da transação de banco para não prender conexão do pool
      const passwordHash = await hashPassword(password);

      try {
        const created = await request.withContext(async (client) => {
          // 1. Verificar duplicidade de e-mail
          const existingUserRes = await client.query(
            `SELECT id, deleted_at FROM public.users WHERE email = $1::citext LIMIT 1;`,
            [email]
          );

          if (existingUserRes.rows.length > 0) {
            const err: any = new Error('Já existe um usuário cadastrado com este e-mail.');
            err.statusCode = 409;
            err.code = 'EMAIL_ALREADY_EXISTS';
            throw err;
          }

          // 2. Resolver role de forma confiável no servidor a partir de role_id (ou fallback controlado)
          let effectiveRoleId: string | null = role_id || null;
          let effectiveRoleSlug = (rawRole || 'employee').trim().toLowerCase();

          if (effectiveRoleId) {
            const roleRes = await client.query(
              `SELECT id, slug, name
               FROM public.roles
               WHERE id = $1::uuid
                 AND (tenant_id = $2::uuid OR is_system = TRUE)
               LIMIT 1;`,
              [effectiveRoleId, tenantId]
            );

            if (roleRes.rows.length === 0) {
              const err: any = new Error('Perfil de acesso (role) não encontrado nesta organização.');
              err.statusCode = 400;
              throw err;
            }

            effectiveRoleSlug = (roleRes.rows[0].slug || effectiveRoleSlug).toLowerCase();
          }

          // 3. Blindagem Anti-Escalada de Privilégios (P0)
          if (effectiveRoleSlug === 'system_admin' && actorRole !== 'system_admin') {
            const err: any = new Error(
              'Escalada de privilégio bloqueada: apenas Administradores Globais podem criar usuários system_admin.'
            );
            err.statusCode = 403;
            err.code = 'FORBIDDEN_PRIVILEGE_ESCALATION';
            throw err;
          }

          // 4. Identificar escopo do ator (blindagem contra escalada por usuários restritos)
          const actorTuRes = await client.query(
            `SELECT id, role, COALESCE(scope_mode, 'ALL') AS scope_mode
             FROM public.tenant_users
             WHERE user_id = $1::uuid AND tenant_id = $2::uuid
             LIMIT 1;`,
            [request.user!.sub, tenantId]
          );
          const actorScopeMode = String(actorTuRes.rows[0]?.scope_mode || 'ALL').toUpperCase();
          const isGlobalActor = actorRole === 'system_admin' || actorScopeMode === 'ALL';

          if (!isGlobalActor && scope_mode === 'ALL') {
            const err: any = new Error(
              'Escalada de privilégio bloqueada: usuários com visão restrita não podem criar acessos com escopo global (ALL).'
            );
            err.statusCode = 403;
            err.code = 'FORBIDDEN_PRIVILEGE_ESCALATION';
            throw err;
          }

          // 5. Validar colaborador vinculado (se informado) pertence ao tenant e ao escopo do ator
          if (worker_id) {
            const workerRes = await client.query(
              `SELECT id FROM public.workers WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1;`,
              [worker_id, tenantId]
            );
            if (workerRes.rows.length === 0) {
              const err: any = new Error('Colaborador informado não pertence a esta organização ou está fora do seu escopo.');
              err.statusCode = 403;
              err.code = 'FORBIDDEN_OUT_OF_SCOPE';
              throw err;
            }
          }

          // 6. Validar empresas autorizadas (se informadas) pertencem ao tenant e ao escopo do ator
          const uniqueCompanyIds = Array.from(new Set(company_ids));
          if (uniqueCompanyIds.length > 0) {
            const companiesRes = await client.query(
              `SELECT id
               FROM public.companies
               WHERE tenant_id = $1::uuid
                 AND id = ANY($2::uuid[])
                 AND public.can_access_company($1::uuid, id);`,
              [tenantId, uniqueCompanyIds]
            );
            if (companiesRes.rows.length !== uniqueCompanyIds.length) {
              const err: any = new Error(
                'Uma ou mais empresas selecionadas não pertencem a esta organização ou estão fora do seu escopo autorizado.'
              );
              err.statusCode = 403;
              err.code = 'FORBIDDEN_COMPANY_OUT_OF_SCOPE';
              throw err;
            }
          }

          // 7. Definir modo de escopo efetivo (usuário restrito nunca cria acesso ALL)
          const effectiveScopeMode: 'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY' =
            !isGlobalActor
              ? scope_mode && scope_mode !== 'ALL'
                ? scope_mode
                : 'RESTRICTED'
              : scope_mode || (uniqueCompanyIds.length > 0 ? 'RESTRICTED' : 'ALL');

          // 8. Criar registro em public.users (com Argon2id e email_verified_at preenchido)
          const userInsertRes = await client.query(
            `INSERT INTO public.users (
               email,
               password_hash,
               full_name,
               must_change_password,
               is_active,
               email_verified_at
             )
             VALUES ($1::citext, $2, $3, $4, TRUE, NOW())
             RETURNING id, email::text AS email, full_name, must_change_password, is_active, created_at;`,
            [email, passwordHash, full_name, must_change_password]
          );

          const newUser = userInsertRes.rows[0];

          // 8. Vincular usuário ao tenant em public.tenant_users
          const tuInsertRes = await client.query(
            `INSERT INTO public.tenant_users (
               tenant_id,
               user_id,
               role,
               role_id,
               worker_id,
               scope_mode,
               is_active
             )
             VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5::uuid, $6, TRUE)
             RETURNING id, role, role_id, worker_id, scope_mode, is_active, created_at;`,
            [tenantId, newUser.id, effectiveRoleSlug, effectiveRoleId, worker_id || null, effectiveScopeMode]
          );

          const newTenantUser = tuInsertRes.rows[0];

          // 9. Gravar empresas autorizadas em public.tenant_user_scopes quando escopo for RESTRICTED
          if (effectiveScopeMode === 'RESTRICTED' && uniqueCompanyIds.length > 0) {
            for (const compId of uniqueCompanyIds) {
              await client.query(
                `INSERT INTO public.tenant_user_scopes (
                   tenant_id,
                   tenant_user_id,
                   scope_type,
                   scope_target_id,
                   can_view_salary,
                   can_view_medical
                 )
                 VALUES ($1::uuid, $2::uuid, 'COMPANY', $3::uuid, FALSE, FALSE)
                 ON CONFLICT (tenant_user_id, scope_type, scope_target_id) DO NOTHING;`,
                [tenantId, newTenantUser.id, compId]
              );
            }
          }

          return {
            id: newUser.id,
            tenant_user_id: newTenantUser.id,
            email: newUser.email,
            full_name: newUser.full_name,
            role: newTenantUser.role,
            role_id: newTenantUser.role_id,
            worker_id: newTenantUser.worker_id,
            scope_mode: newTenantUser.scope_mode,
            company_ids: effectiveScopeMode === 'RESTRICTED' ? uniqueCompanyIds : [],
            must_change_password: newUser.must_change_password,
            is_active: newTenantUser.is_active,
            created_at: newUser.created_at,
          };
        });

        return reply.status(201).send({
          success: true,
          message: 'Usuário criado com sucesso.',
          data: created,
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({
            success: false,
            code: err.code || 'CREATE_USER_ERROR',
            error: err.message,
          });
        }
        if (err?.code === '23505') {
          return reply.status(409).send({
            success: false,
            code: 'EMAIL_ALREADY_EXISTS',
            error: 'Já existe um usuário cadastrado com este e-mail.',
          });
        }
        request.log.error(err, '[USER_ACCESS] Erro ao criar usuário diretamente');
        return reply.status(500).send({
          success: false,
          error: 'Não foi possível criar o usuário. Tente novamente.',
        });
      }
    }
  );

  // Alteração de Papel e Ativação de Usuário no Tenant (Blindagem Anti-Escalada P0)
  app.patch(
    '/tenant-access/:id',
    { preHandler: [authenticate, requireAdminRole] },
    async (request, reply) => {
      const { id } = request.params as { id: string };

      const parseResult = updateAccessSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          success: false,
          error: 'Dados de acesso inválidos.',
          details: parseResult.error.format(),
        });
      }

      const { role, roleId, workerId, scopeMode, isActive } = parseResult.data;

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      try {
        const result = await request.withContext(async (client) => {
          const { rows } = await client.query(
            'SELECT public.update_tenant_user_access($1::uuid, $2::text, $3::uuid, $4::boolean, $5::uuid, $6::text) AS res;',
            [id, role, workerId || null, isActive, roleId || null, scopeMode || null]
          );

          // Se o usuário foi desativado, revoga imediatamente todas as sessões ativas dele
          if (!isActive) {
            await client.query(
              `UPDATE public.user_sessions s
               SET revoked_at = NOW()
               FROM public.tenant_users tu
               WHERE tu.id = $1::uuid
                 AND s.user_id = tu.user_id
                 AND s.revoked_at IS NULL;`,
              [id]
            );
          }

          return rows[0]?.res;
        });

        return reply.send({
          success: true,
          data: result,
        });
      } catch (err: any) {
        request.log.warn(err, '[USER_ACCESS] Bloqueio de alteração de papel');
        const message = err.message || 'Erro ao atualizar acesso do usuário.';
        const code = err.code || '42501';

        if (message.includes('Escalada de privilegio bloqueada') || message.includes('Acesso negado')) {
          return reply.status(403).send({
            success: false,
            code: 'FORBIDDEN_PRIVILEGE_ESCALATION',
            error: message,
          });
        }

        if (message.includes('nao encontrado')) {
          return reply.status(404).send({
            success: false,
            code: 'NOT_FOUND',
            error: message,
          });
        }

        if (message.includes('Operacao proibida')) {
          return reply.status(403).send({
            success: false,
            code: 'FORBIDDEN_SELF_MODIFICATION',
            error: message,
          });
        }

        return reply.status(400).send({
          success: false,
          code,
          error: message,
        });
      }
    }
  );

  /**
   * POST /api/v1/users/tenant-access/:id/reset-password
   * Reset administrativo de senha restrito a Super Administrador do Sistema (system_admin)
   * e Administrador da Empresa (tenant_admin), com blindagem anti-escalada, desbloqueio de conta
   * e revogação imediata das sessões ativas.
   */
  app.post(
    '/tenant-access/:id/reset-password',
    { preHandler: [authenticate, requireAdminRole] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const actorId = request.user?.sub;
      const actorRole = String(request.user?.role || '').toLowerCase();
      const actorSessionId = request.user?.session_id || null;

      if (!tenantId) {
        return reply.status(400).send({
          success: false,
          error: 'Contexto de organização (tenant) obrigatório.',
        });
      }

      if (actorRole !== 'system_admin' && actorRole !== 'tenant_admin') {
        return reply.status(403).send({
          success: false,
          code: 'FORBIDDEN_ADMIN_ONLY',
          error:
            'Acesso negado: apenas Super Administrador do Sistema e Administrador da Empresa podem resetar senhas de usuários.',
        });
      }

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      const { id } = request.params as { id: string };
      const idValidation = uuidParamSchema.safeParse(id);
      if (!idValidation.success) {
        return reply.status(400).send({
          success: false,
          error: 'Identificador de vínculo do usuário inválido.',
        });
      }

      const parseResult = resetPasswordSchema.safeParse(request.body);
      if (!parseResult.success) {
        const firstIssue = parseResult.error.issues[0]?.message || 'Dados inválidos para redefinição de senha.';
        return reply.status(400).send({
          success: false,
          error: firstIssue,
          details: parseResult.error.format(),
        });
      }

      const { new_password, must_change_password, revoke_sessions } = parseResult.data;

      // Gera hash Argon2id fora da transação de banco para não prender conexão do pool
      const passwordHash = await hashPassword(new_password);

      try {
        const result = await request.withContext(async (client) => {
          const targetRes = await client.query(
            `SELECT
               tu.id AS tenant_user_id,
               tu.user_id,
               tu.role,
               u.full_name,
               u.email::text AS email
             FROM public.tenant_users tu
             JOIN public.users u ON u.id = tu.user_id
             WHERE tu.id = $1::uuid
               AND tu.tenant_id = $2::uuid
             LIMIT 1;`,
            [id, tenantId]
          );

          if (targetRes.rows.length === 0) {
            const err: any = new Error('Usuário não encontrado nesta organização.');
            err.statusCode = 404;
            err.code = 'NOT_FOUND';
            throw err;
          }

          const target = targetRes.rows[0];
          const targetRole = String(target.role || '').toLowerCase();

          // Blindagem Anti-Escalada de Privilégios: tenant_admin não pode resetar senha de system_admin
          if (targetRole === 'system_admin' && actorRole !== 'system_admin') {
            const err: any = new Error(
              'Escalada de privilégio bloqueada: apenas um Super Administrador do Sistema pode resetar a senha de outro Super Administrador.'
            );
            err.statusCode = 403;
            err.code = 'FORBIDDEN_PRIVILEGE_ESCALATION';
            throw err;
          }

          await client.query(
            `UPDATE public.users
             SET password_hash = $1,
                 must_change_password = $2,
                 failed_login_attempts = 0,
                 locked_until = NULL,
                 updated_at = NOW()
             WHERE id = $3::uuid;`,
            [passwordHash, must_change_password, target.user_id]
          );

          let sessionsRevoked = 0;
          if (revoke_sessions) {
            const isSelfReset = target.user_id === actorId;
            const revokeRes = isSelfReset && actorSessionId
              ? await client.query(
                  `UPDATE public.user_sessions
                   SET revoked_at = NOW()
                   WHERE user_id = $1::uuid
                     AND revoked_at IS NULL
                     AND id <> $2::uuid;`,
                  [target.user_id, actorSessionId]
                )
              : await client.query(
                  `UPDATE public.user_sessions
                   SET revoked_at = NOW()
                   WHERE user_id = $1::uuid
                     AND revoked_at IS NULL;`,
                  [target.user_id]
                );
            sessionsRevoked = revokeRes.rowCount ?? 0;
          }

          return {
            tenant_user_id: target.tenant_user_id,
            user_id: target.user_id,
            full_name: target.full_name,
            email: target.email,
            must_change_password,
            sessions_revoked: sessionsRevoked,
          };
        });

        request.log.info(
          {
            event: 'ADMIN_PASSWORD_RESET',
            tenant_id: tenantId,
            actor_user_id: actorId,
            actor_role: actorRole,
            target_user_id: result.user_id,
            must_change_password: result.must_change_password,
            sessions_revoked: result.sessions_revoked,
          },
          '[USER_ACCESS] Senha de usuário redefinida administrativamente'
        );

        return reply.send({
          success: true,
          message: 'Senha redefinida com sucesso.',
          data: result,
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({
            success: false,
            code: err.code || 'RESET_PASSWORD_ERROR',
            error: err.message,
          });
        }
        request.log.error(err, '[USER_ACCESS] Erro ao resetar senha administrativamente');
        return reply.status(500).send({
          success: false,
          error: 'Não foi possível redefinir a senha do usuário. Tente novamente.',
        });
      }
    }
  );

  /**
   * PATCH /api/v1/users/tenant-access/:id/profile
   * Atualiza nome completo e e-mail de login de um usuário da organização.
   * Restrito a system_admin e tenant_admin, com anti-escalada e checagem de escopo.
   */
  app.patch(
    '/tenant-access/:id/profile',
    { preHandler: [authenticate, requireAdminRole] },
    async (request, reply) => {
      const tenantId = request.user?.tenant_id;
      const actorId = request.user?.sub;
      const actorRole = String(request.user?.role || '').toLowerCase();
      const actorSessionId = request.user?.session_id || null;

      if (!tenantId) {
        return reply.status(400).send({
          success: false,
          error: 'Contexto de organização (tenant) obrigatório.',
        });
      }

      if (actorRole !== 'system_admin' && actorRole !== 'tenant_admin') {
        return reply.status(403).send({
          success: false,
          code: 'FORBIDDEN_ADMIN_ONLY',
          error: 'Apenas administradores podem alterar o e-mail ou nome de um usuário.',
        });
      }

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      const { id } = request.params as { id: string };
      const idValidation = uuidParamSchema.safeParse(id);
      if (!idValidation.success) {
        return reply.status(400).send({
          success: false,
          error: 'Identificador de vínculo do usuário inválido.',
        });
      }

      const parseResult = updateUserProfileSchema.safeParse(request.body);
      if (!parseResult.success) {
        const firstIssue = parseResult.error.issues[0]?.message || 'Dados inválidos para atualização do perfil.';
        return reply.status(400).send({
          success: false,
          error: firstIssue,
          details: parseResult.error.format(),
        });
      }

      const { full_name, email } = parseResult.data;

      try {
        const updated = await request.withContext(async (client) => {
          const actorTuRes = await client.query(
            `SELECT role, COALESCE(scope_mode, 'ALL') AS scope_mode
             FROM public.tenant_users
             WHERE user_id = $1::uuid AND tenant_id = $2::uuid
             LIMIT 1;`,
            [actorId, tenantId]
          );
          const actorScopeMode = String(actorTuRes.rows[0]?.scope_mode || 'ALL').toUpperCase();
          const isGlobalActor = actorRole === 'system_admin' || actorScopeMode === 'ALL';

          const targetRes = await client.query(
            `SELECT
               tu.id AS tenant_user_id,
               tu.user_id,
               tu.role,
               COALESCE(tu.scope_mode, 'ALL') AS scope_mode,
               u.full_name,
               u.email::text AS email
             FROM public.tenant_users tu
             JOIN public.users u ON u.id = tu.user_id
             WHERE tu.id = $1::uuid
               AND tu.tenant_id = $2::uuid
             LIMIT 1;`,
            [id, tenantId]
          );

          if (targetRes.rows.length === 0) {
            const err: any = new Error('Usuário não encontrado nesta organização.');
            err.statusCode = 404;
            err.code = 'NOT_FOUND';
            throw err;
          }

          const target = targetRes.rows[0];
          const targetRole = String(target.role || '').toLowerCase();

          if (targetRole === 'system_admin' && actorRole !== 'system_admin') {
            const err: any = new Error(
              'Escalada de privilégio bloqueada: apenas Super Administrador pode editar outro Super Administrador.'
            );
            err.statusCode = 403;
            err.code = 'FORBIDDEN_PRIVILEGE_ESCALATION';
            throw err;
          }

          if (!isGlobalActor && String(target.scope_mode).toUpperCase() === 'ALL') {
            const err: any = new Error(
              'Escalada de privilégio bloqueada: usuários restritos não podem editar usuários com escopo global.'
            );
            err.statusCode = 403;
            err.code = 'FORBIDDEN_PRIVILEGE_ESCALATION';
            throw err;
          }

          const dupRes = await client.query(
            `SELECT id FROM public.users WHERE lower(email::text) = lower($1) AND id <> $2::uuid LIMIT 1;`,
            [email, target.user_id]
          );
          if (dupRes.rows.length > 0) {
            const err: any = new Error('Já existe outro usuário cadastrado com este e-mail.');
            err.statusCode = 409;
            err.code = 'EMAIL_ALREADY_EXISTS';
            throw err;
          }

          const updRes = await client.query(
            `UPDATE public.users
             SET full_name = $1,
                 email = $2::citext,
                 updated_at = NOW()
             WHERE id = $3::uuid
             RETURNING id, full_name, email::text AS email;`,
            [full_name, email, target.user_id]
          );

          const emailChanged = String(target.email || '').toLowerCase() !== email.toLowerCase();
          if (emailChanged) {
            if (target.user_id === actorId && actorSessionId) {
              await client.query(
                `UPDATE public.user_sessions
                 SET revoked_at = NOW()
                 WHERE user_id = $1::uuid AND revoked_at IS NULL AND id <> $2::uuid;`,
                [target.user_id, actorSessionId]
              );
            } else {
              await client.query(
                `UPDATE public.user_sessions
                 SET revoked_at = NOW()
                 WHERE user_id = $1::uuid AND revoked_at IS NULL;`,
                [target.user_id]
              );
            }
          }

          return {
            tenant_user_id: target.tenant_user_id,
            user_id: updRes.rows[0].id,
            full_name: updRes.rows[0].full_name,
            email: updRes.rows[0].email,
            email_changed: emailChanged,
          };
        });

        return reply.send({
          success: true,
          message: 'Dados cadastrais do usuário atualizados com sucesso.',
          data: updated,
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({
            success: false,
            code: err.code || 'UPDATE_USER_PROFILE_ERROR',
            error: err.message,
          });
        }
        if (err?.code === '23505') {
          return reply.status(409).send({
            success: false,
            code: 'EMAIL_ALREADY_EXISTS',
            error: 'Já existe outro usuário cadastrado com este e-mail.',
          });
        }
        request.log.error(err, '[USER_ACCESS] Erro ao atualizar nome/e-mail do usuário');
        return reply.status(500).send({
          success: false,
          error: 'Não foi possível atualizar o perfil do usuário.',
        });
      }
    }
  );

  /**
   * GET /api/v1/users/me/companies
   * Retorna as empresas autorizadas para o usuário logado
   */
  app.get('/me/companies', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user!.tenant_id;
    const userId = request.user!.sub;
    const role = request.user!.role;

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    try {
      const companies = await request.withContext(async (client) => {
        // Respeita sempre RLS + can_access_company (system_admin e scope_mode = 'ALL' veem todas;
        // tenant_admin ou sócio com scope_mode = 'RESTRICTED' vê somente as autorizadas/criadas).
        const { rows } = await client.query(
          `SELECT id, corporate_name, trade_name, cnpj, (status = 'ACTIVE') as is_active, status
           FROM public.companies
           WHERE tenant_id = $1::uuid
             AND deleted_at IS NULL
             AND public.can_access_company($1::uuid, id)
           ORDER BY corporate_name ASC;`,
          [tenantId]
        );
        return rows;
      });

      return reply.send({
        success: true,
        data: companies,
      });
    } catch (err: any) {
      request.log.error(err, '[USER_ACCESS] Erro ao consultar empresas autorizadas do usuário');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao consultar empresas autorizadas.',
      });
    }
  });

  /**
   * GET /api/v1/users/accessible-contracts
   * Retorna os contratos acessíveis sob o escopo organizacional do usuário logado (RBAC-02)
   */
  app.get('/accessible-contracts', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user!.tenant_id;
    if (!tenantId) {
      return reply.status(400).send({
        success: false,
        error: 'Contexto de empresa (tenant) obrigatório.',
      });
    }

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    try {
      const contracts = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT 
             c.id, 
             c.worker_id, 
             c.registration_number, 
             c.company_id, 
             c.establishment_id, 
             c.department_id, 
             c.sector_id, 
             c.cost_center_id, 
             c.workplace_id, 
             c.manager_worker_id, 
             c.is_confidential_payroll,
             c.status
           FROM public.contracts c
           WHERE c.tenant_id = $1::uuid
             AND public.can_access_contract($1::uuid, c.id)
           ORDER BY c.registration_number;`,
          [tenantId]
        );
        return rows;
      });

      return reply.send({
        success: true,
        count: contracts.length,
        contracts,
      });
    } catch (err: any) {
      request.log.error(err, '[USER_ACCESS] Erro ao listar contratos acessíveis');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao consultar contratos acessíveis.',
      });
    }
  });

  /**
   * GET /api/v1/users/tenant-access/:id/scopes
   * Retorna o modo de escopo e os alvos organizacionais de um usuário no tenant (RBAC-02)
   */
  app.get(
    '/tenant-access/:id/scopes',
    { preHandler: [authenticate, requirePermission('manage_users')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tenantId = request.user!.tenant_id;

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      try {
        const result = await request.withContext(async (client) => {
          const actorTuRes = await client.query(
            `SELECT id, role, COALESCE(scope_mode, 'ALL') AS scope_mode
             FROM public.tenant_users
             WHERE user_id = $1::uuid AND tenant_id = $2::uuid
             LIMIT 1;`,
            [request.user!.sub, tenantId]
          );
          const actorRole = String(actorTuRes.rows[0]?.role || request.user?.role || '').toLowerCase();
          const actorScopeMode = String(actorTuRes.rows[0]?.scope_mode || 'ALL').toUpperCase();
          const isGlobalActor = actorRole === 'system_admin' || actorScopeMode === 'ALL';

          // Busca o registro do tenant_user
          const userRes = await client.query(
            `SELECT tu.id, tu.user_id, tu.tenant_id, tu.role, tu.worker_id, tu.scope_mode, tu.is_active,
                    u.full_name, u.email
             FROM public.tenant_users tu
             JOIN public.users u ON u.id = tu.user_id
             WHERE tu.id = $1::uuid AND tu.tenant_id = $2::uuid;`,
            [id, tenantId]
          );

          if (userRes.rows.length === 0) {
            return null;
          }

          const targetUser = userRes.rows[0];
          if (!isGlobalActor && (targetUser.role === 'system_admin' || (targetUser.scope_mode || 'ALL') === 'ALL')) {
            const err: any = new Error('Escalada ou consulta fora do seu escopo organizacional bloqueada.');
            err.statusCode = 403;
            throw err;
          }

          // Busca os escopos granulares
          const scopesRes = await client.query(
            `SELECT id, scope_type, scope_target_id, can_view_salary, can_view_medical, created_at
             FROM public.tenant_user_scopes
             WHERE tenant_user_id = $1::uuid
             ORDER BY scope_type, created_at;`,
            [id]
          );

          return {
            ...targetUser,
            scopes: scopesRes.rows,
          };
        });

        if (!result) {
          return reply.status(404).send({
            success: false,
            error: 'Usuário do tenant não encontrado.',
          });
        }

        return reply.send({
          success: true,
          data: result,
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({ success: false, error: err.message });
        }
        request.log.error(err, '[USER_ACCESS] Erro ao consultar escopos');
        return reply.status(500).send({
          success: false,
          error: 'Falha ao consultar escopo organizacional do usuário.',
        });
      }
    }
  );

  /**
   * PUT /api/v1/users/tenant-access/:id/scopes
   * Atualiza o modo de escopo e alvos organizacionais do usuário (RBAC-02)
   */
  app.put(
    '/tenant-access/:id/scopes',
    { preHandler: [authenticate, requirePermission('manage_users')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tenantId = request.user!.tenant_id;

      const parseResult = updateScopesSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({
          success: false,
          error: 'Dados de escopo inválidos.',
          details: parseResult.error.format(),
        });
      }

      const { scopeMode, workerId, scopes } = parseResult.data;

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      try {
        const updated = await request.withContext(async (client) => {
          const actorTuRes = await client.query(
            `SELECT id, role, COALESCE(scope_mode, 'ALL') AS scope_mode
             FROM public.tenant_users
             WHERE user_id = $1::uuid AND tenant_id = $2::uuid
             LIMIT 1;`,
            [request.user!.sub, tenantId]
          );
          const actorRole = String(actorTuRes.rows[0]?.role || request.user?.role || '').toLowerCase();
          const actorScopeMode = String(actorTuRes.rows[0]?.scope_mode || 'ALL').toUpperCase();
          const isGlobalActor = actorRole === 'system_admin' || actorScopeMode === 'ALL';

          const targetRes = await client.query(
            `SELECT id, role, COALESCE(scope_mode, 'ALL') AS scope_mode
             FROM public.tenant_users
             WHERE id = $1::uuid AND tenant_id = $2::uuid
             LIMIT 1;`,
            [id, tenantId]
          );

          if (targetRes.rows.length === 0) {
            return null;
          }

          const target = targetRes.rows[0];
          if (target.role === 'system_admin' && actorRole !== 'system_admin') {
            const err: any = new Error('Escalada de privilégio bloqueada: apenas system_admin pode alterar escopo de system_admin.');
            err.statusCode = 403;
            throw err;
          }

          if (!isGlobalActor && (target.scope_mode === 'ALL' || scopeMode === 'ALL')) {
            const err: any = new Error('Escalada de privilégio bloqueada: usuários restritos não podem conceder escopo ALL nem editar usuários globais.');
            err.statusCode = 403;
            throw err;
          }

          // Validar alvos de empresa informados (pertencem ao tenant e ao escopo do ator)
          const companyTargets = Array.from(
            new Set((scopes || []).filter((s) => s.scopeType === 'COMPANY').map((s) => s.scopeTargetId))
          );
          if (companyTargets.length > 0) {
            const compCheck = await client.query(
              `SELECT id
               FROM public.companies
               WHERE tenant_id = $1::uuid
                 AND id = ANY($2::uuid[])
                 AND public.can_access_company($1::uuid, id);`,
              [tenantId, companyTargets]
            );
            if (compCheck.rows.length !== companyTargets.length) {
              const err: any = new Error('Uma ou mais empresas informadas não pertencem ao tenant ou estão fora do seu escopo autorizado.');
              err.statusCode = 403;
              throw err;
            }
          }

          // 1. Atualizar tenant_users (preserva worker_id se workerId não foi enviado no payload)
          const updRes =
            workerId !== undefined
              ? await client.query(
                  `UPDATE public.tenant_users
                   SET scope_mode = $1,
                       worker_id = $2,
                       updated_at = NOW()
                   WHERE id = $3::uuid AND tenant_id = $4::uuid
                   RETURNING id, scope_mode, worker_id;`,
                  [scopeMode, workerId, id, tenantId]
                )
              : await client.query(
                  `UPDATE public.tenant_users
                   SET scope_mode = $1,
                       updated_at = NOW()
                   WHERE id = $2::uuid AND tenant_id = $3::uuid
                   RETURNING id, scope_mode, worker_id;`,
                  [scopeMode, id, tenantId]
                );

          // 2. Limpar escopos anteriores deste tenant_user
          await client.query(
            `DELETE FROM public.tenant_user_scopes WHERE tenant_user_id = $1::uuid;`,
            [id]
          );

          // 3. Se for RESTRICTED e houver novos escopos, inserir
          if (scopeMode === 'RESTRICTED' && scopes && scopes.length > 0) {
            for (const s of scopes) {
              await client.query(
                `INSERT INTO public.tenant_user_scopes 
                   (tenant_id, tenant_user_id, scope_type, scope_target_id, can_view_salary, can_view_medical)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 ON CONFLICT (tenant_user_id, scope_type, scope_target_id) DO NOTHING;`,
                [tenantId, id, s.scopeType, s.scopeTargetId, s.canViewSalary, s.canViewMedical]
              );
            }
          }

          return updRes.rows[0];
        });

        if (!updated) {
          return reply.status(404).send({
            success: false,
            error: 'Usuário do tenant não encontrado.',
          });
        }

        return reply.send({
          success: true,
          message: 'Escopo organizacional atualizado com sucesso.',
          data: updated,
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({ success: false, error: err.message });
        }
        request.log.error(err, '[USER_ACCESS] Erro ao atualizar escopos');
        return reply.status(500).send({
          success: false,
          error: 'Falha ao atualizar escopo organizacional.',
        });
      }
    }
  );
};
