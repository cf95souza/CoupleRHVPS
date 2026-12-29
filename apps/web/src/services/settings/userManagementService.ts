import { apiClient, supabase } from "../../lib/apiClient";
import type { UserRole } from "../security/rbacService";

export interface TenantUserDetails {
  tenant_user_id: string;
  user_id: string;
  tenant_id: string;
  role: UserRole;
  role_id: string | null;
  role_name: string;
  worker_id: string | null;
  worker_name: string | null;
  worker_cpf: string | null;
  full_name: string;
  email: string;
  scope_mode?: 'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY';
  company_ids?: string[];
  is_active: boolean;
  created_at: string;
}
export const TenantUserDetails = {} as const;

export interface WorkerOption {
  id: string;
  full_name: string;
  cpf: string;
  matricula?: string;
}
export const WorkerOption = {} as const;

export interface UpdateUserAccessPayload {
  tenant_user_id: string;
  role: string;
  role_id: string | null;
  worker_id: string | null;
  scope_mode?: 'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY';
  company_ids?: string[];
  is_active: boolean;
}
export const UpdateUserAccessPayload = {} as const;

/**
 * Mapeamento canônico entre descritivo da role e enum técnico
 */
export function resolveRoleEnum(roleNameOrSlug?: string): UserRole {
  if (!roleNameOrSlug) return 'employee';
  const lower = roleNameOrSlug.toLowerCase().trim();

  const validRoles: UserRole[] = [
    'system_admin', 'tenant_admin', 'dp_analyst', 'manager', 
    'accountant', 'auditor', 'employee', 'sst_specialist', 'company_owner'
  ];
  if (validRoles.includes(lower as UserRole)) return lower as UserRole;

  if (lower.includes('dono') || lower.includes('propriet') || lower.includes('sócio') || lower.includes('socio') || lower.includes('owner')) return 'company_owner';
  if (lower.includes('global') || lower.includes('sistema') || lower.includes('system')) return 'system_admin';
  if (lower.includes('administrador') || lower.includes('admin')) return 'tenant_admin';
  if (lower.includes('analista') || lower.includes('dp')) return 'dp_analyst';
  if (lower.includes('sst')) return 'sst_specialist';
  if (lower.includes('gestor')) return 'manager';
  if (lower.includes('contador') || lower.includes('fiscal')) return 'accountant';
  if (lower.includes('auditor')) return 'auditor';
  if (lower.includes('colaborador')) return 'employee';

  return 'employee';
}

