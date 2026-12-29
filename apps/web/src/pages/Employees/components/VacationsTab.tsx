import { useState, useEffect } from "react";
import { Plus, Calendar, AlertCircle, FileText, XCircle } from "lucide-react";
import { supabase } from "../../../lib/apiClient";
import { vacationService, type CancelVacationResult } from "../../../services/vacationService";
import { generateAvisoHTML, generateReciboHTML } from "../../../utils/vacationPrint";
import VacationWizard from "../../Vacations/Wizard";
import { CancelVacationModal } from "../../../components/vacations/CancelVacationModal";
import { toast } from 'sonner';
import { formatDate } from "../../../lib/dateUtils";

const PERIOD_STATUS_LABEL: Record<string, string> = {
  OPEN: "Adquirido",
  ACQUIRED: "Adquirido",
  IN_PROGRESS: "Em Andamento",
  PARTIALLY_TAKEN: "Gozo Parcial",
  CLOSED: "Concluído",
  COMPLETED: "Concluído",
  EXPIRED: "Vencido",
  FORFEITED: "Perdido (Afastamento)",
  DRAFT: "Rascunho",
};

const REQUEST_STATUS_LABEL: Record<string, string> = {
  REQUESTED: "Solicitado",
  PENDING_MANAGER: "Aguardando Líder",
  APPROVED_MANAGER: "Aprovado pelo Líder",
  REJECTED_MANAGER: "Recusado pelo Líder",
  APPROVED: "Aprovado",
  CALCULATED: "Calculado",
  PAID: "Pago",
  CANCELLED: "Cancelado",
};

interface VacationsTabProps {
  workerId: string | null;
  contract: any | null;
  workerData?: any | null;
  onSaved: () => void;
}

