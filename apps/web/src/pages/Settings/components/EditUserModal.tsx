import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Shield, Check, Power, AlertCircle, Briefcase, Globe, Filter, Users as UsersIcon, UserCheck, Building2, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { 
  UserManagementService, 
  resolveRoleEnum,
  type TenantUserDetails, 
  type WorkerOption, 
} from "../../../services/settings/userManagementService";
import type { CompanyOption } from "./CreateUserModal";

interface RoleOption {
  id: string;
  name: string;
  slug?: string;
  description: string;
  is_system_role?: boolean;
}

interface EditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: TenantUserDetails | null;
  roles: RoleOption[];
  workers: WorkerOption[];
  companies?: CompanyOption[];
  onSuccess: () => void;
}

export default function EditUserModal({
  isOpen,
  onClose,
  user,
  roles,
  workers,
  companies = [],
  onSuccess
}: EditUserModalProps) {
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [selectedRoleEnum, setSelectedRoleEnum] = useState<string>("employee");
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
  const [scopeMode, setScopeMode] = useState<'ALL' | 'RESTRICTED' | 'OWN_TEAM' | 'SELF_ONLY'>('ALL');
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);
  const [loadingScopes, setLoadingScopes] = useState<boolean>(false);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
      setSelectedRoleId(user.role_id || "");
      setSelectedRoleEnum(user.role);
      setSelectedWorkerId(user.worker_id || "");
      setScopeMode(user.scope_mode || 'ALL');
      setSelectedCompanyIds(user.company_ids || []);
      setIsActive(user.is_active);
      setError(null);

      let active = true;
      setLoadingScopes(true);
      UserManagementService.fetchUserScopes(user.tenant_user_id)
        .then((res) => {
          if (!active) return;
          const companyScopes = res.scopes
            .filter((s) => s.scope_type === 'COMPANY')
            .map((s) => s.scope_target_id);
          setSelectedCompanyIds(companyScopes);
        })
        .catch(() => {
          // Mantém lista inicial caso endpoint não esteja disponível
        })
        .finally(() => {
          if (active) setLoadingScopes(false);
        });

      return () => {
        active = false;
      };
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const toggleCompany = (companyId: string) => {
    setSelectedCompanyIds((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  const handleRoleChange = (roleId: string) => {
    setSelectedRoleId(roleId);
    const foundRole = roles.find(r => r.id === roleId);
    if (foundRole) {
      setSelectedRoleEnum(foundRole.slug || resolveRoleEnum(foundRole.name));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoleEnum) {
      setError("Selecione um perfil de acesso.");
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const originalName = (user.full_name || "").trim();
    const originalEmail = (user.email || "").trim().toLowerCase();
    const profileChanged = trimmedName !== originalName || trimmedEmail !== originalEmail;

    if (profileChanged) {
      if (trimmedName.length < 2) {
        setError("O nome completo deve ter ao menos 2 caracteres.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setError("Informe um endereço de e-mail válido.");
        return;
      }
    }

    try {
      setLoading(true);
      setError(null);

      if (profileChanged) {
        await UserManagementService.updateUserProfile(user.tenant_user_id, {
          full_name: trimmedName,
          email: trimmedEmail,
        });
      }

      await UserManagementService.updateUserAccess({
        tenant_user_id: user.tenant_user_id,
        role: selectedRoleEnum,
        role_id: selectedRoleId || null,
        worker_id: selectedWorkerId || null,
        scope_mode: scopeMode,
        company_ids: scopeMode === 'RESTRICTED' ? selectedCompanyIds : [],
        is_active: isActive,
      });

      toast.success("Acessos do usuário atualizados com sucesso!");
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Erro ao salvar permissões:", err);
      setError(err?.data?.error || err.message || "Ocorreu um erro ao atualizar os acessos do usuário.");
      toast.error("Falha ao atualizar usuário.");
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
              <Shield size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 font-display">Editar Permissões do Usuário</h2>
              <p className="text-xs text-slate-500">Governança de acesso e vinculação corporativa</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 text-sm rounded-lg border border-rose-100 flex items-start gap-2">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* User Summary Card */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-sm shrink-0">
                {(fullName || user.full_name)?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{fullName || user.full_name}</p>
                <p className="text-xs text-slate-500 truncate">{email || user.email}</p>
              </div>
            </div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
              isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
            }`}>
              {isActive ? 'Ativo' : 'Inativo'}
            </span>
          </div>

          {/* Nome e E-mail de Acesso */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <User size={14} className="text-slate-500" />
                Nome Completo
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
                maxLength={180}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Mail size={14} className="text-slate-500" />
                E-mail de Acesso
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-slate-800"
              />
            </div>
          </div>

          {/* Perfil de Acesso (Role) */}
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Shield size={16} className="text-blue-500" />
              Perfil de Acesso (RBAC)
            </label>
            <select
              value={selectedRoleId}
              onChange={e => handleRoleChange(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-800"
            >
              <option value="">Selecione um perfil...</option>
              {roles.map(r => (
                <option key={r.id} value={r.id}>
                  {r.name} {r.is_system_role ? '(Sistema)' : '(Personalizado)'}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1">
              Papel operacional: <strong className="text-slate-600 font-mono">{selectedRoleEnum}</strong>
            </p>
          </div>

          {/* Vínculo com Colaborador (Worker ID) */}
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Briefcase size={16} className="text-amber-500" />
              Vincular a Colaborador da Folha / RH (Opcional)
            </label>
            <select
              value={selectedWorkerId}
              onChange={e => setSelectedWorkerId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all font-medium text-slate-800"
            >
              <option value="">Nenhum colaborador vinculado (Acesso estritamente administrativo)</option>
              {workers.map(w => (
                <option key={w.id} value={w.id}>
                  {w.full_name} {w.cpf ? `(CPF: ${w.cpf})` : ''} {w.matricula ? `· Matrícula: ${w.matricula}` : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Necessário caso este usuário vá acessar o <strong>Portal do Colaborador</strong>, bater ponto mobile (REP-P) ou assinar recibos e documentos digitais.
            </p>
          </div>

          {/* Modo de Escopo Organizacional (RBAC-02 & RBAC-07) */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Globe size={16} className="text-primary-500" />
              Escopo Organizacional de Visibilidade
            </label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <label 
                className={`flex flex-col p-2.5 rounded-lg border cursor-pointer transition-all ${
                  scopeMode === 'ALL' 
                    ? 'bg-blue-50/70 border-blue-400 text-blue-900 font-semibold' 
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/60'
                }`}
                onClick={() => setScopeMode('ALL')}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Globe size={13} className="text-blue-600" />
                  <span>Global (ALL)</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Acesso total a todas as empresas do tenant
                </span>
              </label>

              <label 
                className={`flex flex-col p-2.5 rounded-lg border cursor-pointer transition-all ${
                  scopeMode === 'RESTRICTED' 
                    ? 'bg-amber-50/70 border-amber-400 text-amber-900 font-semibold' 
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/60'
                }`}
                onClick={() => setScopeMode('RESTRICTED')}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Filter size={13} className="text-amber-600" />
                  <span>Restrito (RESTRICTED)</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Apenas empresas/estabelecimentos delegados
                </span>
              </label>

              <label 
                className={`flex flex-col p-2.5 rounded-lg border cursor-pointer transition-all ${
                  scopeMode === 'OWN_TEAM' 
                    ? 'bg-purple-50/70 border-purple-400 text-purple-900 font-semibold' 
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/60'
                }`}
                onClick={() => setScopeMode('OWN_TEAM')}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <UsersIcon size={13} className="text-purple-600" />
                  <span>Equipe (OWN_TEAM)</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Gestor de equipe (subordinados diretos)
                </span>
              </label>

              <label 
                className={`flex flex-col p-2.5 rounded-lg border cursor-pointer transition-all ${
                  scopeMode === 'SELF_ONLY' 
                    ? 'bg-emerald-50/70 border-emerald-400 text-emerald-900 font-semibold' 
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100/60'
                }`}
                onClick={() => setScopeMode('SELF_ONLY')}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <UserCheck size={13} className="text-emerald-600" />
                  <span>Individual (SELF_ONLY)</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal mt-0.5">
                  Restrito aos próprios dados do colaborador
                </span>
              </label>
            </div>

            {scopeMode === 'RESTRICTED' && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 size={13} className="text-amber-600" />
                    Empresas Autorizadas ({selectedCompanyIds.length})
                  </label>
                  {loadingScopes && (
                    <span className="text-[11px] text-slate-400">Carregando empresas...</span>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg bg-slate-50/70 max-h-40 overflow-y-auto divide-y divide-slate-200">
                  {companies.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">
                      Nenhuma empresa disponível para vinculação.
                    </p>
                  ) : (
                    companies.map((c) => {
                      const checked = selectedCompanyIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-white cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCompany(c.id)}
                            className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">
                              {c.trade_name || c.corporate_name}
                            </p>
                            {c.cnpj && (
                              <p className="text-[11px] text-slate-500 font-mono">{c.cnpj}</p>
                            )}
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  O usuário verá apenas as empresas marcadas acima e as novas empresas que ele mesmo cadastrar.
                </p>
              </div>
            )}
          </div>

          {/* Status Ativo/Inativo */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Power size={18} className={isActive ? "text-emerald-500" : "text-slate-400"} />
              <div>
                <p className="text-sm font-bold text-slate-800">Status de Acesso</p>
                <p className="text-xs text-slate-500">
                  {isActive ? "Usuário pode acessar e operar o sistema" : "Acesso bloqueado temporariamente"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsActive(!isActive)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                isActive ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-sm font-bold bg-blue-600 text-white rounded-lg shadow-sm hover:bg-blue-700 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <Check size={16} />
                  <span>Salvar Alterações</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
