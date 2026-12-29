import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  Building2, Users, Settings, LogOut, LayoutDashboard,
  CalendarDays, FileText, ShieldCheck,
  Briefcase, Clock, Calculator, Activity, ShieldAlert,
  ChevronDown, ChevronUp, Menu, X, Check, GitBranch, GitFork, Landmark, MapPin, Watch, HelpCircle,
  UploadCloud, Scale, FolderLock, Network, RefreshCw, ClipboardList, BarChart3, HeartHandshake, Crown
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { NotificationBell } from '../components/NotificationBell';
import { PendingCompanyAssignment } from '../components/PendingCompanyAssignment';
import { BirthdayCelebrationModal } from '../components/dho/BirthdayCelebrationModal';

const NAV_SECTIONS: Array<{
  label: string;
  items: Array<{
    to: string;
    icon: any;
    label: string;
    permission?: string | string[];
  }>;
}> = [
  {
    label: 'Operações de DP',
    items: [
      { to: '/portal-dono', icon: Crown, label: 'Portal do Dono', permission: 'view_owner_portal' },
      { to: '/dashboard', icon: LayoutDashboard, label: 'Painel Geral', permission: 'view_dashboard' },
      { to: '/colaboradores', icon: Users, label: 'Colaboradores & Admissão', permission: ['view_employees', 'manage_employees', 'manage_terminations'] },
      { to: '/organizacao', icon: Building2, label: 'Estrutura Organizacional', permission: ['manage_org_structure', 'manage_companies', 'manage_unions'] },
      { to: '/ponto', icon: Watch, label: 'Ponto & Jornadas', permission: ['view_time_tracking', 'manage_time_tracking', 'approve_team_requests', 'close_time_period', 'export_time_fiscal'] },
      { to: '/folha', icon: Calculator, label: 'Folha de Pagamento', permission: ['calculate_payroll', 'view_payslips', 'manage_payroll_events', 'manage_rubrics', 'manage_vacations', 'manage_leaves', 'manage_benefits', 'manage_loans', 'close_payroll', 'reopen_payroll'] },
      { to: '/documentos', icon: FolderLock, label: 'Central de Documentos', permission: ['manage_documents', 'approve_personal_docs'] },
      { to: '/integracoes', icon: Network, label: 'Exportações & Integrações', permission: ['manage_esocial', 'view_sst', 'manage_sst', 'view_payroll_accounting', 'export_financial_reports'] },
    ]
  },
  {
    label: 'DHO & Gestão de Pessoas',
    items: [
      { to: '/dho/organograma', icon: GitFork, label: 'Organograma Vivo', permission: ['manage_dho', 'view_dho_results', 'manage_org_structure', 'view_employees'] },
      { to: '/dho/ciclos', icon: RefreshCw, label: 'Ciclos 360º', permission: ['manage_dho', 'view_dho_results'] },
      { to: '/dho/perguntas', icon: ClipboardList, label: 'Banco de Perguntas', permission: ['manage_dho', 'view_dho_results'] },
      { to: '/dho/resultados', icon: BarChart3, label: 'Resultados & 9-Box', permission: 'view_dho_results' },
      { to: '/dho/clima-pdi', icon: HeartHandshake, label: 'Clima, PDI & Kudos', permission: ['manage_dho', 'view_dho_results'] },
    ]
  },
  {
    label: 'Sistema & Apoio',
    items: [
      { to: '/implantacao', icon: UploadCloud, label: 'Implantação / Carga', permission: ['manage_settings', 'calculate_payroll'] },
      { to: '/auditoria', icon: ShieldCheck, label: 'Auditoria de Ações', permission: 'view_audit_logs' },
      { to: '/configuracoes', icon: Settings, label: 'Configurações Globais', permission: ['manage_settings', 'manage_roles', 'manage_users'] },
      { to: '/configuracoes/tabelas-legais', icon: Scale, label: 'Parâmetros Legais', permission: 'manage_legal_parameters' },
      { to: '/ajuda', icon: HelpCircle, label: 'Central de Ajuda' },
    ]
  },
];