export default function VacationsTab({ workerId, contract, workerData, onSaved }: VacationsTabProps) {
  const [vestingPeriods, setVestingPeriods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedPeriodId, setExpandedPeriodId] = useState<string | null>(null);
  const [scheduleToCancel, setScheduleToCancel] = useState<any | null>(null);

  const handleVacationCancelled = async (result: CancelVacationResult) => {
    const parts = ["Férias canceladas com sucesso."];
    if (result.restoredDays > 0) {
      parts.push(`${result.restoredDays} dia(s) devolvido(s) ao saldo.`);
    }
    if (result.deletedVacationPayslips > 0) {
      parts.push("Holerite em folha de férias aberta removido para recálculo.");
    }
    toast.success(parts.join(" "));
    if (result.affectedMonthlyPeriods && result.affectedMonthlyPeriods.length > 0) {
      const comps = result.affectedMonthlyPeriods
        .map((m) => `${String(m.month).padStart(2, "0")}/${m.year}`)
        .join(", ");
      toast.warning(
        `A folha mensal ${comps} já estava calculada com estas férias. Recalcule-a antes de fechar.`
      );
    }
    await fetchVestingPeriods();
    onSaved();
  };

  useEffect(() => {
    if (contract?.id) {
      fetchVestingPeriods();
    } else {
      setLoading(false);
    }
  }, [contract]);

  const fetchVestingPeriods = async () => {
    try {
      setLoading(true);
      const periods = await vacationService.getVestingPeriodsByContract(contract.id);
      
      // Busca as solicitações de cada período
      const periodsWithRequests = await Promise.all(
        periods.map(async (p: any) => {
          const requests = await vacationService.getVacationRequestsByVestingPeriod(p.id);
          return { ...p, requests };
        })
      );
      
      setVestingPeriods(periodsWithRequests);
    } catch (error) {
      console.error("Erro ao buscar períodos aquisitivos:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePeriod = async () => {
    try {
      setLoading(true);
      const { data: userData } = await supabase.auth.getUser();
      const { data: tenantData } = await supabase
        .from("tenant_users")
        .select("tenant_id")
        .eq("user_id", userData.user?.id)
        .single();

      let start = new Date(contract.admission_date);
      if (vestingPeriods && vestingPeriods.length > 0) {
        // Encontra a maior data de fim
        const lastEnd = new Date(Math.max(...vestingPeriods.map(p => new Date(p.end_date).getTime())));
        start = new Date(lastEnd);
        start.setDate(start.getDate() + 1);
      }

      const end = new Date(start);
      end.setFullYear(end.getFullYear() + 1);
      end.setDate(end.getDate() - 1);

      const concStart = new Date(end);
      concStart.setDate(concStart.getDate() + 1);
      const concEnd = new Date(concStart);
      concEnd.setFullYear(concEnd.getFullYear() + 1);
      concEnd.setDate(concEnd.getDate() - 1);

      await vacationService.createVestingPeriod({
        tenant_id: tenantData?.tenant_id,
        contract_id: contract.id,
        start_date: start.toISOString().split("T")[0],
        end_date: end.toISOString().split("T")[0],
        concessive_start_date: concStart.toISOString().split("T")[0],
        concessive_end_date: concEnd.toISOString().split("T")[0],
        earned_days: 30,
        status: "ACQUIRED"
      });

      await fetchVestingPeriods();
    } catch (e: any) {
      toast.error("Erro ao gerar período: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrintDocument = (type: 'AVISO' | 'RECIBO', req: any, period: any) => {
    const startDate = new Date(req.start_date);
    const endDate = new Date(req.end_date);
    const emissionDate = new Date(startDate);
    emissionDate.setDate(emissionDate.getDate() - 30); // Aviso 30 dias antes
    const paymentDate = new Date(startDate);
    paymentDate.setDate(paymentDate.getDate() - 2); // Recibo 2 dias antes

    const formatDt = (d: Date) => d.toLocaleDateString('pt-BR');

    // Usar Razão Social (corporate_name) explicitamente e CNPJ (cnpj)
    const empresaName = contract?.companies?.corporate_name || 'EMPRESA PADRÃO';
    const workerName = workerData?.people?.social_name || workerData?.people?.full_name || 'COLABORADOR';
    
    // Tratamento forte para evitar cidade em branco
    let cidadeReal = '';
    if (contract?.companies?.city && contract.companies.city.trim() !== '') {
      cidadeReal = contract.companies.city.trim();
    }
    const cidade = cidadeReal || 'São Paulo';

    const documentData = {
      empresa: empresaName,
      cnpj: contract?.companies?.cnpj || '',
      endereco: contract?.companies?.address || '',
      cidade: cidade,
      bairro: contract?.companies?.neighborhood || '',
      cep: contract?.companies?.zip_code || '',
      
      empregado: workerName,
      ctps: workerData?.people?.ctps_number || '',
      registro: workerData?.matricula || '',
      centroCusto: contract?.departments?.name || '',
      funcao: contract?.positions?.title || '',
      bancoAgencia: '', // Pode ser preenchido caso implementem banking_data
      contaCorrente: '',
      salarioBase: contract?.base_salary || 0,
      
      paInicio: formatDt(new Date(period.start_date)),
      paFim: formatDt(new Date(period.end_date)),
      gozoInicio: formatDt(startDate),
      gozoFim: formatDt(endDate),
      gozoStartDateRaw: startDate.toISOString(),
      
      diasGozo: req.days_taken,
      diasAbono: req.cash_allowance_days || 0,
      
      dataEmissao: formatDt(emissionDate),
      dataPagamento: formatDt(paymentDate)
    };

    const htmlContent = type === 'AVISO' 
      ? generateAvisoHTML(documentData) 
      : generateReciboHTML(documentData);

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(htmlContent);
      printWindow.document.close();
    }
  };

  if (!workerId || !contract) {
    return (
      <div className="card p-8 text-center bg-slate-50 border-dashed">
        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="text-slate-400" size={24} />
        </div>
        <h3 className="text-lg font-medium text-slate-900 mb-1">
          Nenhum contrato ativo
        </h3>
        <p className="text-slate-500 max-w-md mx-auto">
          Para gerenciar férias, é necessário que o empregado tenha um contrato vinculado.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">Períodos Aquisitivos</h2>
          <p className="text-sm text-slate-500">Histórico de direitos a férias do empregado.</p>
        </div>
        <button 
          onClick={handleCreatePeriod}
          disabled={loading}
          className="btn btn-primary flex items-center gap-2"
        >
          <Plus size={18} />
          <span>Novo Período</span>
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-8">
          <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : vestingPeriods.length === 0 ? (
        <div className="card p-12 text-center bg-slate-50 border-dashed">
          <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center mx-auto mb-4">
            <Calendar className="text-slate-400" size={24} />
          </div>
          <h3 className="text-lg font-medium text-slate-900 mb-2">
            Nenhum período aquisitivo
          </h3>
          <p className="text-slate-500">
            Este contrato ainda não possui períodos aquisitivos registrados.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {vestingPeriods.map((period) => {
            const earned = Number(period.earned_days ?? period.days_accrued ?? 30);
            const taken = Number(period.taken_days ?? period.days_taken ?? 0);
            const lost = Number(period.lost_days ?? 0);
            const balance = Math.max(0, earned - taken - lost);
            const periodStatusLabel = PERIOD_STATUS_LABEL[period.status] || period.status;

            return (
            <div key={period.id} className="card p-5 border-l-4 border-l-primary-500 hover:shadow-md transition-shadow">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold text-slate-800">
                    Período Aquisitivo: {formatDate(period.start_date || period.acquisition_start)} a {formatDate(period.end_date || period.acquisition_end)}
                  </h3>
                  <div className="flex gap-4 mt-2 text-sm text-slate-600">
                    <div>
                      <span className="font-medium">Direito:</span> {earned} dias
                    </div>
                    <div>
                      <span className="font-medium">Gozados:</span> {taken} dias
                    </div>
                    <div>
                      <span className="font-medium">Saldo:</span> {balance} dias
                    </div>
                  </div>
                </div>
                <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                  period.status === 'ACQUIRED' || period.status === 'OPEN' ? 'bg-green-100 text-green-700' :
                  period.status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-700' :
                  period.status === 'COMPLETED' || period.status === 'CLOSED' ? 'bg-slate-100 text-slate-700' :
                  'bg-yellow-100 text-yellow-700'
                }`}>
                  {periodStatusLabel}
                </span>
              </div>
              
              <div className="mt-4 pt-4 border-t border-slate-100">
                {/* Lista de Férias Agendadas */}
                {period.requests && period.requests.length > 0 && (
                  <div className="mb-4 space-y-3">
                    <h4 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">Férias Programadas / Gozadas</h4>
                    {period.requests.map((req: any) => {
                      const isCancelled = req.status === 'CANCELLED';
                      const reqDays = Number(req.days_taken ?? req.days_count ?? 0);
                      const reqAbono = Number(req.cash_allowance_days ?? req.sell_days_count ?? 0);
                      const reqLabel = REQUEST_STATUS_LABEL[req.status] || req.status;

                      return (
                      <div key={req.id} className={`border rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isCancelled ? 'bg-slate-50/70 border-slate-200 opacity-80' : 'bg-slate-50 border-slate-200'}`}>
                        <div>
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className={`font-semibold ${isCancelled ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
                              {formatDate(req.start_date)} a {formatDate(req.end_date)}
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                              isCancelled
                                ? 'bg-rose-100 text-rose-700'
                                : ['APPROVED', 'CALCULATED', 'PAID'].includes(req.status)
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-blue-100 text-blue-700'
                            }`}>
                              {reqLabel}
                            </span>
                          </div>
                          <div className="text-sm text-slate-600 flex flex-wrap gap-4">
                            <span><strong className="font-medium text-slate-700">Gozo:</strong> {reqDays} dias</span>
                            {reqAbono > 0 && (
                              <span><strong className="font-medium text-slate-700">Abono:</strong> {reqAbono} dias</span>
                            )}
                            {(req.advance_13th_salary || req.wants_thirteenth_advance) && (
                              <span className="text-primary-600 font-medium">C/ Adiant. 13º</span>
                            )}
                          </div>
                          {isCancelled && req.cancellation_reason && (
                            <p className="text-xs text-rose-600 mt-1">
                              Motivo do cancelamento: {req.cancellation_reason}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap sm:flex-col items-end gap-2">
                          {!isCancelled && (
                            <>
                              <button 
                                className="text-sm flex items-center gap-1.5 text-primary-600 hover:text-primary-700 font-medium transition-colors cursor-pointer" 
                                onClick={() => handlePrintDocument('AVISO', { ...req, days_taken: reqDays, cash_allowance_days: reqAbono }, period)}
                              >
                                <FileText size={16} /> Ver Aviso
                              </button>
                              <button 
                                className="text-sm flex items-center gap-1.5 text-primary-600 hover:text-primary-700 font-medium transition-colors cursor-pointer" 
                                onClick={() => handlePrintDocument('RECIBO', { ...req, days_taken: reqDays, cash_allowance_days: reqAbono }, period)}
                              >
                                <FileText size={16} /> Ver Recibo
                              </button>
                              <button
                                type="button"
                                onClick={() => setScheduleToCancel({
                                  ...req,
                                  days_taken: reqDays,
                                  cash_allowance_days: reqAbono,
                                  employeeName: workerData?.people?.social_name || workerData?.people?.full_name || 'Colaborador',
                                })}
                                className="text-xs flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition-colors cursor-pointer"
                              >
                                <XCircle size={14} /> Cancelar Férias
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}

                {expandedPeriodId === period.id ? (
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 mt-2">
                    <h4 className="text-base font-semibold text-slate-800 mb-4 pb-2 border-b border-slate-200">
                      Agendar Férias
                    </h4>
                    <VacationWizard 
                      inline 
                      preselectedPeriodId={period.id}
                      onSaved={() => {
                        setExpandedPeriodId(null);
                        fetchVestingPeriods();
                        onSaved();
                      }}
                      onCancel={() => setExpandedPeriodId(null)}
                    />
                  </div>
                ) : (
                  (balance > 0) && (
                    <button 
                      onClick={() => setExpandedPeriodId(period.id)}
                      className="text-sm font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={16} />
                      Agendar Férias
                    </button>
                  )
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}

      <CancelVacationModal
        isOpen={Boolean(scheduleToCancel)}
        schedule={scheduleToCancel}
        onClose={() => setScheduleToCancel(null)}
        onCancelled={handleVacationCancelled}
      />
    </div>
  );
}
