import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Crown,
  Building2,
  Users,
  FileText,
  Landmark,
  Download,
  RefreshCw,
  Search,
  Eye,
  X,
  Lock,
  DollarSign,
  Umbrella,
  Stethoscope,
  CheckCircle2,
  Calendar,
  FileSpreadsheet,
  Receipt,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import { useCompany } from '../../contexts/CompanyContext';
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';
import { formatPayrollPeriodOption, formatPayrollPeriodStatus, formatPayrollPeriodType } from '../../utils/payrollLabels';
import { formatDate } from '../../lib/dateUtils';
import {
  ownerPortalService,
  type OwnerOverviewData,
  type OwnerPayslipDetail,
  type OwnerEmployeeItem,
} from '../../services/owner/ownerPortalService';

type OwnerTabKey = 'resumo' | 'folhas' | 'guias' | 'colaboradores';

const TABS = [
  { id: 'resumo', label: 'Resumo Executivo', icon: Crown },
  { id: 'folhas', label: 'Folhas & Holerites', icon: FileText },
  { id: 'guias', label: 'Guias a Pagar', icon: Landmark },
  { id: 'colaboradores', label: 'Colaboradores', icon: Users },
];

const formatCurrency = (val?: number | null) =>
  Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatCPF = (cpf?: string | null) => {
  if (!cpf) return '—';
  const clean = cpf.replace(/\D/g, '');
  if (clean.length !== 11) return cpf;
  return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
};

const formatCNPJ = (cnpj?: string | null) => {
  if (!cnpj) return '—';
  const clean = cnpj.replace(/\D/g, '');
  if (clean.length !== 14) return cnpj;
  return clean.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
};

