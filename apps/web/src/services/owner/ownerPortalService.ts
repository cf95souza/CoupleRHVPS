import { apiClient } from '../../lib/apiClient';

export interface OwnerCompanyItem {
  id: string;
  corporate_name: string;
  trade_name: string | null;
  cnpj: string;
  tax_regime: string | null;
  status: string;
  allow_portal_time_punch?: boolean;
}

export interface OwnerPeriodItem {
  id: string;
  company_id: string;
  company_name: string;
  company_corporate_name: string;
  company_cnpj: string;
  year: number;
  month: number;
  type: string;
  status: string;
  payment_date: string | null;
  competence_date: string | null;
  closed_at: string | null;
}

export interface OwnerPayrollSummary {
  periodId: string;
  payslipsCount: number;
  totalEarnings: number;
  totalDeductions: number;
  totalNet: number;
  totalFgts: number;
  totalEmployerCharges: number;
  totalOwnerDisbursement: number;
}

export interface OwnerTaxGuides {
  periodId: string;
  companyId: string;
  companyName: string;
  companyCnpj: string;
  year: number;
  month: number;
  type: string;
  status: string;
  paymentDate: string | null;
  totalBaseInss: number;
  totalBaseFgts: number;
  totalBaseIrrf: number;
  inssEmpregados: number;
  irrfEmpregados: number;
  inssPatronal: number;
  inssPatronalProLabore: number;
  ratAmount: number;
  ratSpecialRetirementAmount: number;
  terceirosAmount: number;
  maternityDeduction: number;
  familySalaryDeduction: number;
  cprbReductionRatio: number;
  cprbEffectiveCppRate: number;
  totalDarfPrevidenciarioBruto: number;
  totalDarfPrevidenciario: number;
  totalDarfIrrf: number;
  totalFgtsDigital: number;
  totalGuidesDue: number;
}

export interface OwnerOverviewData {
  companies: OwnerCompanyItem[];
  periods: OwnerPeriodItem[];
  selectedPeriod: OwnerPeriodItem | null;
  payrollSummary: OwnerPayrollSummary | null;
  taxGuides: OwnerTaxGuides | null;
  headcount: {
    total: number;
    active: number;
    vacation: number;
    leave: number;
    inactive: number;
    monthlyPayrollBase: number;
  };
  companyBreakdown: Array<{
    companyId: string;
    companyName: string;
    cnpj: string;
    taxRegime: string | null;
    activeEmployees: number;
    monthlyBaseSalary: number;
  }>;
}

export interface OwnerPayslipItem {
  id: string;
  code: string;
  name: string;
  type: 'EARNING' | 'DEDUCTION' | 'INFO';
  reference: string | null;
  amount: number;
}

export interface OwnerPayslipDetail {
  id: string;
  contractId: string;
  workerId: string;
  workerName: string;
  cpf: string | null;
  pis: string | null;
  registrationNumber: string | null;
  admissionDate: string | null;
  contractStatus: string;
  contractTypeName: string;
  positionTitle: string;
  departmentName: string;
  costCenterName: string;
  baseSalary: number;
  totalEarnings: number;
  totalDeductions: number;
  netSalary: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  fgtsMonth: number;
  bankName: string | null;
  bankAgency: string | null;
  bankAccount: string | null;
  bankAccountType: string | null;
  pixKeyType: string | null;
  pixKey: string | null;
  status: string;
  items: OwnerPayslipItem[];
}

export interface OwnerEmployeeItem {
  contractId: string;
  workerId: string;
  companyId: string;
  companyName: string;
  companyCnpj: string;
  fullName: string;
  cpf: string | null;
  email: string | null;
  mobile: string | null;
  registrationNumber: string | null;
  admissionDate: string | null;
  terminationDate: string | null;
  baseSalary: number;
  salaryType: string;
  status: string;
  positionTitle: string;
  departmentName: string;
  contractTypeName: string;
  onVacationToday: boolean;
  onLeaveToday: boolean;
}

export const ownerPortalService = {
  async getOverview(params?: { companyId?: string | null; periodId?: string | null }): Promise<OwnerOverviewData> {
    const qs = new URLSearchParams();
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.periodId) qs.set('periodId', params.periodId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: OwnerOverviewData }>(`/api/v1/owner/overview${suffix}`);
    return res.data;
  },

  async getPayrollDetails(periodId: string): Promise<{ period: OwnerPeriodItem; payslips: OwnerPayslipDetail[] }> {
    const res = await apiClient.get<{
      success: boolean;
      data: { period: OwnerPeriodItem; payslips: OwnerPayslipDetail[] };
    }>(`/api/v1/owner/payroll-details?periodId=${encodeURIComponent(periodId)}`);
    return res.data;
  },

  async getEmployees(params?: { companyId?: string | null; status?: string | null }): Promise<OwnerEmployeeItem[]> {
    const qs = new URLSearchParams();
    if (params?.companyId) qs.set('companyId', params.companyId);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{ success: boolean; data: OwnerEmployeeItem[] }>(`/api/v1/owner/employees${suffix}`);
    return Array.isArray(res.data) ? res.data : [];
  },
};
