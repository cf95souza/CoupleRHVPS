import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../layouts/DashboardLayout';
import ProtectedRoute from '../components/ProtectedRoute';
import RequirePermission from '../components/auth/RequirePermission';
import AccessDenied403 from '../pages/AccessDenied403';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { CompanyProvider } from '../contexts/CompanyContext';
import Login from '../pages/Login';
import UpdatePassword from '../pages/UpdatePassword';

// Hubs dos 7 Módulos Unificados
import Dashboard from '../pages/Dashboard';
import OwnerPortal from '../pages/Portals/OwnerPortal';
import EmployeesHub from '../pages/Employees/EmployeesHub';
import OrganizationHub from '../pages/Organization/OrganizationHub';
import TimeTrackingHub from '../pages/TimeTracking/TimeTrackingHub';
import PayrollHub from '../pages/Payroll/PayrollHub';
import DocumentsHub from '../pages/Documents/DocumentsHub';
import IntegrationsHub from '../pages/Integrations/IntegrationsHub';
import DhoHub from '../pages/DHO/DhoHub';

// Portais e Acessos Públicos
import EmployeePortal from '../pages/Portals/EmployeePortal';
import EmployeePortalLogin from '../pages/Portals/Login';
import PublicDocumentVerification from '../pages/Public/PublicDocumentVerification';
import PublicPunchVerification from '../pages/Public/PublicPunchVerification';
import AdmissionWizard from '../pages/PublicAdmission/AdmissionWizard';

function DashboardEntry() {
  const { hasPermission, isSystemAdmin } = useAuth();
  if (!isSystemAdmin && !hasPermission('view_dashboard') && hasPermission('view_owner_portal')) {
    return <Navigate to="/portal-dono" replace />;
  }
  return <Dashboard />;
}

// Formulários e Telas Filhas
import CompanyForm from '../pages/Companies/Form';
import DepartmentForm from '../pages/Organization/Departments/Form';
import SectorForm from '../pages/Organization/Sectors/Form';
import PositionForm from '../pages/Organization/Positions/Form';
import CostCenterForm from '../pages/Organization/CostCenters/Form';
import WorkplaceForm from '../pages/Organization/Workplaces/Form';
import ContractTypeForm from '../pages/Organization/ContractTypes/Form';
import EmployeeProfile from '../pages/Employees/Profile';
import OffboardingWizard from '../pages/Offboarding/Wizard';
import WorkScheduleForm from '../pages/Timekeeping/WorkSchedules/Form';
import HolidayForm from '../pages/Timekeeping/Holidays/Form';
import VacationWizard from '../pages/Vacations/Wizard';
import LeaveWizard from '../pages/Leaves/Wizard';
import BenefitForm from '../pages/Benefits/Form';

// Sistema & Apoio
import SettingsDashboard from '../pages/Settings/Dashboard';
import LegalTablesList from '../pages/Settings/LegalTables/List';
import LegalTablesForm from '../pages/Settings/LegalTables/Form';
import LogViewer from '../pages/Audit/LogViewer';
import DataImport from '../pages/Migration/DataImport';
import Help from '../pages/Help';

