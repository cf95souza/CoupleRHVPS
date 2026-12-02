import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Play,
  Calculator,
  Loader2,
  Calendar,
  FileText,
  CheckCircle2,
  DollarSign,
  Users,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  X,
  Trash2,
  ShieldCheck,
  TrendingUp,
  SlidersHorizontal,
  Search,
} from "lucide-react";
import { supabase, apiClient } from "../../lib/apiClient";
import { useCompany } from "../../contexts/CompanyContext";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from 'sonner';
import { confirmDialog } from '../../components/ConfirmDialogProvider';
import { promptDialog } from '../../components/PromptDialogProvider';
import { PrePayrollAuditModal } from "../../components/payroll/PrePayrollAuditModal";
import {
  formatPayrollPeriodStatus,
  formatPayrollPeriodType,
} from "../../utils/payrollLabels";
import { PayrollComparisonModal } from "../../components/payroll/PayrollComparisonModal";
import { PayrollClosureModal } from "../../components/payroll/PayrollClosureModal";
import { PayrollReopenModal } from "../../components/payroll/PayrollReopenModal";
import { PayrollObligationsModal } from "../../components/payroll/PayrollObligationsModal";
import { PayrollWhatIfModal } from "../../components/payroll/PayrollWhatIfModal";

interface PayrollPeriod {
  id: string;
  tenant_id?: string;
  month: number;
  year: number;
  type: string;
  status: string;
  processing_date: string;
  payment_date?: string;
  irrf_regime?: 'CASH' | 'COMPETENCE';
  current_version?: number;
  closed_at?: string;
}

interface Payslip {
  id: string;
  contract_id: string;
  company_id: string;
  employee_name: string;
  version?: number;
  total_earnings: number;
  total_deductions: number;
  net_salary: number;
  base_inss?: number;
  base_irrf?: number;
  base_fgts?: number;
  fgts_month?: number;
  items?: PayslipItem[];
}

interface PayslipItem {
  id: string;
  rubric_code?: string;
  rubric_name: string;
  reference: string;
  amount: number;
  type: string;
}

interface MemoryCalcItem {
  id: string;
  step_name: string;
  base_value: number;
  quantity_used: number;
  percentage_used: number;
  parsed_formula: string;
  result_value: number;
  origin: string;
  engine_version: string;
}

interface AlimonySplitItem {
  id: string;
  beneficiary_name: string;
  beneficiary_cpf: string | null;
  court_process_number: string | null;
  calculation_basis: string;
  percentage_applied: number | null;
  base_amount: number;
  amount: number;
  irrf_converged: number;
  solver_iterations: number;
  payment_method: string;
  payment_details?: {
    pix_key_type?: string | null;
    pix_key?: string | null;
    bank_code?: string | null;
    bank_agency?: string | null;
    bank_account?: string | null;
  };
}

