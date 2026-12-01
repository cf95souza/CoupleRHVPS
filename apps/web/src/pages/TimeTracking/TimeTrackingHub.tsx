import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Watch, 
  Clock, 
  ShieldCheck, 
  CalendarDays 
} from 'lucide-react';
import TimeManagement from './TimeManagement';
import Timesheet from './Timesheet';
import ManagerApprovals from '../Approvals/ManagerApprovals';
import WorkSchedulesList from '../Timekeeping/WorkSchedules/List';
import HolidaysList from '../Timekeeping/Holidays/List';

type TabKey = 'gestao' | 'espelho' | 'aprovacoes' | 'jornadas' | 'feriados';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { id: 'gestao', label: 'Gestão Diária / AFD', icon: Watch },
  { id: 'espelho', label: 'Espelho & Fechamento', icon: Clock },
  { id: 'aprovacoes', label: 'Aprovações da Equipe', icon: ShieldCheck },
  { id: 'jornadas', label: 'Jornadas de Trabalho', icon: CalendarDays },
  { id: 'feriados', label: 'Feriados', icon: CalendarDays },
];

export default function TimeTrackingHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'gestao';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <Watch className="text-primary-600 h-7 w-7" />
          Ponto & Jornadas
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Monitoramento e tratamento de batidas de ponto, conciliação do espelho mensal, escalas e aprovações de solicitações.
        </p>
      </div>

      {/* Barra de Abas */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 overflow-x-auto pb-px" aria-label="Abas de Ponto">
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
        {currentTab === 'gestao' && <TimeManagement />}
        {currentTab === 'espelho' && <Timesheet />}
        {currentTab === 'aprovacoes' && <ManagerApprovals />}
        {currentTab === 'jornadas' && <WorkSchedulesList />}
        {currentTab === 'feriados' && <HolidaysList />}
      </div>
    </div>
  );
}
