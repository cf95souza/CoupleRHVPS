import { useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Mail,
  UserPlus,
  Briefcase,
  Shield,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  Check,
  Building2,
  CheckCircle2,
  KeyRound,
} from "lucide-react";
import { apiClient } from "../../../lib/apiClient";
import {
  resolveRoleEnum,
  type WorkerOption,
} from "../../../services/settings/userManagementService";
import { toast } from "sonner";

export interface RoleOption {
  id: string;
  name: string;
  slug?: string;
}

export interface CompanyOption {
  id: string;
  corporate_name: string;
  trade_name?: string | null;
  cnpj?: string | null;
}

export interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  roles: RoleOption[];
  workers?: WorkerOption[];
  companies?: CompanyOption[];
  onSuccess: () => void;
}

/**
 * Gera senha forte criptograficamente segura (14 caracteres com maiúsculas, minúsculas, números e símbolos)
 */
function generateStrongPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*!?";
  const all = upper + lower + digits + symbols;

  const pick = (charset: string) => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return charset[arr[0] % charset.length];
  };

  // Garante ao menos 1 caractere de cada classe
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  // Embaralhamento Fisher-Yates com CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export default function CreateUserModal({
  isOpen,
  onClose,
  roles,
  workers = [],
  companies = [],
  onSuccess,
}: CreateUserModalProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [roleId, setRoleId] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [companyScope, setCompanyScope] = useState<"ALL" | "RESTRICTED">("ALL");
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Estado pós-criação para cópia tranquila das credenciais
  const [createdCredentials, setCreatedCredentials] = useState<{
    fullName: string;
    email: string;
    password: string;
    roleName: string;
    mustChangePassword: boolean;
  } | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setFullName("");
    setEmail("");
    setPassword("");
    setShowPassword(true);
    setMustChangePassword(true);
    setRoleId("");
    setWorkerId("");
    setCompanyScope("ALL");
    setSelectedCompanyIds([]);
    setError(null);
    setCopied(false);
    setCreatedCredentials(null);
  };

  const handleClose = () => {
    if (loading) return;
    resetForm();
    onClose();
  };

  const handleGeneratePassword = () => {
    const strong = generateStrongPassword(14);
    setPassword(strong);
    setShowPassword(true);
    setCopied(false);
  };

  const toggleCompany = (companyId: string) => {
    setSelectedCompanyIds((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  const buildCredentialsText = (creds: {
    fullName: string;
    email: string;
    password: string;
    mustChangePassword: boolean;
  }) => {
    const accessUrl = `${window.location.origin}/login`;
    const lines = [
      `Olá, ${creds.fullName || "usuário"}! Seu acesso ao coupleRH foi criado:`,
      `Link: ${accessUrl}`,
      `E-mail: ${creds.email.trim().toLowerCase()}`,
      `Senha inicial: ${creds.password}`,
    ];
    if (creds.mustChangePassword) {
      lines.push("Obs.: Será solicitada a troca da senha no primeiro acesso.");
    }
    return lines.join("\n");
  };

  const handleCopyCredentials = async (creds?: {
    fullName: string;
    email: string;
    password: string;
    mustChangePassword: boolean;
  }) => {
    const target = creds || {
      fullName,
      email,
      password,
      mustChangePassword,
    };

    if (!target.email.trim() || !target.password) {
      toast.error("Informe o e-mail e a senha inicial para copiar as credenciais.");
      return;
    }

    const text = buildCredentialsText(target);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback compatível com acesso via IP HTTP (ex.: VPS sem HTTPS)
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      toast.success("Credenciais copiadas! Pronto para enviar via WhatsApp ou Teams.");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error("Não foi possível copiar automaticamente. Copie os dados manualmente.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !email.trim() || !password || !roleId) {
      setError("Preencha todos os campos obrigatórios (Nome, E-mail, Senha Inicial e Perfil).");
      return;
    }

    if (password.length < 8) {
      setError("A senha inicial deve ter no mínimo 8 caracteres.");
      return;
    }

    try {
      setLoading(true);
      const selectedRole = roles.find((r) => r.id === roleId);
      const effectiveRole = selectedRole?.slug || resolveRoleEnum(selectedRole?.name);

      await apiClient.post("/api/v1/users", {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        must_change_password: mustChangePassword,
        role_id: roleId,
        role: effectiveRole,
        worker_id: workerId || null,
        scope_mode: companyScope,
        company_ids: companyScope === "RESTRICTED" ? selectedCompanyIds : [],
      });

      toast.success("Usuário criado com sucesso!");
      setCreatedCredentials({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        roleName: selectedRole?.name || effectiveRole,
        mustChangePassword,
      });
      onSuccess();
    } catch (err: any) {
      console.error("Erro ao criar usuário:", err);
      const message =
        err?.data?.error ||
        err?.message ||
        "Ocorreu um erro ao criar o usuário.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-md border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary-100 text-primary-600 flex items-center justify-center shrink-0">
              {createdCredentials ? <CheckCircle2 size={20} /> : <UserPlus size={20} />}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                {createdCredentials ? "Usuário Criado com Sucesso" : "Criar Usuário"}
              </h2>
              <p className="text-xs text-slate-500">
                {createdCredentials
                  ? "Copie as credenciais abaixo e envie ao colaborador por canal seguro"
                  : "Cadastro direto com e-mail, senha inicial e permissões de acesso"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Estado Pós-Criação: Cópia de Credenciais */}
        {createdCredentials ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="text-emerald-600 shrink-0 mt-0.5" size={18} />
              <div className="text-xs text-emerald-900 space-y-1">
                <p className="font-bold">
                  A conta de {createdCredentials.fullName} já está ativa!
                </p>
                <p>
                  Como o sistema não envia e-mail automático de convite, copie as credenciais abaixo e compartilhe diretamente via WhatsApp ou Microsoft Teams.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Nome:</span>
                <span className="font-semibold text-slate-900">{createdCredentials.fullName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Perfil:</span>
                <span className="font-semibold text-slate-900">{createdCredentials.roleName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">E-mail de acesso:</span>
                <span className="font-mono font-semibold text-slate-900">{createdCredentials.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Senha inicial:</span>
                <span className="font-mono font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-100">
                  {createdCredentials.password}
                </span>
              </div>
              {createdCredentials.mustChangePassword && (
                <div className="pt-2 border-t border-slate-200 text-[11px] text-amber-700 font-medium">
                  Troca de senha obrigatória habilitada para o próximo login.
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleCopyCredentials(createdCredentials)}
                className="flex-1 py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-md font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? "Credenciais Copiadas!" : "Copiar Credenciais"}</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="py-2.5 px-5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-md font-semibold text-sm transition-colors cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          /* Formulário de Criação Direta */
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
            {error && (
              <div className="p-3 bg-rose-50 text-rose-700 text-xs font-medium rounded-md border border-rose-200">
                {error}
              </div>
            )}

            {/* Nome Completo */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Nome Completo *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors text-sm text-slate-900"
                placeholder="Ex: Maria Oliveira"
                required
              />
            </div>

            {/* E-mail */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                E-mail Profissional *
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors text-sm text-slate-900"
                  placeholder="nome@empresa.com.br"
                  required
                />
                <Mail className="absolute left-3 top-2.5 text-slate-400" size={16} />
              </div>
            </div>

            {/* Senha Inicial + Gerar Senha Forte + Copiar */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <KeyRound size={14} className="text-primary-600" />
                  Senha Inicial *
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 rounded-md transition-colors cursor-pointer"
                  >
                    <Sparkles size={12} />
                    Gerar Senha Forte
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCredentials()}
                    disabled={!email.trim() || !password}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Copiar e-mail e senha para enviar via WhatsApp/Teams"
                  >
                    {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    {copied ? "Copiado" : "Copiar Credenciais"}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Lock className="absolute left-3 top-2.5 text-slate-400" size={16} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  className="w-full pl-9 pr-10 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors text-sm font-mono text-slate-900"
                  placeholder="Mínimo 8 caracteres"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mustChangePassword}
                  onChange={(e) => setMustChangePassword(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
                <span>Exigir troca de senha no próximo login</span>
              </label>
            </div>

            {/* Perfil de Acesso */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Shield size={14} className="text-primary-600" />
                Perfil de Acesso (Role) *
              </label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors text-sm font-medium text-slate-900"
                required
              >
                <option value="">Selecione um perfil...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Empresas Autorizadas */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 size={14} className="text-primary-600" />
                Empresas Autorizadas
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCompanyScope("ALL")}
                  className={`px-3 py-2 text-xs font-semibold rounded-md border transition-colors text-left cursor-pointer ${
                    companyScope === "ALL"
                      ? "bg-primary-50 border-primary-300 text-primary-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Todas as empresas
                </button>
                <button
                  type="button"
                  onClick={() => setCompanyScope("RESTRICTED")}
                  className={`px-3 py-2 text-xs font-semibold rounded-md border transition-colors text-left cursor-pointer ${
                    companyScope === "RESTRICTED"
                      ? "bg-primary-50 border-primary-300 text-primary-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Empresas específicas
                </button>
              </div>

              {companyScope === "RESTRICTED" && (
                <div className="border border-slate-200 rounded-md bg-slate-50/70 max-h-36 overflow-y-auto divide-y divide-slate-200">
                  {companies.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">
                      Nenhuma empresa cadastrada ainda. O usuário será criado sem empresa vinculada até atribuição posterior.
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
                            className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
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
              )}
            </div>

            {/* Colaborador Vinculado (Opcional) */}
            {workers.length > 0 && (
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Briefcase size={14} className="text-amber-600" />
                  Vincular Colaborador (Opcional)
                </label>
                <select
                  value={workerId}
                  onChange={(e) => setWorkerId(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-colors text-sm font-medium text-slate-900"
                >
                  <option value="">Nenhum (Acesso exclusivamente administrativo)</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.full_name} {w.cpf ? `(${w.cpf})` : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Vincula o usuário ao registro de empregado para liberar também o Portal do Colaborador.
                </p>
              </div>
            )}

            {/* Rodapé de Ações */}
            <div className="pt-3 border-t border-slate-200 flex gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="flex-1 py-2.5 px-4 bg-white border border-slate-200 text-slate-700 rounded-md font-semibold text-sm hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-md font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <UserPlus size={16} />
                <span>{loading ? "Criando..." : "Criar Usuário"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