export default function () {
  const { selectedCompanyId } = useCompany();
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [activePeriod, setActivePeriod] = useState<PayrollPeriod | null>(null);
  const [payslips, setPayslips] = useState<Payslip[]>([]);

  const [loadingPeriods, setLoadingPeriods] = useState(true);
  const [loadingPayslips, setLoadingPayslips] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [expandedPayslip, setExpandedPayslip] = useState<string | null>(null);
  
  const [memoryData, setMemoryData] = useState<Record<string, MemoryCalcItem[]>>({});
  const [loadingMemory, setLoadingMemory] = useState<Record<string, boolean>>({});
  const [showMemory, setShowMemory] = useState<Record<string, boolean>>({});
  const [alimonySplits, setAlimonySplits] = useState<Record<string, AlimonySplitItem[]>>({});

  // Folha Complementar
  const [showComplementModal, setShowComplementModal] = useState(false);
  const [selectedParentPeriodId, setSelectedParentPeriodId] = useState("");
  const [complementReason, setComplementReason] = useState("");
  
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();
  
  const [showNewPeriodModal, setShowNewPeriodModal] = useState(false);
  const [newPeriodMonth, setNewPeriodMonth] = useState(currentMonth);
  const [newPeriodYear, setNewPeriodYear] = useState(currentYear);
  const [newPeriodType, setNewPeriodType] = useState("MONTHLY");
  const [newPeriodPaymentDate, setNewPeriodPaymentDate] = useState("");
  const [newPeriodIrrfRegime, setNewPeriodIrrfRegime] = useState<"CASH" | "COMPETENCE">("CASH");

  // Filtros e agrupamento escalável de Competências (Ano / Mês / Status + Accordions)
  const [filterYear, setFilterYear] = useState<string>("ALL");
  const [filterMonth, setFilterMonth] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [expandedMonthKeys, setExpandedMonthKeys] = useState<Record<string, boolean>>({});
  const [payslipSearch, setPayslipSearch] = useState<string>("");

  // Auditoria de Pré-folha
  const [showAuditModal, setShowAuditModal] = useState(false);

  // Comparativo Mês a Mês
  const [showComparisonModal, setShowComparisonModal] = useState(false);

  // Fechamento e Reabertura
  const [showClosureModal, setShowClosureModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);

  // Guias, Provisões, Contabilidade e CNAB
  const [showObligationsModal, setShowObligationsModal] = useState(false);

  // Simulador What-If & Progresso de Lotes (FOLHA-01)
  const [showWhatIfModal, setShowWhatIfModal] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    jobId: string;
    processed: number;
    total: number;
    pct: number;
  } | null>(null);
  const pollTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimeoutRef.current !== null) {
        window.clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
    };
  }, []);



  useEffect(() => {
    fetchPeriods();
  }, [selectedCompanyId]);

  const fetchPeriods = async () => {
    setLoadingPeriods(true);
    const { data: userData } = await supabase.auth.getUser();
    const { data: tenantData } = await supabase
      .from("tenant_users")
      .select("tenant_id")
      .eq("user_id", userData.user?.id)
      .single();

    if (tenantData) {
      // Não recria automaticamente competências do mês corrente ao carregar ou excluir:
      // o DP decide explicitamente qual mês/tipo abrir (ex.: ainda fechando Novembro em Dezembro).
      let query = supabase
        .from("payroll_periods")
        .select("*")
        .eq("tenant_id", tenantData.tenant_id);
        
      if (selectedCompanyId) {
        query = query.eq("company_id", selectedCompanyId);
      }

      const { data } = await query
        .order("year", { ascending: false })
        .order("month", { ascending: false })
        .order("type", { ascending: true });

      if (data) {
        // Filtra para esconder Folhas de Férias futuras que poluem a tela do usuário hoje
        const todayMonth = new Date().getMonth() + 1;
        const todayYear = new Date().getFullYear();
        
        const filteredData = data.filter((p: any) => {
          if (p.type === 'VACATION') {
            if (p.year > todayYear) return false;
            if (p.year === todayYear && p.month > todayMonth) return false;
          }
          return true;
        }) as PayrollPeriod[];

        setPeriods(filteredData);

        // Inicializa expansão dos 2 meses mais recentes para manter o painel limpo e legível
        setExpandedMonthKeys((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const initial: Record<string, boolean> = {};
          const uniqueKeys = Array.from(new Set(filteredData.map((p) => `${p.year}-${String(p.month).padStart(2, '0')}`)));
          uniqueKeys.slice(0, 2).forEach((k) => {
            initial[k] = true;
          });
          return initial;
        });

        if (filteredData.length === 0) {
          setActivePeriod(null);
          setPayslips([]);
        } else if (!activePeriod) {
          selectPeriod(filteredData[0]);
        } else {
          const updatedActive = filteredData.find((p) => p.id === activePeriod.id);
          if (updatedActive) selectPeriod(updatedActive);
          else selectPeriod(filteredData[0]);
        }
      }
    }
    setLoadingPeriods(false);
  };

  const createCustomPeriod = async () => {
    if (!selectedCompanyId) return;
    try {
      const res = await apiClient.post<{ success?: boolean; data?: PayrollPeriod }>('/api/v1/payroll/periods', {
        company_id: selectedCompanyId,
        month: newPeriodMonth,
        year: newPeriodYear,
        type: newPeriodType,
        payment_date: newPeriodPaymentDate || null,
        irrf_regime: newPeriodIrrfRegime,
      });
      const created = res?.data;
      setShowNewPeriodModal(false);
      setNewPeriodPaymentDate("");
      if (created?.id) {
        const key = `${created.year}-${String(created.month).padStart(2, '0')}`;
        setExpandedMonthKeys((prev) => ({ ...prev, [key]: true }));
        setFilterYear("ALL");
        setFilterMonth("ALL");
        setFilterStatus("ALL");
        setActivePeriod(created);
      }
      toast.success('Competência criada com sucesso.');
      await fetchPeriods();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao criar competência.');
    }
  };

  const openNewPeriodWithType = (type: string) => {
    setNewPeriodType(type);
    if (activePeriod) {
      setNewPeriodMonth(activePeriod.month);
      setNewPeriodYear(activePeriod.year);
    } else {
      setNewPeriodMonth(currentMonth);
      setNewPeriodYear(currentYear);
    }
    setNewPeriodPaymentDate("");
    setShowNewPeriodModal(true);
  };

  const createComplementaryPeriod = async () => {
    if (!selectedParentPeriodId || !complementReason) {
      toast.error("Selecione a folha origem e preencha a justificativa.");
      return;
    }
    if (!selectedCompanyId) return;
    try {
      await apiClient.post('/api/v1/payroll/periods', {
        company_id: selectedCompanyId,
        month: currentMonth,
        year: currentYear,
        type: 'COMPLEMENTARY',
        irrf_regime: 'CASH',
        parent_period_id: selectedParentPeriodId,
        complement_reason: complementReason,
      });
      setShowComplementModal(false);
      setComplementReason("");
      setSelectedParentPeriodId("");
      fetchPeriods();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao criar folha complementar.');
    }
  };

  const updateActivePeriodPaymentDate = async (newDate: string) => {
    if (!activePeriod || !newDate || activePeriod.status === 'CLOSED') return;
    try {
      const res = await apiClient.patch<{ success: boolean; data: PayrollPeriod }>(
        `/api/v1/payroll/periods/${activePeriod.id}`,
        { payment_date: newDate }
      );
      if (res?.data) {
        setActivePeriod(res.data);
        setPeriods((prev) => prev.map((p) => (p.id === res.data.id ? res.data : p)));
        toast.success('Data de pagamento (Regime de Caixa) atualizada.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao atualizar data de pagamento.');
    }
  };

  const selectPeriod = async (period: PayrollPeriod) => {
    setActivePeriod(period);
    fetchPayslips(period.id);
  };

  const fetchPayslips = async (periodId: string) => {
    setLoadingPayslips(true);

    // Fetch payslips with employee details
    const { data, error } = await supabase
      .from("payslips")
      .select(
        `
        id, contract_id, total_earnings, total_deductions, net_salary,
        base_inss, base_irrf, base_fgts, fgts_month,
        employment_contracts (
          company_id,
          workers (
            people (
              full_name
            )
          )
        )
      `,
      )
      .eq("period_id", periodId);

    if (error) {
      console.error("Erro ao buscar holerites:", error);
    }

    if (data && !error) {
      const formatted = data.map((p: any) => {
        const fullName =
          p.employment_contracts?.workers?.people?.full_name || "Desconhecido";
        return {
          id: p.id,
          contract_id: p.contract_id,
          company_id: p.employment_contracts?.company_id,
          employee_name: fullName,
          version: p.version || 1,
          total_earnings: p.total_earnings,
          total_deductions: p.total_deductions,
          net_salary: p.net_salary,
          base_inss: p.base_inss,
          base_irrf: p.base_irrf,
          base_fgts: p.base_fgts,
          fgts_month: p.fgts_month,
        };
      });
      setPayslips(formatted);
    }
    setLoadingPayslips(false);
  };

  const deletePeriod = async () => {
    if (!activePeriod) return;

    // 1. Trava obrigatória para folha fechada/paga
    if (activePeriod.status === 'CLOSED' || activePeriod.status === 'PAID') {
      toast.error("Não é possível excluir uma folha fechada ou paga. Reabra a competência com auditoria antes de alterar.");
      return;
    }

    // 2. Trava para folha em processamento ativo
    if (activePeriod.status === 'CALCULATING' || activePeriod.status === 'PROCESSING') {
      toast.error("Aguarde o término do processamento antes de excluir esta competência.");
      return;
    }

    // 3. Verificação real no banco se já existem holerites ou cálculo gerado
    let existingPayslipsCount = payslips.length;
    try {
      const { data: periodPayslips } = await supabase
        .from('payslips')
        .select('id')
        .eq('period_id', activePeriod.id);
      if (Array.isArray(periodPayslips)) {
        existingPayslipsCount = periodPayslips.length;
      }
    } catch {
      // Fallback para contagem local
    }

    const isCalculatedOrHasPayslips =
      ['CALCULATED', 'CONFERENCE', 'APPROVED', 'REOPENED'].includes(activePeriod.status) ||
      Boolean(activePeriod.processing_date) ||
      existingPayslipsCount > 0;

    const periodTitle = `${getMonthName(activePeriod.month)}/${activePeriod.year} — ${formatPayrollPeriodType(activePeriod.type)}`;
    const confirmMessage = isCalculatedOrHasPayslips
      ? `ATENÇÃO: A folha "${periodTitle}" já foi calculada (status: ${formatPayrollPeriodStatus(activePeriod.status)} | ${existingPayslipsCount} holerite(s) gerado(s)).\n\nAo confirmar, todos os holerites, eventos vinculados e memórias de cálculo desta competência serão excluídos permanentemente.\n\nDeseja realmente excluir esta folha?`
      : `Deseja excluir a competência "${periodTitle}" (${formatPayrollPeriodStatus(activePeriod.status)}, sem holerites gerados)?`;

    if (!await confirmDialog(confirmMessage)) return;

    setProcessing(true);
    try {
      const deletingId = activePeriod.id;
      const { error } = await supabase
        .from('payroll_periods')
        .delete()
        .eq('id', deletingId);

      if (error) throw error;

      toast.success(`Competência ${periodTitle} excluída com sucesso.`);
      setActivePeriod(null);
      setPayslips([]);
      setPeriods((prev) => prev.filter((p) => p.id !== deletingId));
      await fetchPeriods();
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao excluir folha: " + (err?.message || 'Falha inesperada'));
    } finally {
      setProcessing(false);
    }
  };

  const processPayroll = async () => {
    if (!activePeriod) return;
    setProcessing(true);
    setBatchProgress({ jobId: '', processed: 0, total: 0, pct: 5 });

    const pollBatchJob = async (jobId: string, periodId: string): Promise<void> => {
      const res = await apiClient.get<{ success: boolean; job: any }>(`/api/v1/payroll/jobs/${jobId}`);
      const job = res?.job;
      if (!job) {
        throw new Error('Job de processamento não encontrado.');
      }

      setBatchProgress({
        jobId,
        processed: Number(job.processed_contracts || 0),
        total: Number(job.total_contracts || 0),
        pct: Number(job.progress_pct || 0),
      });

      if (job.status === 'COMPLETED') {
        setBatchProgress(null);
        await fetchPeriods();
        await fetchPayslips(periodId);
        toast.success(`Folha calculada em lote (${job.processed_contracts || 0} contratos).`);
        setProcessing(false);
        return;
      }

      if (job.status === 'FAILED' || job.status === 'CANCELLED') {
        setBatchProgress(null);
        const errMsg =
          Array.isArray(job.errors_json) && job.errors_json.length > 0
            ? job.errors_json.map((e: any) => e.error).join(' | ')
            : 'Falha no processamento em lote da folha.';
        setProcessing(false);
        toast.error(`Erro no motor de folha: ${errMsg}`);
        return;
      }

      pollTimeoutRef.current = window.setTimeout(() => {
        pollBatchJob(jobId, periodId).catch((err: any) => {
          setBatchProgress(null);
          setProcessing(false);
          toast.error(`Erro no monitoramento do lote: ${err?.message || 'Falha na consulta'}`);
        });
      }, 400);
    };

    try {
      const created = await apiClient.post<{ success: boolean; job?: any; error?: string }>(
        '/api/v1/payroll/jobs',
        {
          period_id: activePeriod.id,
          mode: 'REAL',
        }
      );

      if (!created?.success || !created?.job?.id) {
        throw new Error(created?.error || 'Não foi possível iniciar o processamento em lote.');
      }

      setBatchProgress({
        jobId: created.job.id,
        processed: Number(created.job.processed_contracts || 0),
        total: Number(created.job.total_contracts || 0),
        pct: 5,
      });

      if (created.job.status === 'COMPLETED') {
        setBatchProgress(null);
        await fetchPeriods();
        await fetchPayslips(activePeriod.id);
        setProcessing(false);
      } else {
        await pollBatchJob(created.job.id, activePeriod.id);
      }
    } catch (err: any) {
      console.error(err);
      setBatchProgress(null);
      setProcessing(false);
      toast.error(`Erro no motor de folha: ${err.message}`);
    }
  };

  const togglePayslip = async (payslipId: string) => {
    if (expandedPayslip === payslipId) {
      setExpandedPayslip(null);
      return;
    }

    setExpandedPayslip(payslipId);

    // Lazy load items
    const payslip = payslips.find((p) => p.id === payslipId);
    if (payslip && !payslip.items) {
      try {
        const { data, error } = await supabase
          .from("payslip_items")
          .select(
            `
            id, reference, amount, type,
            payroll_rubrics!payslip_items_rubric_id_fkey ( code, name )
          `,
          )
          .eq("payslip_id", payslipId);

        if (error) {
          console.error("Erro ao carregar itens do holerite:", error);
          setPayslips((prev) =>
            prev.map((p) => (p.id === payslipId ? { ...p, items: [] } : p)),
          );
          return;
        }

        if (data) {
          const items = data.map((i: any) => ({
            id: i.id,
            rubric_code: i.payroll_rubrics?.code ? String(i.payroll_rubrics.code) : "",
            rubric_name: i.payroll_rubrics 
              ? `[${i.payroll_rubrics.code}] ${i.payroll_rubrics.name}` 
              : "Rubrica Removida",
            reference: i.reference,
            amount: i.amount,
            type: i.type,
          }));

          setPayslips((prev) =>
            prev.map((p) => (p.id === payslipId ? { ...p, items } : p)),
          );
        }

        // FOLHA-03: Carregar splits de pensão alimentícia do holerite
        try {
          const splitsRes = await apiClient.get<{ success: boolean; splits: AlimonySplitItem[] }>(
            `/api/v1/payroll/payslips/${payslipId}/alimony-splits`
          );
          if (splitsRes?.splits) {
            setAlimonySplits((prev) => ({ ...prev, [payslipId]: splitsRes.splits }));
          }
        } catch {
          // Silencioso se não houver splits
        }
      } catch (err) {
        console.error("Exceção ao buscar itens do holerite:", err);
        setPayslips((prev) =>
          prev.map((p) => (p.id === payslipId ? { ...p, items: [] } : p)),
        );
      }
    }
  };

  const changePeriodStatus = async (newStatus: string, actionName: string) => {
    if (!activePeriod) return;
    
    // Simular injeção de motivo na sessão se fosse fechamento/reabertura (Para MVP, vamos direto)
    if (newStatus === 'REOPENED') {
      const reason = await promptDialog({
        title: "Reabertura de Folha",
        message: "Por favor, informe o motivo da reabertura para fins de auditoria.",
        placeholder: "Ex: Ajuste de horas extras",
        confirmText: "Reabrir",
        cancelText: "Cancelar"
      });
      if (!reason) return; // Cancelado
      // O ideal é chamar um RPC para setar current_setting('app.audit_reason', reason)
      // Mas para o MVP via client, passamos apenas o status e a trigger default pega.
    }

    if (newStatus === 'CANCELED') {
      const confirm = await confirmDialog("Tem certeza que deseja cancelar esta folha?");
      if (!confirm) return;
    }

    setProcessing(true);
    try {
      const { error } = await supabase
        .from("payroll_periods")
        .update({ status: newStatus })
        .eq("id", activePeriod.id);
        
      if (error) throw error;
      
      await fetchPeriods();
    } catch (err: any) {
      console.error(err);
      toast.error(`Erro ao ${actionName.toLowerCase()}: ${err.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const toggleMemory = async (payslipId: string) => {
    if (memoryData[payslipId]) {
      setShowMemory(prev => ({...prev, [payslipId]: !prev[payslipId]}));
      return;
    }
    
    setLoadingMemory(prev => ({...prev, [payslipId]: true}));
    setShowMemory(prev => ({...prev, [payslipId]: true}));
    
    const { data } = await supabase
      .from("payroll_memory_calc")
      .select("*")
      .eq("payslip_id", payslipId)
      .order("id", { ascending: true });
      
    if (data) {
      setMemoryData(prev => ({...prev, [payslipId]: data as MemoryCalcItem[]}));
    }
    setLoadingMemory(prev => ({...prev, [payslipId]: false}));
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);

  const getMonthName = (month: number) => {
    const date = new Date(2000, month - 1, 1);
    return format(date, "MMMM", { locale: ptBR }).toUpperCase();
  };

  const filteredPayslips = payslips.filter((p) => {
    if (selectedCompanyId && p.company_id !== selectedCompanyId) return false;
    return true;
  });

  const visiblePayslips = payslipSearch.trim()
    ? filteredPayslips.filter((p) =>
        p.employee_name.toLowerCase().includes(payslipSearch.trim().toLowerCase())
      )
    : filteredPayslips;

  // Anos disponíveis e agrupamento escalável por Mês/Ano para suportar múltiplos anos e 3+ folhas/mês
  const availableYears = Array.from(new Set(periods.map((p) => p.year))).sort((a, b) => b - a);

  const filteredPeriods = periods.filter((p) => {
    if (filterYear !== "ALL" && String(p.year) !== filterYear) return false;
    if (filterMonth !== "ALL" && String(p.month) !== filterMonth) return false;
    if (filterStatus === "OPEN" && !["DRAFT", "OPEN", "REOPENED"].includes(p.status)) return false;
    if (filterStatus === "CALCULATED" && !["CALCULATED", "CONFERENCE", "APPROVED"].includes(p.status)) return false;
    if (filterStatus === "CLOSED" && !["CLOSED", "PAID"].includes(p.status)) return false;
    return true;
  });

  const groupedPeriodsByMonth = (() => {
    const groupsMap = new Map<string, { key: string; year: number; month: number; items: PayrollPeriod[] }>();
    for (const p of filteredPeriods) {
      const key = `${p.year}-${String(p.month).padStart(2, '0')}`;
      if (!groupsMap.has(key)) {
        groupsMap.set(key, { key, year: p.year, month: p.month, items: [] });
      }
      groupsMap.get(key)!.items.push(p);
    }
    return Array.from(groupsMap.values());
  })();

  const toggleMonthGroup = (key: string) => {
    setExpandedMonthKeys((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key],
    }));
  };

  const getPeriodStatusBadge = (p: PayrollPeriod) => {
    if (p.status === 'CLOSED' || p.status === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
          <CheckCircle2 size={11} /> {formatPayrollPeriodStatus(p.status)}
        </span>
      );
    }
    if (['CALCULATED', 'CONFERENCE', 'APPROVED'].includes(p.status) || p.processing_date) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
          <CheckCircle2 size={11} /> {p.status === 'DRAFT' ? 'Calculada' : formatPayrollPeriodStatus(p.status)}
        </span>
      );
    }
    if (p.status === 'REOPENED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
          Reaberta
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
        {formatPayrollPeriodStatus(p.status)}
      </span>
    );
  };

  return (
    <div className="animate-fade-up w-full max-w-full overflow-x-hidden">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-4 gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
            <Play className="text-primary-600 fill-primary-600 shrink-0" size={20} />
            Processamento de Folha
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Acione o motor de regras e calcule os holerites da competência selecionada.
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap items-center">
          <button
            type="button"
            onClick={() => openNewPeriodWithType("MONTHLY")}
            className="bg-primary-600 hover:bg-primary-700 text-white flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Abrir Nova Competência"
          >
            + Nova Competência
          </button>
          <button
            type="button"
            onClick={() => openNewPeriodWithType("ADVANCE")}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Gerar Competência de Adiantamento (Dia 15/20)"
          >
            + Adiantamento
          </button>
          <button
            type="button"
            onClick={() => openNewPeriodWithType("THIRTEENTH_1")}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Gerar 1ª Parcela do 13º Salário (até 30/Nov)"
          >
            + 13º (1ª Parc)
          </button>
          <button
            type="button"
            onClick={() => openNewPeriodWithType("THIRTEENTH_2")}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Gerar 2ª Parcela do 13º Salário (até 20/Dez)"
          >
            + 13º (2ª Parc)
          </button>
          <button
            type="button"
            onClick={() => openNewPeriodWithType("THIRTEENTH_SINGLE")}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Gerar Parcela Única do 13º Salário (até 30/Nov - Lei 4.749/65)"
          >
            + 13º (Parc. Única)
          </button>
          <button
            type="button"
            onClick={() => setShowComplementModal(true)}
            className="bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            title="Gerar Folha Complementar"
          >
            + Complementar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Competências Sidebar (Escalável por Ano / Mês / Status com Accordions) */}
        <div className="lg:col-span-4 xl:col-span-3 min-w-0">
          <div className="panel p-0 overflow-hidden bg-white border border-slate-200 rounded-xl shadow-sm">
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
              <div className="font-bold text-slate-700 text-xs flex items-center gap-2 uppercase tracking-wider">
                <Calendar size={15} className="text-primary-600" /> Competências
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                {filteredPeriods.length}
              </span>
            </div>

            {/* Filtros compactos de Ano, Mês e Status */}
            <div className="p-3 bg-slate-50/50 border-b border-slate-200 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5 font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  aria-label="Filtrar por ano"
                >
                  <option value="ALL">Todos anos</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>

                <select
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5 font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  aria-label="Filtrar por mês"
                >
                  <option value="ALL">Todos meses</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={String(m)}>
                      {getMonthName(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5">
                {[
                  { id: "ALL", label: "Todas" },
                  { id: "OPEN", label: "Abertas" },
                  { id: "CALCULATED", label: "Calculadas" },
                  { id: "CLOSED", label: "Fechadas" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterStatus(opt.id)}
                    className={`flex-1 py-1 px-1 text-[10px] font-bold rounded transition-colors cursor-pointer ${
                      filterStatus === opt.id
                        ? "bg-primary-600 text-white shadow-xs"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lista agrupada por Mês/Ano (Accordions) */}
            <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
              {loadingPeriods ? (
                <div className="p-6 text-center">
                  <Loader2 className="animate-spin mx-auto text-primary-500" />
                  <p className="text-xs text-slate-500 mt-2">Carregando competências...</p>
                </div>
              ) : groupedPeriodsByMonth.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
                  <div>
                    <p className="text-xs font-bold text-slate-700">
                      {periods.length === 0
                        ? "Nenhuma competência aberta"
                        : "Nenhuma competência neste filtro"}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {periods.length === 0
                        ? "Clique em '+ Nova Competência' para abrir o mês desejado."
                        : "Limpe os filtros acima para visualizar outros meses ou anos."}
                    </p>
                  </div>
                  {periods.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterYear("ALL");
                        setFilterMonth("ALL");
                        setFilterStatus("ALL");
                      }}
                      className="text-xs font-semibold text-primary-600 hover:text-primary-700 underline cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              ) : (
                groupedPeriodsByMonth.map((group) => {
                  const hasActiveInGroup = group.items.some((item) => item.id === activePeriod?.id);
                  const isExpanded =
                    expandedMonthKeys[group.key] !== undefined
                      ? expandedMonthKeys[group.key]
                      : hasActiveInGroup;

                  return (
                    <div key={group.key} className="bg-white">
                      <button
                        type="button"
                        onClick={() => toggleMonthGroup(group.key)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                          hasActiveInGroup
                            ? "bg-primary-50/70 hover:bg-primary-50"
                            : "bg-slate-50/60 hover:bg-slate-100/70"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                            {getMonthName(group.month)} / {group.year}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            {group.items.length} {group.items.length === 1 ? "folha" : "folhas"}
                          </span>
                          {isExpanded ? (
                            <ChevronUp size={14} className="text-slate-500" />
                          ) : (
                            <ChevronDown size={14} className="text-slate-500" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="divide-y divide-slate-100 border-t border-slate-100">
                          {group.items.map((p) => {
                            const isSelected = activePeriod?.id === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => selectPeriod(p)}
                                className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                  isSelected
                                    ? "bg-primary-50 border-l-4 border-primary-600"
                                    : "border-l-4 border-transparent hover:bg-slate-50"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p
                                    className={`text-xs font-semibold truncate ${
                                      isSelected ? "text-primary-900" : "text-slate-800"
                                    }`}
                                  >
                                    {formatPayrollPeriodType(p.type)}
                                  </p>
                                  {p.payment_date && (
                                    <p className="text-[10px] text-slate-500 mt-0.5 font-mono">
                                      Pgto: {p.payment_date.slice(0, 10).split('-').reverse().join('/')}
                                    </p>
                                  )}
                                </div>
                                {getPeriodStatusBadge(p)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Workspace do Processamento */}
        <div className="lg:col-span-8 xl:col-span-9 min-w-0">
          {activePeriod ? (
            <div className="space-y-3.5">
              {/* Esteira Compacta em 4 Etapas (1 linha enxuta em notebook e tablet) */}
              <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {/* Etapa 1 */}
                  <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-all ${
                    ['DRAFT', 'REOPENED'].includes(activePeriod.status)
                      ? 'bg-primary-50 border-primary-300 text-primary-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                      ['DRAFT', 'REOPENED'].includes(activePeriod.status)
                        ? 'bg-primary-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}>
                      {['DRAFT', 'REOPENED'].includes(activePeriod.status) ? '1' : <CheckCircle2 size={12} />}
                    </div>
                    <span className="text-xs font-semibold truncate">1. Parâmetros</span>
                  </div>

                  {/* Etapa 2 */}
                  <button
                    type="button"
                    onClick={() => setShowAuditModal(true)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-900 transition-all text-left cursor-pointer"
                    title="Varredura de consistência pré-cálculo"
                  >
                    <div className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                      <ShieldCheck size={12} />
                    </div>
                    <span className="text-xs font-semibold truncate">2. Pré-Cálculo</span>
                  </button>

                  {/* Etapa 3 */}
                  <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-all ${
                    processing || activePeriod.status === 'CALCULATING'
                      ? 'bg-amber-50 border-amber-300 text-amber-900 animate-pulse'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                      processing
                        ? 'bg-amber-500 text-white'
                        : activePeriod.processing_date
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}>
                      {processing ? <Loader2 size={12} className="animate-spin" /> : activePeriod.processing_date ? <CheckCircle2 size={12} /> : '3'}
                    </div>
                    <span className="text-xs font-semibold truncate">3. Motor</span>
                  </div>

                  {/* Etapa 4 */}
                  <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-all ${
                    activePeriod.status === 'CLOSED'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : activePeriod.status === 'CONFERENCE' || activePeriod.status === 'CALCULATED'
                      ? 'bg-primary-50 border-primary-300 text-primary-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                      activePeriod.status === 'CLOSED'
                        ? 'bg-emerald-600 text-white'
                        : activePeriod.status === 'CONFERENCE' || activePeriod.status === 'CALCULATED'
                        ? 'bg-primary-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}>
                      {activePeriod.status === 'CLOSED' ? <CheckCircle2 size={12} /> : '4'}
                    </div>
                    <span className="text-xs font-semibold truncate">
                      {activePeriod.status === 'CLOSED' ? '4. Fechada' : '4. Conferência'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card de Ação Compacto e Responsivo */}
              <div className="panel p-4 bg-white border-l-4 border-l-primary-600 shadow-sm">
                <div className="space-y-3">
                  {/* Linha 1: Título + Status + Metadados */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h2 className="text-lg font-bold font-display text-slate-900 leading-tight">
                        Folha de {getMonthName(activePeriod.month)} {activePeriod.year}
                      </h2>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider
                        ${activePeriod.status === 'DRAFT' || activePeriod.status === 'REOPENED' ? 'bg-slate-100 text-slate-600' : ''}
                        ${activePeriod.status === 'CALCULATING' ? 'bg-amber-100 text-amber-800' : ''}
                        ${activePeriod.status === 'CALCULATED' ? 'bg-primary-100 text-primary-700' : ''}
                        ${activePeriod.status === 'CONFERENCE' ? 'bg-amber-100 text-amber-700' : ''}
                        ${activePeriod.status === 'CLOSED' ? 'bg-emerald-100 text-emerald-700' : ''}
                        ${activePeriod.status === 'CANCELED' ? 'bg-rose-100 text-rose-700' : ''}
                      `}>
                        {
                          activePeriod.status === 'DRAFT' ? 'Rascunho' :
                          activePeriod.status === 'CALCULATING' ? 'Processando...' :
                          activePeriod.status === 'CALCULATED' ? 'Calculada' :
                          activePeriod.status === 'CONFERENCE' ? 'Conferência' :
                          activePeriod.status === 'CLOSED' ? 'Fechada' :
                          activePeriod.status === 'REOPENED' ? 'Reaberta' :
                          activePeriod.status === 'CANCELED' ? 'Cancelada' : activePeriod.status
                        }
                      </span>
                      {activePeriod.processing_date && !processing && (
                        <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md">
                          <CheckCircle2 size={12} />
                          {format(new Date(activePeriod.processing_date), "dd/MM 'às' HH:mm")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                        IRRF: {activePeriod.irrf_regime === 'COMPETENCE' ? 'Competência' : 'Caixa'}
                      </span>
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2 py-1">
                        <span>Pgto:</span>
                        <input
                          type="date"
                          value={(activePeriod.payment_date || '').slice(0, 10)}
                          disabled={activePeriod.status === 'CLOSED' || processing}
                          onChange={(e) => updateActivePeriodPaymentDate(e.target.value)}
                          className="bg-transparent text-slate-900 font-mono text-[11px] focus:outline-none disabled:opacity-70"
                          title="Data efetiva de pagamento para apuração do IRRF em Regime de Caixa"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Linha 2: Toolbar Compacta de Ações (1 linha no notebook, máx. 2 enxutas no tablet) */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    {/* DRAFT, REOPENED ou CALCULATED -> Rodar Motor / Reprocessar */}
                    {['DRAFT', 'REOPENED', 'CALCULATED'].includes(activePeriod.status) && (
                      <button
                        type="button"
                        onClick={processPayroll}
                        disabled={processing}
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-slate-900 text-white rounded-lg text-xs font-bold shadow-xs hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {processing ? (
                          <Loader2 className="animate-spin" size={14} />
                        ) : (
                          <Play size={13} className="fill-current" />
                        )}
                        {activePeriod.status === 'CALCULATED' ? "Reprocessar" : "Rodar Motor"}
                      </button>
                    )}

                    {/* Simulador What-If */}
                    <button
                      type="button"
                      onClick={() => setShowWhatIfModal(true)}
                      disabled={processing}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      title="Simular reajustes e cenários (What-If) sem alterar os holerites oficiais"
                    >
                      <SlidersHorizontal size={14} className="text-slate-600" />
                      What-If
                    </button>

                    {/* Ferramentas de Conferência & Obrigações */}
                    {activePeriod && (activePeriod.status === 'CALCULATED' || activePeriod.status === 'CONFERENCE' || activePeriod.status === 'CLOSED' || activePeriod.status === 'REOPENED') && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowAuditModal(true)}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold hover:bg-indigo-100 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          title="Abrir painel de críticas e auditoria da pré-folha"
                        >
                          <ShieldCheck size={14} className="text-indigo-600" />
                          Pré-Folha
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowComparisonModal(true)}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          title="Comparativo mês a mês por colaborador e centro de custo"
                        >
                          <TrendingUp size={14} className="text-slate-600" />
                          Comparativo
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowObligationsModal(true)}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-semibold hover:bg-indigo-100 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          title="Guias tributárias (INSS/FGTS/IRRF), provisões trabalhistas, resumo contábil e remessa CNAB 240"
                        >
                          <FileText size={14} className="text-indigo-600" />
                          Guias & Obrigações
                        </button>
                      </>
                    )}

                    {/* Transições de Status */}
                    {activePeriod.status === 'CALCULATED' && (
                      <button
                        type="button"
                        onClick={async () => changePeriodStatus('CONFERENCE', 'Enviar para Conferência')}
                        disabled={processing}
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold hover:bg-amber-200 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        Enviar p/ Conferência
                      </button>
                    )}

                    {activePeriod.status === 'CONFERENCE' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowClosureModal(true)}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 h-8 px-3 bg-emerald-600 text-white rounded-lg text-xs font-bold shadow-xs hover:bg-emerald-700 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 size={14} />
                          Aprovar e Fechar
                        </button>
                        <button
                          type="button"
                          onClick={async () => changePeriodStatus('CALCULATED', 'Voltar para Cálculo')}
                          disabled={processing}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          Voltar p/ Cálculo
                        </button>
                      </>
                    )}

                    {activePeriod.status === 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => setShowReopenModal(true)}
                        disabled={processing}
                        className="inline-flex items-center gap-1.5 h-8 px-3 bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold hover:bg-rose-200 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <AlertCircle size={14} />
                        Reabrir Folha
                      </button>
                    )}

                    {/* Excluir Competência */}
                    {activePeriod.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={deletePeriod}
                        disabled={processing}
                        className="inline-flex items-center gap-1 h-8 px-2.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-100 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer sm:ml-auto"
                        title="Excluir esta competência"
                      >
                        <Trash2 size={13} />
                        Excluir
                      </button>
                    )}
                  </div>

                  {/* Barra de Progresso em Tempo Real (Lotes de 50 contratos - FOLHA-01) */}
                  {batchProgress && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-700">
                        <span className="flex items-center gap-2">
                          <Loader2 size={13} className="animate-spin text-slate-700" />
                          Processando lote: {batchProgress.processed} / {batchProgress.total} contratos
                        </span>
                        <span>{batchProgress.pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-slate-900 transition-all duration-150"
                          style={{ width: `${batchProgress.pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Cards de Resumo Global da Folha (Compactos) */}
              {filteredPayslips.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Total Proventos (Bruto)</p>
                    <p className="text-base sm:text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {formatCurrency(filteredPayslips.reduce((acc, p) => acc + (Number(p.total_earnings) || 0), 0))}
                    </p>
                    <p className="text-[10px] text-slate-500">{filteredPayslips.length} contrato(s)</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">Total Descontos</p>
                    <p className="text-base sm:text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {formatCurrency(filteredPayslips.reduce((acc, p) => acc + (Number(p.total_deductions) || 0), 0))}
                    </p>
                    <p className="text-[10px] text-slate-500">INSS, IRRF e deduções</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-primary-600">Total Líquido a Pagar</p>
                    <p className="text-base sm:text-lg font-bold font-mono text-primary-700 mt-0.5">
                      {formatCurrency(filteredPayslips.reduce((acc, p) => acc + (Number(p.net_salary) || 0), 0))}
                    </p>
                    <p className="text-[10px] text-slate-500">Valor bancário líquido</p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">FGTS a Recolher</p>
                    <p className="text-base sm:text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {formatCurrency(filteredPayslips.reduce((acc, p) => acc + (Number(p.fgts_month) || 0), 0))}
                    </p>
                    <p className="text-[10px] text-slate-500">Guia FGTS Digital</p>
                  </div>
                </div>
              )}

              {/* Lista de Holerites */}
              <div className="panel overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-slate-400 shrink-0" />
                    <h3 className="font-bold text-sm text-slate-900">
                      Holerites Gerados ({visiblePayslips.length}
                      {payslipSearch.trim() ? ` de ${filteredPayslips.length}` : ""})
                    </h3>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    {filteredPayslips.length > 0 && (
                      <div className="relative flex-1 sm:flex-none sm:w-56">
                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={payslipSearch}
                          onChange={(e) => setPayslipSearch(e.target.value)}
                          placeholder="Buscar colaborador..."
                          className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                        />
                        {payslipSearch && (
                          <button
                            type="button"
                            onClick={() => setPayslipSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            title="Limpar busca"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    )}
                    {filteredPayslips.length > 0 && (
                      <div className="text-xs font-bold text-slate-600 whitespace-nowrap">
                        Líquido:{" "}
                        <span className="text-primary-700 font-mono">
                          {formatCurrency(
                            filteredPayslips.reduce((acc, p) => acc + (Number(p.net_salary) || 0), 0),
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {loadingPayslips ? (
                  <div className="p-10 text-center text-slate-400 text-sm">
                    <Loader2 className="animate-spin mx-auto mb-2" />{" "}
                    Carregando...
                  </div>
                ) : filteredPayslips.length === 0 ? (
                  <div className="p-10 text-center">
                    <AlertCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <h3 className="text-base font-bold text-slate-900">
                      Nenhum holerite calculado
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Clique em <strong>Rodar Motor</strong> acima para processar esta competência.
                    </p>
                  </div>
                ) : visiblePayslips.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nenhum colaborador encontrado para "<strong>{payslipSearch}</strong>".
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {visiblePayslips.map((p) => (
                      <div key={p.id} className="group">
                        {/* Header do Holerite (Resumo) */}
                        <div
                          className="px-6 py-4 hover:bg-slate-50 transition-colors cursor-pointer flex justify-between items-center"
                          onClick={async () => togglePayslip(p.id)}
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-bold text-sm">
                              {p.employee_name.charAt(0)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-900">
                                  {p.employee_name}
                                </p>
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  v{p.version || 1}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {activePeriod?.type === 'ADVANCE' ? 'Holerite de Adiantamento' : 
                         activePeriod?.type === 'MONTHLY' ? 'Holerite Mensal' :
                         activePeriod?.type === 'THIRTEENTH_1' ? '1ª Parc. 13º' :
                         activePeriod?.type === 'THIRTEENTH_2' ? '2ª Parc. 13º' :
                         activePeriod?.type === 'THIRTEENTH_SINGLE' ? '13º Parcela Única' :
                         activePeriod?.type === 'THIRTEENTH_COMPLEMENTARY' ? '13º Complementar (Jan)' :
                         activePeriod?.type === 'VACATION' ? 'Recibo de Férias' : 
                         activePeriod?.type === 'COMPLEMENTARY' ? 'Folha Complementar' :
                         'Holerite'}        </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-8">
                            <div className="text-right hidden sm:block">
                              <p className="text-[10px] uppercase tracking-widest text-emerald-600 font-bold">
                                Proventos
                              </p>
                              <p className="font-mono text-sm text-slate-900">
                                {formatCurrency(p.total_earnings)}
                              </p>
                            </div>
                            <div className="text-right hidden sm:block">
                              <p className="text-[10px] uppercase tracking-widest text-rose-600 font-bold">
                                Descontos
                              </p>
                              <p className="font-mono text-sm text-slate-900">
                                {formatCurrency(p.total_deductions)}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] uppercase tracking-widest text-primary-600 font-bold">
                                Líquido a Receber
                              </p>
                              <p className="font-mono font-bold text-slate-900">
                                {formatCurrency(p.net_salary)}
                              </p>
                            </div>
                            <div className="text-slate-400">
                              {expandedPayslip === p.id ? (
                                <ChevronUp />
                              ) : (
                                <ChevronDown />
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Detalhes do Holerite (Itens) */}
                        {expandedPayslip === p.id && (
                          <div className="bg-slate-50 px-6 py-6 border-t border-slate-100 animate-in fade-in slide-in-from-top-2">
                            <div className="bg-white border border-slate-200 shadow-sm rounded-lg overflow-hidden font-mono text-sm">
                              <table className="w-full text-left">
                                <thead className="bg-slate-100 text-slate-500 uppercase tracking-widest text-[10px]">
                                  <tr>
                                    <th className="px-4 py-2 font-bold">
                                      Rubrica / Descrição
                                    </th>
                                    <th className="px-4 py-2 font-bold text-right">
                                      Referência
                                    </th>
                                    <th className="px-4 py-2 font-bold text-right">
                                      Vencimentos
                                    </th>
                                    <th className="px-4 py-2 font-bold text-right">
                                      Descontos
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-dashed divide-slate-200">
                                  {!p.items ? (
                                    <tr>
                                      <td
                                        colSpan={4}
                                        className="text-center py-4"
                                      >
                                        <Loader2
                                          className="animate-spin inline"
                                          size={16}
                                        />
                                      </td>
                                    </tr>
                                  ) : (
                                    p.items.map((item) => (
                                      <tr key={item.id}>
                                        <td className="px-4 py-2 text-slate-800">
                                          {item.rubric_name}
                                        </td>
                                        <td className="px-4 py-2 text-right text-slate-500">
                                          {(() => {
                                            const refNum = Number(item.reference);
                                            const is13Avos = ['601', '602', '604', '605', '606', '607'].includes(item.rubric_code || '');
                                            if (is13Avos && Number.isFinite(refNum) && refNum > 0) {
                                              return `${Math.round(refNum)}/12 avos`;
                                            }
                                            if (item.rubric_code === '101' && Number.isFinite(refNum) && refNum > 0 && refNum <= 31) {
                                              return `${Math.round(refNum)} dias`;
                                            }
                                            return item.reference;
                                          })()}
                                        </td>
                                        <td className="px-4 py-2 text-right text-emerald-700">
                                          {item.type === "EARNING"
                                            ? formatCurrency(Number(item.amount) || 0)
                                            : item.type !== "DEDUCTION" && Number(item.amount) > 0
                                            ? (
                                                <span className="text-xs text-slate-400" title="Rubrica informativa / base (não soma no líquido)">
                                                  Info: {formatCurrency(Number(item.amount) || 0)}
                                                </span>
                                              )
                                            : ""}
                                        </td>
                                        <td className="px-4 py-2 text-right text-rose-700">
                                          {item.type === "DEDUCTION"
                                            ? formatCurrency(Number(item.amount) || 0)
                                            : ""}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold">
                                  <tr>
                                    <td
                                      colSpan={2}
                                      className="px-4 py-3 text-right"
                                    >
                                      TOTAIS:
                                    </td>
                                    <td className="px-4 py-3 text-right text-emerald-700">
                                      {formatCurrency(p.total_earnings)}
                                    </td>
                                    <td className="px-4 py-3 text-right text-rose-700">
                                      {formatCurrency(p.total_deductions)}
                                    </td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                            
                            {/* Bases Legais (Footer do Holerite) */}
                            <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
                                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Base INSS</p>
                                  <p className="font-mono font-bold text-slate-800">{formatCurrency(p.base_inss || 0)}</p>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
                                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Base IRRF</p>
                                  <p className="font-mono font-bold text-slate-800">{formatCurrency(p.base_irrf || 0)}</p>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
                                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Base FGTS</p>
                                  <p className="font-mono font-bold text-slate-800">{formatCurrency(p.base_fgts || 0)}</p>
                                </div>
                                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-center shadow-sm">
                                  <p className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider">FGTS do Mês (Depósito)</p>
                                  <p className="font-mono font-bold text-emerald-800">{formatCurrency(p.fgts_month || 0)}</p>
                                </div>
                            </div>

                            {/* FOLHA-03: Rateio de Pensão Alimentícia (Multi-Beneficiário & Solver Circular) */}
                            {(alimonySplits[p.id]?.length ?? 0) > 0 && (
                              <div className="mt-4 bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
                                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                                    Rateio de Pensão Alimentícia (Multi-Beneficiário)
                                  </span>
                                  <span className="text-[11px] font-mono text-slate-600">
                                    Solver: {alimonySplits[p.id][0]?.solver_iterations || 1} iteração(ões) • IRRF Convergido: {formatCurrency(alimonySplits[p.id][0]?.irrf_converged || 0)}
                                  </span>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50/70 text-slate-500 uppercase text-[10px]">
                                      <tr>
                                        <th className="px-4 py-2">Beneficiário</th>
                                        <th className="px-4 py-2">Regra / %</th>
                                        <th className="px-4 py-2 text-right">Base Apurada</th>
                                        <th className="px-4 py-2">Dados Pagamento</th>
                                        <th className="px-4 py-2 text-right">Repasse</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {alimonySplits[p.id].map((sp) => (
                                        <tr key={sp.id}>
                                          <td className="px-4 py-2 font-medium text-slate-800">
                                            <div>{sp.beneficiary_name}</div>
                                            <div className="text-[10px] text-slate-500">
                                              {sp.beneficiary_cpf || 'CPF não inf.'}
                                              {sp.court_process_number ? ` • Proc. ${sp.court_process_number}` : ''}
                                            </div>
                                          </td>
                                          <td className="px-4 py-2 text-slate-600">
                                            {sp.calculation_basis}
                                            {sp.percentage_applied ? ` (${sp.percentage_applied}%)` : ''}
                                          </td>
                                          <td className="px-4 py-2 text-right font-mono text-slate-700">
                                            {formatCurrency(sp.base_amount || 0)}
                                          </td>
                                          <td className="px-4 py-2 text-slate-600">
                                            {sp.payment_method === 'PIX'
                                              ? `PIX ${sp.payment_details?.pix_key_type || ''}: ${sp.payment_details?.pix_key || '-'}`
                                              : sp.payment_method === 'JUDICIAL_DEPOSIT'
                                                ? 'Depósito Judicial'
                                                : `Banco ${sp.payment_details?.bank_code || '-'} Ag ${sp.payment_details?.bank_agency || '-'} Cc ${sp.payment_details?.bank_account || '-'}`}
                                          </td>
                                          <td className="px-4 py-2 text-right font-mono font-bold text-slate-900">
                                            {formatCurrency(sp.amount || 0)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                            
                            {/* Memória de Cálculo Button */}
                            <div className="mt-4 flex justify-end">
                              <button 
                                onClick={async () => toggleMemory(p.id)}
                                className="flex items-center gap-2 text-sm text-primary-600 hover:text-primary-800 font-bold bg-primary-50 px-4 py-2 rounded-lg transition-colors"
                              >
                                <Calculator size={16} />
                                {showMemory[p.id] ? "Ocultar Memória de Cálculo" : "Ver Memória de Cálculo"}
                              </button>
                            </div>

                            {/* Memória de Cálculo Table */}
                            {showMemory[p.id] && (
                              <div className="mt-4 bg-slate-900 rounded-lg p-1 overflow-hidden animate-in fade-in slide-in-from-top-2">
                                <div className="bg-slate-800 text-slate-300 text-xs px-4 py-2 flex items-center gap-2 border-b border-slate-700">
                                  <Calculator size={14} className="text-primary-400" />
                                  <span className="font-bold text-white tracking-widest">MEMÓRIA DE CÁLCULO (DEBUG / AUDITORIA)</span>
                                </div>
                                {loadingMemory[p.id] ? (
                                  <div className="p-6 text-center text-slate-400">
                                    <Loader2 className="animate-spin inline mr-2" size={16} /> Carregando...
                                  </div>
                                ) : memoryData[p.id]?.length > 0 ? (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left font-mono text-[10px] sm:text-xs">
                                      <thead className="bg-slate-900/50 text-slate-400 uppercase">
                                        <tr>
                                          <th className="px-4 py-2 font-semibold">Rubrica / Passo</th>
                                          <th className="px-4 py-2 font-semibold text-right">Base</th>
                                          <th className="px-4 py-2 font-semibold text-right">Qtd</th>
                                          <th className="px-4 py-2 font-semibold text-right">%</th>
                                          <th className="px-4 py-2 font-semibold">Fórmula (Execução)</th>
                                          <th className="px-4 py-2 font-semibold text-right">Resultado</th>
                                          <th className="px-4 py-2 font-semibold text-center">Origem</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-700/50">
                                        {memoryData[p.id].map((mem, i) => (
                                          <tr key={mem.id || i} className="hover:bg-slate-700/30 text-slate-300">
                                            <td className="px-4 py-2 font-bold text-primary-300">{mem.step_name}</td>
                                            <td className="px-4 py-2 text-right text-slate-400">{mem.base_value ? formatCurrency(mem.base_value) : '-'}</td>
                                            <td className="px-4 py-2 text-right text-slate-400">{mem.quantity_used || '-'}</td>
                                            <td className="px-4 py-2 text-right text-slate-400">{mem.percentage_used ? `${mem.percentage_used}%` : '-'}</td>
                                            <td className="px-4 py-2 text-amber-200 truncate max-w-[200px]" title={mem.parsed_formula}>{mem.parsed_formula}</td>
                                            <td className="px-4 py-2 text-right font-bold text-white">{formatCurrency(mem.result_value)}</td>
                                            <td className="px-4 py-2 text-center">
                                              <span className="bg-slate-700 text-slate-300 px-2 py-0.5 rounded text-[9px]">{mem.origin}</span>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <div className="p-6 text-center text-slate-500">
                                    Nenhuma memória de cálculo encontrada para este holerite.
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-sm space-y-4">
              <div className="w-14 h-14 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center mx-auto border border-primary-100">
                <Calendar size={28} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {periods.length === 0
                    ? "Nenhuma competência de folha aberta"
                    : "Selecione uma competência ao lado"}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {periods.length === 0
                    ? "Abra a competência desejada (por exemplo, Novembro/2026 com pagamento no 5º dia útil de Dezembro) para calcular e conferir os holerites."
                    : "Escolha um mês e tipo de folha na coluna de competências para acompanhar o cálculo, auditoria e fechamento."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewPeriodWithType("MONTHLY")}
                className="bg-primary-600 hover:bg-primary-700 text-white font-semibold px-5 py-2.5 rounded-lg text-sm shadow-sm transition-colors cursor-pointer"
              >
                + Nova Competência
              </button>
            </div>
          )}
        </div>
      </div>

            {showNewPeriodModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 animate-in fade-in backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900 font-display">
                Nova Competência
              </h2>
              <button
                onClick={async () => setShowNewPeriodModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Mês</label>
                  <select 
                    value={newPeriodMonth} 
                    onChange={(e) => setNewPeriodMonth(Number(e.target.value))}
                    className="input-field w-full"
                  >
                    {Array.from({length: 12}, (_, i) => i + 1).map(m => (
                      <option key={m} value={m}>{getMonthName(m)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Ano</label>
                  <input 
                    type="number" 
                    value={newPeriodYear} 
                    onChange={(e) => setNewPeriodYear(Number(e.target.value))}
                    className="input-field w-full"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Tipo de Folha</label>
                <select 
                  value={newPeriodType} 
                  onChange={(e) => setNewPeriodType(e.target.value)}
                  className="input-field w-full"
                >
                  <option value="MONTHLY">Mensal</option>
                  <option value="ADVANCE">Adiantamento</option>
                  <option value="THIRTEENTH_1">13º Salário (1ª Parcela)</option>
                  <option value="THIRTEENTH_2">13º Salário (2ª Parcela)</option>
                  <option value="THIRTEENTH_SINGLE">13º Salário (Parcela Única)</option>
                  <option value="THIRTEENTH_COMPLEMENTARY">13º Salário Complementar (Janeiro)</option>
                  <option value="PROFIT_SHARING">PLR / Bônus</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Data de Pagamento</label>
                  <input
                    type="date"
                    value={newPeriodPaymentDate}
                    onChange={(e) => setNewPeriodPaymentDate(e.target.value)}
                    className="input-field w-full"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Vazio = regra da empresa</p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Regime IRRF</label>
                  <select
                    value={newPeriodIrrfRegime}
                    onChange={(e) => setNewPeriodIrrfRegime(e.target.value as "CASH" | "COMPETENCE")}
                    className="input-field w-full"
                  >
                    <option value="CASH">Regime de Caixa (Lei 7.713)</option>
                    <option value="COMPETENCE">Competência</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
              <button
                onClick={async () => setShowNewPeriodModal(false)}
                className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={createCustomPeriod}
                className="btn-primary px-4 py-2"
              >
                Criar Competência
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showComplementModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 animate-in fade-in backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <h2 className="text-xl font-bold text-slate-900 font-display">
                Nova Folha Complementar
              </h2>
              <button
                onClick={async () => setShowComplementModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Folha Original
                </label>
                <select
                  value={selectedParentPeriodId}
                  onChange={(e) => setSelectedParentPeriodId(e.target.value)}
                  className="input-field w-full"
                >
                  <option value="">Selecione a folha que foi paga com erro ou atraso...</option>
                  {periods.filter(p => p.status === 'CLOSED').map(p => (
                    <option key={p.id} value={p.id}>
                      {getMonthName(p.month)} / {p.year} - {formatPayrollPeriodType(p.type)}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">
                  Somente competências FECHADAS podem ter folha complementar.
                </p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Justificativa
                </label>
                <textarea
                  value={complementReason}
                  onChange={(e) => setComplementReason(e.target.value)}
                  className="input-field w-full h-24"
                  placeholder="Ex: Pagamento de comissões atrasadas da competência anterior."
                />
              </div>
            </div>
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
              <button
                onClick={async () => setShowComplementModal(false)}
                className="px-4 py-2 font-medium text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={createComplementaryPeriod}
                className="btn-primary px-4 py-2"
              >
                Criar Folha
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal de Auditoria e Críticas de Pré-Folha */}
      {activePeriod && (
        <PrePayrollAuditModal
          isOpen={showAuditModal}
          onClose={() => setShowAuditModal(false)}
          periodId={activePeriod.id}
          periodLabel={`${getMonthName(activePeriod.month)} / ${activePeriod.year}`}
          onSelectEmployee={(contractId) => {
            const p = payslips.find(item => item.contract_id === contractId);
            if (p) {
              togglePayslip(p.id);
            }
          }}
        />
      )}

      {/* Modal de Comparativo Mês a Mês */}
      {activePeriod && (
        <PayrollComparisonModal
          isOpen={showComparisonModal}
          onClose={() => setShowComparisonModal(false)}
          periodId={activePeriod.id}
        />
      )}

      {/* Modal de Fechamento Imutável */}
      {activePeriod && (
        <PayrollClosureModal
          isOpen={showClosureModal}
          onClose={() => setShowClosureModal(false)}
          periodId={activePeriod.id}
          periodLabel={`${getMonthName(activePeriod.month)} / ${activePeriod.year}`}
          payslipCount={payslips.length}
          totalNet={payslips.reduce((acc, p) => acc + (Number(p.net_salary) || 0), 0)}
          onOpenAudit={() => setShowAuditModal(true)}
          onSuccess={async () => {
            await fetchPeriods();
            await fetchPayslips(activePeriod.id);
          }}
        />
      )}

      {/* Modal de Reabertura Controlada */}
      {activePeriod && (
        <PayrollReopenModal
          isOpen={showReopenModal}
          onClose={() => setShowReopenModal(false)}
          periodId={activePeriod.id}
          periodLabel={`${getMonthName(activePeriod.month)} / ${activePeriod.year}`}
          tenantId={activePeriod.tenant_id || ''}
          currentVersion={activePeriod.current_version || 1}
          onSuccess={async () => {
            await fetchPeriods();
            await fetchPayslips(activePeriod.id);
          }}
        />
      )}

      {/* Modal de Guias, Provisões, Contabilidade e CNAB */}
      {activePeriod && (
        <PayrollObligationsModal
          isOpen={showObligationsModal}
          onClose={() => setShowObligationsModal(false)}
          periodId={activePeriod.id}
          periodLabel={`${getMonthName(activePeriod.month)} / ${activePeriod.year}`}
        />
      )}

      {/* Modal Simulador What-If em Lote (FOLHA-01) */}
      {activePeriod && (
        <PayrollWhatIfModal
          isOpen={showWhatIfModal}
          onClose={() => setShowWhatIfModal(false)}
          periodId={activePeriod.id}
          periodLabel={`${getMonthName(activePeriod.month)} / ${activePeriod.year}`}
        />
      )}
    </div>
  );
}
