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

      {/* Barra de Abas */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 overflow-x-auto pb-px" aria-label="Abas de Colaboradores">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setTab(tab.id)}
                className={`flex items-center gap-2 py-3 px-4 border-b-2 font-medium text-sm whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'border-primary-600 text-primary-600 bg-primary-50/50 rounded-t-lg'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                }`}
              >
                <Icon size={16} className={isActive ? 'text-primary-600' : 'text-slate-400'} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2">
        {currentTab === 'quadro' && <EmployeesList />}
        {currentTab === 'admissao' && <AdmissionManagement />}
        {currentTab === 'movimentacoes' && <Movements />}
        {currentTab === 'desligamentos' && <TerminationsList />}
      </div>
    </div>
  );
}
