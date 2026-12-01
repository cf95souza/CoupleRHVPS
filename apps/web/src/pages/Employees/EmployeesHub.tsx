import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Users, 
  UserPlus, 
  TrendingUp, 
  UserMinus 
} from 'lucide-react';
import EmployeesList from './List';
import AdmissionManagement from '../Admissions/AdmissionManagement';
import Movements from '../Movements';
import TerminationsList from '../Offboarding/List';
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';

type TabKey = 'quadro' | 'admissao' | 'movimentacoes' | 'desligamentos';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
  description: string;
}

const TABS: TabItem[] = [
  { id: 'quadro', label: 'Quadro Geral', icon: Users, description: 'Gestão de contratos ativos e dados cadastrais dos funcionários.' },
  { id: 'admissao', label: 'Admissão Digital', icon: UserPlus, description: 'Fluxo self-service de pré-admissão e homologação documental.' },
  { id: 'movimentacoes', label: 'Movimentações', icon: TrendingUp, description: 'Histórico de promoções, transferências e alterações salariais.' },
  { id: 'desligamentos', label: 'Desligamentos', icon: UserMinus, description: 'Processos de rescisão contratual e checklist de desligamento.' },
];

export default function EmployeesHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'quadro';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <Users className="text-primary-600 h-7 w-7" />
          Colaboradores & Admissão
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Gestão centralizada do ciclo de vida do colaborador: contratação digital, manutenção cadastral e desligamento.
        </p>
      </div>

      {/* Barra de Abas Rolável */}
      <ScrollableTabs
        tabs={TABS}
        activeTab={currentTab}
        onChange={(id) => setTab(id as TabKey)}
        ariaLabel="Abas de Colaboradores"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2 min-w-0">
        {currentTab === 'quadro' && <EmployeesList />}
        {currentTab === 'admissao' && <AdmissionManagement />}
        {currentTab === 'movimentacoes' && <Movements />}
        {currentTab === 'desligamentos' && <TerminationsList />}
      </div>
    </div>
  );
}