export default function OwnerPortal() {
  const { selectedCompanyId: headerCompanyId } = useCompany();
  const [activeTab, setActiveTab] = useState<OwnerTabKey>('resumo');
  const [companyFilter, setCompanyFilter] = useState<string>(headerCompanyId || 'ALL');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [overview, setOverview] = useState<OwnerOverviewData | null>(null);

  const [loadingPayroll, setLoadingPayroll] = useState(false);
  const [payslips, setPayslips] = useState<OwnerPayslipDetail[]>([]);
  const [payrollSearch, setPayrollSearch] = useState('');
  const [selectedPayslip, setSelectedPayslip] = useState<OwnerPayslipDetail | null>(null);

  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [employees, setEmployees] = useState<OwnerEmployeeItem[]>([]);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState<'ALL' | 'ACTIVE' | 'VACATION' | 'LEAVE' | 'TERMINATED'>('ALL');

  const loadOverview = async (compId: string, periodId?: string, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await ownerPortalService.getOverview({
        companyId: compId,
        periodId: periodId || undefined,
      });
      setOverview(data);
      const nextPeriodId = data.selectedPeriod?.id || '';
      setSelectedPeriodId(nextPeriodId);
      if (nextPeriodId) {
        loadPayrollDetails(nextPeriodId);
      } else {
        setPayslips([]);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao carregar dados do Portal do Dono.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadPayrollDetails = async (periodId: string) => {
    setLoadingPayroll(true);
    try {
      const res = await ownerPortalService.getPayrollDetails(periodId);
      setPayslips(res.payslips || []);
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao carregar holerites da competência.');
      setPayslips([]);
    } finally {
      setLoadingPayroll(false);
    }
  };

  const loadEmployees = async (compId: string) => {
    setLoadingEmployees(true);
    try {
      const rows = await ownerPortalService.getEmployees({ companyId: compId });
      setEmployees(rows);
    } catch (err: any) {
      toast.error(err?.message || 'Falha ao listar colaboradores.');
      setEmployees([]);
    } finally {
      setLoadingEmployees(false);
    }
  };

  useEffect(() => {
    loadOverview(companyFilter);
    loadEmployees(companyFilter);
  }, [companyFilter]);

  const handlePeriodChange = (newPeriodId: string) => {
    setSelectedPeriodId(newPeriodId);
    loadOverview(companyFilter, newPeriodId, true);
  };

  const periodLabel = useMemo(() => {
    const p = overview?.selectedPeriod;
    if (!p) return 'Sem competência';
    return `${String(p.month).padStart(2, '0')}/${p.year} · ${formatPayrollPeriodType(p.type)}`;
  }, [overview?.selectedPeriod]);

  const filteredPayslips = useMemo(() => {
    const term = payrollSearch.trim().toLowerCase();
    if (!term) return payslips;
    return payslips.filter(
      (p) =>
        p.workerName.toLowerCase().includes(term) ||
        (p.cpf || '').includes(term) ||
        (p.positionTitle || '').toLowerCase().includes(term) ||
        (p.departmentName || '').toLowerCase().includes(term)
    );
  }, [payslips, payrollSearch]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (employeeStatusFilter === 'ACTIVE' && e.status !== 'ACTIVE') return false;
      if (employeeStatusFilter === 'VACATION' && !e.onVacationToday) return false;
      if (employeeStatusFilter === 'LEAVE' && !e.onLeaveToday) return false;
      if (employeeStatusFilter === 'TERMINATED' && e.status === 'ACTIVE') return false;

      const term = employeeSearch.trim().toLowerCase();
      if (!term) return true;
      return (
        e.fullName.toLowerCase().includes(term) ||
        (e.cpf || '').includes(term) ||
        e.positionTitle.toLowerCase().includes(term) ||
        e.companyName.toLowerCase().includes(term)
      );
    });
  }, [employees, employeeSearch, employeeStatusFilter]);

  // ── Downloads em PDF / CSV (Somente Leitura) ──
  const downloadIndividualPayslipPDF = (p: OwnerPayslipDetail) => {
    const comp = overview?.selectedPeriod;
    const doc = new jsPDF('portrait');
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('RECIBO DE PAGAMENTO (VISÃO EXECUTIVA)', 14, 18);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    if (comp) {
      doc.text(`Empresa: ${comp.company_corporate_name} · CNPJ: ${formatCNPJ(comp.company_cnpj)}`, 14, 26);
      doc.text(`Competência: ${String(comp.month).padStart(2, '0')}/${comp.year} (${formatPayrollPeriodType(comp.type)})`, 14, 32);
    }
    doc.text(`Colaborador: ${p.workerName} · CPF: ${formatCPF(p.cpf)} · Mat.: ${p.registrationNumber || '—'}`, 14, 38);
    doc.text(`Cargo: ${p.positionTitle} · Depto: ${p.departmentName}`, 14, 44);

    autoTable(doc, {
      startY: 50,
      head: [['Cód.', 'Rubrica', 'Ref.', 'Proventos', 'Descontos']],
      body: p.items.map((item) => [
        item.code,
        item.name,
        item.reference || '—',
        item.type === 'EARNING' ? formatCurrency(item.amount) : '',
        item.type === 'DEDUCTION' ? formatCurrency(item.amount) : item.type === 'INFO' ? `Info: ${formatCurrency(item.amount)}` : '',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59] },
      styles: { fontSize: 8.5 },
    });

    const finalY = ((doc as any).lastAutoTable?.finalY || 90) + 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(`Total Proventos: ${formatCurrency(p.totalEarnings)}`, 14, finalY);
    doc.text(`Total Descontos: ${formatCurrency(p.totalDeductions)}`, 80, finalY);
    doc.text(`Líquido: ${formatCurrency(p.netSalary)}`, 150, finalY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `Base INSS: ${formatCurrency(p.baseInss)} | Base FGTS: ${formatCurrency(p.baseFgts)} | FGTS Mês: ${formatCurrency(p.fgtsMonth)} | Base IRRF: ${formatCurrency(p.baseIrrf)}`,
      14,
      finalY + 7
    );

    doc.save(`holerite_${p.workerName.replace(/\s+/g, '_').toLowerCase()}_${comp ? `${comp.month}-${comp.year}` : 'folha'}.pdf`);
  };

  const downloadMonthlyExtractPDF = () => {
    if (!payslips.length || !overview?.selectedPeriod) return;
    const comp = overview.selectedPeriod;
    const doc = new jsPDF('portrait');

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(`${comp.company_corporate_name} - CNPJ: ${formatCNPJ(comp.company_cnpj)}`, 14, 16);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`EXTRATO MENSAL · Competência ${String(comp.month).padStart(2, '0')}/${comp.year} · ${formatPayrollPeriodType(comp.type)}`, 14, 22);
    doc.line(14, 25, 196, 25);

    autoTable(doc, {
      startY: 30,
      head: [['Colaborador', 'CPF', 'Cargo', 'Proventos', 'Descontos', 'Líquido', 'FGTS']],
      body: [
        ...payslips.map((p) => [
          p.workerName,
          formatCPF(p.cpf),
          p.positionTitle,
          formatCurrency(p.totalEarnings),
          formatCurrency(p.totalDeductions),
          formatCurrency(p.netSalary),
          formatCurrency(p.fgtsMonth),
        ]),
        [
          'TOTAL GERAL',
          '',
          `${payslips.length} colab.`,
          formatCurrency(overview.payrollSummary?.totalEarnings),
          formatCurrency(overview.payrollSummary?.totalDeductions),
          formatCurrency(overview.payrollSummary?.totalNet),
          formatCurrency(overview.payrollSummary?.totalFgts),
        ],
      ],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 41, 59] },
      didParseCell: (data) => {
        if (data.row.index === payslips.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        }
      },
    });

    doc.save(`extrato_mensal_${String(comp.month).padStart(2, '0')}-${comp.year}.pdf`);
  };

  const downloadFinancialReportPDF = () => {
    if (!payslips.length || !overview?.selectedPeriod) return;
    const comp = overview.selectedPeriod;
    const doc = new jsPDF('landscape');

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Relatório Financeiro de Pagamento (Portal do Dono)', 14, 18);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${comp.company_corporate_name} - CNPJ: ${formatCNPJ(comp.company_cnpj)}`, 14, 25);
    doc.text(`Competência: ${String(comp.month).padStart(2, '0')}/${comp.year} (${formatPayrollPeriodType(comp.type)}) · Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 14, 31);

    autoTable(doc, {
      startY: 38,
      head: [['Colaborador', 'CPF', 'Banco', 'Agência', 'Conta', 'Tipo', 'Chave PIX', 'Líquido (R$)']],
      body: [
        ...payslips.map((p) => [
          p.workerName,
          formatCPF(p.cpf),
          p.bankName || '—',
          p.bankAgency || '—',
          p.bankAccount || '—',
          p.bankAccountType || '—',
          p.pixKey ? (p.pixKeyType ? `${p.pixKeyType}: ${p.pixKey}` : p.pixKey) : '—',
          formatCurrency(p.netSalary),
        ]),
        [
          'TOTAL LÍQUIDO A PAGAR',
          '',
          '',
          '',
          '',
          '',
          '',
          formatCurrency(overview.payrollSummary?.totalNet),
        ],
      ],
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [37, 99, 235] },
      didParseCell: (data) => {
        if (data.row.index === payslips.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [219, 234, 254];
        }
      },
    });

    doc.save(`relatorio_financeiro_pix_${String(comp.month).padStart(2, '0')}-${comp.year}.pdf`);
  };

  const downloadTaxGuidesPDF = () => {
    const g = overview?.taxGuides;
    if (!g) return;
    const doc = new jsPDF('portrait');

    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('Demonstrativo Executivo de Guias & Encargos a Pagar', 14, 18);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Empresa: ${g.companyName} · CNPJ: ${formatCNPJ(g.companyCnpj)}`, 14, 26);
    doc.text(`Competência: ${String(g.month).padStart(2, '0')}/${g.year} (${formatPayrollPeriodType(g.type)})`, 14, 32);

    autoTable(doc, {
      startY: 40,
      head: [['Guia / Tributo', 'Base / Composição', 'Valor a Recolher']],
      body: [
        ['DARF Previdenciário Líquido (DCTFWeb)', `INSS Segurados + Patronal + RAT + Terceiros - Deduções`, formatCurrency(g.totalDarfPrevidenciario)],
        ['  • INSS Descontado dos Segurados', `Base INSS: ${formatCurrency(g.totalBaseInss)}`, formatCurrency(g.inssEmpregados)],
        ['  • CPP Patronal (Empregados + Pró-Labore)', `Alíquota efetiva CPP: ${g.cprbEffectiveCppRate}%`, formatCurrency(g.inssPatronal + g.inssPatronalProLabore)],
        ['  • RAT / FAP Ajustado + Acréscimos', 'Grau de risco ambiental', formatCurrency(g.ratAmount + g.ratSpecialRetirementAmount)],
        ['  • Outras Entidades (Terceiros / Sistema S)', 'Sobre folha CLT', formatCurrency(g.terceirosAmount)],
        ['  • Deduções (Salário-Maternidade + Salário-Família)', 'Abatimento legal na DCTFWeb', `-${formatCurrency(g.maternityDeduction + g.familySalaryDeduction)}`],
        ['DARF IRRF Retido na Fonte', `Base IRRF: ${formatCurrency(g.totalBaseIrrf)}`, formatCurrency(g.totalDarfIrrf)],
        ['Guia FGTS Digital', `Base FGTS: ${formatCurrency(g.totalBaseFgts)}`, formatCurrency(g.totalFgtsDigital)],
        ['TOTAL GERAL DE GUIAS A PAGAR', 'Soma DARF Prev. + DARF IRRF + FGTS', formatCurrency(g.totalGuidesDue)],
      ],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [15, 23, 42] },
      didParseCell: (data) => {
        if (data.row.index === 0 || data.row.index === 6 || data.row.index === 7 || data.row.index === 8) {
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.row.index === 8) {
          data.cell.styles.fillColor = [226, 232, 240];
        }
      },
    });

    doc.save(`guias_tributos_${String(g.month).padStart(2, '0')}-${g.year}.pdf`);
  };

  const downloadEmployeesPDF = () => {
    if (!filteredEmployees.length) return;
    const doc = new jsPDF('landscape');
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('Quadro de Colaboradores (Portal do Dono)', 14, 18);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')} · Total exibido: ${filteredEmployees.length}`, 14, 25);

    autoTable(doc, {
      startY: 32,
      head: [['Colaborador', 'Empresa', 'CPF', 'Cargo', 'Depto', 'Contrato', 'Admissão', 'Salário Base', 'Situação']],
      body: filteredEmployees.map((e) => [
        e.fullName,
        e.companyName,
        formatCPF(e.cpf),
        e.positionTitle,
        e.departmentName,
        e.contractTypeName,
        e.admissionDate ? formatDate(e.admissionDate) : '—',
        formatCurrency(e.baseSalary),
        e.onVacationToday ? 'Em Férias' : e.onLeaveToday ? 'Afastado' : e.status === 'ACTIVE' ? 'Ativo' : 'Desligado',
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 41, 59] },
    });

    doc.save(`colaboradores_visao_executivo_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const downloadEmployeesCSV = () => {
    if (!filteredEmployees.length) return;
    const header = ['Nome', 'Empresa', 'CNPJ', 'CPF', 'Cargo', 'Departamento', 'Contrato', 'Admissao', 'SalarioBase', 'Situacao'];
    const lines = [
      header.join(';'),
      ...filteredEmployees.map((e) =>
        [
          `"${(e.fullName || '').replace(/"/g, '""')}"`,
          `"${(e.companyName || '').replace(/"/g, '""')}"`,
          e.companyCnpj || '',
          formatCPF(e.cpf),
          `"${(e.positionTitle || '').replace(/"/g, '""')}"`,
          `"${(e.departmentName || '').replace(/"/g, '""')}"`,
          `"${(e.contractTypeName || '').replace(/"/g, '""')}"`,
          e.admissionDate ? formatDate(e.admissionDate) : '',
          e.baseSalary.toFixed(2).replace('.', ','),
          e.onVacationToday ? 'Em Ferias' : e.onLeaveToday ? 'Afastado' : e.status === 'ACTIVE' ? 'Ativo' : 'Desligado',
        ].join(';')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `colaboradores_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = overview?.payrollSummary;
  const guides = overview?.taxGuides;
  const headcount = overview?.headcount;
  const companies = overview?.companies || [];
  const periods = overview?.periods || [];

  return (
    <div className="animate-fade-up space-y-6 min-w-0 max-w-full">
      {/* Cabeçalho Executivo */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              <Crown size={12} className="text-amber-600" /> Portal Executivo do Dono
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              <Lock size={11} /> Somente Leitura, Visualização & Download
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display tracking-tight">
            Visão Executiva da Empresa
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Acompanhe custos de folha, guias a pagar, holerites e quadro de colaboradores com segurança e transparência.
          </p>
        </div>

        {/* Filtros Globais do Portal */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {companies.length > 0 && (
            <div className="relative">
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                className="pl-3 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 shadow-sm cursor-pointer max-w-[230px]"
                aria-label="Selecionar empresa"
              >
                {companies.length > 1 && <option value="ALL">Todas Autorizadas ({companies.length})</option>}
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.trade_name || c.corporate_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {periods.length > 0 && (
            <select
              value={selectedPeriodId}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 shadow-sm cursor-pointer max-w-[270px]"
              aria-label="Selecionar competência"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company_name ? `${p.company_name} · ` : ''}
                  {formatPayrollPeriodOption(p)}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              loadOverview(companyFilter, selectedPeriodId, true);
              loadEmployees(companyFilter);
            }}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shadow-sm transition-colors cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-primary-600' : ''} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      <ScrollableTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as OwnerTabKey)}
        ariaLabel="Seções do Portal do Dono"
      />

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center text-slate-400 gap-3">
          <div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
          <p className="text-sm font-medium">Carregando indicadores executivos...</p>
        </div>
      ) : activeTab === 'resumo' ? (
        <div className="space-y-6">
          {/* 4 KPIs Financeiros */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Líquido a Pagar (Colab.)</span>
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <DollarSign size={18} />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
                {formatCurrency(summary?.totalNet)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {summary ? `${summary.payslipsCount} holerite(s) em ${periodLabel}` : 'Nenhuma folha apurada ainda'}
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Guias a Pagar</span>
                <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                  <Landmark size={18} />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
                {formatCurrency(guides?.totalGuidesDue)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                DARF Prev. + DARF IRRF + FGTS Digital
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Desembolso Total da Folha</span>
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
                  <Receipt size={18} />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
                {formatCurrency(summary?.totalOwnerDisbursement)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Salários líquidos + encargos e guias da competência
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Quadro Ativo</span>
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Users size={18} />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
                {headcount?.active ?? 0}
              </p>
              <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                <span className="inline-flex items-center gap-1"><Umbrella size={12} className="text-amber-500" /> {headcount?.vacation ?? 0} férias</span>
                <span className="inline-flex items-center gap-1"><Stethoscope size={12} className="text-rose-500" /> {headcount?.leave ?? 0} afast.</span>
              </div>
            </div>
          </div>

          {/* Compromissos Financeiros + Atalhos de Download */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Composição de Pagamentos da Competência</h2>
                  <p className="text-xs text-slate-500">{periodLabel}</p>
                </div>
                {overview?.selectedPeriod && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    <Calendar size={12} /> {formatPayrollPeriodStatus(overview.selectedPeriod.status)}
                  </span>
                )}
              </div>

              {guides ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500">Folha Líquida (Salários / PIX)</p>
                    <p className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">{formatCurrency(summary?.totalNet)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500">DARF Previdenciário (INSS + Patronal)</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{formatCurrency(guides.totalDarfPrevidenciario)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500">DARF IRRF Retido</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{formatCurrency(guides.totalDarfIrrf)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs font-semibold text-slate-500">Guia FGTS Digital</p>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{formatCurrency(guides.totalFgtsDigital)}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Nenhuma apuração de folha encontrada para os filtros selecionados.
                </p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                Downloads Rápidos (PDF)
              </h2>
              <button
                type="button"
                disabled={!payslips.length}
                onClick={downloadFinancialReportPDF}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-primary-300 hover:bg-primary-50/40 text-left transition-colors disabled:opacity-40 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">Relatório Financeiro & PIX</p>
                  <p className="text-[11px] text-slate-500">Lista bancária e valores líquidos</p>
                </div>
                <Download size={16} className="text-primary-600 shrink-0" />
              </button>

              <button
                type="button"
                disabled={!payslips.length}
                onClick={downloadMonthlyExtractPDF}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-primary-300 hover:bg-primary-50/40 text-left transition-colors disabled:opacity-40 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">Extrato Mensal da Folha</p>
                  <p className="text-[11px] text-slate-500">Consolidado proventos e descontos</p>
                </div>
                <Download size={16} className="text-primary-600 shrink-0" />
              </button>

              <button
                type="button"
                disabled={!guides}
                onClick={downloadTaxGuidesPDF}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-primary-300 hover:bg-primary-50/40 text-left transition-colors disabled:opacity-40 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">Demonstrativo de Guias</p>
                  <p className="text-[11px] text-slate-500">INSS, IRRF e FGTS a pagar</p>
                </div>
                <Download size={16} className="text-primary-600 shrink-0" />
              </button>

              <button
                type="button"
                disabled={!filteredEmployees.length}
                onClick={downloadEmployeesPDF}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-primary-300 hover:bg-primary-50/40 text-left transition-colors disabled:opacity-40 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">Quadro de Colaboradores</p>
                  <p className="text-[11px] text-slate-500">Relação contratual e salários base</p>
                </div>
                <Download size={16} className="text-primary-600 shrink-0" />
              </button>
            </div>
          </div>

          {/* Visão por Empresa Autorizada */}
          {(overview?.companyBreakdown?.length || 0) > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                <Building2 size={18} className="text-primary-600" />
                <h2 className="text-base font-bold text-slate-900">Empresas Sob Sua Visão</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                      <th className="px-6 py-3">Empresa</th>
                      <th className="px-6 py-3">CNPJ</th>
                      <th className="px-6 py-3">Regime</th>
                      <th className="px-6 py-3 text-right">Ativos</th>
                      <th className="px-6 py-3 text-right">Base Salarial Contratual</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {overview!.companyBreakdown.map((c) => (
                      <tr key={c.companyId} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-semibold text-slate-900">{c.companyName}</td>
                        <td className="px-6 py-3.5 font-mono text-xs text-slate-600">{formatCNPJ(c.cnpj)}</td>
                        <td className="px-6 py-3.5 text-xs text-slate-600">{c.taxRegime || '—'}</td>
                        <td className="px-6 py-3.5 text-right font-bold tabular-nums">{c.activeEmployees}</td>
                        <td className="px-6 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrency(c.monthlyBaseSalary)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'folhas' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar colaborador por nome, CPF, cargo ou setor..."
                value={payrollSearch}
                onChange={(e) => setPayrollSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!payslips.length}
                onClick={downloadMonthlyExtractPDF}
                className="btn-secondary text-xs disabled:opacity-40"
              >
                <Download size={14} /> Extrato Mensal (PDF)
              </button>
              <button
                type="button"
                disabled={!payslips.length}
                onClick={downloadFinancialReportPDF}
                className="btn-primary text-xs disabled:opacity-40"
              >
                <Download size={14} /> Relatório Financeiro & PIX (PDF)
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {loadingPayroll ? (
              <div className="p-12 text-center text-sm text-slate-400">Carregando holerites da competência...</div>
            ) : filteredPayslips.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">Nenhum holerite encontrado nesta competência.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                      <th className="px-5 py-3.5">Colaborador</th>
                      <th className="px-5 py-3.5">Cargo / Depto</th>
                      <th className="px-5 py-3.5 text-right">Proventos</th>
                      <th className="px-5 py-3.5 text-right">Descontos</th>
                      <th className="px-5 py-3.5 text-right">Líquido</th>
                      <th className="px-5 py-3.5 text-right">FGTS Mês</th>
                      <th className="px-5 py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredPayslips.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900">{p.workerName}</p>
                          <p className="text-xs text-slate-500 font-mono">{formatCPF(p.cpf)}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-slate-800">{p.positionTitle}</p>
                          <p className="text-xs text-slate-500">{p.departmentName} · {p.contractTypeName}</p>
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                          {formatCurrency(p.totalEarnings)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-rose-600 tabular-nums">
                          {formatCurrency(p.totalDeductions)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(p.netSalary)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-600 tabular-nums">
                          {formatCurrency(p.fgtsMonth)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedPayslip(p)}
                              className="p-2 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg cursor-pointer"
                              title="Visualizar Holerite"
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadIndividualPayslipPDF(p)}
                              className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                              title="Baixar Holerite PDF"
                            >
                              <Download size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'guias' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">Guias & Encargos da Competência ({periodLabel})</h2>
              <p className="text-xs text-slate-500">
                Valores consolidados para conferência e pagamento de obrigações fiscais e trabalhistas.
              </p>
            </div>
            <button
              type="button"
              disabled={!guides}
              onClick={downloadTaxGuidesPDF}
              className="btn-primary text-xs disabled:opacity-40"
            >
              <Download size={15} /> Baixar Demonstrativo de Guias (PDF)
            </button>
          </div>

          {guides ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">DARF Previdenciário (DCTFWeb)</p>
                  <p className="text-3xl font-extrabold text-slate-900 font-display tabular-nums mt-2">
                    {formatCurrency(guides.totalDarfPrevidenciario)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Bruto {formatCurrency(guides.totalDarfPrevidenciarioBruto)} − Deduções {formatCurrency(guides.maternityDeduction + guides.familySalaryDeduction)}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">DARF IRRF Retido</p>
                  <p className="text-3xl font-extrabold text-slate-900 font-display tabular-nums mt-2">
                    {formatCurrency(guides.totalDarfIrrf)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Base Tributável IRRF: {formatCurrency(guides.totalBaseIrrf)}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Guia FGTS Digital</p>
                  <p className="text-3xl font-extrabold text-slate-900 font-display tabular-nums mt-2">
                    {formatCurrency(guides.totalFgtsDigital)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Base FGTS: {formatCurrency(guides.totalBaseFgts)}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="px-6 py-4 border-b border-slate-100 font-bold text-slate-900 text-sm">
                  Memória de Composição das Guias
                </div>
                <div className="divide-y divide-slate-100 text-sm">
                  <div className="px-6 py-3 flex justify-between"><span>INSS Retido dos Colaboradores (901)</span><strong className="tabular-nums">{formatCurrency(guides.inssEmpregados)}</strong></div>
                  <div className="px-6 py-3 flex justify-between"><span>INSS Patronal CPP (Alíquota efetiva {guides.cprbEffectiveCppRate}%)</span><strong className="tabular-nums">{formatCurrency(guides.inssPatronal)}</strong></div>
                  <div className="px-6 py-3 flex justify-between"><span>INSS Patronal Pró-Labore</span><strong className="tabular-nums">{formatCurrency(guides.inssPatronalProLabore)}</strong></div>
                  <div className="px-6 py-3 flex justify-between"><span>RAT / FAP + Adicional Especial</span><strong className="tabular-nums">{formatCurrency(guides.ratAmount + guides.ratSpecialRetirementAmount)}</strong></div>
                  <div className="px-6 py-3 flex justify-between"><span>Terceiros / Outras Entidades</span><strong className="tabular-nums">{formatCurrency(guides.terceirosAmount)}</strong></div>
                  <div className="px-6 py-3 flex justify-between text-emerald-700"><span>(-) Dedução Salário-Maternidade & Salário-Família</span><strong className="tabular-nums">-{formatCurrency(guides.maternityDeduction + guides.familySalaryDeduction)}</strong></div>
                  <div className="px-6 py-4 flex justify-between bg-slate-50 font-extrabold text-slate-900">
                    <span>Total Consolidado de Guias a Pagar</span>
                    <span className="tabular-nums">{formatCurrency(guides.totalGuidesDue)}</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              Nenhuma guia apurada para esta competência.
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar colaborador por nome, CPF, cargo ou empresa..."
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </div>

              <select
                value={employeeStatusFilter}
                onChange={(e) => setEmployeeStatusFilter(e.target.value as any)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="ALL">Todas as Situações</option>
                <option value="ACTIVE">Ativos</option>
                <option value="VACATION">Em Férias</option>
                <option value="LEAVE">Afastados</option>
                <option value="TERMINATED">Desligados</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!filteredEmployees.length}
                onClick={downloadEmployeesCSV}
                className="btn-secondary text-xs disabled:opacity-40"
              >
                <FileSpreadsheet size={14} /> Exportar CSV
              </button>
              <button
                type="button"
                disabled={!filteredEmployees.length}
                onClick={downloadEmployeesPDF}
                className="btn-primary text-xs disabled:opacity-40"
              >
                <Download size={14} /> Exportar PDF
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {loadingEmployees ? (
              <div className="p-12 text-center text-sm text-slate-400">Carregando quadro de colaboradores...</div>
            ) : filteredEmployees.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">Nenhum colaborador encontrado para os filtros informados.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                      <th className="px-5 py-3.5">Colaborador</th>
                      <th className="px-5 py-3.5">Empresa</th>
                      <th className="px-5 py-3.5">Cargo / Depto</th>
                      <th className="px-5 py-3.5">Contrato / Admissão</th>
                      <th className="px-5 py-3.5 text-right">Salário Base</th>
                      <th className="px-5 py-3.5">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.contractId} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-slate-900">{emp.fullName}</p>
                          <p className="text-xs text-slate-500 font-mono">{formatCPF(emp.cpf)}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{emp.companyName}</td>
                        <td className="px-5 py-3.5">
                          <p className="text-slate-800">{emp.positionTitle}</p>
                          <p className="text-xs text-slate-500">{emp.departmentName}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">
                          <p className="font-semibold text-slate-700">{emp.contractTypeName}</p>
                          <p>{emp.admissionDate ? `Adm.: ${formatDate(emp.admissionDate)}` : '—'}</p>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrency(emp.baseSalary)}
                        </td>
                        <td className="px-5 py-3.5">
                          {emp.onVacationToday ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Umbrella size={11} /> Em Férias
                            </span>
                          ) : emp.onLeaveToday ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              <Stethoscope size={11} /> Afastado
                            </span>
                          ) : emp.status === 'ACTIVE' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 size={11} /> Ativo
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              Desligado
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Visualização Analítica do Holerite (Somente Leitura) */}
      {selectedPayslip &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 truncate">{selectedPayslip.workerName}</h3>
                  <p className="text-xs text-slate-500">
                    {selectedPayslip.positionTitle} · CPF {formatCPF(selectedPayslip.cpf)} · {periodLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPayslip(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <p className="text-[11px] font-bold text-emerald-700 uppercase">Proventos</p>
                    <p className="text-lg font-extrabold text-emerald-900 tabular-nums">{formatCurrency(selectedPayslip.totalEarnings)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                    <p className="text-[11px] font-bold text-rose-700 uppercase">Descontos</p>
                    <p className="text-lg font-extrabold text-rose-900 tabular-nums">{formatCurrency(selectedPayslip.totalDeductions)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
                    <p className="text-[11px] font-bold text-slate-600 uppercase">Líquido</p>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">{formatCurrency(selectedPayslip.netSalary)}</p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-500 uppercase">
                        <th className="px-4 py-2.5">Rubrica</th>
                        <th className="px-4 py-2.5 text-right">Ref.</th>
                        <th className="px-4 py-2.5 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedPayslip.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2 text-slate-800">
                            <span className="font-mono text-slate-400 mr-1.5">[{item.code}]</span>
                            {item.name}
                          </td>
                          <td className="px-4 py-2 text-right font-mono text-slate-500">{item.reference || '—'}</td>
                          <td
                            className={`px-4 py-2 text-right font-bold tabular-nums ${
                              item.type === 'EARNING'
                                ? 'text-emerald-700'
                                : item.type === 'DEDUCTION'
                                ? 'text-rose-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.type === 'INFO' ? `Info: ${formatCurrency(item.amount)}` : formatCurrency(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setSelectedPayslip(null)} className="btn-secondary text-xs">
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => downloadIndividualPayslipPDF(selectedPayslip)}
                  className="btn-primary text-xs"
                >
                  <Download size={14} /> Baixar Holerite (PDF)
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
