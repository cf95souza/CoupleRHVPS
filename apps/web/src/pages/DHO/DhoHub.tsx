import React, { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  GitFork,
  RefreshCw,
  ClipboardList,
  BarChart3,
  HeartHandshake,
  Lock,
} from 'lucide-react';
import { ScrollableTabs, ScrollableTabItem } from '../../components/ui/ScrollableTabs';
import { useAuth } from '../../contexts/AuthContext';
import { OrgChartView } from './OrgChart/OrgChartView';
import { QuestionBankView } from './Questions/QuestionBankView';
import { CyclesManagementView } from './Cycles/CyclesManagementView';
import { ExecutiveResultsView } from './Results/ExecutiveResultsView';
import { ClimatePdiKudosView } from './Engagement/ClimatePdiKudosView';

export type DhoTabKey = 'organograma' | 'ciclos' | 'perguntas' | 'resultados' | 'clima-pdi';

interface DhoHubProps {
  defaultTab?: DhoTabKey;
}

export default function DhoHub({ defaultTab = 'organograma' }: DhoHubProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { hasPermission, isSystemAdmin } = useAuth();

  const canManageDho = isSystemAdmin || hasPermission('manage_dho');
  const canViewResults = isSystemAdmin || hasPermission('view_dho_results');

  const tabs: ScrollableTabItem[] = useMemo(() => {
    const items: ScrollableTabItem[] = [
      { id: 'organograma', label: 'Organograma Vivo', icon: GitFork },
    ];
    if (canManageDho || canViewResults) {
      items.push(
        { id: 'ciclos', label: 'Ciclos 360º', icon: RefreshCw },
        { id: 'perguntas', label: 'Banco de Perguntas', icon: ClipboardList }
      );
    }
    if (canViewResults) {
      items.push({ id: 'resultados', label: 'Resultados & 9-Box (RH)', icon: BarChart3 });
    }
    if (canManageDho || canViewResults) {
      items.push({ id: 'clima-pdi', label: 'Clima, PDI & Kudos', icon: HeartHandshake });
    }
    return items;
  }, [canManageDho, canViewResults]);

  const queryTab = searchParams.get('tab') as DhoTabKey | null;
  const requestedTab: DhoTabKey = queryTab || defaultTab;
  const currentTab: DhoTabKey = tabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : 'organograma';

  const setTab = (tab: string) => {
    navigate(`/dho/${tab}`);
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo DHO */}
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
            <GitFork className="text-primary-600 h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
            <span>DHO — Gente, Gestão & Organograma</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Organograma Vivo com Liderança Compartilhada, Avaliação 360º confidencial, Matriz 9-Box e Desenvolvimento Humano.
          </p>
        </div>
        {canViewResults && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-center shrink-0">
            <Lock size={12} /> Acesso Sigiloso RH Ativo
          </span>
        )}
      </div>

      {/* Barra de Abas Rolável (Celular / Tablet / Desktop) */}
      <ScrollableTabs
        tabs={tabs}
        activeTab={currentTab}
        onChange={setTab}
        ariaLabel="Abas do módulo DHO"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-1 min-w-0">
        {currentTab === 'organograma' && <OrgChartView />}
        {currentTab === 'ciclos' && <CyclesManagementView />}
        {currentTab === 'perguntas' && <QuestionBankView />}
        {currentTab === 'resultados' && <ExecutiveResultsView />}
        {currentTab === 'clima-pdi' && <ClimatePdiKudosView />}
      </div>
    </div>
  );
}
