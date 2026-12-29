import { useState, useEffect } from "react";
import {
  Search,
  Plus,
  CheckCircle,
  AlertCircle,
  Clock,
  Loader2,
  CalendarSync,
  FileText,
  XCircle,
  RotateCcw,
  Check,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../../lib/apiClient";
import { formatDate } from "../../lib/dateUtils";
import { vacationService, type CancelVacationResult } from "../../services/vacationService";
import { useCompany } from "../../contexts/CompanyContext";
import { useAuth } from "../../contexts/AuthContext";
import { CancelVacationModal } from "../../components/vacations/CancelVacationModal";
import { toast } from 'sonner';

interface VacationVesting {
  id: string;
  start_date: string;
  end_date: string;
  concessive_end_date: string;
  earned_days: number;
  taken_days: number;
  status: string;
  employment_contracts: {
    workers: {
      people: {
        full_name: string;
      };
    } | null;
  } | null;
}

interface VacationRequest {
  id: string;
  vesting_period_id?: string;
  vacation_period_id?: string;
  start_date: string;
  end_date: string;
  days_taken: number;
  cash_allowance_days: number;
  status: string;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  vacation_vesting_periods: {
    employment_contracts: {
      workers: {
        people: {
          full_name: string;
        };
      } | null;
    } | null;
  } | null;
}

export default function VacationsList() {
  const navigate = useNavigate();
  const { selectedCompanyId } = useCompany();
  const { hasPermission } = useAuth();
  const canManageVacations = hasPermission("manage_vacations");
  const [searchTerm, setSearchTerm] = useState("");
  const [vacations, setVacations] = useState<VacationVesting[]>([]);
  const [requests, setRequests] = useState<VacationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [requestFilter, setRequestFilter] = useState<"ALL" | "ACTIVE" | "CANCELLED">("ALL");
  const [scheduleToCancel, setScheduleToCancel] = useState<(VacationRequest & { employeeName?: string }) | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);
  const [activeTab, setActiveTab] = useState<"aquisitivos" | "programadas">(
    "aquisitivos",
  );

  useEffect(() => {
    fetchVacations();
  }, [activeTab, selectedCompanyId]);

  const fetchVacations = async () => {
    setLoading(true);
    try {
      if (activeTab === "aquisitivos") {
        const data = await vacationService.getEnrichedVestingPeriods();
        setVacations(data as any);
      } else {
        const data = await vacationService.getEnrichedRequests();
        setRequests(data as any);
      }
    } catch (error) {
      console.error("Erro ao buscar férias:", error);
    } finally {
      setLoading(false);
    }
  };

  const generateVestingPeriods = async () => {
    setGenerating(true);
    try {
      const response = await apiClient.post<{ success: boolean; generatedCount: number; error?: string }>(
        "/api/v1/vacations/periods/generate",
        { companyId: selectedCompanyId || undefined }
      );
      if (!response.success) {
        throw new Error(response.error || "Falha ao gerar períodos aquisitivos.");
      }
      const count = response.generatedCount ?? 0;
      toast.success(
        `Processamento concluído. ${count} novos períodos aquisitivos gerados.`,
      );
      await fetchVacations();
    } catch (e: any) {
      console.error(e);
      toast.error(`Erro ao gerar períodos: ${e.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "IN_PROGRESS":
        return (
          <span className="badge-info">
            <Clock size={12} /> Em Andamento
          </span>
        );
      case "OPEN":
      case "ACQUIRED":
        return (
          <span className="badge-success">
            <CheckCircle size={12} /> Adquirido
          </span>
        );
      case "PARTIALLY_TAKEN":
        return (
          <span className="badge-warning">
            <Clock size={12} /> Gozo Parcial
          </span>
        );
      case "CLOSED":
      case "COMPLETED":
        return <span className="badge-neutral">Concluído</span>;
      case "EXPIRED":
        return (
          <span className="badge-danger">
            <AlertCircle size={12} /> Vencido
          </span>
        );
      case "REQUESTED":
        return (
          <span className="badge-info">
            <Clock size={12} /> Solicitado
          </span>
        );
      case "PENDING_MANAGER":
        return (
          <span className="badge-warning">
            <Clock size={12} /> Aguard. Líder
          </span>
        );
      case "APPROVED_MANAGER":
        return (
          <span className="badge-info">
            <CheckCircle size={12} /> Aprov. Líder
          </span>
        );
      case "APPROVED":
      case "APPROVED_DP":
        return (
          <span className="badge-success">
            <CheckCircle size={12} /> Aprovado
          </span>
        );
      case "CALCULATED":
        return (
          <span className="badge-success">
            <CheckCircle size={12} /> Calculado
          </span>
        );
      case "PAID":
        return (
          <span className="badge-success">
            <CheckCircle size={12} /> Pago
          </span>
        );
      case "REJECTED_MANAGER":
        return (
          <span className="badge-danger">
            <XCircle size={12} /> Recusado
          </span>
        );
      case "CANCELLED":
        return (
          <span className="badge-danger">
            <XCircle size={12} /> Cancelado
          </span>
        );
      default:
        return <span className="badge-neutral">{status}</span>;
    }
  };

  const handleApproveSchedule = async (scheduleId: string) => {
    setApprovingId(scheduleId);
    try {
      await vacationService.updateScheduleStatus(scheduleId, "APPROVED");
      toast.success("Férias aprovadas com sucesso.");
      await fetchVacations();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao aprovar férias.");
    } finally {
      setApprovingId(null);
    }
  };

  const handleVacationCancelled = async (result: CancelVacationResult) => {
    const parts: string[] = ["Férias canceladas com sucesso."];
    if (result.restoredDays > 0) {
      parts.push(`${result.restoredDays} dia(s) devolvido(s) ao período aquisitivo.`);
    }
    if (result.deletedVacationPayslips > 0) {
      parts.push("Holerite da folha de férias aberta removido para permitir novo cálculo.");
    }
    toast.success(parts.join(" "));

    if (result.affectedMonthlyPeriods && result.affectedMonthlyPeriods.length > 0) {
      const comps = result.affectedMonthlyPeriods
        .map((m) => `${String(m.month).padStart(2, "0")}/${m.year}`)
        .join(", ");
      toast.warning(
        `Atenção: a(s) folha(s) mensal(is) ${comps} já havia(m) sido calculada(s) com estas férias. Recalcule-a(s) antes de fechar.`
      );
    }
    await fetchVacations();
  };

  const filteredVacations = vacations.filter((vac) => {
    const contract = vac.employment_contracts as any;
    if (selectedCompanyId && contract?.company_id !== selectedCompanyId) return false;
    const name = contract?.workers?.people?.full_name || "";
    return name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const paginatedVacations = filteredVacations.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const filteredRequests = requests.filter((req) => {
    const contract = req.vacation_vesting_periods?.employment_contracts as any;
    if (selectedCompanyId && contract?.company_id !== selectedCompanyId) return false;
    if (requestFilter === "ACTIVE" && req.status === "CANCELLED") return false;
    if (requestFilter === "CANCELLED" && req.status !== "CANCELLED") return false;
    const name = contract?.workers?.people?.full_name || "";
    return name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">
            Gestão de Férias
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Acompanhe os períodos aquisitivos e evite pagamentos em dobro
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={generateVestingPeriods}
            disabled={generating}
            className="btn-secondary"
          >
            {generating ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <CalendarSync size={18} />
            )}
            <span>Gerar Períodos</span>
          </button>
          <button
            onClick={() => navigate("/ferias/novo")}
            className="btn-primary"
          >
            <Plus size={18} />
            <span>Programar Férias</span>
          </button>
        </div>
      </div>

      <div className="flex space-x-1 border-b border-slate-200 mb-6">
        <button
          onClick={() => setActiveTab("aquisitivos")}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-t-sm transition-colors ${activeTab === "aquisitivos" ? "bg-white shadow-[0_-2px_0_0_#0ea5e9] text-primary-700 border-t border-l border-r border-slate-200" : "text-slate-600 hover:bg-slate-100 border border-transparent"}`}
        >
          <CalendarSync size={16} /> Períodos Aquisitivos
        </button>
        <button
          onClick={() => setActiveTab("programadas")}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-t-sm transition-colors ${activeTab === "programadas" ? "bg-white shadow-[0_-2px_0_0_#0ea5e9] text-primary-700 border-t border-l border-r border-slate-200" : "text-slate-600 hover:bg-slate-100 border border-transparent"}`}
        >
          <FileText size={16} /> Férias Programadas
        </button>
      </div>

      <div className="panel p-4 border-b-0 rounded-b-none flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-slate-400" />
          </div>
          <input
            type="text"
            placeholder="Buscar por colaborador..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {activeTab === "programadas" && (
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg self-start sm:self-auto">
            {(
              [
                { id: "ALL", label: "Todas" },
                { id: "ACTIVE", label: "Ativas" },
                { id: "CANCELLED", label: "Canceladas" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRequestFilter(opt.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  requestFilter === opt.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="panel rounded-t-none overflow-x-auto shadow-sm min-h-[300px]">
        <table className="w-full text-left border-collapse">
          <thead>
            {activeTab === "aquisitivos" ? (
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                <th className="px-6 py-4">Colaborador / Período Aquisitivo</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Dias (Adquiridos / Gozados)</th>
                <th className="px-6 py-4">Data Limite Concessiva</th>
              </tr>
            ) : (
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                <th className="px-6 py-4">Colaborador</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Dias de Gozo</th>
                <th className="px-6 py-4">Data de Início</th>
                <th className="px-6 py-4">Data de Retorno</th>
                {canManageVacations && <th className="px-6 py-4 text-right">Ações</th>}
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={canManageVacations ? 6 : 5}
                  className="px-6 py-12 text-center text-slate-500"
                >
                  <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary-500 mb-2" />
                  Carregando...
                </td>
              </tr>
            ) : activeTab === "aquisitivos" ? (
              filteredVacations.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-slate-500 font-bold"
                  >
                    Nenhum período aquisitivo encontrado.
                  </td>
                </tr>
              ) : (
                paginatedVacations.map((vac) => {
                  const name =
                    vac.employment_contracts?.workers?.people?.full_name ||
                    "Desconhecido";
                  const periodStart = vac.start_date
                    ? new Date(vac.start_date).getFullYear()
                    : "";
                  const periodEnd = vac.end_date
                    ? new Date(vac.end_date).getFullYear()
                    : "";

                  const limitDate = new Date(vac.concessive_end_date);
                  const isNearLimit =
                    (limitDate.getTime() - new Date().getTime()) /
                      (1000 * 3600 * 24) <
                    60;

                  return (
                    <tr
                      key={vac.id}
                      className="hover:bg-slate-50 transition-colors group"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 font-bold border border-amber-100 uppercase">
                            {name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 font-display">
                              {name}
                            </p>
                            <p className="text-[10px] uppercase tracking-widest text-slate-500 mt-1 font-bold">
                              Período: {periodStart}/{periodEnd}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(vac.status)}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-slate-700">
                          {vac.taken_days}
                        </span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-500 font-medium">
                          {vac.earned_days} dias
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`font-bold ${isNearLimit ? "text-rose-600" : "text-slate-700"}`}
                        >
                          {limitDate.toLocaleDateString("pt-BR")}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )
            ) : filteredRequests.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-6 py-12 text-center text-slate-500 font-bold"
                >
                  Nenhuma programação de férias encontrada.
                </td>
              </tr>
            ) : (
              filteredRequests.map((req) => {
                const name =
                  req.vacation_vesting_periods?.employment_contracts?.workers
                    ?.people?.full_name || "Desconhecido";
                const getLocal = (d: string) => formatDate(d);
                const isCancelled = req.status === "CANCELLED";
                const canApprove = ["REQUESTED", "PENDING_MANAGER", "APPROVED_MANAGER"].includes(req.status);
                const periodId = req.vesting_period_id || req.vacation_period_id;

                return (
                  <tr
                    key={req.id}
                    className={`transition-colors group ${
                      isCancelled ? "bg-slate-50/70 opacity-80" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold border uppercase shrink-0 ${
                            isCancelled
                              ? "bg-slate-100 text-slate-500 border-slate-200"
                              : "bg-emerald-50 text-emerald-600 border-emerald-100"
                          }`}
                        >
                          {name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className={`font-bold font-display ${isCancelled ? "text-slate-500 line-through" : "text-slate-900"}`}>
                            {name}
                          </p>
                          {req.cash_allowance_days > 0 && (
                            <p className="text-[10px] uppercase tracking-widest text-amber-600 mt-0.5 font-bold">
                              Vendeu {req.cash_allowance_days} dias (Abono)
                            </p>
                          )}
                          {isCancelled && req.cancellation_reason && (
                            <p className="text-xs text-rose-600 mt-0.5 truncate max-w-xs" title={req.cancellation_reason}>
                              Motivo: {req.cancellation_reason}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">{getStatusBadge(req.status)}</td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700">
                        {req.days_taken} dias
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700">
                        {getLocal(req.start_date)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700">
                        {getLocal(req.end_date)}
                      </span>
                    </td>
                    {canManageVacations && (
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => handleApproveSchedule(req.id)}
                              disabled={approvingId === req.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                            >
                              {approvingId === req.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Check size={13} />
                              )}
                              Aprovar
                            </button>
                          )}
                          {!isCancelled ? (
                            <button
                              type="button"
                              onClick={() => setScheduleToCancel({ ...req, employeeName: name })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                            >
                              <XCircle size={13} />
                              Cancelar Férias
                            </button>
                          ) : (
                            periodId && (
                              <button
                                type="button"
                                onClick={() => navigate(`/ferias/novo?periodId=${periodId}`)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-primary-700 bg-primary-50 hover:bg-primary-100 border border-primary-200 transition-colors cursor-pointer"
                              >
                                <RotateCcw size={13} />
                                Reprogramar
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <CancelVacationModal
        isOpen={Boolean(scheduleToCancel)}
        schedule={scheduleToCancel}
        onClose={() => setScheduleToCancel(null)}
        onCancelled={handleVacationCancelled}
      />
    </div>
  );
}
