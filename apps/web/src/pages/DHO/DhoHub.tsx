import React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  GitFork,
  RefreshCw,
  ClipboardList,
  BarChart3,
  HeartHandshake,
  Lock,
} from 'lucide-react';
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

const SECTION_META: Record<
  DhoTabKey,
  {
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    showConfidentialBadge?: boolean;
  }
> = {
  organograma: {
    title: 'Organograma Vivo',
    subtitle: 'Hierarquia corporativa interativa, unidades organizacionais e liderança compartilhada.',
    icon: GitFork,
  },
  ciclos: {
    title: 'Ciclos 360º',
    subtitle: 'Crie, configure e acompanhe a adesão de ciclos de avaliação 90º, 180º e 360º em tempo real.',
    icon: RefreshCw,
  },
  perguntas: {
    title: 'Banco de Perguntas',
    subtitle: 'Biblioteca de competências, critérios comportamentais e metas por pilar de avaliação.',
    icon: ClipboardList,
  },
  resultados: {
    title: 'Resultados & 9-Box',
    subtitle: 'Matriz 9-Box interativa, Radar 360º, Blind Spots, Mapa de Calor e Relatório Executivo confidencial.',
    icon: BarChart3,
    showConfidentialBadge: true,
  },
  'clima-pdi': {
    title: 'Clima, PDI & Kudos',
    subtitle: 'Termômetro semanal de clima anônimo, Planos de Desenvolvimento Individual e mural de reconhecimentos.',
    icon: HeartHandshake,
  },
};

export default function DhoHub({ defaultTab = 'organograma' }: DhoHubProps) {
  const [searchParams] = useSearchParams();
  const { hasPermission, isSystemAdmin } = useAuth();

  const canManageDho = isSystemAdmin || hasPermission('manage_dho');
  const canViewResults = isSystemAdmin || hasPermission('view_dho_results');

  const queryTab = searchParams.get('tab') as DhoTabKey | null;
  const requestedTab: DhoTabKey =
    queryTab && queryTab in SECTION_META ? queryTab : defaultTab;

  const isAllowed = (tab: DhoTabKey): boolean => {
    if (tab === 'organograma') return true;
    if (tab === 'resultados') return canViewResults;
    return canManageDho || canViewResults;
  };

  const currentTab: DhoTabKey = isAllowed(requestedTab) ? requestedTab : 'organograma';
  const meta = SECTION_META[currentTab];
  const HeaderIcon = meta.icon;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header Contextualizado da Tela DHO */}
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
            <HeaderIcon className="text-primary-600 h-6 w-6 sm:h-7 sm:w-7 shrink-0" />
            <span>{meta.title}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{meta.subtitle}</p>
        </div>
        {meta.showConfidentialBadge && canViewResults && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-center shrink-0">
            <Lock size={12} /> Acesso Sigiloso RH Ativo
          </span>
        )}
      </div>

      {/* Conteúdo Direto do Submenu Selecionado */}
      <div className="min-w-0">
        {currentTab === 'organograma' && <OrgChartView />}
        {currentTab === 'ciclos' && <CyclesManagementView />}
        {currentTab === 'perguntas' && <QuestionBankView />}
        {currentTab === 'resultados' && <ExecutiveResultsView />}
        {currentTab === 'clima-pdi' && <ClimatePdiKudosView />}
      </div>
    </div>
  );
}
