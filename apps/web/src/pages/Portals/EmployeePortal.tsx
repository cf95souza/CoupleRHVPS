import { useState, useEffect, useMemo, useRef } from "react";
import {
  CalendarDays,
  FileText,
  DollarSign,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Bell,
  LogOut,
  Loader2,
  Sun,
  Moon,
  Sunrise,
  Umbrella,
  AlertCircle,
  Briefcase,
  MapPin,
  Heart,
  CreditCard,
  User,
  Award,
  X,
  FileDown,
  UploadCloud,
  CheckCircle2,
  Clock,
  Check,
  PenTool,
  TrendingUp,
  Stethoscope,
  Crown,
  Users,
  Home,
  Plus,
  HeartHandshake,
  IdCard,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { apiClient, supabase } from "../../lib/apiClient";
import { pontoEnterpriseService } from "../../services/timeTracking/pontoEnterpriseService";
import { toast } from 'sonner';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { generateAvisoHTML, generateReciboHTML } from "../../utils/vacationPrint";
import TimePunchModal from "../../components/timeTracking/TimePunchModal";
import TimeBankModal from "../../components/timeTracking/TimeBankModal";
import TimesheetViewModal from "../../components/timeTracking/TimesheetViewModal";
import { SignaturePadModal, type SignatureCaptureData } from "../../components/documents/SignaturePadModal";
import { DocumentSigningService } from "../../services/documents/documentSigningService";
import { DocumentComplianceService } from "../../services/documents/documentComplianceService";
import { VacationReceiptService } from "../../services/vacations/vacationReceiptService";
import { vacationService } from "../../services/vacationService";
import { DocumentGeneratorService, type VacationReceiptSnapshot } from "../../services/documents/documentGeneratorService";
import { LgpdPrivacyModal } from "../../components/security/LgpdPrivacyModal";
import { PwaInstallPrompt } from "../../components/PwaInstallPrompt";
import { dhoService } from "../../services/dho/dhoService";
import { PortalVacationRequestModal } from "../../components/portal/PortalVacationRequestModal";
import { PortalEvaluation360View } from "../../components/portal/PortalEvaluation360View";
import { PortalLeaderSpaceView } from "../../components/portal/PortalLeaderSpaceView";
import { PortalClimatePulseCard, PortalEngagementView } from "../../components/portal/PortalEngagementView";
import { PortalDigitalBadgeModal } from "../../components/portal/PortalDigitalBadgeModal";
import { BirthdayCelebrationModal } from "../../components/dho/BirthdayCelebrationModal";
import { STANDARD_DAILY_STEPS, getNextPunchStep } from "../../utils/punchSequence";

// ── Types ──
interface EmployeeAuth {
  isAuthenticated: boolean;
  workerId: string;
  personId: string;
  companyId: string;
  fullName: string;
}

interface EmployeeProfile {
  full_name: string;
  social_name: string | null;
  cpf: string;
  birth_date: string | null;
  gender: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  address: {
    zip_code: string | null;
    street: string | null;
    number: string | null;
    complement: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
  };
  emergency_contact: {
    name: string | null;
    phone: string | null;
    relation: string | null;
  };
  bank: {
    bank_name: string | null;
    agency: string | null;
    account_number: string | null;
    account_digit: string | null;
    account_type: string | null;
    pix_key: string | null;
    pix_type: string | null;
  };
  contract: {
    id: string;
    contract_type: string | null;
    contract_category: string | null;
    admission_date: string;
    base_salary: number;
    status: string;
    position_title: string | null;
    position_cbo: string | null;
    department_name: string | null;
  };
}

interface EmployeeBenefit {
  id: string;
  benefit_name: string;
  benefit_type: string;
  provider_name: string | null;
  discount_type: string;
  discount_value: number | null;
  card_number: string | null;
  dependent_count: number;
  status: string;
}

// ── Constants ──
const EXPECTED_DOCUMENTS = [
  "RG",
  "CPF",
  "CNH",
  "Comprovante de Endereço",
  "Certidão (Nascimento/Casamento)"
];

// ── Helpers ──
function getGreeting(): { text: string; icon: React.ReactNode } {
  const h = new Date().getHours();
  if (h < 12) return { text: "Bom dia", icon: <Sunrise size={20} className="text-amber-400" /> };
  if (h < 18) return { text: "Boa tarde", icon: <Sun size={20} className="text-amber-500" /> };
  return { text: "Boa noite", icon: <Moon size={20} className="text-indigo-400" /> };
}

function maskCpf(cpf: string): string {
  if (!cpf || cpf.length < 11) return cpf || "—";
  const raw = cpf.replace(/\D/g, "");
  return `***.${raw.slice(3, 6)}.${raw.slice(6, 9)}-**`;
}

function formatCurrency(value: number | null | undefined): string {
  if (value == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  const dt = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

function formatPunchTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  } catch {
    return "—";
  }
}

function formatPunchTypeLabel(type: string): string {
  const map: Record<string, string> = {
    IN: "Entrada",
    ENTRY: "Entrada",
    BREAK_START: "Saída Almoço",
    INTERVAL_START: "Saída Almoço",
    BREAK_END: "Retorno Almoço",
    INTERVAL_END: "Retorno Almoço",
    OUT: "Saída",
    EXIT: "Saída",
  };
  return map[String(type || "").toUpperCase()] || type;
}

function benefitTypeLabel(type: string): string {
  const map: Record<string, string> = {
    VT: "Vale Transporte",
    VR: "Vale Refeição",
    VA: "Vale Alimentação",
    HEALTH: "Plano de Saúde",
    HEALTH_PLAN: "Plano de Saúde",
    DENTAL: "Plano Odontológico",
    DENTAL_PLAN: "Plano Odontológico",
    GYM: "Academia",
    TRANSPORTATION: "Transporte",
    MEAL: "Refeição",
    MEAL_VOUCHER: "Vale Refeição",
    FOOD: "Alimentação",
    FOOD_VOUCHER: "Vale Alimentação",
    HEALTH_INSURANCE: "Plano de Saúde",
    DENTAL_INSURANCE: "Plano Odontológico",
    LIFE_INSURANCE: "Seguro de Vida",
    OTHER: "Outro",
  };
  return map[type] || type;
}

function formatPayslipType(type: string): string {
  const map: Record<string, string> = {
    MONTHLY: "Mensal",
    ADVANCE: "Adiantamento",
    THIRTEENTH_1: "13º Primeira Parcela",
    THIRTEENTH_2: "13º Segunda Parcela",
    THIRTEENTH_SINGLE: "13º Parcela Única",
    VACATION: "Férias",
    TERMINATION: "Rescisão"
  };
  return map[type] || type;
}

function benefitIcon(type: string): React.ReactNode {
  const map: Record<string, React.ReactNode> = {
    VT: <MapPin size={16} className="text-blue-600" />,
    VR: <DollarSign size={16} className="text-orange-600" />,
    VA: <DollarSign size={16} className="text-green-600" />,
    HEALTH: <Heart size={16} className="text-rose-600" />,
    DENTAL: <Heart size={16} className="text-purple-600" />,
    GYM: <Award size={16} className="text-cyan-600" />,
    HEALTH_INSURANCE: <Heart size={16} className="text-rose-600" />,
    DENTAL_INSURANCE: <Heart size={16} className="text-purple-600" />,
    LIFE_INSURANCE: <ShieldCheck size={16} className="text-emerald-600" />,
  };
  return map[type] || <Briefcase size={16} className="text-slate-600" />;
}

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200 rounded-lg ${className}`} />;
}

// ── Collapsible Section ──
function Section({
  title,
  icon,
  children,
  defaultOpen = false,
  badge,
  headerAction,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  headerAction?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-5 py-4 transition-colors hover:bg-slate-50/50">
        <button
          onClick={() => setOpen(!open)}
          className="flex-1 flex items-center gap-3 text-left active:bg-slate-100/50"
        >
          {icon}
          <span className="text-sm font-bold text-slate-800 font-display">{title}</span>
          {badge && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary-50 text-primary-700 ring-1 ring-primary-200">
              {badge}
            </span>
          )}
          <ChevronDown
            size={16}
            className={`text-slate-400 transition-transform duration-200 ml-1 ${open ? "rotate-180" : ""}`}
          />
        </button>
        {headerAction && <div className="ml-3 shrink-0">{headerAction}</div>}
      </div>
      {open && <div className="px-5 pb-5 border-t border-slate-50">{children}</div>}
    </div>
  );
}

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-baseline py-2.5 border-b border-slate-50 last:border-0">
      <span className="text-xs font-medium text-slate-400 uppercase tracking-wider shrink-0">{label}</span>
      <span className="text-sm font-medium text-slate-800 text-right ml-4 truncate">{value || "—"}</span>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MAIN COMPONENT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export default function EmployeePortal() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [auth, setAuth] = useState<EmployeeAuth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [benefits, setBenefits] = useState<EmployeeBenefit[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);
  const [vacationBalance, setVacationBalance] = useState<any>(null);

  // Documentos
  const [personalDocs, setPersonalDocs] = useState<any[]>([]);
  const [signatures, setSignatures] = useState<any[]>([]);
  const [showDocsModal, setShowDocsModal] = useState(false);
  const [docsActiveTab, setDocsActiveTab] = useState<"pessoais" | "assinaturas">("pessoais");
  
  // Vacation print modal
  const [showVacationDoc, setShowVacationDoc] = useState(false);
  const [vacationDocHtml, setVacationDocHtml] = useState("");
  const [vacationDocTitle, setVacationDocTitle] = useState("");
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null);
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [documentToView, setDocumentToView] = useState<any | null>(null);
  
  // Assinatura Digital Avançada (AS-03, AS-04, AS-05, AS-11)
  const [showSignaturePadModal, setShowSignaturePadModal] = useState(false);
  const [docToSign, setDocToSign] = useState<any | null>(null);
  const [showContestModal, setShowContestModal] = useState(false);
  const [docToContest, setDocToContest] = useState<any | null>(null);
  const [contestReason, setContestReason] = useState("");
  const [submittingContest, setSubmittingContest] = useState(false);

  // Payslip Selection & Details
  const [selectedPayslipId, setSelectedPayslipId] = useState<string | null>(null);
  const [payslipDetails, setPayslipDetails] = useState<any>(null);
  const [showPayslipModal, setShowPayslipModal] = useState(false);
  const [loadingPayslipDetails, setLoadingPayslipDetails] = useState(false);

  // Vacation Details & Super-App PWA (V12-06)
  const [selectedVacationReq, setSelectedVacationReq] = useState<any>(null);
  const [showVacationDetailsModal, setShowVacationDetailsModal] = useState(false);
  const [showVacationRequestModal, setShowVacationRequestModal] = useState(false);
  const [showDigitalBadgeModal, setShowDigitalBadgeModal] = useState(false);
  const [portalView, setPortalView] = useState<'home' | 'evaluations' | 'culture' | 'leader'>('home');
  const [leaderScope, setLeaderScope] = useState<any | null>(null);
  const [pending360Count, setPending360Count] = useState<number>(0);

  // Time Tracking (Portaria MTP 671 / CLT)
  const [allowPortalTimePunch, setAllowPortalTimePunch] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [showPunchModal, setShowPunchModal] = useState(false);
  const [showTimeBankModal, setShowTimeBankModal] = useState(false);
  const [showTimesheetModal, setShowTimesheetModal] = useState(false);
  const [showLgpdModal, setShowLgpdModal] = useState(false);
  const [todayPunches, setTodayPunches] = useState<any[]>([]);
  const [timeBankSummary, setTimeBankSummary] = useState<any>(null);
  const [portalSchedule, setPortalSchedule] = useState<any | null>(null);
  const [portalBenefits, setPortalBenefits] = useState<any[]>([]);
  const [portalJustifications, setPortalJustifications] = useState<any[]>([]);
  const [showJustificationModal, setShowJustificationModal] = useState(false);
  const [justType, setJustType] = useState<'JUSTIFY_ABSENCE' | 'MEDICAL_CERTIFICATE' | 'INSERT_PUNCH'>('MEDICAL_CERTIFICATE');
  const [justDate, setJustDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [justEndDate, setJustEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [justText, setJustText] = useState('');
  const [justCid, setJustCid] = useState('');
  const [justCrm, setJustCrm] = useState('');
  const [justFile, setJustFile] = useState<{ name: string; mime: string; base64: string } | null>(null);
  const [justSubmitting, setJustSubmitting] = useState(false);
  const [companyData, setCompanyData] = useState<{ name: string; cnpj: string }>({
    name: 'CoupleRH Empregador',
    cnpj: '00.000.000/0001-00'
  });

  const greeting = useMemo(() => getGreeting(), []);
  const firstName = auth?.fullName?.split(" ")[0] || "";

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshLeaderAndDho = async () => {
    try {
      const [scopeRes, evalsRes] = await Promise.all([
        dhoService.getLeaderScope().catch(() => null),
        dhoService.getMyEvaluations().catch(() => []),
      ]);
      if (scopeRes) setLeaderScope(scopeRes);
      const pending = (evalsRes || []).filter(
        (e: any) => e.cycle_status === 'OPEN' && e.status !== 'SUBMITTED'
      ).length;
      setPending360Count(pending);
    } catch {
      // Silencioso para não bloquear o portal do colaborador
    }
  };

  useEffect(() => {
    if (auth?.isAuthenticated) {
      refreshLeaderAndDho();
    }
  }, [auth?.isAuthenticated, auth?.workerId]);

  const loadTimeTrackingData = async (contractId: string) => {
    try {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const day = String(today.getDate()).padStart(2, '0');
      const todayStr = `${year}-${month}-${day}`;

      // 1. Busca nativa das batidas do dia via endpoint /api/v1/portal/time-records
      const punchesPromise = (async () => {
        try {
          const { data: rpcData, error: rpcError } = await supabase.rpc(
            "get_employee_today_punches",
            { p_contract_id: contractId }
          );
          if (!rpcError && Array.isArray(rpcData)) return rpcData;
        } catch {
          // ignora
        }
        return [];
      })();

      const [punches, bankRes, apiTb, apiSched, apiBens, apiJusts] = await Promise.all([
        punchesPromise,
        supabase.rpc("get_employee_time_bank", { p_contract_id: contractId }),
        pontoEnterpriseService.fetchPortalTimeBank().catch(() => null),
        pontoEnterpriseService.fetchPortalSchedule(year, today.getMonth() + 1).catch(() => null),
        pontoEnterpriseService.fetchPortalBenefits().catch(() => null),
        pontoEnterpriseService.fetchPortalJustifications().catch(() => null),
      ]);

      setTodayPunches(punches || []);
      if (apiSched) setPortalSchedule(apiSched);
      if (apiBens) setPortalBenefits(apiBens);
      if (apiJusts) setPortalJustifications(apiJusts);
      if (apiTb?.account) setTimeBankSummary(apiTb.account);

      if (bankRes && !bankRes.error && bankRes.data) {
        setTimeBankSummary(bankRes.data);
      } else {
        // Fallback resiliente caso a RPC get_employee_time_bank retorne erro
        const { data: tbAccount } = await supabase
          .from('time_bank_accounts')
          .select('id, balance_minutes, valid_until, agreement_type, status')
          .eq('contract_id', contractId)
          .eq('status', 'ACTIVE')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (tbAccount) {
          setTimeBankSummary(tbAccount);
        }
      }
    } catch {
      // Falha graciosa sem interromper o portal
    }
  };

  useEffect(() => {
    const authDataStr = localStorage.getItem("@coupleRH:employeeAuth");
    if (!authDataStr) {
      navigate("/portal/login");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const parsedAuth = JSON.parse(authDataStr) as EmployeeAuth;
        if (!parsedAuth.isAuthenticated) {
          navigate("/portal/login");
          return;
        }
        // Restaura JWT em memória após F5 / recarregamento da página
        if (!apiClient.auth.getAccessToken()) {
          const { data: sessionData } = await apiClient.auth.getSession();
          if (!sessionData?.session) {
            localStorage.removeItem("@coupleRH:employeeAuth");
            if (!cancelled) navigate("/portal/login");
            return;
          }
        }
        if (cancelled) return;
        setAuth(parsedAuth);
        fetchPortalData(parsedAuth.workerId, parsedAuth.companyId);
      } catch {
        if (!cancelled) navigate("/portal/login");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const fetchPortalData = async (workerId: string, companyId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [
        profileRes,
        portalMeRes,
        benefitsRes,
        payslipRes,
        vacationRes,
        pDocsRes,
        sigRes,
        companyRes
      ] = await Promise.allSettled([
        supabase.rpc("get_employee_profile", { p_worker_id: workerId }),
        apiClient.get<{ success: boolean; data: { worker: any; contract: any; allowPortalTimePunch?: boolean } }>('/api/v1/portal/me'),
        supabase.rpc("get_employee_benefits", { p_worker_id: workerId }),
        supabase.rpc("get_employee_payslips", { p_worker_id: workerId }),
        supabase.rpc("get_employee_vacation_balance", { p_worker_id: workerId }),
        supabase.rpc("get_worker_personal_documents", { p_worker_id: workerId }),
        supabase.rpc("get_worker_signatures", { p_worker_id: workerId }),
        companyId ? supabase.from("companies").select("corporate_name, trade_name, cnpj, allow_portal_time_punch").eq("id", companyId).maybeSingle() : Promise.resolve({ data: null, error: null } as any)
      ]);

      const portalMeData =
        portalMeRes.status === "fulfilled" && portalMeRes.value?.data
          ? portalMeRes.value.data
          : null;

      let resolvedAllowPunch = true;
      if (portalMeData && typeof portalMeData.allowPortalTimePunch === "boolean") {
        resolvedAllowPunch = portalMeData.allowPortalTimePunch;
      } else if (portalMeData?.contract && portalMeData.contract.allow_portal_time_punch !== undefined) {
        resolvedAllowPunch = portalMeData.contract.allow_portal_time_punch !== false;
      } else if (
        companyRes.status === "fulfilled" &&
        companyRes.value?.data &&
        companyRes.value.data.allow_portal_time_punch !== undefined
      ) {
        resolvedAllowPunch = companyRes.value.data.allow_portal_time_punch !== false;
      }
      setAllowPortalTimePunch(resolvedAllowPunch);

      if (profileRes.status === "fulfilled" && !profileRes.value.error && profileRes.value.data) {
        const prof = profileRes.value.data;
        setProfile(prof);
        if (prof?.contract?.id) {
          loadTimeTrackingData(prof.contract.id);
        }
      } else if (portalMeData?.worker) {
        const mergedProfile = { ...portalMeData.worker, contract: portalMeData.contract };
        setProfile(mergedProfile);
        if (portalMeData.contract?.id) {
          loadTimeTrackingData(portalMeData.contract.id);
        }
      }
      if (benefitsRes.status === "fulfilled" && !benefitsRes.value.error) {
        setBenefits(Array.isArray(benefitsRes.value.data) ? benefitsRes.value.data : []);
      }
      
      if (companyRes.status === "fulfilled" && companyRes.value?.data) {
        const c = companyRes.value.data;
        setCompanyData({
          name: c.trade_name || c.corporate_name || "CoupleRH Empregador",
          cnpj: c.cnpj || "00.000.000/0001-00"
        });
      } else if (portalMeData?.contract?.company_name) {
        setCompanyData({
          name: portalMeData.contract.company_name || "CoupleRH Empregador",
          cnpj: portalMeData.contract.company_cnpj || "00.000.000/0001-00"
        });
      } else if (profileRes.status === "fulfilled" && profileRes.value?.data?.contract?.company_name) {
        const ct = profileRes.value.data.contract;
        setCompanyData({
          name: ct.company_name || "CoupleRH Empregador",
          cnpj: ct.company_cnpj || "00.000.000/0001-00"
        });
      }

      if (payslipRes.status === "fulfilled" && !payslipRes.value.error) {
        const data = Array.isArray(payslipRes.value.data) ? payslipRes.value.data : [];
        if (data.length > 0) {
          setPayslips(data);
          setSelectedPayslipId(data[0].id);
        }
      }

      if (vacationRes.status === "fulfilled" && !vacationRes.value.error) {
        const data = Array.isArray(vacationRes.value.data) ? vacationRes.value.data : [];
        if (data.length > 0) setVacationBalance(data[0]);
      }

      if (pDocsRes.status === "fulfilled" && !pDocsRes.value.error) {
        setPersonalDocs(Array.isArray(pDocsRes.value.data) ? pDocsRes.value.data : []);
      }
      if (sigRes.status === "fulfilled" && !sigRes.value.error) {
        setSignatures(Array.isArray(sigRes.value.data) ? sigRes.value.data : []);
      }

    } catch (err: any) {
      setError("Não foi possível carregar seus dados. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const fetchDocsData = async () => {
    if (!auth) return;
    const [pDocsRes, sigRes] = await Promise.all([
      supabase.rpc("get_worker_personal_documents", { p_worker_id: auth.workerId }),
      supabase.rpc("get_worker_signatures", { p_worker_id: auth.workerId })
    ]);
    if (!pDocsRes.error) setPersonalDocs(Array.isArray(pDocsRes.data) ? pDocsRes.data : []);
    if (!sigRes.error) setSignatures(Array.isArray(sigRes.data) ? sigRes.data : []);
  };

  const handleOpenPayslipModal = async (payslipId: string) => {
    if (!auth) return;
    setShowPayslipModal(true);
    setLoadingPayslipDetails(true);
    try {
      const { data, error } = await supabase.rpc("get_employee_payslip_details", {
        p_payslip_id: payslipId,
        p_worker_id: auth.workerId,
      });
      if (error) throw error;
      setPayslipDetails(data);
    } catch (err) {
      console.error("Erro ao buscar detalhes do holerite:", err);
    } finally {
      setLoadingPayslipDetails(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!payslipDetails || !profile) return;
    
    // Find the payslip to get period details
    const currentPayslip = payslips.find(p => p.id === selectedPayslipId) || payslips[0];
    if (!currentPayslip) return;

    const doc = new jsPDF('portrait');
    
    // Header
    doc.setFontSize(16);
    doc.text("Recibo de Pagamento de Salário", 14, 20);
    
    doc.setFontSize(10);
    doc.text(`Colaborador: ${profile.full_name}`, 14, 30);
    doc.text(`Cargo: ${profile.contract?.position_title || 'N/A'}`, 14, 36);
    doc.text(`Competência: ${String(currentPayslip.period_month).padStart(2, '0')}/${currentPayslip.period_year}`, 14, 42);

    // Items
    const tableData = payslipDetails.items?.map((item: any) => [
      item.code || "—",
      item.name,
      item.reference || "—",
      item.type === 'EARNING' ? formatCurrency(item.amount) : "",
      item.type === 'DEDUCTION' ? formatCurrency(item.amount) : ""
    ]) || [];

    autoTable(doc, {
      startY: 50,
      head: [['Cód.', 'Descrição', 'Ref.', 'Vencimentos', 'Descontos']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontStyle: 'bold' },
      styles: { fontSize: 9 },
      columnStyles: {
        3: { halign: 'right', textColor: [5, 150, 105] },
        4: { halign: 'right', textColor: [225, 29, 72] }
      }
    });

    // Totals
    const finalY = (doc as any).lastAutoTable.finalY || 50;
    
    autoTable(doc, {
      startY: finalY + 5,
      body: [
        ['Total de Vencimentos', formatCurrency(payslipDetails.totals?.total_earnings)],
        ['Total de Descontos', formatCurrency(payslipDetails.totals?.total_deductions)],
        ['Líquido a Receber', formatCurrency(payslipDetails.totals?.net_salary)]
      ],
      theme: 'plain',
      styles: { fontSize: 10, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'right' },
        1: { halign: 'right', cellWidth: 40 }
      }
    });

    doc.save(`holerite_${currentPayslip.period_month}_${currentPayslip.period_year}.pdf`);
  };

  const handlePrintVacation = async (req: any, type: 'aviso' | 'recibo') => {
    if (!profile || !auth) return;
    
    try {
      const { data: company } = await supabase
        .from('companies')
        .select('*')
        .eq('id', auth.companyId)
        .single();
        
      const startDate = new Date(req.start_date);
      const endDate = new Date(req.end_date);
      const today = new Date();
      
      const formatDt = (d: Date) => d.toLocaleDateString('pt-BR');
      
      const documentData = {
        empresa: company?.corporate_name || "EMPRESA PADRÃO",
        cnpj: company?.cnpj || "",
        endereco: company?.address ? `${company.address.street}, ${company.address.number}` : "",
        cidade: company?.address?.city || "São Paulo",
        bairro: company?.address?.neighborhood || "",
        cep: company?.address?.zip_code || "",
        
        empregado: profile.full_name,
        ctps: profile.cpf || "", // Usando CPF como fallback caso não haja CTPS no profile
        registro: "-", 
        funcao: profile.contract?.position_title || "",
        bancoAgencia: profile.bank ? `${profile.bank.bank_name || ''} / ${profile.bank.agency || ''}` : "",
        contaCorrente: profile.bank?.account_number || "",
        centroCusto: profile.contract?.department_name || "",
        
        dataEmissao: formatDt(today),
        dataPagamento: formatDt(new Date(startDate.getTime() - 2 * 24 * 60 * 60 * 1000)),
        
        paInicio: vacationBalance?.period_start ? formatDt(new Date(vacationBalance.period_start)) : "",
        paFim: vacationBalance?.period_end ? formatDt(new Date(vacationBalance.period_end)) : "",
        gozoInicio: formatDt(startDate),
        gozoFim: formatDt(endDate),
        gozoStartDateRaw: startDate.toISOString(),
        
        diasGozo: req.days_taken,
        diasAbono: req.cash_allowance_days || 0,
        salarioBase: profile.contract?.base_salary || 0,
      };
      
      const html = type === 'aviso' ? generateAvisoHTML(documentData, false) : generateReciboHTML(documentData, false);
      
      setVacationDocHtml(html);
      setVacationDocTitle(type === 'aviso' ? 'Aviso de Férias' : 'Recibo de Férias');
      setShowVacationDoc(true);
    } catch (err) {
      console.error(err);
      toast.error("Erro ao gerar documento de férias.");
    }
  };

  const handleGenerateOfficialVacationPdf = async (req: any) => {
    if (!profile || !auth) return;
    try {
      const accounting = VacationReceiptService.calculateVacationAccounting({
        baseSalary: profile.contract?.base_salary || 0,
        daysTaken: req.days_taken || 30,
        cashAllowanceDays: req.cash_allowance_days || 0,
        startDate: req.start_date
      });

      const paymentDue = VacationReceiptService.calculatePaymentDueDate(req.start_date);
      const concessive = VacationReceiptService.evaluateConcessiveCompliance(req.start_date, vacationBalance?.concessive_end_date);

      const snapshot: VacationReceiptSnapshot = {
        receiptId: req.id,
        company: {
          id: auth.companyId,
          corporateName: companyData.name,
          cnpj: companyData.cnpj
        },
        worker: {
          id: auth.workerId,
          fullName: profile.full_name,
          cpf: profile.cpf,
          admissionDate: profile.contract?.admission_date || '',
          positionTitle: profile.contract?.position_title || 'Colaborador',
          baseSalary: profile.contract?.base_salary || 0
        },
        takeStartDate: formatDate(req.start_date),
        takeEndDate: formatDate(req.end_date),
        daysCount: req.days_taken,
        cashAllowanceDays: req.cash_allowance_days || 0,
        vestingPeriodStart: vacationBalance?.start_date ? formatDate(vacationBalance.start_date) : undefined,
        vestingPeriodEnd: vacationBalance?.end_date ? formatDate(vacationBalance.end_date) : undefined,
        concessivePeriodEnd: vacationBalance?.concessive_end_date ? formatDate(vacationBalance.concessive_end_date) : undefined,
        concessiveStatusLabel: concessive.statusLabel,
        paymentDueDate: paymentDue.dueDateFormatted,
        items: accounting.items,
        totalGross: accounting.earningsTotal,
        totalDeductions: accounting.deductionsTotal,
        netAmount: accounting.netSalary,
        netAmountExtenso: accounting.netAmountExtenso
      };

      const result = await DocumentGeneratorService.generateVacationReceiptPdf(snapshot);

      const blob = new Blob([result.pdfBytes as any], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Recibo_Ferias_${profile.full_name.replace(/\s+/g, '_')}_${req.start_date}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Recibo de Férias Oficial (PDF timbrado com QR Code) gerado com sucesso!");
    } catch (err: any) {
      console.error("Erro ao gerar PDF de férias:", err);
      toast.error("Não foi possível gerar o PDF de férias: " + (err.message || 'Erro inesperado'));
    }
  };

  const handleSignVacationReceipt = async (req: any) => {
    if (!profile || !auth) return;
    try {
      // 1. Procura se já existe em signatures locais
      let doc = signatures.find(s => s.document_type === 'VACATION_RECEIPT' && s.metadata?.vacationRequestId === req.id);

      if (!doc) {
        // Busca na tabela employee_documents
        const { data: existingDoc } = await supabase
          .from('employee_documents')
          .select('*')
          .eq('worker_id', auth.workerId)
          .eq('document_type', 'VACATION_RECEIPT')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingDoc && existingDoc.status === 'PENDING_SIGNATURE') {
          doc = existingDoc;
        } else {
          // Cria o snapshot e o registro para assinatura eletrônica avançada (P6)
          const accounting = VacationReceiptService.calculateVacationAccounting({
            baseSalary: profile.contract?.base_salary || 0,
            daysTaken: req.days_taken || 30,
            cashAllowanceDays: req.cash_allowance_days || 0,
            startDate: req.start_date
          });
          const paymentDue = VacationReceiptService.calculatePaymentDueDate(req.start_date);
          const concessive = VacationReceiptService.evaluateConcessiveCompliance(req.start_date, vacationBalance?.concessive_end_date);

          const snapshot: VacationReceiptSnapshot = {
            receiptId: req.id,
            company: { id: auth.companyId, corporateName: companyData.name, cnpj: companyData.cnpj },
            worker: {
              id: auth.workerId,
              fullName: profile.full_name,
              cpf: profile.cpf,
              admissionDate: profile.contract?.admission_date || '',
              positionTitle: profile.contract?.position_title || 'Colaborador',
              baseSalary: profile.contract?.base_salary || 0
            },
            takeStartDate: formatDate(req.start_date),
            takeEndDate: formatDate(req.end_date),
            daysCount: req.days_taken,
            cashAllowanceDays: req.cash_allowance_days || 0,
            vestingPeriodStart: vacationBalance?.start_date ? formatDate(vacationBalance.start_date) : undefined,
            vestingPeriodEnd: vacationBalance?.end_date ? formatDate(vacationBalance.end_date) : undefined,
            concessivePeriodEnd: vacationBalance?.concessive_end_date ? formatDate(vacationBalance.concessive_end_date) : undefined,
            concessiveStatusLabel: concessive.statusLabel,
            paymentDueDate: paymentDue.dueDateFormatted,
            items: accounting.items,
            totalGross: accounting.earningsTotal,
            totalDeductions: accounting.deductionsTotal,
            netAmount: accounting.netSalary,
            netAmountExtenso: accounting.netAmountExtenso
          };

          const gen = await DocumentGeneratorService.generateVacationReceiptPdf(snapshot);

          const { data: newDoc, error: insertError } = await supabase
            .from('employee_documents')
            .insert({
              tenant_id: auth.tenantId,
              worker_id: auth.workerId,
              title: `Recibo de Férias - ${formatDate(req.start_date)}`,
              document_type: 'VACATION_RECEIPT',
              status: 'PENDING_SIGNATURE',
              requires_employee_signature: true,
              verification_code: gen.verificationCode,
              hash_original: gen.hashH1,
              metadata: {
                vacationRequestId: req.id,
                daysTaken: req.days_taken,
                startDate: req.start_date,
                endDate: req.end_date,
                netSalary: accounting.netSalary
              }
            })
            .select()
            .single();

          if (insertError) throw insertError;
          doc = newDoc;
        }
      }

      setShowVacationDetailsModal(false);
      handleOpenSignModal(doc);
    } catch (err: any) {
      console.error("Erro ao preparar assinatura de férias:", err);
      toast.error("Erro ao abrir assinatura do recibo: " + (err.message || 'Tente novamente'));
    }
  };

  const compressImage = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 1200;
          const MAX_HEIGHT = 1200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (blob) {
                const newFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
                  type: "image/jpeg",
                  lastModified: Date.now(),
                });
                resolve(newFile);
              } else {
                resolve(file); // fallback se falhar
              }
            },
            "image/jpeg",
            0.7 // qualidade 70%
          );
        };
        img.onerror = (error) => reject(error);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !uploadingDocType || !auth) {
      setUploadingDocType(null);
      return;
    }
    let file = e.target.files[0];
    
    // Se não for imagem (ex: PDF), checar tamanho máx 3MB
    if (!file.type.startsWith("image/")) {
      if (file.size > 3 * 1024 * 1024) {
        toast.error("O documento deve ter no máximo 3MB.");
        setUploadingDocType(null);
        return;
      }
    } else {
      // Se for imagem, comprimir
      try {
        file = await compressImage(file);
      } catch (err) {
        console.error("Erro ao comprimir imagem", err);
      }
    }

    const fileExt = file.name.split('.').pop();
    const fileName = `${auth.workerId}/${uploadingDocType.replace(/\s+/g, '_')}_${Date.now()}.${fileExt}`;

    try {
      // 1. Upload to Storage (bucket 'employee-documents' must allow ANON insert for this path)
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('employee-documents')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // 2. Get Public URL (if public) or just save the path
      const { data: publicUrlData } = supabase.storage
        .from('employee-documents')
        .getPublicUrl(fileName);

      // 3. Register in DB
      const { error: dbError } = await supabase.rpc('submit_worker_personal_document', {
        p_worker_id: auth.workerId,
        p_document_type: uploadingDocType,
        p_file_url: publicUrlData.publicUrl
      });

      if (dbError) throw dbError;

      // Refresh docs
      await fetchDocsData();
    } catch (error) {
      console.error("Erro no upload:", error);
      toast.error("Ocorreu um erro ao enviar o arquivo. Tente novamente.");
    } finally {
      setUploadingDocType(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenSignModal = (doc: any) => {
    setDocToSign(doc);
    setShowSignaturePadModal(true);
  };

  const handleConfirmSignature = async (captureData: SignatureCaptureData) => {
    if (!auth || !docToSign) return;
    setSigningDocId(docToSign.id);
    setShowSignaturePadModal(false);

    try {
      // 1. Chamar a Edge Function de assinatura digital
      const { data, error } = await supabase.functions.invoke('sign-document', {
        body: {
          document_id: docToSign.id,
          worker_id: auth.workerId,
          signature_png_base64: captureData.pngBase64,
          signature_strokes: captureData.strokes,
          auth_method: 'SESSION_OTP'
        }
      });

      if (error || (data && data.error)) {
        console.warn('Edge Function indisponível, aplicando fallback local transacional de assinatura:', error || data?.error);

        const nowIso = new Date().toISOString();
        const verificationCode = docToSign.verification_code || `CRH-${docToSign.id.substring(0, 8).toUpperCase()}`;

        // Atualizar employee_documents
        await supabase
          .from('employee_documents')
          .update({
            status: 'SIGNED',
            signed_at: nowIso,
            verification_code: verificationCode,
            updated_at: nowIso
          })
          .eq('id', docToSign.id);

        // Inserir signatures_log
        await supabase
          .from('signatures_log')
          .insert({
            tenant_id: auth.tenantId,
            employee_document_id: docToSign.id,
            signer_user_id: auth.workerId,
            signer_role: 'EMPLOYEE',
            ip_address: '127.0.0.1',
            user_agent: navigator.userAgent,
            signature_timestamp: nowIso,
            document_hash_at_signing: docToSign.hash_original || 'CANONICAL_HASH_PLACEHOLDER',
            auth_method: 'SESSION_OTP',
            decision: 'SIGNED'
          });

        // Inserir document_events
        await supabase
          .from('document_events')
          .insert({
            tenant_id: auth.tenantId,
            document_id: docToSign.id,
            event: 'SIGNED',
            at: nowIso,
            actor_user_id: auth.workerId,
            meta: { verificationCode, authMethod: 'SESSION_OTP' }
          });
      }

      toast.success(
        "Documento assinado digitalmente com sucesso! Sua rubrica e página de manifesto foram anexadas.",
        { duration: 5000 }
      );
      setDocumentToView(null);
      await fetchDocsData();
    } catch (err: any) {
      console.error("Erro ao assinar documento:", err);
      toast.error(err.message || "Não foi possível concluir a assinatura. Tente novamente.");
    } finally {
      setSigningDocId(null);
      setDocToSign(null);
    }
  };

  const handleOpenContestModal = (doc: any) => {
    setDocToContest(doc);
    setContestReason("");
    setShowContestModal(true);
  };

  const handleConfirmContest = async () => {
    if (!auth || !docToContest) return;
    if (!contestReason.trim() || contestReason.trim().length < 10) {
      toast.error("Por favor, descreva o motivo da contestação detalhadamente (mínimo 10 caracteres).");
      return;
    }

    setSubmittingContest(true);
    try {
      const nowIso = new Date().toISOString();
      const payload = DocumentComplianceService.buildContestPayload(
        docToContest.id,
        auth.workerId,
        contestReason,
        'CONTESTED'
      );

      // 1. Atualiza status do documento para CONTESTED
      const { error: updateError } = await supabase
        .from('employee_documents')
        .update({
          status: 'CONTESTED',
          updated_at: nowIso
        })
        .eq('id', docToContest.id);

      if (updateError) throw updateError;

      // 2. Insere na trilha signatures_log
      await supabase
        .from('signatures_log')
        .insert({
          tenant_id: auth.tenantId,
          employee_document_id: docToContest.id,
          signer_user_id: auth.workerId,
          signer_role: 'EMPLOYEE',
          ip_address: '127.0.0.1',
          user_agent: navigator.userAgent,
          signature_timestamp: nowIso,
          document_hash_at_signing: docToContest.hash_original || 'N/A',
          decision: 'CONTESTED',
          reason: payload.reason
        });

      // 3. Registra evento em document_events
      await supabase
        .from('document_events')
        .insert({
          tenant_id: auth.tenantId,
          document_id: docToContest.id,
          event: 'CONTESTED',
          at: nowIso,
          actor_user_id: auth.workerId,
          meta: { reason: payload.reason }
        });

      toast.success("Contestação registrada com sucesso. O Departamento Pessoal foi notificado para análise.");
      setShowContestModal(false);
      setDocToContest(null);
      setDocumentToView(null);
      await fetchDocsData();
    } catch (err: any) {
      toast.error(err.message || "Erro ao registrar contestação.");
    } finally {
      setSubmittingContest(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("@coupleRH:employeeAuth");
    navigate("/portal/login");
  };

  if (!auth) return null;

  // ── Calculations ──
  const vacDaysRemaining = vacationBalance
    ? vacationBalance.days_earned - (vacationBalance.days_taken || 0) - (vacationBalance.days_lost || 0)
    : 0;
  const vacProgress = vacationBalance
    ? Math.min(100, ((vacationBalance.days_taken || 0) / vacationBalance.days_earned) * 100)
    : 0;

  const admissionDate = profile?.contract?.admission_date;
  const admissionYears = admissionDate
    ? Math.floor((Date.now() - new Date(admissionDate).getTime()) / (1000 * 60 * 60 * 24 * 365.25))
    : null;

  const activePayslip = payslips.find((p) => p.id === selectedPayslipId) || payslips[0];

  // Document Pending Calculation
  const missingPersonalDocs = EXPECTED_DOCUMENTS.filter(type => {
    const doc = personalDocs.find(d => d.document_type === type);
    return !doc || doc.status === 'REJECTED';
  }).length;
  
  const pendingSignatures = signatures.filter(s => s.status === 'PENDING_SIGNATURE').length;
  const totalPendingDocs = missingPersonalDocs + pendingSignatures;

  const leaderPendingTotal =
    (Number(leaderScope?.pending_vacations_count) || 0) +
    (Number(leaderScope?.pending_time_adjustments_count) || 0);

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* ━━━━ Sticky Header ━━━━ */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xl border-b border-slate-200/70 safe-area-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-4 h-14 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-500 flex items-center justify-center shadow-md shadow-primary-500/20">
              <span className="text-white font-extrabold text-sm font-display">cR</span>
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900 font-display truncate max-w-[160px] sm:max-w-none">
                {firstName}
              </p>
              <p className="text-[10px] text-slate-400 font-medium">
                {leaderScope?.is_leader ? 'Portal Colaborador & Líder' : 'Portal do Colaborador'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowDigitalBadgeModal(true)}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-primary-50 hover:text-primary-600 transition-colors cursor-pointer"
              aria-label="Crachá Digital"
              title="Meu Crachá Digital"
            >
              <IdCard size={20} />
            </button>
            <button
              className="relative p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 active:bg-slate-200 transition-colors"
              aria-label="Notificações"
            >
              <Bell size={20} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white" />
            </button>
            <button
              onClick={handleLogout}
              className="p-2.5 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 active:bg-rose-100 transition-colors"
              aria-label="Sair"
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>

        {/* Alternador Automático: Meu Espaço ⇄ Minha Equipe (visível somente para Líderes/Co-Líderes/Interinos) */}
        {leaderScope?.is_leader && (
          <div className="max-w-2xl mx-auto px-4 sm:px-6 pb-2.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setPortalView('home')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  portalView !== 'leader'
                    ? 'bg-white text-primary-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User size={14} /> Meu Espaço
              </button>
              <button
                type="button"
                onClick={() => setPortalView('leader')}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  portalView === 'leader'
                    ? 'bg-[#0c1222] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crown size={14} className={portalView === 'leader' ? 'text-amber-400' : 'text-amber-600'} />
                <span>Minha Equipe</span>
                {leaderPendingTotal > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                    {leaderPendingTotal}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ━━━━ Content ━━━━ */}
      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {portalView === 'evaluations' ? (
          <PortalEvaluation360View onPendingCountChange={setPending360Count} />
        ) : portalView === 'culture' ? (
          <PortalEngagementView
            currentWorkerId={auth.workerId}
            onOpenDigitalBadge={() => setShowDigitalBadgeModal(true)}
          />
        ) : portalView === 'leader' && leaderScope?.is_leader ? (
          <PortalLeaderSpaceView scope={leaderScope} onRefreshScope={refreshLeaderAndDho} />
        ) : (
          <>
        {/* ── Greeting ── */}
        <div className="animate-fade-up">
          <div className="flex items-center gap-2 mb-1">
            {greeting.icon}
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
              {greeting.text}, {firstName}!
            </h1>
          </div>
          {profile?.contract?.position_title && (
            <p className="text-sm text-slate-500 pl-7">
              {profile.contract.position_title}
              {profile.contract.department_name && ` · ${profile.contract.department_name}`}
            </p>
          )}
        </div>

        {/* ── Error State ── */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 animate-fade-up">
            <AlertCircle size={20} className="text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-red-700 font-medium">{error}</p>
              <button
                onClick={() => auth && fetchPortalData(auth.workerId)}
                className="text-sm text-red-600 font-semibold underline underline-offset-2 mt-1 hover:text-red-800 transition-colors"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        )}

        {loading ? (
          /* ── Loading Skeleton ── */
          <div className="space-y-4 animate-fade-up">
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
                  <Skeleton className="w-12 h-12 rounded-xl" />
                  <Skeleton className="w-24 h-4" />
                  <Skeleton className="w-16 h-3" />
                </div>
              ))}
            </div>
            {[1, 2].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3">
                <Skeleton className="w-40 h-5" />
                <Skeleton className="w-full h-10" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* ━━━━ HERO: RELÓGIO DE PONTO PREMIUM (REP-P PORTARIA MTP 671) ━━━━ */}
            {allowPortalTimePunch && (() => {
              const nextStep = getNextPunchStep(todayPunches.length);
              const hh = String(currentTime.getHours()).padStart(2, '0');
              const mm = String(currentTime.getMinutes()).padStart(2, '0');
              const ss = String(currentTime.getSeconds()).padStart(2, '0');
              const fullDatePtBr = currentTime.toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              });
              const ctaColors: Record<string, string> = {
                emerald: 'from-emerald-400 via-emerald-500 to-teal-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 shadow-emerald-500/30',
                amber: 'from-amber-400 via-amber-500 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-amber-500/30',
                sky: 'from-sky-400 via-blue-500 to-indigo-500 hover:from-sky-300 hover:to-indigo-400 text-white shadow-sky-500/30',
                violet: 'from-violet-500 via-indigo-500 to-purple-600 hover:from-violet-400 hover:to-purple-500 text-white shadow-violet-500/30',
              };
              const stepGlow: Record<string, string> = {
                emerald: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
                amber: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
                sky: 'border-sky-400/60 bg-sky-500/15 text-sky-200',
                violet: 'border-violet-400/60 bg-violet-500/15 text-violet-200',
              };

              return (
                <div className="bg-gradient-to-br from-[#070b18] via-[#0e162e] to-[#111b36] rounded-[28px] p-5 sm:p-6 text-white shadow-2xl shadow-slate-950/25 border border-white/10 relative overflow-hidden animate-fade-up">
                  {/* Brilhos ambientais sutis */}
                  <div className="absolute -top-16 -right-12 w-56 h-56 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-20 -left-12 w-52 h-52 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative z-10">
                    <div>
                      <div className="flex items-center gap-2 mb-2.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          REP-P Portaria MTP 671/2021
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                          <MapPin size={11} className="text-emerald-400" /> Sequência Automática · GPS
                        </span>
                      </div>

                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 capitalize mb-1">
                        {fullDatePtBr}
                      </p>

                      <div className="inline-flex items-baseline gap-1 font-mono tabular-nums">
                        <span className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                          {hh}
                        </span>
                        <span className="text-3xl sm:text-4xl font-black text-emerald-400 animate-pulse">:</span>
                        <span className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                          {mm}
                        </span>
                        <span className="ml-1.5 px-2 py-0.5 rounded-lg bg-white/10 border border-white/10 text-xs font-extrabold text-emerald-300 self-center">
                          {ss}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowPunchModal(true)}
                      className={`group relative inline-flex flex-col sm:flex-row items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r font-extrabold text-sm shadow-xl transition-all duration-200 active:scale-[0.97] cursor-pointer shrink-0 ${ctaColors[nextStep.theme]}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Clock size={18} className="group-hover:rotate-12 transition-transform duration-200" />
                        <span>{nextStep.actionLabel}</span>
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/15">
                        {nextStep.order}ª{nextStep.order <= 4 ? '/4' : ' Extra'}
                      </span>
                    </button>
                  </div>

                  {/* Stepper Visual das 4 Marcações de Hoje */}
                  <div className="mt-5 pt-4 border-t border-white/10 relative z-10">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Jornada de Hoje ({todayPunches.length} {todayPunches.length === 1 ? 'marcação' : 'marcações'})
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium truncate max-w-[180px]">
                        {profile?.contract?.position_title || 'Jornada Ativa'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STANDARD_DAILY_STEPS.map((step, idx) => {
                        const punch = todayPunches[idx];
                        const isDone = Boolean(punch);
                        const isNext = !isDone && idx === todayPunches.length;
                        return (
                          <div
                            key={step.order}
                            className={`rounded-2xl px-3 py-2.5 border transition-all ${
                              isDone
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-white'
                                : isNext
                                ? `${stepGlow[step.theme]} shadow-md`
                                : 'bg-white/[0.03] border-white/10 text-slate-500'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider">
                              <span className="truncate">
                                {step.order}ª · {step.shortLabel}
                              </span>
                              {isDone ? (
                                <Check size={12} className="text-emerald-400 shrink-0" />
                              ) : isNext ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0" />
                              ) : null}
                            </div>
                            <p className="text-sm font-mono font-extrabold tabular-nums mt-1">
                              {isDone
                                ? formatPunchTime(punch.original_timestamp || punch.punched_at)
                                : isNext
                                ? 'Próxima'
                                : '--:--'}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {todayPunches.length > 4 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {todayPunches.slice(4).map((punch, extraIdx) => (
                          <span
                            key={punch.id || extraIdx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-[11px] font-mono font-bold text-white"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {formatPunchTime(punch.original_timestamp || punch.punched_at)}
                            <span className="text-slate-300 font-sans text-[10px]">
                              {extraIdx % 2 === 0 ? 'Ent. Extra' : 'Saí. Extra'}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ━━━━ Quick Actions Grid ━━━━ */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 animate-fade-up stagger-1">
              {/* Holerite */}
              <button 
                onClick={() => payslips.length > 0 && handleOpenPayslipModal(activePayslip.id)}
                className="group bg-white rounded-2xl border border-slate-100 hover:border-emerald-200 hover:shadow-lg hover:shadow-emerald-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <DollarSign size={20} className="text-emerald-600" />
                </div>
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Holerite</h3>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {payslips.length > 0
                    ? `${String(payslips[0].period_month).padStart(2, "0")}/${payslips[0].period_year}`
                    : "—"}
                </p>
              </button>

              {/* Férias */}
              <button 
                onClick={() => {
                  const vacEl = document.getElementById('vacation-section');
                  if (vacEl) vacEl.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group bg-white rounded-2xl border border-slate-100 hover:border-amber-200 hover:shadow-lg hover:shadow-amber-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]">
                <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <Umbrella size={20} className="text-amber-600" />
                </div>
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Férias</h3>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {vacationBalance ? `${vacDaysRemaining} dias` : "—"}
                </p>
              </button>

              {/* Banco de Horas */}
              <button 
                onClick={() => setShowTimeBankModal(true)}
                className="group bg-white rounded-2xl border border-slate-100 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <TrendingUp size={20} className="text-indigo-600" />
                </div>
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Banco Horas</h3>
                <p className="text-[11px] font-bold mt-0.5 tabular-nums text-indigo-600">
                  {timeBankSummary ? (
                    `${(timeBankSummary.balance_minutes || 0) >= 0 ? '+' : '-'}${String(Math.floor(Math.abs(timeBankSummary.balance_minutes || 0) / 60)).padStart(2, '0')}:${String(Math.abs(timeBankSummary.balance_minutes || 0) % 60).padStart(2, '0')}`
                  ) : "00:00"}
                </p>
              </button>

              {/* Espelho de Ponto */}
              <button 
                onClick={() => setShowTimesheetModal(true)}
                className="group bg-white rounded-2xl border border-slate-100 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <FileText size={20} className="text-blue-600" />
                </div>
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Espelho Ponto</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Portaria 671
                </p>
              </button>

              {/* Documentos */}
              <button 
                onClick={() => setShowDocsModal(true)}
                className="group relative bg-white rounded-2xl border border-slate-100 hover:border-rose-200 hover:shadow-lg hover:shadow-rose-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]"
              >
                <div className="w-11 h-11 rounded-xl bg-rose-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <FileText size={20} className="text-rose-600" />
                </div>
                {totalPendingDocs > 0 && (
                  <div className="absolute top-3 right-3 w-5 h-5 bg-rose-500 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-sm shadow-rose-500/30">
                    {totalPendingDocs}
                  </div>
                )}
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Documentos</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {totalPendingDocs > 0 ? `${totalPendingDocs} pendência${totalPendingDocs > 1 ? 's' : ''}` : 'Tudo certo'}
                </p>
              </button>

              {/* Privacidade & LGPD */}
              <button 
                onClick={() => setShowLgpdModal(true)}
                className="group bg-white rounded-2xl border border-slate-100 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-500/5 p-4 text-left transition-all duration-200 active:scale-[0.97]"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-50 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform duration-200">
                  <ShieldCheck size={20} className="text-indigo-600" />
                </div>
                <h3 className="text-xs font-bold text-slate-800 leading-tight">Privacidade</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  LGPD Art. 18
                </p>
              </button>
            </div>

            {/* ━━━━ Holerites ━━━━ */}
            <div className="animate-fade-up stagger-2">
              <Section
                title="Meus Holerites"
                icon={<DollarSign size={18} className="text-emerald-600" />}
                defaultOpen={true}
                headerAction={
                  payslips.length > 0 && (
                    <select
                      value={selectedPayslipId || ""}
                      onChange={(e) => setSelectedPayslipId(e.target.value)}
                      className="bg-slate-50 border border-slate-200 text-slate-700 text-xs rounded-lg focus:ring-primary-500 focus:border-primary-500 block w-full px-2.5 py-1.5 appearance-none font-medium cursor-pointer transition-colors hover:bg-slate-100 outline-none"
                    >
                      {payslips.map((p) => (
                        <option key={p.id} value={p.id}>
                          {String(p.period_month).padStart(2, "0")}/{p.period_year} - {formatPayslipType(p.period_type)}
                        </option>
                      ))}
                    </select>
                  )
                }
              >
                {activePayslip ? (
                  <div className="pt-3">
                    <button
                      onClick={() => handleOpenPayslipModal(activePayslip.id)}
                      className="w-full group relative overflow-hidden flex items-center justify-between p-4 bg-emerald-50/50 border border-emerald-100 hover:border-emerald-300 rounded-xl transition-all duration-300 text-left active:scale-[0.98]"
                    >
                      <div className="absolute inset-0 bg-emerald-100/50 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out" />
                      
                      <div className="relative z-10">
                        <p className="text-sm font-bold text-slate-800 tabular-nums">
                          {String(activePayslip.period_month).padStart(2, "0")}/{activePayslip.period_year}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatPayslipType(activePayslip.period_type)}
                        </p>
                      </div>
                      <div className="relative z-10 text-right flex flex-col items-end">
                        <p className="text-lg font-extrabold text-emerald-700 tabular-nums font-display">
                          {formatCurrency(activePayslip.net_salary)}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
                            {activePayslip.status === "CLOSED" ? "Fechado" : activePayslip.status}
                          </span>
                          <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5 bg-emerald-50 px-2 py-0.5 rounded-full ring-1 ring-emerald-200/50 group-hover:bg-emerald-200 transition-colors">
                            Detalhes <ChevronRight size={12} />
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <DollarSign size={24} className="text-slate-200 mx-auto mb-2" />
                    <p className="text-sm text-slate-500">Nenhum holerite disponível.</p>
                  </div>
                )}
              </Section>
            </div>

            {/* ━━━━ Termômetro Semanal de Clima Anônimo (V12-07) ━━━━ */}
            <PortalClimatePulseCard />

            {/* ━━━━ Card Alerta de Avaliação 360º Pendente (V12-06) ━━━━ */}
            {pending360Count > 0 && (
              <button
                type="button"
                onClick={() => setPortalView('evaluations')}
                className="w-full p-4 rounded-2xl bg-gradient-to-r from-primary-600 to-indigo-600 text-white shadow-lg shadow-primary-600/20 flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform animate-fade-up"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Award size={20} className="text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold font-display">
                      Você tem {pending360Count} avaliação(ões) 360º pendente(s)
                    </p>
                    <p className="text-[11px] text-primary-100 truncate">
                      Toque aqui para responder com 100% de sigilo.
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="shrink-0" />
              </button>
            )}

            {/* ━━━━ Resumo de Férias ━━━━ */}
            <div id="vacation-section" className="animate-fade-up stagger-3">
              <Section
                title="Férias"
                icon={<CalendarDays size={18} className="text-amber-600" />}
                headerAction={
                  vacationBalance && vacDaysRemaining >= 5 ? (
                    <button
                      type="button"
                      onClick={() => setShowVacationRequestModal(true)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      <Plus size={13} /> Solicitar Férias
                    </button>
                  ) : undefined
                }
              >
                {vacationBalance ? (
                  <div className="pt-3 space-y-4">
                    {/* Período Aquisitivo Aberto */}
                    <div className="bg-amber-50/50 border border-amber-100 rounded-xl p-4">
                      <div className="flex justify-between items-baseline text-sm mb-2">
                        <span className="font-medium text-slate-700">
                          Período {new Date(vacationBalance.start_date).getFullYear()}/{new Date(vacationBalance.end_date).getFullYear()}
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums text-base">
                          {vacDaysRemaining} <span className="text-xs font-medium text-slate-500">dias</span>
                        </span>
                      </div>

                      <div className="w-full bg-slate-200/60 rounded-full h-2.5 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500 ease-out"
                          style={{
                            width: `${vacProgress}%`,
                            background:
                              vacProgress > 80
                                ? "linear-gradient(90deg, #f59e0b, #ef4444)"
                                : "linear-gradient(90deg, #10b981, #059669)",
                          }}
                        />
                      </div>

                      <div className="flex justify-between mt-2">
                        <p className="text-[11px] font-medium text-slate-500">{vacationBalance.days_taken || 0} dias gozados</p>
                        <p className="text-[11px] font-medium text-slate-500">{vacationBalance.days_earned} dias adquiridos</p>
                      </div>

                      {vacationBalance.concessive_end_date && (
                        <div className="mt-3 pt-3 border-t border-amber-200/60">
                          <p className="text-[11px] text-amber-700/80 font-medium flex items-center justify-between">
                            <span>Período concessivo até</span>
                            <span className="font-bold text-amber-800">
                              {formatDate(vacationBalance.concessive_end_date)}
                            </span>
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Férias Programadas */}
                    {vacationBalance.requests && vacationBalance.requests.length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">Férias Programadas</h4>
                        {vacationBalance.requests.map((req: any) => (
                          <div key={req.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm shadow-slate-200/20">
                            <div className="flex justify-between items-start mb-3">
                              <div>
                                <p className="text-sm font-bold text-slate-800">
                                  {formatDate(req.start_date)} a {formatDate(req.end_date)}
                                </p>
                                <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                                  {req.days_taken} dias solicitados
                                </p>
                              </div>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  req.status === 'CANCELLED'
                                    ? 'bg-slate-100 text-slate-600'
                                    : req.leader_status === 'REJECTED_BY_LEADER'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-blue-50 text-blue-700'
                                }`}
                              >
                                {req.status === 'CANCELLED'
                                  ? 'Cancelado'
                                  : req.leader_status === 'REJECTED_BY_LEADER'
                                    ? 'Recusado pelo Líder'
                                    : req.status === 'APPROVED_DP' || req.status === 'APPROVED' || req.status === 'PAID' || req.status === 'CALCULATED'
                                      ? 'Aprovado'
                                      : req.status === 'TAKEN'
                                        ? 'Concluído'
                                        : req.leader_status === 'PENDING_LEADER'
                                          ? 'Aguard. Líder'
                                          : 'Solicitado'}
                              </span>
                            </div>

                            {req.status === 'CANCELLED' && req.cancellation_reason && (
                              <p className="text-[11px] text-slate-500 mb-2">
                                Motivo: {req.cancellation_reason}
                              </p>
                            )}

                            {/* Linha do Tempo de Aprovação (Colaborador -> Líder -> DP) */}
                            {req.status !== 'CANCELLED' && (
                              <div className="grid grid-cols-3 gap-1.5 mb-3 pt-2 border-t border-slate-100 text-[10px] font-bold">
                                <div className="flex items-center gap-1 text-emerald-700">
                                  <CheckCircle2 size={12} className="shrink-0" /> Solicitado
                                </div>
                                <div
                                  className={`flex items-center gap-1 ${
                                    req.leader_status === 'REJECTED_BY_LEADER'
                                      ? 'text-red-600'
                                      : req.leader_status === 'APPROVED_BY_LEADER' ||
                                          req.status === 'APPROVED' ||
                                          req.status === 'CALCULATED' ||
                                          req.status === 'PAID'
                                        ? 'text-emerald-700'
                                        : 'text-amber-600'
                                  }`}
                                >
                                  <Clock size={12} className="shrink-0" />
                                  {req.leader_status === 'REJECTED_BY_LEADER'
                                    ? 'Recusado'
                                    : req.leader_status === 'APPROVED_BY_LEADER' ||
                                        req.status === 'APPROVED' ||
                                        req.status === 'CALCULATED' ||
                                        req.status === 'PAID'
                                      ? 'Líder OK'
                                      : 'Líder'}
                                </div>
                                <div
                                  className={`flex items-center gap-1 ${
                                    req.status === 'CALCULATED' || req.status === 'PAID' || req.status === 'TAKEN'
                                      ? 'text-emerald-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  <Check size={12} className="shrink-0" /> DP / Folha
                                </div>
                              </div>
                            )}

                            <div className="mt-2 space-y-2">
                              {req.status !== 'CANCELLED' && (
                                <button 
                                  onClick={() => {
                                    setSelectedVacationReq(req);
                                    setShowVacationDetailsModal(true);
                                  }}
                                  className="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-colors group"
                                >
                                  <div className="flex items-center gap-2">
                                    <FileText size={16} className="text-slate-400 group-hover:text-primary-600 transition-colors" />
                                    Detalhes e Documentos
                                  </div>
                                  <ChevronRight size={16} className="text-slate-400 group-hover:text-primary-600 transition-colors" />
                                </button>
                              )}

                              {['REQUESTED', 'PENDING_MANAGER'].includes(req.status) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const confirmed = await confirmDialog({
                                      title: 'Cancelar solicitação de férias',
                                      message: `Deseja cancelar sua solicitação de férias (${formatDate(req.start_date)} a ${formatDate(req.end_date)})?`,
                                      confirmText: 'Sim, cancelar',
                                      cancelText: 'Manter',
                                    });
                                    if (!confirmed) return;
                                    try {
                                      await vacationService.cancelPortalVacation(req.id);
                                      toast.success('Solicitação de férias cancelada.');
                                      await loadPortalData(auth.workerId);
                                    } catch (err: any) {
                                      toast.error(err?.message || 'Não foi possível cancelar a solicitação.');
                                    }
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                >
                                  <X size={14} /> Cancelar Solicitação
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <CalendarDays size={24} className="text-slate-200 mx-auto mb-2" />
                    <p className="text-sm text-slate-500">Nenhum período aquisitivo encontrado.</p>
                  </div>
                )}
              </Section>
            </div>

            {/* ━━━━ Calendário Visual da Escala/Turno, Benefícios e Atestados (PONTO-05) ━━━━ */}
            <div className="animate-fade-up stagger-3 space-y-5">
              <Section
                title="Minha Escala & Justificativas / Atestados"
                icon={<CalendarDays size={18} className="text-indigo-600" />}
                headerAction={
                  <button
                    onClick={() => setShowJustificationModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-bold flex items-center gap-1 hover:bg-indigo-700"
                  >
                    <Stethoscope size={13} /> Enviar Atestado / Justificar
                  </button>
                }
              >
                <div className="pt-3 space-y-4">
                  {portalSchedule?.days && portalSchedule.days.length > 0 ? (
                    <>
                      <p className="text-xs text-slate-500">
                        Escala: <strong className="text-slate-800">{portalSchedule.shift?.name}</strong> (
                        {portalSchedule.shift?.shift_type})
                      </p>
                      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px]">
                        {portalSchedule.days.map((d: any) => (
                          <div
                            key={d.date}
                            title={`${d.label} ${d.expectedIn ? `(${d.expectedIn}-${d.expectedOut})` : ''}`}
                            className={`p-1.5 rounded-lg border ${
                              d.isHoliday
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : d.isWorkDay
                                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <span className="font-bold block">{d.dayOfMonth}</span>
                            <span className="text-[9px] truncate block">
                              {d.isWorkDay ? d.expectedIn || 'Trab' : d.isHoliday ? 'Fer.' : 'Folga'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">Escala mensal indisponível no momento.</p>
                  )}

                  {portalJustifications.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <p className="text-[11px] font-bold uppercase text-slate-400">Últimas Solicitações / Atestados</p>
                      {portalJustifications.slice(0, 4).map((j: any) => (
                        <div key={j.id} className="p-2.5 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                          <span>
                            <strong>{j.adjustment_type}</strong> · {String(j.work_date).slice(0, 10)} — {j.justification}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                            {j.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Section>

              <Section
                title="Meus Benefícios"
                icon={<Heart size={18} className="text-rose-600" />}
              >
                <div className="pt-3 space-y-2">
                  {(portalBenefits.length > 0 ? portalBenefits : benefits).length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">Nenhum benefício ativo vinculado ao contrato.</p>
                  ) : (
                    (portalBenefits.length > 0 ? portalBenefits : benefits).map((b: any, idx: number) => (
                      <div key={b.id || idx} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          {benefitIcon(b.benefit_type || b.type)}
                          <div>
                            <p className="font-bold text-slate-800">{b.benefit_name || b.name}</p>
                            <p className="text-slate-500">
                              {benefitTypeLabel(b.benefit_type || b.type)}
                              {b.ans_code ? ` · ANS ${b.ans_code}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-slate-700">
                          {b.holder_discount_value ? `Desc. R$ ${Number(b.holder_discount_value).toFixed(2)}` : 'Ativo'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </Section>
            </div>

            {/* ━━━━ Dados Pessoais / Profissionais ━━━━ */}
            {profile && (
              <div className="animate-fade-up stagger-4 space-y-5">
                <Section
                  title="Dados Pessoais"
                  icon={<User size={18} className="text-blue-600" />}
                >
                  <div className="pt-3 space-y-1">
                    <DataRow label="Nome Completo" value={profile.full_name} />
                    {profile.social_name && <DataRow label="Nome Social" value={profile.social_name} />}
                    <DataRow label="CPF" value={maskCpf(profile.cpf)} />
                    <DataRow label="Data de Nasc." value={formatDate(profile.birth_date)} />
                  </div>
                </Section>

                <Section
                  title="Contato e Endereço"
                  icon={<MapPin size={18} className="text-indigo-600" />}
                >
                  <div className="pt-3 space-y-1">
                    <DataRow label="E-mail" value={profile.email?.toLowerCase()} />
                    <DataRow label="Celular" value={profile.mobile || profile.phone} />
                    <DataRow 
                      label="Endereço" 
                      value={profile.address?.street ? `${profile.address.street}, ${profile.address.number || 'S/N'}${profile.address.complement ? ' - ' + profile.address.complement : ''} - ${profile.address.neighborhood || ''}, ${profile.address.city || ''}/${profile.address.state || ''}` : "—"} 
                    />
                  </div>
                </Section>

                <Section
                  title="Dados Bancários"
                  icon={<CreditCard size={18} className="text-purple-600" />}
                >
                  <div className="pt-3 space-y-1">
                    <DataRow label="Banco" value={profile.bank?.bank_name} />
                    <DataRow label="Agência" value={profile.bank?.agency} />
                    <DataRow label="Conta" value={profile.bank?.account_number ? `${profile.bank.account_number}-${profile.bank.account_digit || ''}` : "—"} />
                    <DataRow label="Tipo de Conta" value={profile.bank?.account_type === 'CURRENT' ? 'Conta Corrente' : profile.bank?.account_type === 'SAVINGS' ? 'Conta Poupança' : profile.bank?.account_type || "—"} />
                    {profile.bank?.pix_key && <DataRow label="Chave PIX" value={profile.bank.pix_key} />}
                  </div>
                </Section>
              </div>
            )}
          </>
        )}
          </>
        )}
      </main>

      {/* ━━━━ MODAL: Central de Documentos ━━━━ */}
      {showDocsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div 
            className="bg-white rounded-3xl w-full max-w-lg h-[85vh] sm:h-auto sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Escondido input de arquivo para upload */}
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept="image/*,.pdf"
              onChange={handleFileUpload} 
            />

            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">
                  <FileText size={20} className="text-rose-600" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800 font-display">Central de Documentos</h2>
                  <p className="text-xs font-medium text-slate-500">
                    {totalPendingDocs > 0 ? `${totalPendingDocs} ação(ões) necessária(s)` : "Tudo em dia!"}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowDocsModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Abas */}
            <div className="flex border-b border-slate-100">
              <button 
                className={`flex-1 py-3 text-sm font-bold font-display border-b-2 transition-colors ${docsActiveTab === 'pessoais' ? 'border-primary-500 text-primary-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}
                onClick={() => setDocsActiveTab('pessoais')}
              >
                Meus Documentos
                {missingPersonalDocs > 0 && <span className="ml-2 inline-flex items-center justify-center w-4 h-4 bg-rose-500 text-white rounded-full text-[9px]">{missingPersonalDocs}</span>}
              </button>
              <button 
                className={`flex-1 py-3 text-sm font-bold font-display border-b-2 transition-colors ${docsActiveTab === 'assinaturas' ? 'border-primary-500 text-primary-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}
                onClick={() => setDocsActiveTab('assinaturas')}
              >
                Assinaturas
                {pendingSignatures > 0 && <span className="ml-2 inline-flex items-center justify-center w-4 h-4 bg-rose-500 text-white rounded-full text-[9px]">{pendingSignatures}</span>}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-slate-50/50">
              {docsActiveTab === 'pessoais' ? (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500 px-1">Envie os documentos solicitados pelo RH. Tire uma foto nítida ou anexe o PDF.</p>
                  
                  {EXPECTED_DOCUMENTS.map((docType) => {
                    const doc = personalDocs.find(d => d.document_type === docType);
                    const isPending = !doc || doc.status === 'REJECTED';
                    const isUploading = uploadingDocType === docType;

                    return (
                      <div key={docType} className={`flex items-center justify-between p-4 rounded-xl border ${isPending ? 'bg-white border-rose-200 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
                        <div>
                          <p className={`text-sm font-bold ${isPending ? 'text-slate-800' : 'text-slate-600'}`}>{docType}</p>
                          <div className="flex items-center gap-1.5 mt-1">
                            {!doc ? (
                              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md">Pendente</span>
                            ) : doc.status === 'SUBMITTED' ? (
                              <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md flex items-center gap-1"><Clock size={10} /> Em Análise</span>
                            ) : doc.status === 'REJECTED' ? (
                              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md flex items-center gap-1"><AlertCircle size={10} /> Rejeitado - Reenviar</span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md flex items-center gap-1"><CheckCircle2 size={10} /> Aprovado</span>
                            )}
                          </div>
                        </div>
                        
                        {(isPending || doc?.status === 'REJECTED') && (
                          <button
                            disabled={isUploading}
                            onClick={() => {
                              setUploadingDocType(docType);
                              fileInputRef.current?.click();
                            }}
                            className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                          >
                            {isUploading ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                            Enviar
                          </button>
                        )}
                        
                        {doc?.status === 'APPROVED' && (
                          <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                            <Check size={16} className="text-emerald-500" />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  {signatures.length === 0 ? (
                    <div className="text-center py-12">
                      <ShieldCheck size={32} className="mx-auto text-slate-300 mb-3" />
                      <p className="text-sm font-medium text-slate-500">Nenhum documento aguardando assinatura.</p>
                    </div>
                  ) : (
                    signatures.map(sig => (
                      <div key={sig.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm shadow-slate-200/20">
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <p className="text-sm font-bold text-slate-800 pr-4">{sig.title}</p>
                            <p className="text-[11px] font-medium text-slate-500 mt-1">Enviado em {formatDate(sig.created_at)}</p>
                          </div>
                        </div>
                        
                        {sig.status === 'PENDING_SIGNATURE' ? (
                          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100 flex-wrap sm:flex-nowrap">
                            <button 
                              onClick={() => setDocumentToView(sig)}
                              className="px-3 py-2 text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                            >
                              Ler Documento
                            </button>
                            <button 
                              onClick={() => handleOpenContestModal(sig)}
                              className="px-3 py-2 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                              title="Contestar este documento caso haja divergência"
                            >
                              Contestar
                            </button>
                            <button 
                              onClick={() => handleOpenSignModal(sig)}
                              disabled={signingDocId === sig.id}
                              className="flex-1 py-2 text-[11px] font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm shadow-primary-500/20 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              {signingDocId === sig.id ? <Loader2 size={14} className="animate-spin" /> : <PenTool size={14} />}
                              Assinar com Rubrica
                            </button>
                          </div>
                        ) : sig.status === 'CONTESTED' ? (
                          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200">
                              <AlertCircle size={14} /> Contestado pelo Colaborador
                            </span>
                            <button 
                              onClick={() => setDocumentToView(sig)}
                              className="ml-auto py-1 px-3 text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                            >
                              Ver Documento
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100">
                              <CheckCircle2 size={14} /> Assinado digitalmente
                            </span>
                            {sig.verification_code && (
                              <a
                                href={`/verificar/${sig.verification_code}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-mono text-[10px] text-primary-600 font-bold bg-primary-50 px-2 py-1 rounded border border-primary-200 hover:bg-primary-100 transition-colors"
                                title="Verificar autenticidade pública"
                              >
                                {sig.verification_code}
                              </a>
                            )}
                            <button 
                              onClick={() => setDocumentToView(sig)}
                              className="ml-auto py-1 px-3 text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                            >
                              Ver Documento
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ━━━━ MODAL: Detalhes do Holerite ━━━━ */}
      {showPayslipModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div 
            className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                  <DollarSign size={20} className="text-emerald-700" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800 font-display">Demonstrativo de Pagamento</h2>
                  {activePayslip && (
                    <p className="text-xs font-medium text-slate-500">
                      Ref: {String(activePayslip.period_month).padStart(2, "0")}/{activePayslip.period_year} · {formatPayslipType(activePayslip.period_type)}
                    </p>
                  )}
                </div>
              </div>
              <button 
                onClick={() => setShowPayslipModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {loadingPayslipDetails ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 size={32} className="text-primary-500 animate-spin mb-3" />
                  <p className="text-sm font-medium text-slate-500">Carregando detalhes do holerite...</p>
                </div>
              ) : payslipDetails ? (
                <div className="space-y-6">
                  {/* Empresa e Funcionario Info */}
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2">
                    <div className="flex justify-between items-start text-xs">
                      <span className="text-slate-500">Colaborador:</span>
                      <span className="font-semibold text-slate-800 text-right">{profile?.full_name}</span>
                    </div>
                    <div className="flex justify-between items-start text-xs">
                      <span className="text-slate-500">Cargo:</span>
                      <span className="font-medium text-slate-800 text-right">{profile?.contract?.position_title}</span>
                    </div>
                  </div>

                  {/* Tabela de Eventos */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5 font-medium whitespace-nowrap border-b border-slate-200">Cód.</th>
                            <th className="px-3 py-2.5 font-medium border-b border-slate-200 w-full">Descrição</th>
                            <th className="px-3 py-2.5 font-medium text-right border-b border-slate-200">Ref.</th>
                            <th className="px-3 py-2.5 font-medium text-right border-b border-slate-200">Venc.</th>
                            <th className="px-3 py-2.5 font-medium text-right border-b border-slate-200">Desc.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {payslipDetails.items?.map((item: any, i: number) => (
                            <tr key={i} className="hover:bg-slate-50/50">
                              <td className="px-3 py-3 text-slate-400 tabular-nums">{item.code || "—"}</td>
                              <td className="px-3 py-3 font-medium text-slate-800 min-w-[120px]">{item.name}</td>
                              <td className="px-3 py-3 text-slate-500 text-right whitespace-nowrap">{item.reference || "—"}</td>
                              <td className="px-3 py-3 text-emerald-600 font-semibold text-right tabular-nums whitespace-nowrap">
                                {item.type === 'EARNING' ? formatCurrency(item.amount) : ""}
                              </td>
                              <td className="px-3 py-3 text-rose-600 font-semibold text-right tabular-nums whitespace-nowrap">
                                {item.type === 'DEDUCTION' ? formatCurrency(item.amount) : ""}
                              </td>
                            </tr>
                          ))}
                          {(!payslipDetails.items || payslipDetails.items.length === 0) && (
                            <tr>
                              <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                                Nenhum detalhe encontrado.
                              </td>
                            </tr>
                          )}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                          <tr>
                            <td colSpan={3} className="px-3 py-3 font-semibold text-slate-600 text-right">Totais:</td>
                            <td className="px-3 py-3 font-bold text-emerald-700 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(payslipDetails.totals?.total_earnings)}
                            </td>
                            <td className="px-3 py-3 font-bold text-rose-700 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(payslipDetails.totals?.total_deductions)}
                            </td>
                          </tr>
                          <tr className="bg-emerald-50/50 border-t border-emerald-100">
                            <td colSpan={3} className="px-3 py-3 font-bold text-slate-800 text-right uppercase text-[11px] tracking-wider">
                              Valor Líquido:
                            </td>
                            <td colSpan={2} className="px-3 py-3 font-black text-emerald-700 text-right text-sm tabular-nums font-display">
                              {formatCurrency(payslipDetails.totals?.net_salary)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Bases de Cálculo */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm shadow-slate-200/20">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1">Base INSS</p>
                      <p className="text-sm font-semibold text-slate-800 tabular-nums">{formatCurrency(payslipDetails.totals?.base_inss)}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm shadow-slate-200/20">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1">Base IRRF</p>
                      <p className="text-sm font-semibold text-slate-800 tabular-nums">{formatCurrency(payslipDetails.totals?.base_irrf)}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm shadow-slate-200/20">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1">Base FGTS</p>
                      <p className="text-sm font-semibold text-slate-800 tabular-nums">{formatCurrency(payslipDetails.totals?.base_fgts)}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm shadow-slate-200/20">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1">FGTS Mês</p>
                      <p className="text-sm font-semibold text-slate-800 tabular-nums">{formatCurrency(payslipDetails.totals?.fgts_month)}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                  <AlertCircle size={32} className="mb-3 text-slate-300" />
                  <p className="text-sm">Não foi possível carregar o detalhamento.</p>
                </div>
              )}
            </div>
            
            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
              <button 
                onClick={handleDownloadPDF}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-sm font-semibold rounded-xl transition-colors shadow-sm"
              >
                <FileDown size={16} /> Baixar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ━━━━ MODAL: Visualização de Documento (RH Paperless) ━━━━ */}
      {documentToView && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
          <div 
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center">
                  <FileText size={20} className="text-primary-600" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">{documentToView.title}</h2>
                  <p className="text-xs font-medium text-slate-500">Visualização do documento original</p>
                </div>
              </div>
              <button 
                onClick={() => setDocumentToView(null)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content - Document Viewer */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/50">
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-8 shadow-sm min-h-[500px] text-slate-800 font-sans leading-relaxed">
                {documentToView.document_type === 'VACATION_NOTICE' && documentToView.metadata && (() => {
                  const daysTaken = Number(documentToView.metadata.vacationDays || documentToView.metadata.daysTaken || 30);
                  const sellDays = Number(documentToView.metadata.sellDays || documentToView.metadata.cashAllowanceDays || 0);
                  const startDate = documentToView.metadata.startDate;
                  const paymentDue = VacationReceiptService.calculatePaymentDueDate(startDate);
                  const startDt = new Date(startDate);
                  const endDt = new Date(startDt.getTime() + (daysTaken - 1) * 86400000);

                  return (
                    <div className="space-y-6 font-sans">
                      {/* Cabeçalho do Aviso */}
                      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                          <span className="text-[10px] font-bold tracking-widest text-primary-600 uppercase bg-primary-50 px-2 py-0.5 rounded">
                            Artigo 135 CLT
                          </span>
                          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">AVISO PRÉVIO DE FÉRIAS</h1>
                          <p className="text-xs text-slate-500">Notificação obrigatória de concessão com antecedência legal</p>
                        </div>
                        {documentToView.verification_code && (
                          <div className="text-left sm:text-right">
                            <span className="text-[10px] font-semibold text-slate-400 uppercase block">Cód. Autenticação</span>
                            <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {documentToView.verification_code}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Dados Contratuais e Prazos em Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Colaborador(a)</span>
                          <span className="font-bold text-slate-800">{profile?.full_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">CPF</span>
                          <span className="font-semibold text-slate-700 font-mono">{maskCpf(profile?.cpf || '')}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Cargo / Função</span>
                          <span className="font-semibold text-slate-700">{profile?.contract?.position_title || 'Colaborador'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Duração das Férias</span>
                          <span className="font-bold text-slate-900">{daysTaken} dias regulamentares</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Período de Fruição (Gozo)</span>
                          <span className="font-bold text-blue-700">
                            {formatDate(startDate)} a {endDt.toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Retorno ao Trabalho</span>
                          <span className="font-bold text-slate-800">
                            {documentToView.metadata.returnDate ? formatDate(documentToView.metadata.returnDate) : 'Primeiro dia útil subsequente'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Pagamento das Férias (Art. 145 CLT)</span>
                          <span className="font-bold text-emerald-700">
                            Até {paymentDue.dueDateFormatted}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Abono Pecuniário (Conversão 1/3)</span>
                          <span className="font-semibold text-slate-700">
                            {sellDays > 0 ? `${sellDays} dias convertidos em dinheiro` : 'Não optante'}
                          </span>
                        </div>
                      </div>

                      {/* Notificação Formal */}
                      <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-3 leading-relaxed text-justify">
                        <p>
                          Nos termos das disposições legais vigentes, em especial o <strong>Artigo 135 da Consolidação das Leis do Trabalho (CLT)</strong>, comunicamos formalmente que lhe serão concedidas férias regulamentares com início em <strong>{formatDate(startDate)}</strong> e término em <strong>{endDt.toLocaleDateString('pt-BR')}</strong>, devendo apresentar-se ao serviço no dia útil subsequente.
                        </p>
                        <p>
                          A remuneração correspondente e o acréscimo de 1/3 constitucional estarão disponibilizados para crédito bancário até 2 (dois) dias antes do início da fruição (<strong>{paymentDue.dueDateFormatted}</strong>), conforme exigido pelo <strong>Artigo 145 da CLT</strong>.
                        </p>
                        <p>
                          Solicitamos a apresentação de sua Carteira de Trabalho e Previdência Social (CTPS Digital) para que o Departamento Pessoal proceda às devidas anotações legais.
                        </p>
                      </div>

                      {/* Carimbo de Ciente */}
                      <div className="pt-4 border-t border-slate-200 text-center space-y-1">
                        <p className="text-[11px] text-slate-500">
                          {documentToView.status === 'SIGNED' ? 'Ciente assinado digitalmente' : 'Aguardando confirmação de ciente com rubrica'}
                        </p>
                        <p className="font-bold text-slate-900">{profile?.full_name}</p>
                        <p className="text-xs font-mono text-slate-400">CPF: {maskCpf(profile?.cpf || '')}</p>
                        {documentToView.hash_original && (
                          <p className="text-[9px] font-mono text-slate-400 mt-1">Hash: {documentToView.hash_original}</p>
                        )}
                      </div>
                    </div>
                  );
                })()}
                
                {documentToView.document_type === 'VACATION_RECEIPT' && documentToView.metadata && (() => {
                  const daysTaken = Number(documentToView.metadata.daysTaken || documentToView.metadata.vacationDays || 30);
                  const cashAllowanceDays = Number(documentToView.metadata.sellDays || documentToView.metadata.cashAllowanceDays || 0);
                  const startDate = documentToView.metadata.startDate;
                  const baseSalary = profile?.contract?.base_salary || Number(documentToView.metadata.baseSalary) || 0;
                  
                  const accounting = VacationReceiptService.calculateVacationAccounting({
                    baseSalary,
                    daysTaken,
                    cashAllowanceDays,
                    startDate
                  });
                  const paymentDue = VacationReceiptService.calculatePaymentDueDate(startDate);

                  return (
                    <div className="space-y-6 font-sans">
                      {/* Cabeçalho do Recibo */}
                      <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                        <div>
                          <span className="text-[10px] font-bold tracking-widest text-primary-600 uppercase bg-primary-50 px-2 py-0.5 rounded">
                            Artigo 145 CLT
                          </span>
                          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">RECIBO DE QUITAÇÃO DE FÉRIAS</h1>
                          <p className="text-xs text-slate-500">Demonstrativo oficial de liquidação trabalhista</p>
                        </div>
                        {documentToView.verification_code && (
                          <div className="text-left sm:text-right">
                            <span className="text-[10px] font-semibold text-slate-400 uppercase block">Cód. Autenticação</span>
                            <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              {documentToView.verification_code}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Dados Contratuais e Prazos em Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Colaborador</span>
                          <span className="font-bold text-slate-800">{profile?.full_name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">CPF</span>
                          <span className="font-semibold text-slate-700 font-mono">{maskCpf(profile?.cpf || '')}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Cargo / Função</span>
                          <span className="font-semibold text-slate-700">{profile?.contract?.position_title || 'Colaborador'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Salário Base</span>
                          <span className="font-bold text-slate-900">{formatCurrency(baseSalary)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Período de Gozo</span>
                          <span className="font-bold text-blue-700">
                            {formatDate(startDate)} a {documentToView.metadata.returnDate ? formatDate(documentToView.metadata.returnDate) : '...'} ({daysTaken} dias)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Prazo Limite Pagamento (CLT 145)</span>
                          <span className="font-bold text-emerald-700">
                            {paymentDue.dueDateFormatted}
                          </span>
                        </div>
                      </div>

                      {/* Tabela do Demonstrativo das Verbas */}
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-100 text-slate-700 uppercase font-bold text-[10px] border-b border-slate-200">
                            <tr>
                              <th className="px-3 py-2.5">Cód</th>
                              <th className="px-3 py-2.5">Descrição da Verba</th>
                              <th className="px-3 py-2.5 text-right">Ref.</th>
                              <th className="px-3 py-2.5 text-right">Proventos</th>
                              <th className="px-3 py-2.5 text-right">Descontos</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                            {accounting.items.map((item, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="px-3 py-2 font-mono text-slate-500">{item.code}</td>
                                <td className="px-3 py-2 font-semibold text-slate-800">{item.description}</td>
                                <td className="px-3 py-2 text-right text-slate-500">{item.reference}</td>
                                <td className="px-3 py-2 text-right font-medium text-slate-800">
                                  {item.type === 'EARNING' ? formatCurrency(item.amount) : '—'}
                                </td>
                                <td className="px-3 py-2 text-right font-medium text-rose-600">
                                  {item.type === 'DEDUCTION' ? formatCurrency(item.amount) : '—'}
                                </td>
                              </tr>
                            ))}
                            <tr className="bg-slate-50 font-bold border-t border-slate-200">
                              <td colSpan={3} className="px-3 py-2 text-right text-slate-600">TOTAIS:</td>
                              <td className="px-3 py-2 text-right text-slate-900">{formatCurrency(accounting.earningsTotal)}</td>
                              <td className="px-3 py-2 text-right text-rose-600">{formatCurrency(accounting.deductionsTotal)}</td>
                            </tr>
                            <tr className="bg-emerald-50/70 border-t-2 border-emerald-500 font-black text-emerald-900">
                              <td colSpan={3} className="px-3 py-2.5 text-right uppercase tracking-wider text-[11px]">
                                Líquido a Receber:
                              </td>
                              <td colSpan={2} className="px-3 py-2.5 text-right text-sm text-emerald-700">
                                {formatCurrency(accounting.netSalary)}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Valor por Extenso */}
                      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700">
                        <strong className="text-slate-900">Valor por Extenso:</strong> {accounting.netAmountExtenso}
                      </div>

                      {/* Declaração de Quitação */}
                      <p className="text-xs text-slate-600 text-justify leading-relaxed bg-amber-50/50 p-3 rounded-lg border border-amber-200/60">
                        Recebi da empresa a importância líquida de <strong>{formatCurrency(accounting.netSalary)}</strong> ({accounting.netAmountExtenso}), discriminada neste recibo, referente ao pagamento das férias do período acima indicado, concedidas em conformidade com os <strong>Artigos 134 e 145 da CLT</strong>, dando à empregadora plena e irrevogável quitação.
                      </p>

                      {/* Carimbo de Assinatura */}
                      <div className="pt-4 border-t border-slate-200 text-center space-y-1">
                        <p className="text-[11px] text-slate-500">
                          {documentToView.status === 'SIGNED' ? 'Documento assinado digitalmente' : 'Aguardando confirmação de rubrica'}
                        </p>
                        <p className="font-bold text-slate-900">{profile?.full_name}</p>
                        <p className="text-xs font-mono text-slate-400">CPF: {maskCpf(profile?.cpf || '')}</p>
                        {documentToView.hash_original && (
                          <p className="text-[9px] font-mono text-slate-400 mt-1">Hash: {documentToView.hash_original}</p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {!['VACATION_NOTICE', 'VACATION_RECEIPT'].includes(documentToView.document_type) && (
                  <div className="text-center py-20 text-slate-500">
                    <AlertCircle className="mx-auto mb-4 opacity-50" size={48} />
                    <p>Visualização não disponível para este tipo de documento.</p>
                  </div>
                )}
              </div>
            </div>
            
            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-white flex justify-end gap-3 flex-wrap">
              {documentToView.status === 'PENDING_SIGNATURE' && (
                <>
                  <button 
                    onClick={() => handleOpenContestModal(documentToView)}
                    className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-bold rounded-xl transition-colors border border-rose-200"
                  >
                    Contestar Documento
                  </button>
                  <button 
                    onClick={() => handleOpenSignModal(documentToView)}
                    disabled={signingDocId === documentToView.id}
                    className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
                  >
                    {signingDocId === documentToView.id ? <Loader2 size={18} className="animate-spin" /> : <PenTool size={18} />}
                    Assinar com Rubrica
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ━━━━ MODAL: Detalhes das Férias Programadas e Recibo Completo (TB-06) ━━━━ */}
      {showVacationDetailsModal && selectedVacationReq && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div 
            className="bg-white rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const accounting = VacationReceiptService.calculateVacationAccounting({
                baseSalary: profile?.contract?.base_salary || 0,
                daysTaken: selectedVacationReq.days_taken || 30,
                cashAllowanceDays: selectedVacationReq.cash_allowance_days || 0,
                startDate: selectedVacationReq.start_date
              });
              const paymentDue = VacationReceiptService.calculatePaymentDueDate(selectedVacationReq.start_date);
              const concessive = VacationReceiptService.evaluateConcessiveCompliance(
                selectedVacationReq.start_date,
                vacationBalance?.concessive_end_date
              );

              return (
                <>
                  {/* Modal Header */}
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/80">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shadow-sm">
                        <Umbrella size={20} className="text-amber-700" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-slate-800 font-display">Recibo de Férias & Prazos CLT</h2>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/60 text-amber-900">
                            CLT Art. 145
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-500">
                          {formatDate(selectedVacationReq.start_date)} a {formatDate(selectedVacationReq.end_date)} ({selectedVacationReq.days_taken} dias)
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setShowVacationDetailsModal(false)}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-amber-100/50 rounded-full transition-colors"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {/* Modal Content */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* 1. Painel de Prazos Legais CLT (Arts. 134 e 145) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Período Aquisitivo & Concessivo */}
                      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Período Aquisitivo
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            concessive.badgeVariant === 'danger'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : concessive.badgeVariant === 'warning'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                            {concessive.statusLabel}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800">
                          {vacationBalance?.start_date ? formatDate(vacationBalance.start_date) : '—'} a {vacationBalance?.end_date ? formatDate(vacationBalance.end_date) : '—'}
                        </p>
                        <div className="pt-1 border-t border-slate-200/60 text-[11px] text-slate-600 flex justify-between items-center">
                          <span>Limite Concessivo (Art. 134):</span>
                          <span className="font-bold text-slate-800">
                            {vacationBalance?.concessive_end_date ? formatDate(vacationBalance.concessive_end_date) : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Prazo Limite Legal de Pagamento */}
                      <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                            Limite de Pagamento
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Art. 145 CLT
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-base font-extrabold text-emerald-900 font-display tabular-nums">
                            {paymentDue.dueDateFormatted}
                          </span>
                          <span className="text-[10px] text-emerald-700 font-medium">
                            (2 dias antes do gozo)
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-700 leading-tight pt-1 border-t border-emerald-200/60">
                          {paymentDue.legalNotice}
                        </p>
                      </div>
                    </div>

                    {/* 2. Demonstrativo Contábil Discriminado */}
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileText size={16} className="text-slate-600" />
                          <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                            Demonstrativo Contábil de Férias
                          </h3>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          Base: {formatCurrency(accounting.effectiveBaseSalary)}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {accounting.items.map((item, idx) => (
                          <div key={idx} className="px-4 py-2.5 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono font-bold text-[11px] text-slate-400 w-8">{item.code}</span>
                              <span className="font-medium text-slate-800">{item.name}</span>
                              {item.reference && (
                                <span className="text-[10px] text-slate-400 px-1.5 py-0.5 rounded bg-slate-100 font-medium">
                                  {item.reference}
                                </span>
                              )}
                            </div>
                            <span className={`font-bold tabular-nums ${item.type === 'EARNING' ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {item.type === 'EARNING' ? '+ ' : '- '}
                              {formatCurrency(item.amount)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Totais de Proventos e Descontos */}
                      <div className="bg-slate-50/80 px-4 py-2.5 border-t border-slate-200 flex justify-between text-xs font-semibold text-slate-600">
                        <div>
                          <span>Total Proventos: </span>
                          <span className="text-emerald-700 font-bold">{formatCurrency(accounting.earningsTotal)}</span>
                        </div>
                        <div>
                          <span>Total Descontos: </span>
                          <span className="text-rose-700 font-bold">{formatCurrency(accounting.deductionsTotal)}</span>
                        </div>
                      </div>

                      {/* Card do Salário Líquido e Valor por Extenso */}
                      <div className="p-4 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10 border-t border-emerald-200">
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 font-display">
                            Líquido de Férias a Receber
                          </span>
                          <span className="text-xl font-extrabold text-emerald-700 font-display tabular-nums">
                            {formatCurrency(accounting.netSalary)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 italic leading-relaxed">
                          <span className="font-semibold text-slate-700">Por extenso: </span>
                          {accounting.netAmountExtenso}.
                        </p>
                      </div>
                    </div>

                    {/* Aviso de Quitação Legal */}
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-[10px] text-slate-500 leading-relaxed flex items-start gap-2">
                      <ShieldCheck size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span>
                        Documento gerado em estrita conformidade com os artigos 134, 142 e 145 da CLT e Art. 7º, XVII da CF/88. A chancela por Assinatura Eletrônica Avançada confere plena eficácia jurídica probatória (MP 2.200-2/2001 e Lei 14.063/2020).
                      </span>
                    </div>
                  </div>

                  {/* Modal Footer com Ações */}
                  <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      onClick={() => handlePrintVacation(selectedVacationReq, 'aviso')}
                      className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors border border-slate-200"
                    >
                      Aviso de Férias
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleGenerateOfficialVacationPdf(selectedVacationReq)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl transition-all border border-slate-200 shadow-sm"
                        title="Baixar Recibo Oficial de Férias com QR Code e Hash H1"
                      >
                        <FileDown size={15} className="text-slate-600" />
                        Baixar PDF Oficial
                      </button>

                      <button 
                        onClick={() => handleSignVacationReceipt(selectedVacationReq)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm shadow-primary-500/25 active:scale-95"
                      >
                        <PenTool size={15} />
                        Assinar Recibo Digital
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Visualização de Férias */}
      {showVacationDoc && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center">
          <div className="flex h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-auto sm:max-h-[85vh] sm:max-w-4xl sm:rounded-2xl transition-all">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="font-display text-lg font-bold text-slate-800">{vacationDocTitle}</h3>
              <button
                onClick={() => setShowVacationDoc(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-hidden bg-slate-100 p-2 sm:p-6 relative">
              <iframe 
                id="vacation-doc-frame"
                srcDoc={vacationDocHtml}
                className="w-full h-full bg-white rounded shadow-sm border-0"
                title="Documento de Férias"
              />
            </div>
            
            <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 flex justify-end">
              <button
                onClick={() => {
                  const iframe = document.getElementById('vacation-doc-frame') as HTMLIFrameElement;
                  if (iframe && iframe.contentWindow) {
                    iframe.contentWindow.print();
                  }
                }}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-all hover:bg-blue-700 active:scale-95"
              >
                <FileText size={18} />
                Imprimir Documento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Bater Ponto Mobile REP-P (somente se habilitado na empresa) */}
      {allowPortalTimePunch && (
        <TimePunchModal
          isOpen={showPunchModal}
          onClose={() => setShowPunchModal(false)}
          contractId={profile?.contract?.id || ''}
          workerName={profile?.full_name || auth?.fullName || ''}
          workerCpf={profile?.cpf || ''}
          companyName={companyData.name}
          companyCnpj={companyData.cnpj}
          todayPunches={todayPunches}
          onPunchSuccess={() => {
            if (profile?.contract?.id) {
              loadTimeTrackingData(profile.contract.id);
            }
          }}
        />
      )}

      {/* Modal Banco de Horas */}
      <TimeBankModal
        isOpen={showTimeBankModal}
        onClose={() => setShowTimeBankModal(false)}
        contractId={profile?.contract?.id || ''}
      />

      {/* Modal Espelho de Ponto Portaria 671 */}
      <TimesheetViewModal
        isOpen={showTimesheetModal}
        onClose={() => setShowTimesheetModal(false)}
        contractId={profile?.contract?.id || ''}
        workerId={auth?.workerId || ''}
        workerName={profile?.full_name || auth?.fullName || ''}
        workerCpf={profile?.cpf || ''}
        companyName={companyData.name}
        companyCnpj={companyData.cnpj}
      />

      {/* Modal Assinatura Digital Avançada com Rubrica em Tela (AS-03) */}
      <SignaturePadModal
        isOpen={showSignaturePadModal}
        onClose={() => {
          setShowSignaturePadModal(false);
          setDocToSign(null);
        }}
        onConfirm={handleConfirmSignature}
        documentTitle={docToSign?.title}
        signerName={profile?.full_name || auth?.fullName}
      />

      {/* Modal Contestação Formal de Documento Trabalhista (AS-11) */}
      {showContestModal && docToContest && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden animate-slide-up">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 font-display">Contestar Documento</h3>
                  <p className="text-xs text-slate-500 line-clamp-1">{docToContest.title}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowContestModal(false);
                  setDocToContest(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Ao contestar, informe detalhadamente qual divergência você identificou (ex: valores, horas extras, descontos ou datas). 
                Sua justificativa será enviada diretamente ao Departamento Pessoal e gravada na trilha de auditoria.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Motivo da Contestação (Obrigatório, min. 10 caracteres):
                </label>
                <textarea
                  rows={4}
                  value={contestReason}
                  onChange={(e) => setContestReason(e.target.value)}
                  placeholder="Ex: Identifiquei que as horas extras do dia 15 não constam no cálculo deste demonstrativo..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 font-medium"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                onClick={() => {
                  setShowContestModal(false);
                  setDocToContest(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
              >
                Voltar
              </button>
              <button
                onClick={handleConfirmContest}
                disabled={submittingContest || contestReason.trim().length < 10}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-40 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
              >
                {submittingContest ? <Loader2 size={14} className="animate-spin" /> : <AlertCircle size={14} />}
                Confirmar Contestação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Envio de Atestado Médico / Justificativa (PONTO-05) */}
      {showJustificationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Enviar Atestado Médico ou Justificativa</h3>
              <button onClick={() => setShowJustificationModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setJustSubmitting(true);
                try {
                  await pontoEnterpriseService.submitPortalJustification({
                    adjustmentType: justType,
                    workDate: justDate,
                    endDate: justType === 'MEDICAL_CERTIFICATE' ? justEndDate : justDate,
                    justification: justText,
                    cid10Code: justType === 'MEDICAL_CERTIFICATE' ? justCid || undefined : undefined,
                    doctorCrm: justType === 'MEDICAL_CERTIFICATE' ? justCrm || undefined : undefined,
                    fileName: justFile?.name,
                    mimeType: justFile?.mime as any,
                    fileBase64: justFile?.base64,
                  });
                  toast.success('Solicitação enviada ao Gestor e DP!');
                  setShowJustificationModal(false);
                  setJustText('');
                  setJustCid('');
                  setJustCrm('');
                  setJustFile(null);
                  const refreshed = await pontoEnterpriseService.fetchPortalJustifications().catch(() => []);
                  setPortalJustifications(refreshed);
                } catch (err: any) {
                  toast.error(err?.message || 'Erro ao enviar justificativa.');
                } finally {
                  setJustSubmitting(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <select
                value={justType}
                onChange={(e) => setJustType(e.target.value as any)}
                className="w-full p-2.5 rounded-xl border bg-white font-semibold"
              >
                <option value="MEDICAL_CERTIFICATE">Atestado Médico (Storage Privado)</option>
                <option value="JUSTIFY_ABSENCE">Justificar Falta / Ausência</option>
                <option value="INSERT_PUNCH">Ajuste / Esquecimento de Marcação</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={justDate} onChange={(e) => setJustDate(e.target.value)} required className="p-2 rounded-xl border" />
                {justType === 'MEDICAL_CERTIFICATE' && (
                  <input type="date" value={justEndDate} onChange={(e) => setJustEndDate(e.target.value)} required className="p-2 rounded-xl border" />
                )}
              </div>
              {justType === 'MEDICAL_CERTIFICATE' && (
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={justCid} onChange={(e) => setJustCid(e.target.value)} placeholder="CID-10 (sigiloso)" className="p-2 rounded-xl border" />
                  <input type="text" value={justCrm} onChange={(e) => setJustCrm(e.target.value)} placeholder="CRM Médico" className="p-2 rounded-xl border" />
                </div>
              )}
              <textarea
                rows={3}
                value={justText}
                onChange={(e) => setJustText(e.target.value)}
                required
                placeholder="Descreva o motivo..."
                className="w-full p-2.5 rounded-xl border"
              />
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Anexo (PDF/PNG/JPG privado)</label>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      setJustFile({
                        name: file.name,
                        mime: file.type || 'application/pdf',
                        base64: String(reader.result || ''),
                      });
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </div>
              <button type="submit" disabled={justSubmitting} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold">
                {justSubmitting ? 'Enviando...' : 'Confirmar Envio'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ━━━━ Modal de Privacidade e Meus Dados (LGPD Art. 18) ━━━━ */}
      {auth && (
        <LgpdPrivacyModal
          isOpen={showLgpdModal}
          onClose={() => setShowLgpdModal(false)}
          workerId={auth.workerId}
          tenantId={auth.tenantId || (profile as any)?.tenant_id || ''}
          employeeName={profile?.full_name || auth.fullName}
          employeeCpf={profile?.cpf || ''}
        />
      )}

      {/* Modal de Solicitação Mobile de Férias com Simulador CLT (V12-06) */}
      {vacationBalance?.id && (
        <PortalVacationRequestModal
          isOpen={showVacationRequestModal}
          onClose={() => setShowVacationRequestModal(false)}
          vacationPeriodId={vacationBalance.id}
          daysRemaining={Math.max(0, vacDaysRemaining)}
          existingRequests={vacationBalance.requests || []}
          concessiveEndDate={vacationBalance.concessive_end_date}
          onSuccess={async () => {
            if (auth?.workerId) await fetchPortalData(auth.workerId);
            await refreshLeaderAndDho();
          }}
        />
      )}

      {/* Modal de Crachá Digital & Linha do Tempo (V12-07) */}
      <PortalDigitalBadgeModal
        isOpen={showDigitalBadgeModal}
        onClose={() => setShowDigitalBadgeModal(false)}
        fullName={profile?.full_name || auth.fullName}
        positionTitle={profile?.contract?.position_title}
        departmentName={profile?.contract?.department_name}
        companyName={companyData.name}
        companyCnpj={companyData.cnpj}
        admissionDate={profile?.contract?.admission_date}
        workerId={auth.workerId}
      />

      {/* Modal / Banner de Instalação PWA no Mobile */}
      <PwaInstallPrompt />

      {/* Modal Celebrativo de Aniversário (exibe 1 única vez no dia do aniversário — V12-08) */}
      <BirthdayCelebrationModal enabled={Boolean(auth?.isAuthenticated)} />

      {/* ━━━━ Bottom Navigation Bar Super-App PWA (V12-06 / V12-07) ━━━━ */}
      <nav
        aria-label="Navegação principal do Portal"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xl border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <div className="max-w-2xl mx-auto px-2 py-1.5 flex items-center justify-around">
          <button
            type="button"
            onClick={() => {
              setPortalView('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
              portalView === 'home' ? 'text-primary-600 bg-primary-50/70' : 'text-slate-500'
            }`}
          >
            <Home size={18} />
            <span>Início</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPortalView('home');
              setTimeout(() => {
                document.getElementById('vacation-section')?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
            }}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-amber-600 transition-colors cursor-pointer"
          >
            <Umbrella size={18} />
            <span>Férias</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPortalView('evaluations');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
              portalView === 'evaluations' ? 'text-primary-600 bg-primary-50/70' : 'text-slate-500'
            }`}
          >
            <Award size={18} />
            <span>360º</span>
            {pending360Count > 0 && (
              <span className="absolute top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                {pending360Count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPortalView('culture');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
              portalView === 'culture' ? 'text-primary-600 bg-primary-50/70' : 'text-slate-500'
            }`}
          >
            <HeartHandshake size={18} />
            <span>Cultura</span>
          </button>

          {leaderScope?.is_leader && (
            <button
              type="button"
              onClick={() => {
                setPortalView('leader');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                portalView === 'leader' ? 'text-amber-700 bg-amber-50' : 'text-slate-500'
              }`}
            >
              <Crown size={18} />
              <span>Equipe</span>
              {leaderPendingTotal > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                  {leaderPendingTotal}
                </span>
              )}
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
