import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  Check,
  CheckCircle2,
  ShieldAlert,
  LogOut,
  Mail,
} from "lucide-react";
import {
  UserManagementService,
  type TenantUserDetails,
} from "../../../services/settings/userManagementService";
import { toast } from "sonner";

export interface ResetPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: TenantUserDetails | null;
  onSuccess?: () => void;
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

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export default function ResetPasswordModal({
  isOpen,
  onClose,
  user,
  onSuccess,
}: ResetPasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [revokeSessions, setRevokeSessions] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [resetResult, setResetResult] = useState<{
    fullName: string;
    email: string;
    password: string;
    mustChangePassword: boolean;
    sessionsRevoked: number;
    isEmployee: boolean;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewPassword("");
      setShowPassword(true);
      setMustChangePassword(true);
      setRevokeSessions(true);
      setError(null);
      setCopied(false);
      setResetResult(null);
    }
  }, [isOpen, user?.tenant_user_id]);

  if (!isOpen || !user) return null;

  const handleClose = () => {
    if (loading) return;
    onClose();
  };

  const handleGeneratePassword = () => {
    setNewPassword(generateStrongPassword(14));
    setShowPassword(true);
    setError(null);
    setCopied(false);
  };

  const buildMessageText = (res: {
    fullName: string;
    email: string;
    password: string;
    mustChangePassword: boolean;
    isEmployee: boolean;
  }) => {
    const accessUrl = res.isEmployee
      ? `${window.location.origin}/portal`
      : `${window.location.origin}/login`;
    const lines = [
      `Olá, ${res.fullName}! Sua senha de acesso ao coupleRH foi redefinida:`,
      `Link: ${accessUrl}`,
      `E-mail: ${res.email}`,
      `Nova senha temporária: ${res.password}`,
    ];
    if (res.mustChangePassword) {
      lines.push("No próximo login o sistema solicitará a definição da sua senha pessoal.");
    }
    return lines.join("\n");
  };

  const handleCopyCredentials = async () => {
    if (!resetResult) return;
    try {
      await navigator.clipboard.writeText(buildMessageText(resetResult));
      setCopied(true);
      toast.success("Credenciais copiadas para a área de transferência.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar automaticamente. Selecione e copie manualmente.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("A nova senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setLoading(true);
    try {
      const data = await UserManagementService.resetUserPassword(user.tenant_user_id, {
        new_password: newPassword,
        must_change_password: mustChangePassword,
        revoke_sessions: revokeSessions,
      });

      setResetResult({
        fullName: data?.full_name || user.full_name,
        email: data?.email || user.email,
        password: newPassword,
        mustChangePassword: data?.must_change_password ?? mustChangePassword,
        sessionsRevoked: Number(data?.sessions_revoked || 0),
        isEmployee: user.role === "employee",
      });

      toast.success(`Senha de ${user.full_name} redefinida com sucesso.`);
      onSuccess?.();
    } catch (err: any) {
      const msg = err?.message || "Não foi possível resetar a senha do usuário.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-password-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <KeyRound size={20} />
            </div>
            <div>
              <h3
                id="reset-password-modal-title"
                className="text-base font-bold text-slate-900 font-display"
              >
                Resetar Senha de Usuário
              </h3>
              <p className="text-xs text-slate-500">
                Redefinição administrativa com criptografia Argon2id
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Corpo */}
        {resetResult ? (
          <div className="p-6 space-y-5">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-900">
                <p className="font-bold">Senha redefinida com sucesso!</p>
                <p className="text-xs text-emerald-700 mt-1">
                  A conta foi desbloqueada
                  {resetResult.sessionsRevoked > 0
                    ? ` e ${resetResult.sessionsRevoked} sessão(ões) ativa(s) foram encerradas.`
                    : "."}{" "}
                  Copie e envie as novas credenciais por canal seguro.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Usuário:</span>
                <span className="font-bold text-slate-900 text-right">{resetResult.fullName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">E-mail:</span>
                <span className="font-mono text-xs text-slate-800">{resetResult.email}</span>
              </div>
              <div className="flex justify-between items-center gap-2 pt-2 border-t border-slate-200">
                <span className="text-slate-500">Nova Senha:</span>
                <span className="font-mono font-bold text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-lg select-all">
                  {resetResult.password}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                <span>{copied ? "Credenciais Copiadas" : "Copiar Credenciais"}</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Identificação do usuário alvo */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{user.full_name}</p>
                <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate mt-0.5">
                  <Mail size={12} className="text-slate-400 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </p>
              </div>
              <span className="shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                {user.role_name}
              </span>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Nova senha */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Nova Senha (mín. 8 caracteres)
                </label>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-800 cursor-pointer"
                >
                  <Sparkles size={13} />
                  Gerar senha forte
                </button>
              </div>

              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Digite ou gere uma nova senha segura"
                  minLength={8}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  tabIndex={-1}
                  title={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Opções de segurança */}
            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mustChangePassword}
                  onChange={(e) => setMustChangePassword(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-xs text-slate-700">
                  <strong className="text-slate-900">Exigir troca de senha no próximo acesso</strong>
                  <span className="block text-slate-500">
                    Recomendado para senhas temporárias entregues pelo RH/TI.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={revokeSessions}
                  onChange={(e) => setRevokeSessions(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-xs text-slate-700">
                  <strong className="text-slate-900 flex items-center gap-1">
                    <LogOut size={12} className="text-rose-500" />
                    Encerrar sessões ativas do usuário
                  </strong>
                  <span className="block text-slate-500">
                    Desconecta imediatamente acessos em outros computadores ou celulares.
                  </span>
                </span>
              </label>
            </div>

            {/* Rodapé */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                disabled={loading}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading || newPassword.length < 8}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <KeyRound size={15} />
                <span>{loading ? "Redefinindo..." : "Confirmar Reset de Senha"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