export function AppRoutes() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/update-password" element={<UpdatePassword />} />
          <Route path="/portal" element={<Navigate to="/portal/dashboard" replace />} />
          <Route path="/portal/login" element={<EmployeePortalLogin />} />
          <Route path="/portal/dashboard" element={<EmployeePortal />} />
          <Route path="/verificar" element={<PublicDocumentVerification />} />
          <Route path="/verificar/:codigo" element={<PublicDocumentVerification />} />
          <Route path="/verificar-ponto" element={<PublicPunchVerification />} />
          <Route path="/verificar-ponto/:codigo" element={<PublicPunchVerification />} />
          <Route path="/admissao/:token" element={<AdmissionWizard />} />
          <Route path="/403" element={<AccessDenied403 />} />
          
          {/* Rotas Administrativas protegidas */}
          <Route element={<ProtectedRoute />}>
            <Route element={
              <CompanyProvider>
                <DashboardLayout />
              </CompanyProvider>
            }>
              {/* 1. Dashboard Principal & Portal Executivo do Dono */}
              <Route path="/dashboard" element={<DashboardEntry />} />
              <Route element={<RequirePermission permission="view_owner_portal" />}>
                <Route path="/portal-dono" element={<OwnerPortal />} />
              </Route>

              {/* 2. Colaboradores & Admissão */}
              <Route element={<RequirePermission permission={['view_employees', 'manage_employees', 'manage_terminations']} />}>
                <Route path="/colaboradores" element={<EmployeesHub />} />
                <Route path="/funcionarios/novo" element={<EmployeeProfile />} />
                <Route path="/funcionarios/:id" element={<EmployeeProfile />} />
              </Route>
              <Route element={<RequirePermission permission="manage_terminations" />}>
                <Route path="/desligamentos/novo" element={<OffboardingWizard />} />
              </Route>

              {/* Redirecionamentos de Colaboradores */}
              <Route path="/funcionarios" element={<Navigate to="/colaboradores?tab=quadro" replace />} />
              <Route path="/admissoes" element={<Navigate to="/colaboradores?tab=admissao" replace />} />
              <Route path="/funcionarios/movimentacoes" element={<Navigate to="/colaboradores?tab=movimentacoes" replace />} />
              <Route path="/desligamentos" element={<Navigate to="/colaboradores?tab=desligamentos" replace />} />
              
              {/* 3. Estrutura Organizacional */}
              <Route element={<RequirePermission permission={['manage_org_structure', 'manage_companies', 'manage_unions']} />}>
                <Route path="/organizacao" element={<OrganizationHub />} />
                
                {/* Formulários Filhos de Organização */}
                <Route path="/empresas/nova" element={<CompanyForm />} />
                <Route path="/empresas/:id" element={<CompanyForm />} />
                <Route path="/departamentos/novo" element={<DepartmentForm />} />
                <Route path="/departamentos/:id" element={<DepartmentForm />} />
                <Route path="/setores/novo" element={<SectorForm />} />
                <Route path="/setores/:id" element={<SectorForm />} />
                <Route path="/cargos/novo" element={<PositionForm />} />
                <Route path="/cargos/:id" element={<PositionForm />} />
                <Route path="/tipos-de-contrato/novo" element={<ContractTypeForm />} />
                <Route path="/tipos-de-contrato/:id" element={<ContractTypeForm />} />
                <Route path="/centros-de-custo/novo" element={<CostCenterForm />} />
                <Route path="/centros-de-custo/:id" element={<CostCenterForm />} />
                <Route path="/lotacoes/nova" element={<WorkplaceForm />} />
                <Route path="/lotacoes/:id" element={<WorkplaceForm />} />
              </Route>

              {/* Redirecionamentos de Organização */}
              <Route path="/empresas" element={<Navigate to="/organizacao?tab=empresas" replace />} />
              <Route path="/departamentos" element={<Navigate to="/organizacao?tab=departamentos" replace />} />
              <Route path="/setores" element={<Navigate to="/organizacao?tab=setores" replace />} />
              <Route path="/centros-de-custo" element={<Navigate to="/organizacao?tab=centros-de-custo" replace />} />
              <Route path="/cargos" element={<Navigate to="/organizacao?tab=cargos" replace />} />
              <Route path="/lotacoes" element={<Navigate to="/organizacao?tab=lotacoes" replace />} />
              <Route path="/tipos-de-contrato" element={<Navigate to="/organizacao?tab=contratos" replace />} />
              <Route path="/sindicatos" element={<Navigate to="/organizacao?tab=sindicatos" replace />} />

              {/* 4. Ponto & Jornadas */}
              <Route element={<RequirePermission permission={['view_time_tracking', 'manage_time_tracking', 'approve_team_requests', 'close_time_period', 'export_time_fiscal']} />}>
                <Route path="/ponto" element={<TimeTrackingHub />} />
              </Route>
              <Route element={<RequirePermission permission="manage_time_tracking" />}>
                <Route path="/jornadas/nova" element={<WorkScheduleForm />} />
                <Route path="/jornadas/:id" element={<WorkScheduleForm />} />
                <Route path="/feriados/novo" element={<HolidayForm />} />
                <Route path="/feriados/:id" element={<HolidayForm />} />
              </Route>

              {/* Redirecionamentos de Ponto */}
              <Route path="/ponto/gestao" element={<Navigate to="/ponto?tab=gestao" replace />} />
              <Route path="/ponto/gestao/:tab" element={<Navigate to="/ponto?tab=gestao" replace />} />
              <Route path="/ponto/espelho" element={<Navigate to="/ponto?tab=espelho" replace />} />
              <Route path="/aprovacoes" element={<Navigate to="/ponto?tab=aprovacoes" replace />} />
              <Route path="/jornadas" element={<Navigate to="/ponto?tab=jornadas" replace />} />
              <Route path="/feriados" element={<Navigate to="/ponto?tab=feriados" replace />} />

              {/* 5. Folha de Pagamento */}
              <Route element={<RequirePermission permission={['calculate_payroll', 'view_payslips', 'manage_payroll_events', 'manage_rubrics', 'manage_vacations', 'manage_leaves', 'manage_benefits', 'manage_loans', 'close_payroll', 'reopen_payroll']} />}>
                <Route path="/folha" element={<PayrollHub />} />
              </Route>
              <Route element={<RequirePermission permission="manage_vacations" />}>
                <Route path="/ferias/novo" element={<VacationWizard />} />
              </Route>
              <Route element={<RequirePermission permission="manage_leaves" />}>
                <Route path="/afastamentos/novo" element={<LeaveWizard />} />
                <Route path="/afastamentos/:id" element={<LeaveWizard />} />
              </Route>
              <Route element={<RequirePermission permission="manage_benefits" />}>
                <Route path="/beneficios/novo" element={<BenefitForm />} />
              </Route>

              {/* Redirecionamentos de Folha */}
              <Route path="/folha/processamento" element={<Navigate to="/folha?tab=processamento" replace />} />
              <Route path="/folha/lancamentos" element={<Navigate to="/folha?tab=lancamentos" replace />} />
              <Route path="/folha/holerites" element={<Navigate to="/folha?tab=holerites" replace />} />
              <Route path="/folha/rubricas" element={<Navigate to="/folha?tab=rubricas" replace />} />
              <Route path="/folha/relatorios" element={<Navigate to="/folha?tab=relatorios" replace />} />
              <Route path="/ferias" element={<Navigate to="/folha?tab=ferias" replace />} />
              <Route path="/afastamentos" element={<Navigate to="/folha?tab=afastamentos" replace />} />
              <Route path="/beneficios" element={<Navigate to="/folha?tab=beneficios" replace />} />

              {/* 6. Central de Documentos */}
              <Route element={<RequirePermission permission={['manage_documents', 'approve_personal_docs']} />}>
                <Route path="/documentos" element={<DocumentsHub />} />
              </Route>

              {/* 6.5 DHO — Gente, Gestão, Organograma Vivo & Avaliação 360º */}
              <Route element={<RequirePermission permission={['manage_dho', 'view_dho_results', 'manage_org_structure', 'view_employees']} />}>
                <Route path="/dho" element={<DhoHub defaultTab="organograma" />} />
                <Route path="/dho/organograma" element={<DhoHub defaultTab="organograma" />} />
              </Route>
              <Route element={<RequirePermission permission={['manage_dho', 'view_dho_results']} />}>
                <Route path="/dho/ciclos" element={<DhoHub defaultTab="ciclos" />} />
                <Route path="/dho/perguntas" element={<DhoHub defaultTab="perguntas" />} />
                <Route path="/dho/clima-pdi" element={<DhoHub defaultTab="clima-pdi" />} />
              </Route>
              <Route element={<RequirePermission permission="view_dho_results" />}>
                <Route path="/dho/resultados" element={<DhoHub defaultTab="resultados" />} />
              </Route>
              <Route path="/organograma" element={<Navigate to="/dho/organograma" replace />} />

              {/* Redirecionamentos de Documentos */}
              <Route path="/documentos/cofre" element={<Navigate to="/documentos?tab=cofre" replace />} />
              <Route path="/documentos/recepcao" element={<Navigate to="/documentos?tab=recepcao" replace />} />
              <Route path="/documentos/templates" element={<Navigate to="/documentos?tab=modelos" replace />} />

              {/* 7. Exportações & Integrações */}
              <Route element={<RequirePermission permission={['manage_esocial', 'view_sst', 'manage_sst', 'view_payroll_accounting', 'export_financial_reports']} />}>
                <Route path="/integracoes" element={<IntegrationsHub />} />
              </Route>

              {/* Redirecionamentos de Integrações */}
              <Route path="/esocial" element={<Navigate to="/integracoes?tab=esocial" replace />} />
              <Route path="/sst" element={<Navigate to="/integracoes?tab=sst" replace />} />
              <Route path="/contabilidade" element={<Navigate to="/integracoes?tab=contabilidade" replace />} />

              {/* Sistema & Suporte */}
              <Route element={<RequirePermission permission={['manage_settings', 'calculate_payroll']} />}>
                <Route path="/implantacao" element={<DataImport />} />
              </Route>
              <Route element={<RequirePermission permission="view_audit_logs" />}>
                <Route path="/auditoria" element={<LogViewer />} />
              </Route>
              <Route element={<RequirePermission permission={['manage_settings', 'manage_roles', 'manage_users']} />}>
                <Route path="/configuracoes" element={<SettingsDashboard />} />
              </Route>
              <Route element={<RequirePermission permission="manage_legal_parameters" />}>
                <Route path="/configuracoes/tabelas-legais" element={<LegalTablesList />} />
                <Route path="/configuracoes/tabelas-legais/nova" element={<LegalTablesForm />} />
                <Route path="/configuracoes/tabelas-legais/:id" element={<LegalTablesForm />} />
              </Route>
              <Route path="/ajuda" element={<Help />} />
            </Route>
          </Route>
          
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