export const UserManagementService = {
  /**
   * Busca lista enriquecida de usuários do tenant
   */
  async fetchTenantUsers(): Promise<TenantUserDetails[]> {
    try {
      // 1. Tentar RPC enriquecida de alta performance
      const { data, error } = await supabase.rpc('list_tenant_users_with_profiles');
      if (!error && Array.isArray(data)) {
        return data.map((u: any) => ({
          tenant_user_id: u.tenant_user_id,
          user_id: u.user_id,
          tenant_id: u.tenant_id,
          role: u.role as UserRole,
          role_id: u.role_id,
          role_name: u.role_name || u.role,
          worker_id: u.worker_id,
          worker_name: u.worker_name,
          worker_cpf: u.worker_cpf,
          full_name: u.full_name || 'Usuário do Sistema',
          email: u.email || 'E-mail não informado',
          scope_mode: u.scope_mode || 'ALL',
          company_ids: Array.isArray(u.company_ids) ? u.company_ids : [],
          is_active: u.is_active !== false,
          created_at: u.created_at,
        }));
      }

      // 2. Fallback resiliente caso a RPC não tenha sido encontrada
      const { data: usersData, error: usersError } = await supabase
        .from('tenant_users')
        .select(`
          id,
          user_id,
          tenant_id,
          role,
          role_id,
          worker_id,
          scope_mode,
          created_at,
          roles ( name ),
          workers (
            id,
            people ( full_name, cpf )
          )
        `);

      if (usersError) {
        // Fallback básico para evitar travamento da tela em casos extremos
        const { data: basicUsers, error: basicError } = await supabase
          .from('tenant_users')
          .select('id, user_id, tenant_id, role, role_id, scope_mode, created_at');
        if (basicError) throw basicError;

        return (basicUsers || []).map((u: any) => ({
          tenant_user_id: u.id,
          user_id: u.user_id,
          tenant_id: u.tenant_id,
          role: (u.role || 'employee') as UserRole,
          role_id: u.role_id,
          role_name: u.role || 'Colaborador',
          worker_id: null,
          worker_name: null,
          worker_cpf: null,
          full_name: 'Usuário Registrado',
          email: 'Consulte perfil',
          scope_mode: u.scope_mode || 'ALL',
          is_active: true,
          created_at: u.created_at,
        }));
      }

      const userIds = (usersData || []).map((u: any) => u.user_id);
      let profilesMap: Record<string, any> = {};

      if (userIds.length > 0) {
        const { data: profilesData } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', userIds);

        if (profilesData) {
          profilesData.forEach((p: any) => {
            profilesMap[p.id] = p;
          });
        }
      }

      return (usersData || []).map((u: any) => {
        const workerPerson = u.workers?.people;
        const profile = profilesMap[u.user_id];
        return {
          tenant_user_id: u.id,
          user_id: u.user_id,
          tenant_id: u.tenant_id,
          role: (u.role || 'employee') as UserRole,
          role_id: u.role_id,
          role_name: u.roles?.name || u.role || 'Sem Perfil',
          worker_id: u.worker_id || null,
          worker_name: workerPerson?.full_name || null,
          worker_cpf: workerPerson?.cpf || null,
          full_name: profile?.full_name || workerPerson?.full_name || 'Usuário Existente',
          email: profile?.email || 'E-mail Oculto',
          scope_mode: u.scope_mode || 'ALL',
          is_active: (u as any).is_active !== false,
          created_at: u.created_at,
        };
      });
    } catch (err) {
      console.error("Erro ao carregar usuários do tenant:", err);
      throw err;
    }
  },

  /**
   * Busca colaboradores do tenant para vinculação de acesso
   */
  async fetchAvailableWorkers(): Promise<WorkerOption[]> {
    try {
      const { data, error } = await supabase
        .from('workers')
        .select(`
          id,
          esocial_matricula,
          people ( full_name, cpf )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map((w: any) => ({
        id: w.id,
        full_name: w.people?.full_name || 'Colaborador sem nome',
        cpf: w.people?.cpf || '',
        matricula: w.esocial_matricula || '',
      })).sort((a, b) => a.full_name.localeCompare(b.full_name));
    } catch (err) {
      console.error("Erro ao buscar trabalhadores disponíveis:", err);
      return [];
    }
  },

  async fetchUserScopes(tenantUserId: string): Promise<{
    scope_mode: 'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY';
    scopes: Array<{
      scope_type: 'COMPANY' | 'ESTABLISHMENT' | 'DEPARTMENT' | 'SECTOR' | 'COST_CENTER' | 'WORKPLACE' | 'TEAM';
      scope_target_id: string;
      can_view_salary?: boolean;
      can_view_medical?: boolean;
    }>;
  }> {
    const res = await apiClient.get<{ success: boolean; data: any }>(
      `/api/v1/users/tenant-access/${tenantUserId}/scopes`
    );
    return {
      scope_mode: (res.data?.scope_mode || 'ALL') as 'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY',
      scopes: Array.isArray(res.data?.scopes) ? res.data.scopes : [],
    };
  },

  /**
   * Atualiza permissões, papel (padrão ou customizado), escopo, empresas autorizadas, status ativo e colaborador vinculado do usuário
   */
  async updateUserAccess(payload: UpdateUserAccessPayload): Promise<void> {
    try {
      await apiClient.patch(`/api/v1/users/tenant-access/${payload.tenant_user_id}`, {
        role: payload.role,
        roleId: payload.role_id || null,
        workerId: payload.worker_id || null,
        scopeMode: payload.scope_mode || 'ALL',
        isActive: payload.is_active,
      });

      if (payload.company_ids !== undefined) {
        const scopes =
          payload.scope_mode === 'RESTRICTED'
            ? Array.from(new Set(payload.company_ids)).map((companyId) => ({
                scopeType: 'COMPANY',
                scopeTargetId: companyId,
                canViewSalary: true,
                canViewMedical: true,
              }))
            : [];

        await apiClient.put(`/api/v1/users/tenant-access/${payload.tenant_user_id}/scopes`, {
          scopeMode: payload.scope_mode || 'ALL',
          scopes,
        });
      }
    } catch (err) {
      console.error("Erro ao atualizar acesso do usuário:", err);
      throw err;
    }
  },

  async updateUserProfile(
    tenantUserId: string,
    payload: { full_name: string; email: string }
  ): Promise<{ tenant_user_id: string; user_id: string; full_name: string; email: string }> {
    const res = await apiClient.patch<{
      success: boolean;
      data: { tenant_user_id: string; user_id: string; full_name: string; email: string };
    }>(`/api/v1/users/tenant-access/${tenantUserId}/profile`, {
      full_name: payload.full_name,
      email: payload.email,
    });
    return res.data;
  },

  /**
   * Reseta administrativamente a senha de um usuário da organização.
   * Restrito no servidor a system_admin e tenant_admin.
   */
  async resetUserPassword(
    tenantUserId: string,
    payload: {
      new_password: string;
      must_change_password?: boolean;
      revoke_sessions?: boolean;
    }
  ): Promise<{
    tenant_user_id: string;
    user_id: string;
    full_name: string;
    email: string;
    must_change_password: boolean;
    sessions_revoked: number;
  }> {
    const res = await apiClient.post<{
      success: boolean;
      message?: string;
      data: {
        tenant_user_id: string;
        user_id: string;
        full_name: string;
        email: string;
        must_change_password: boolean;
        sessions_revoked: number;
      };
    }>(`/api/v1/users/tenant-access/${tenantUserId}/reset-password`, {
      new_password: payload.new_password,
      must_change_password: payload.must_change_password ?? true,
      revoke_sessions: payload.revoke_sessions ?? true,
    });

    return res.data;
  }
};
