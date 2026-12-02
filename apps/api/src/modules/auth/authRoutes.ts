import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AuthService } from './authService.js';
import { PasswordResetService } from './passwordResetService.js';
import { authenticate, requireAdminRole } from './authMiddleware.js';
import { getUserPermissions, requirePermission } from './rbacMiddleware.js';
import { dbPool } from '../../shared/db/pool.js';
import { env } from '../../config/env.js';

const loginAdminSchema = z.object({
  email: z.string().email('E-mail em formato inválido.'),
  password: z.string().min(1, 'A senha é obrigatória.'),
});

const loginPortalSchema = z.object({
  cpf: z.string().min(11, 'O CPF é obrigatório.'),
  birthDateOrPassword: z.string().min(4, 'A data de nascimento ou senha é obrigatória.'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('E-mail em formato inválido.'),
});

const resetPasswordVerifySchema = z.object({
  token: z.string().min(10, 'Token de recuperação inválido.'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Token de recuperação inválido.'),
  newPassword: z.string().min(8, 'A nova senha deve ter no mínimo 8 caracteres.'),
});

const changeWorkerPasswordSchema = z.object({
  currentBirthDateOrPassword: z.string().min(4, 'Informe a data de nascimento ou senha atual.'),
  newPassword: z.string().min(6, 'A nova senha deve ter no mínimo 6 caracteres.'),
});

const mfaVerifySchema = z.object({
  factorId: z.string().uuid('ID do fator inválido.'),
  code: z.string().min(6).max(6, 'O código TOTP deve ter 6 dígitos.'),
});

const mfaChallengeSchema = z.object({
  challengeToken: z.string().optional(),
  code: z.string().min(6, 'O código deve ter pelo menos 6 dígitos ou ser um código de recuperação.'),
});

const mfaUnenrollSchema = z.object({
  currentPassword: z.string().min(1, 'A senha atual é obrigatória.'),
  code: z.string().min(6, 'O código TOTP ou de recuperação é obrigatório.'),
});

const REFRESH_COOKIE_NAME = 'couplerh_refresh_token';

function getCookieSecurity(request: any): boolean {
  const forwardedProto = request.headers['x-forwarded-proto'];
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  return request.protocol === 'https';
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  const authService = new AuthService(dbPool);
  const tokenService = authService.getTokenService();
  const mfaService = authService.getMfaService();
  const passwordResetService = new PasswordResetService(dbPool);

  /**
   * POST /api/v1/auth/login
   * Login corporativo para RH, Departamento Pessoal e Gestão (E-mail + Senha)
   */
  app.post('/login', {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const parseResult = loginAdminSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      const result = await authService.loginAdmin({
        email: parseResult.data.email,
        password: parseResult.data.password,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      // Se MFA for obrigatório ou já estiver ativo
      if (result.mfaRequired) {
        if (result.mfaEnrolled) {
          // Desafio pendente: retorna challengeToken para resolver em /auth/mfa/challenge
          return {
            success: true,
            mfaRequired: true,
            mfaEnrolled: true,
            challengeToken: result.challengeToken,
            user: result.user,
            tenant: result.tenant,
          };
        } else {
          // Setup obrigatório pendente: emite token mfa_setup_only
          return {
            success: true,
            mfaRequired: true,
            mfaEnrolled: false,
            accessToken: result.accessToken,
            expiresInSeconds: result.expiresInSeconds,
            user: result.user,
            tenant: result.tenant,
          };
        }
      }

      // Login normal sem MFA: emite par de tokens
      reply.setCookie(REFRESH_COOKIE_NAME, result.tokens!.refreshToken, {
        httpOnly: true,
        secure: getCookieSecurity(request),
        sameSite: 'lax',
        path: '/',
        maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60,
      });

      return {
        success: true,
        mfaRequired: false,
        user: result.user,
        tenant: result.tenant,
        accessToken: result.tokens!.accessToken,
        refreshToken: result.tokens!.refreshToken,
        expiresInSeconds: result.tokens!.expiresInSeconds,
      };
    } catch (err: any) {
      const status = err.message.includes('bloqueada') ? 423 : 401;
      return reply.status(status).send({
        success: false,
        error: err.message || 'Erro na autenticação.',
        message: err.message || 'Erro na autenticação.',
      });
    }
  });

  /**
   * POST /api/v1/auth/portal/login
   * Login prático do Portal do Colaborador (CPF + Data de Nascimento como Senha)
   * Isento de MFA por design para máxima usabilidade operacional
   */
  app.post('/portal/login', {
    config: {
      rateLimit: {
        max: 15,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const parseResult = loginPortalSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      const result = await authService.loginPortal({
        cpf: parseResult.data.cpf,
        birthDateOrPassword: parseResult.data.birthDateOrPassword,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      // Cookie seguro com Refresh Token
      reply.setCookie(REFRESH_COOKIE_NAME, result.tokens.refreshToken, {
        httpOnly: true,
        secure: getCookieSecurity(request),
        sameSite: 'lax',
        path: '/',
        maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60,
      });

      return {
        success: true,
        worker: result.worker,
        tenantId: result.tenantId,
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        expiresInSeconds: result.tokens.expiresInSeconds,
      };
    } catch (err: any) {
      return reply.status(401).send({
        success: false,
        error: err.message || 'CPF ou data de nascimento incorretos.',
      });
    }
  });

  /**
   * POST /api/v1/auth/mfa/enroll
   * Inicia o setup de MFA TOTP: gera segredo, QR Code SVG e códigos de contingência
   */
  app.post('/mfa/enroll', { preHandler: [authenticate] }, async (request, reply) => {
    try {
      const result = await mfaService.enroll({
        userId: request.user!.sub,
        userEmail: request.user!.email || 'usuario@couplerh.com.br',
      });

      return {
        success: true,
        factorId: result.factorId,
        secret: result.secret,
        otpauthUri: result.otpauthUri,
        qrCodeSvg: result.qrCodeSvg,
        recoveryCodes: result.recoveryCodes,
      };
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        error: err.message || 'Falha ao iniciar cadastro de MFA.',
      });
    }
  });

  /**
   * POST /api/v1/auth/mfa/verify
   * Conclui o setup de MFA validando o primeiro código TOTP de 6 dígitos
   * Promove o fator para verificado e a sessão para AAL2
   */
  app.post('/mfa/verify', { preHandler: [authenticate] }, async (request, reply) => {
    const parseResult = mfaVerifySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      await mfaService.verify({
        userId: request.user!.sub,
        factorId: parseResult.data.factorId,
        code: parseResult.data.code,
        sessionId: request.user!.session_id,
      });

      // Emite novo token promovido para AAL2
      const newAccessToken = tokenService.issueAccessTokenForSession({
        userId: request.user!.sub,
        sessionId: request.user!.session_id,
        email: request.user!.email,
        cpf: request.user!.cpf,
        tenantId: request.user!.tenant_id,
        role: request.user!.role,
        workerId: request.user!.worker_id,
        aal: 'aal2',
      });

      return {
        success: true,
        aal: 'aal2',
        accessToken: newAccessToken,
        expiresInSeconds: 15 * 60,
      };
    } catch (err: any) {
      return reply.status(401).send({
        success: false,
        error: err.message || 'Código de verificação incorreto.',
      });
    }
  });

  /**
   * POST /api/v1/auth/mfa/challenge
   * Responde ao desafio de MFA do login (com TOTP ou Backup Code)
   * Promove a sessão para AAL2 e emite par final de credenciais
   */
  app.post('/mfa/challenge', async (request, reply) => {
    const parseResult = mfaChallengeSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    // Identifica o token do desafio: pelo body ou pelo Bearer header
    const challengeToken =
      parseResult.data.challengeToken ||
      request.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!challengeToken) {
      return reply.status(401).send({
        success: false,
        error: 'Token de desafio de MFA obrigatório.',
      });
    }

    try {
      const payload = tokenService.verifyAccessToken(challengeToken);
      if (payload.scope !== 'mfa_challenge' && payload.aal !== 'aal1') {
        return reply.status(401).send({
          success: false,
          error: 'Token inválido para desafio de MFA.',
        });
      }

      const challengeRes = await mfaService.challenge({
        userId: payload.sub,
        codeOrRecoveryCode: parseResult.data.code,
        sessionId: payload.session_id,
      });

      // Cria a nova sessão completa AAL2 com par de tokens
      const newSession = await tokenService.createSession({
        userId: payload.sub,
        email: payload.email,
        tenantId: payload.tenant_id,
        role: payload.role,
        aal: 'aal2',
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] as string,
      });

      // Define cookie HttpOnly com o refresh token AAL2
      reply.setCookie(REFRESH_COOKIE_NAME, newSession.refreshToken, {
        httpOnly: true,
        secure: getCookieSecurity(request),
        sameSite: 'lax',
        path: '/',
        maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60,
      });

      return {
        success: true,
        aal: 'aal2',
        accessToken: newSession.accessToken,
        refreshToken: newSession.refreshToken,
        expiresInSeconds: newSession.expiresInSeconds,
        recoveryCodeUsed: challengeRes.recoveryCodeUsed,
      };
    } catch (err: any) {
      return reply.status(401).send({
        success: false,
        error: err.message || 'Código de autenticação ou de recuperação incorreto.',
      });
    }
  });

  /**
   * DELETE /api/v1/auth/mfa/:id
   * Desativação de fator MFA (exige senha atual + código de confirmação)
   */
  app.delete('/mfa/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = mfaUnenrollSchema.safeParse(request.body);

    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      await mfaService.unenroll({
        userId: request.user!.sub,
        factorId: id,
        currentPassword: parseResult.data.currentPassword,
        codeOrRecoveryCode: parseResult.data.code,
      });

      return {
        success: true,
        message: 'Fator de autenticação em dois fatores removido com sucesso.',
      };
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        error: err.message || 'Falha ao desativar MFA.',
      });
    }
  });

  /**
   * GET /api/v1/auth/mfa/factors
   * Lista todos os fatores cadastrados pelo usuário autenticado
   */
  app.get('/mfa/factors', { preHandler: [authenticate] }, async (request) => {
    const factors = await mfaService.listFactors(request.user!.sub);
    return {
      success: true,
      aal: request.user!.aal || 'aal1',
      factors,
    };
  });

  /**
   * POST /api/v1/auth/session/heartbeat
   * Atualiza a atividade da sessão (prevenção contra inatividade)
   */
  app.post('/session/heartbeat', { preHandler: [authenticate] }, async (request) => {
    return {
      success: true,
      sessionId: request.user!.session_id,
      lastSeenAt: new Date().toISOString(),
    };
  });

  /**
   * POST /api/v1/auth/refresh
   * Rotação segura do Refresh Token (detecção de replay attack)
   */
  app.post('/refresh', async (request, reply) => {
    const refreshToken =
      request.cookies[REFRESH_COOKIE_NAME] ||
      (request.body as any)?.refreshToken;

    if (!refreshToken) {
      return reply.status(401).send({
        success: false,
        error: 'Refresh token não fornecido.',
      });
    }

    try {
      const result = await tokenService.rotateRefreshToken(
        refreshToken,
        request.ip,
        request.headers['user-agent'] as string
      );

      reply.setCookie(REFRESH_COOKIE_NAME, result.newRefreshToken, {
        httpOnly: true,
        secure: getCookieSecurity(request),
        sameSite: 'lax',
        path: '/',
        maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60,
      });

      let userData: any = null;
      try {
        userData = await authService.getMe(result.payload.sub);
      } catch {}

      return {
        success: true,
        accessToken: result.accessToken,
        refreshToken: result.newRefreshToken,
        expiresInSeconds: 15 * 60,
        user: userData,
      };
    } catch (err: any) {
      reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
      return reply.status(401).send({
        success: false,
        error: err.message || 'Sessão inválida ou expirada.',
      });
    }
  });

  /**
   * POST /api/v1/auth/logout
   * Encerramento da sessão atual
   */
  app.post('/logout', { preHandler: [authenticate] }, async (request, reply) => {
    if (request.user?.session_id && request.user?.sub) {
      await authService.logout(request.user.session_id, request.user.sub);
    }
    reply.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
    return {
      success: true,
      message: 'Sessão encerrada com sucesso.',
    };
  });

  /**
   * GET /api/v1/auth/me
   * Retorna os dados completos do usuário autenticado a partir do token
   */
  app.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    try {
      const userData = await authService.getMe(request.user!.sub);
      const userMfaStatus = await mfaService.getUserMfaStatus(request.user!.sub);
      const tenantSettings = await mfaService.getTenantSettings(request.user!.tenant_id);

      let permissions: string[] = [];
      let scopeMode = 'ALL';

      if (request.user!.role === 'system_admin') {
        const { rows } = await dbPool.query('SELECT slug FROM public.permissions ORDER BY slug;');
        permissions = rows.map((r: { slug: string }) => r.slug);
      } else if (request.user!.tenant_id && request.withContext) {
        const meta = await request.withContext(async (client) => {
          const perms = await getUserPermissions(
            client,
            request.user!.sub,
            request.user!.tenant_id!,
            request.user!.role
          );
          const { rows: tu } = await client.query(
            'SELECT scope_mode FROM public.tenant_users WHERE tenant_id = $1::uuid AND user_id = $2::uuid;',
            [request.user!.tenant_id, request.user!.sub]
          );
          return {
            perms,
            scopeMode: tu.length > 0 && tu[0].scope_mode ? tu[0].scope_mode : 'ALL',
          };
        });
        permissions = meta.perms;
        scopeMode = meta.scopeMode;
      }

      return {
        success: true,
        user: {
          id: userData.id,
          email: userData.email,
          cpf: userData.cpf,
          full_name: userData.full_name,
          phone: userData.phone,
          role: request.user!.role,
          tenant_id: request.user!.tenant_id,
          tenant_name: userData.tenant_name,
          worker_id: request.user!.worker_id || userData.worker_id,
          aal: request.user!.aal,
          mfaEnrolled: userMfaStatus.hasVerifiedMfa,
          mfaRequired: tenantSettings.requireMfaRoles.includes(request.user!.role),
          sessionTimeoutMinutes: tenantSettings.sessionTimeoutMinutes,
          permissions,
          isSystemAdmin: request.user!.role === 'system_admin',
          scope_mode: scopeMode,
        },
      };
    } catch (err: any) {
      return reply.status(404).send({
        success: false,
        error: err.message || 'Usuário não encontrado.',
      });
    }
  });

  /**
   * GET /api/v1/auth/sessions
   * Lista todas as sessões ativas do usuário (ou de todo o tenant para admins com ?all=true)
   */
  app.get('/sessions', { preHandler: [authenticate] }, async (request, reply) => {
    const query = (request.query || {}) as { all?: string };
    const isAdmin = request.user?.role === 'system_admin' || request.user?.role === 'tenant_admin';
    let sessions: any[] = [];

    try {
      if (query.all === 'true' && isAdmin && request.user?.tenant_id) {
        const tenantId = request.user.tenant_id;
        if (request.withContext) {
          sessions = await request.withContext((client) =>
            authService.getTokenService().getTenantActiveSessions(tenantId, client)
          );
        } else {
          sessions = await authService.getTokenService().getTenantActiveSessions(tenantId);
        }
      } else {
        sessions = await authService.getTokenService().getActiveSessions(request.user!.sub);
      }

      return {
        success: true,
        currentSessionId: request.user!.session_id,
        sessions,
      };
    } catch (err: any) {
      request.log.error(err, '[AUTH] Erro ao listar sessões ativas');
      return reply.status(500).send({
        success: false,
        error: 'Não foi possível listar as sessões ativas.',
      });
    }
  });

  /**
   * DELETE /api/v1/auth/sessions/:id
   * Encerra remotamente uma sessão específica do usuário ou revogação administrativa no escopo do tenant
   */
  app.delete('/sessions/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const isAdmin = request.user?.role === 'system_admin' || request.user?.role === 'tenant_admin';
    let success = false;

    if (isAdmin && request.user?.tenant_id) {
      const tenantId = request.user.tenant_id;
      if (request.withContext) {
        success = await request.withContext((client) =>
          authService.getTokenService().adminRevokeSession(id, tenantId, client)
        );
      } else {
        success = await authService.getTokenService().adminRevokeSession(id, tenantId);
      }
    } else if (isAdmin) {
      success = await authService.getTokenService().adminRevokeSession(id);
    } else {
      success = await authService.getTokenService().revokeSession(id, request.user!.sub);
    }

    if (!success) {
      return reply.status(404).send({
        success: false,
        error: 'Sessão não encontrada ou já encerrada.',
      });
    }

    return {
      success: true,
      message: 'Sessão remota encerrada com sucesso.',
    };
  });

  /**
   * POST /api/v1/auth/forgot-password
   * Solicitação de recuperação de senha com link assinado e resposta anti-enumeração
   */
  app.post('/forgot-password', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const parseResult = forgotPasswordSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'E-mail inválido.',
      });
    }

    const result = await passwordResetService.requestPasswordReset(parseResult.data.email);
    return result;
  });

  /**
   * GET /api/v1/auth/reset-password/verify
   * Validação prévia de token de recuperação de senha para a tela do frontend
   */
  app.get('/reset-password/verify', async (request, reply) => {
    const parseResult = resetPasswordVerifySchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Token de recuperação não fornecido.',
      });
    }

    try {
      const result = await passwordResetService.verifyResetToken(parseResult.data.token);
      return {
        success: true,
        valid: result.valid,
        email: result.email,
        fullName: result.fullName,
      };
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        valid: false,
        error: err.message || 'Token de recuperação inválido ou expirado.',
      });
    }
  });

  /**
   * POST /api/v1/auth/reset-password
   * Efetivação da redefinição de senha com invalidação do token e encerramento de todas as sessões
   */
  app.post('/reset-password', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      },
    },
  }, async (request, reply) => {
    const parseResult = resetPasswordSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      const result = await passwordResetService.resetPassword(
        parseResult.data.token,
        parseResult.data.newPassword
      );
      return result;
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        error: err.message || 'Falha ao redefinir a senha.',
      });
    }
  });

  /**
   * POST /api/v1/auth/portal/change-password
   * Permite ao colaborador autenticado no portal cadastrar/alterar sua senha própria
   */
  app.post('/portal/change-password', { preHandler: [authenticate] }, async (request, reply) => {
    const parseResult = changeWorkerPasswordSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: parseResult.error.errors[0]?.message || 'Dados inválidos.',
      });
    }

    try {
      const result = await passwordResetService.changeWorkerPassword({
        userId: request.user!.sub,
        currentBirthDateOrPassword: parseResult.data.currentBirthDateOrPassword,
        newPassword: parseResult.data.newPassword,
      });
      return result;
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        error: err.message || 'Falha ao atualizar a senha do portal.',
      });
    }
  });

  /**
   * GET /api/v1/auth/admin/check-access
   * Endpoint de validação de acesso restrito ao ambiente administrativo do RH
   * Bloqueia automaticamente o perfil 'employee' com HTTP 403 FORBIDDEN_EMPLOYEE
   */
  app.get('/admin/check-access', { preHandler: [authenticate, requireAdminRole] }, async (request) => {
    return {
      success: true,
      allowed: true,
      user: {
        id: request.user!.sub,
        role: request.user!.role,
        tenant_id: request.user!.tenant_id,
      },
    };
  });

  /**
   * GET /api/v1/auth/permissions
   * Retorna os slugs de permissões ativas para o usuário logado no tenant (RBAC-01)
   */
  app.get('/permissions', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user!;
    const tenantId = user.tenant_id;

    if (!tenantId && user.role !== 'system_admin') {
      return reply.status(400).send({
        success: false,
        error: 'Contexto de empresa (tenant) obrigatório para consulta de permissões.',
      });
    }

    try {
      let permissions: string[] = [];
      if (request.withContext) {
        permissions = await request.withContext(async (client) => {
          return getUserPermissions(client, user.sub, tenantId || '', user.role);
        });
      } else {
        const client = await dbPool.connect();
        try {
          permissions = await getUserPermissions(client, user.sub, tenantId || '', user.role);
        } finally {
          client.release();
        }
      }

      return reply.send({
        success: true,
        role: user.role,
        isSystemAdmin: user.role === 'system_admin',
        permissions,
      });
    } catch (err: any) {
      request.log.error(err, '[AUTH_PERMISSIONS] Falha ao recuperar permissões');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao recuperar permissões do usuário.',
      });
    }
  });

  /**
   * GET /api/v1/auth/permissions/catalog
   * Retorna o catálogo oficial de permissões cadastradas no sistema
   */
  app.get('/permissions/catalog', { preHandler: [authenticate] }, async (request, reply) => {
    try {
      const { rows } = await dbPool.query(`
        SELECT id, name, slug, category, description
        FROM public.permissions
        ORDER BY category, name;
      `);

      return reply.send({
        success: true,
        count: rows.length,
        permissions: rows,
      });
    } catch (err: any) {
      request.log.error(err, '[PERMISSIONS_CATALOG] Erro ao listar catálogo');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao consultar catálogo de permissões.',
      });
    }
  });

  /**
   * GET /api/v1/auth/roles
   * Retorna os papéis disponíveis para o tenant (papéis de sistema e customizados)
   */
  app.get('/roles', { preHandler: [authenticate] }, async (request, reply) => {
    const tenantId = request.user!.tenant_id;

    try {
      let rows: any[] = [];
      if (request.withContext) {
        rows = await request.withContext(async (client) => {
          const res = await client.query(
            `SELECT id, name, slug, description, is_system, tenant_id
             FROM public.roles
             WHERE (tenant_id = $1::uuid OR (is_system = TRUE AND tenant_id IS NULL))
             ORDER BY is_system DESC, name ASC;`,
            [tenantId || null]
          );
          return res.rows;
        });
      } else {
        const res = await dbPool.query(
          `SELECT id, name, slug, description, is_system, tenant_id
           FROM public.roles
           WHERE (tenant_id = $1::uuid OR (is_system = TRUE AND tenant_id IS NULL))
           ORDER BY is_system DESC, name ASC;`,
          [tenantId || null]
        );
        rows = res.rows;
      }

      return reply.send({
        success: true,
        roles: rows,
      });
    } catch (err: any) {
      request.log.error(err, '[AUTH_ROLES] Erro ao listar papéis');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao consultar papéis de usuário.',
      });
    }
  });

  /**
   * GET /api/v1/auth/roles/:id/permissions
   * Retorna os slugs das permissões de um papel (com contexto RLS do tenant)
   */
  app.get('/roles/:id/permissions', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    if (!request.withContext) {
      return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
    }

    try {
      const permissions = await request.withContext(async (client) => {
        const { rows } = await client.query(
          `SELECT p.slug
           FROM public.role_permissions rp
           JOIN public.permissions p ON p.id = rp.permission_id
           WHERE rp.role_id = $1::uuid
           ORDER BY p.slug;`,
          [id]
        );
        return rows.map((r: { slug: string }) => r.slug);
      });

      return reply.send({
        success: true,
        permissions,
      });
    } catch (err: any) {
      request.log.error(err, '[AUTH_ROLE_PERMS] Erro ao consultar permissões do papel');
      return reply.status(500).send({
        success: false,
        error: 'Falha ao consultar permissões do papel.',
      });
    }
  });

  /**
   * POST /api/v1/auth/roles
   * Cria um novo papel customizado para o tenant com suas permissões (ou clona)
   */
  app.post(
    '/roles',
    { preHandler: [authenticate, requirePermission('manage_roles')] },
    async (request, reply) => {
      const body = request.body as {
        name: string;
        description?: string;
        permissionSlugs?: string[];
      };

      if (!body.name || body.name.trim().length === 0) {
        return reply.status(400).send({ success: false, error: 'Nome do papel é obrigatório.' });
      }

      const tenantId = request.user!.tenant_id;
      if (!tenantId) {
        return reply.status(400).send({ success: false, error: 'Tenant obrigatório para criar papel customizado.' });
      }

      if (!request.withContext) {
        return reply.status(500).send({ success: false, error: 'Contexto de banco não inicializado.' });
      }

      const baseSlug = body.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'custom_role';

      const reservedSlugs = new Set([
        'system_admin',
        'tenant_admin',
        'dp_analyst',
        'manager',
        'accountant',
        'auditor',
        'sst_specialist',
        'employee',
      ]);
      const slug = reservedSlugs.has(baseSlug) ? `custom_${baseSlug}` : baseSlug;

      try {
        const newRole = await request.withContext(async (client) => {
          const { rows: roleRows } = await client.query(
            `INSERT INTO public.roles (tenant_id, name, slug, description, is_system)
             VALUES ($1::uuid, $2, $3, $4, FALSE)
             RETURNING *;`,
            [tenantId, body.name.trim(), slug, body.description || null]
          );

          const created = roleRows[0];

          if (Array.isArray(body.permissionSlugs) && body.permissionSlugs.length > 0) {
            await client.query(
              `INSERT INTO public.role_permissions (role_id, permission_id)
               SELECT $1::uuid, p.id
               FROM public.permissions p
               WHERE p.slug = ANY($2::text[])
               ON CONFLICT DO NOTHING;`,
              [created.id, body.permissionSlugs]
            );
          }

          return created;
        });

        return reply.status(201).send({
          success: true,
          message: 'Papel criado com sucesso.',
          role: newRole,
        });
      } catch (err: any) {
        request.log.error(err, '[AUTH_ROLE_CREATE] Erro ao criar papel');
        if (err?.code === '23505') {
          return reply.status(409).send({
            success: false,
            error: 'Já existe um perfil personalizado com este nome nesta organização.',
          });
        }
        return reply.status(500).send({
          success: false,
          error: err.message || 'Falha ao criar papel.',
        });
      }
    }
  );

  /**
   * PUT /api/v1/auth/roles/:id
   * Atualiza um papel customizado e sua matriz de permissões (com contexto RLS do tenant)
   */
  app.put(
    '/roles/:id',
    { preHandler: [authenticate, requirePermission('manage_roles')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tenantId = request.user!.tenant_id;
      const body = request.body as {
        name?: string;
        description?: string;
        permissionSlugs?: string[];
      };

      if (!tenantId || !request.withContext) {
        return reply.status(400).send({ success: false, error: 'Contexto de organização obrigatório.' });
      }

      try {
        await request.withContext(async (client) => {
          const { rows: roleRows } = await client.query(
            'SELECT * FROM public.roles WHERE id = $1::uuid AND (tenant_id = $2::uuid OR is_system = TRUE);',
            [id, tenantId]
          );

          if (roleRows.length === 0) {
            const err: any = new Error('Papel não encontrado.');
            err.statusCode = 404;
            throw err;
          }

          if (roleRows[0].is_system) {
            const err: any = new Error('Papéis canônicos de sistema são imutáveis por compliance.');
            err.statusCode = 400;
            err.code = 'CANNOT_MODIFY_SYSTEM_ROLE';
            throw err;
          }

          if (body.name || body.description !== undefined) {
            await client.query(
              `UPDATE public.roles
               SET name = COALESCE($1, name),
                   description = COALESCE($2, description),
                   updated_at = NOW()
               WHERE id = $3::uuid AND tenant_id = $4::uuid;`,
              [body.name?.trim() || null, body.description, id, tenantId]
            );
          }

          if (Array.isArray(body.permissionSlugs)) {
            await client.query('DELETE FROM public.role_permissions WHERE role_id = $1::uuid;', [id]);

            if (body.permissionSlugs.length > 0) {
              await client.query(
                `INSERT INTO public.role_permissions (role_id, permission_id)
                 SELECT $1::uuid, p.id
                 FROM public.permissions p
                 WHERE p.slug = ANY($2::text[])
                 ON CONFLICT DO NOTHING;`,
                [id, body.permissionSlugs]
              );
            }
          }
        });

        return reply.send({
          success: true,
          message: 'Papel atualizado com sucesso.',
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({
            success: false,
            code: err.code,
            error: err.message,
          });
        }
        request.log.error(err, '[AUTH_ROLE_UPDATE] Erro ao atualizar papel');
        return reply.status(500).send({
          success: false,
          error: err.message || 'Falha ao atualizar papel.',
        });
      }
    }
  );

  /**
   * DELETE /api/v1/auth/roles/:id
   * Exclui um papel customizado (com contexto RLS do tenant)
   */
  app.delete(
    '/roles/:id',
    { preHandler: [authenticate, requirePermission('manage_roles')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const tenantId = request.user!.tenant_id;

      if (!tenantId || !request.withContext) {
        return reply.status(400).send({ success: false, error: 'Contexto de organização obrigatório.' });
      }

      try {
        await request.withContext(async (client) => {
          const { rows } = await client.query(
            'SELECT is_system, tenant_id FROM public.roles WHERE id = $1::uuid AND (tenant_id = $2::uuid OR is_system = TRUE);',
            [id, tenantId]
          );

          if (rows.length === 0) {
            const err: any = new Error('Papel não encontrado.');
            err.statusCode = 404;
            throw err;
          }

          if (rows[0].is_system) {
            const err: any = new Error('Papéis canônicos de sistema não podem ser excluídos.');
            err.statusCode = 400;
            err.code = 'CANNOT_DELETE_SYSTEM_ROLE';
            throw err;
          }

          await client.query('DELETE FROM public.roles WHERE id = $1::uuid AND tenant_id = $2::uuid;', [id, tenantId]);
        });

        return reply.send({
          success: true,
          message: 'Papel excluído com sucesso.',
        });
      } catch (err: any) {
        if (err?.statusCode) {
          return reply.status(err.statusCode).send({
            success: false,
            code: err.code,
            error: err.message,
          });
        }
        request.log.error(err, '[AUTH_ROLE_DELETE] Erro ao excluir papel');
        return reply.status(500).send({
          success: false,
          error: err.message || 'Falha ao excluir papel.',
        });
      }
    }
  );
};