export default function DashboardLayout() {
  const { user, hasPermission, signOut, isSystemAdmin } = useAuth();
  const { companies, selectedCompanyId, selectedCompany, setSelectedCompanyId, hasAssignedCompany, loading: companyLoading } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);

  const isExemptRoute = 
    location.pathname === '/ajuda' || 
    location.pathname.startsWith('/configuracoes') || 
    location.pathname.startsWith('/empresas') ||
    location.pathname === '/implantacao';

  const showPendingCompany = !companyLoading && !hasAssignedCompany && !isExemptRoute;

  // Filtragem de seções e itens conforme as permissões ativas do usuário
  const visibleSections = NAV_SECTIONS.map((section) => {
    const visibleItems = section.items.filter((item) => {
      if (isSystemAdmin) return true;
      if (!item.permission) return true;
      return hasPermission(item.permission);
    });
    return { ...section, items: visibleItems };
  }).filter((section) => section.items.length > 0);
  
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('@coupleRH:collapsedSections');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Salvar preferências de menu no localStorage
  useEffect(() => {
    localStorage.setItem('@coupleRH:collapsedSections', JSON.stringify(Array.from(collapsedSections)));
  }, [collapsedSections]);

  const isItemActive = (path: string) => {
    if (path === '/colaboradores') {
      return location.pathname.startsWith('/colaboradores') || 
             location.pathname.startsWith('/funcionarios') || 
             location.pathname.startsWith('/admissoes') || 
             location.pathname.startsWith('/desligamentos');
    }
    if (path === '/organizacao') {
      return location.pathname.startsWith('/organizacao') ||
             location.pathname.startsWith('/empresas') ||
             location.pathname.startsWith('/departamentos') ||
             location.pathname.startsWith('/setores') ||
             location.pathname.startsWith('/centros-de-custo') ||
             location.pathname.startsWith('/lotacoes') ||
             location.pathname.startsWith('/cargos') ||
             location.pathname.startsWith('/tipos-de-contrato') ||
             location.pathname.startsWith('/sindicatos');
    }
    if (path === '/ponto') {
      return location.pathname.startsWith('/ponto') ||
             location.pathname.startsWith('/aprovacoes') ||
             location.pathname.startsWith('/jornadas') ||
             location.pathname.startsWith('/feriados');
    }
    if (path === '/folha') {
      return location.pathname.startsWith('/folha') ||
             location.pathname.startsWith('/ferias') ||
             location.pathname.startsWith('/afastamentos') ||
             location.pathname.startsWith('/beneficios');
    }
    if (path === '/documentos') {
      return location.pathname.startsWith('/documentos');
    }
    if (path === '/integracoes') {
      return location.pathname.startsWith('/integracoes') ||
             location.pathname.startsWith('/esocial') ||
             location.pathname.startsWith('/sst') ||
             location.pathname.startsWith('/contabilidade');
    }
    if (path === '/dho/organograma') {
      const tabParam = new URLSearchParams(location.search).get('tab');
      return (
        location.pathname === '/dho/organograma' ||
        (location.pathname === '/dho' && (!tabParam || tabParam === 'organograma'))
      );
    }
    if (path.startsWith('/dho/')) {
      const slug = path.replace('/dho/', '');
      const tabParam = new URLSearchParams(location.search).get('tab');
      return (
        location.pathname === path ||
        (location.pathname === '/dho' && tabParam === slug)
      );
    }
    if (path === '/configuracoes') {
      return location.pathname === '/configuracoes';
    }
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const toggleSection = (label: string) => {
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const allCollapsed = collapsedSections.size === NAV_SECTIONS.length;

  const toggleAllSections = () => {
    if (allCollapsed) {
      setCollapsedSections(new Set());
    } else {
      setCollapsedSections(new Set(NAV_SECTIONS.map(s => s.label)));
    }
  };

  const userInitial = user?.email?.charAt(0)?.toUpperCase() || 'U';
  const userName = user?.email?.split('@')[0] || 'Usuário';

  const renderSidebarContent = () => (
    <>
      {/* Logo e Controles */}
      <div className="px-5 pt-6 pb-4 border-b border-slate-800/50">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center shadow-lg shadow-primary-500/20">
            <span className="text-white font-extrabold text-sm font-display">cR</span>
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight font-display leading-none">
              couple<span className="text-primary-400">RH</span>
            </h1>
            <p className="text-[10px] text-slate-500 font-medium tracking-wide">Departamento Pessoal</p>
          </div>
        </div>
        
        <button 
          onClick={toggleAllSections}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 rounded-lg text-slate-400 hover:text-slate-200 transition-colors text-xs font-semibold cursor-pointer group"
        >
          {allCollapsed ? (
            <>
              <ChevronDown size={14} className="group-hover:translate-y-0.5 transition-transform" />
              Abrir Menus
            </>
          ) : (
            <>
              <ChevronUp size={14} className="group-hover:-translate-y-0.5 transition-transform" />
              Recolher Menus
            </>
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-2 space-y-1">
        {visibleSections.map((section) => {
          const isCollapsed = collapsedSections.has(section.label);
          return (
            <div key={section.label}>
              <button
                onClick={() => toggleSection(section.label)}
                className="w-full flex items-center justify-between px-5 py-2 mt-3 mb-0.5 group cursor-pointer"
              >
                <span className="sidebar-section-label !px-0">{section.label}</span>
                <ChevronDown 
                  size={12} 
                  className={`text-slate-600 transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`} 
                />
              </button>
              {!isCollapsed && (
                <div className="space-y-0.5">
                  {section.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={() =>
                        `relative ${isItemActive(item.to) ? 'sidebar-item-active' : 'sidebar-item'}`
                      }
                    >
                      <item.icon size={16} strokeWidth={isItemActive(item.to) ? 2.5 : 2} />
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-slate-800/50">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/[0.04] mb-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white font-bold text-xs shadow-sm">
            {userInitial}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate capitalize">{userName}</p>
            <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2 w-full text-left text-slate-500 hover:text-red-400 transition-colors rounded-lg hover:bg-red-500/[0.06] text-sm font-medium cursor-pointer"
        >
          <LogOut size={16} />
          <span>Encerrar sessão</span>
        </button>
      </div>
    </>
  );

  // Helper to check if a nav item is active (for icon weight)
  function isActive(path: string): boolean {
    return window.location.pathname === path;
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex bg-[var(--background)]">
      {/* Desktop Sidebar */}
      <aside className="w-[260px] bg-[#0c1222] text-slate-300 hidden lg:flex flex-col fixed inset-y-0 left-0 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-[280px] bg-[#0c1222] text-slate-300 flex flex-col animate-fade-in">
            <div className="absolute right-3 top-3">
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 cursor-pointer">
                <X size={18} />
              </button>
            </div>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 w-full max-w-full min-w-0 lg:ml-[260px] flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="h-14 bg-white/80 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between gap-2 px-3 sm:px-4 lg:px-6 sticky top-0 z-20">
          {/* Mobile menu button + logo */}
          <div className="flex items-center gap-2 shrink-0">
            <button 
              type="button"
              onClick={() => setMobileOpen(true)} 
              aria-label="Abrir menu"
              className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <Menu size={20} />
            </button>

            <div className="lg:hidden font-bold text-slate-900 font-display text-base whitespace-nowrap">
              couple<span className="text-primary-500">RH</span>
            </div>
          </div>

          {/* Spacer */}
          <div className="flex-1 min-w-0" />

          {/* Right side */}
          <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
            
            {/* Company Selector (acessível em Celular, Tablet e Desktop) */}
            <div className="relative">
              <button 
                type="button"
                onClick={() => setCompanyDropdownOpen(!companyDropdownOpen)}
                className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                title={hasAssignedCompany ? (selectedCompany?.trade_name || selectedCompany?.corporate_name || "Selecione a Empresa") : "Sem Empresa Vinculada"}
              >
                <Building2 size={15} className={`shrink-0 ${hasAssignedCompany ? "text-slate-500" : "text-amber-500"}`} />
                <span className={`text-xs sm:text-sm font-medium truncate max-w-[96px] sm:max-w-[155px] md:max-w-[200px] ${hasAssignedCompany ? "text-slate-700" : "text-amber-700"}`}>
                  {hasAssignedCompany 
                    ? (selectedCompany?.trade_name || selectedCompany?.corporate_name || "Selecione a Empresa")
                    : "Sem Empresa"}
                </span>
                <ChevronDown size={14} className="text-slate-400 shrink-0" />
              </button>

              {companyDropdownOpen && (
                <div className="absolute top-full right-0 mt-2 w-[min(18rem,calc(100vw-1.5rem))] bg-white rounded-xl shadow-xl shadow-slate-200/50 border border-slate-100 py-2 z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="px-3 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Alternar Empresa
                  </div>
                  <div className="max-h-[300px] overflow-y-auto">
                    {companies.map(company => (
                      <button
                        key={company.id}
                        type="button"
                        onClick={() => {
                          setSelectedCompanyId(company.id);
                          setCompanyDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center justify-between group cursor-pointer"
                      >
                        <div className="truncate pr-4">
                          <p className="text-sm font-medium text-slate-700 group-hover:text-primary-600 transition-colors truncate">
                            {company.trade_name || company.corporate_name}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {company.cnpj}
                          </p>
                        </div>
                        {selectedCompanyId === company.id && (
                          <Check size={16} className="text-primary-500 flex-shrink-0" />
                        )}
                      </button>
                    ))}
                    {companies.length === 0 && (
                      <div className="px-4 py-3 text-sm text-slate-500 text-center">
                        Nenhuma empresa cadastrada.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            
            {/* Overlay for dropdown */}
            {companyDropdownOpen && (
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setCompanyDropdownOpen(false)} 
              />
            )}

            <NotificationBell />
            <div className="flex items-center gap-2.5 pl-2 sm:pl-3 ml-0.5 sm:ml-1 border-l border-slate-200 relative z-50">
              <div className="hidden md:block text-right">
                <p className="text-sm font-semibold text-slate-800 capitalize leading-tight">{userName}</p>
                <p className="text-[11px] text-slate-400 leading-tight">{user?.email}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0">
                {userInitial}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
          <div className="p-3 sm:p-5 lg:p-8 max-w-[1800px] mx-auto w-full min-w-0">
            {showPendingCompany ? (
              <PendingCompanyAssignment />
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>
      <BirthdayCelebrationModal enabled={Boolean(user)} />
    </div>
  );
}
