import { Building2, RefreshCw, LogOut, ShieldAlert } from "lucide-react";
import { useCompany } from "../contexts/CompanyContext";
import { useAuth } from "../contexts/AuthContext";

export function PendingCompanyAssignment() {
  const { refreshCompanies, loading } = useCompany();
  const { user, signOut } = useAuth();

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-lg w-full p-8 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto border border-amber-100 shadow-sm">
          <ShieldAlert size={32} />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-slate-900 font-display">
            Acesso Pendente de Configuração
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Olá, <strong className="text-slate-900">{user?.full_name || user?.email}</strong>. Seu cadastro está ativo no coupleRH, porém você ainda não possui nenhuma empresa ou filial vinculada ao seu perfil.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 text-left space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Building2 size={16} className="text-primary-600 shrink-0" />
            <span>Como liberar o seu acesso?</span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Solicite ao seu <strong>Gestor de RH</strong> ou ao <strong>Super Administrador</strong> a atribuição das empresas em que você atua. Assim que o acesso for concedido, clique no botão abaixo para carregar seu ambiente de trabalho.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={() => refreshCompanies()}
            disabled={loading}
            className="flex-1 py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            {loading ? "Verificando..." : "Verificar Acesso Novamente"}
          </button>
          <button
            onClick={() => signOut()}
            className="py-2.5 px-4 border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut size={14} />
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}
