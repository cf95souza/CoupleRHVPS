import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Watch, 
  Clock, 
  ShieldCheck, 
  CalendarDays,
  FileText
} from 'lucide-react';
import TimeManagement from './TimeManagement';
import Timesheet from './Timesheet';
import ManagerApprovals from '../Approvals/ManagerApprovals';
import WorkSchedulesList from '../Timekeeping/WorkSchedules/List';
import HolidaysList from '../Timekeeping/Holidays/List';
import TimeJustifications from './Justifications';
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';

type TabKey = 'gestao' | 'espelho' | 'aprovacoes' | 'jornadas' | 'feriados' | 'justificativas';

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
  { id: 'justificativas', label: 'Justificativas', icon: FileText },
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

      {/* Barra de Abas Rolável */}
      <ScrollableTabs
        tabs={TABS}
        activeTab={currentTab}
        onChange={(id) => setTab(id as TabKey)}
        ariaLabel="Abas de Ponto"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2 min-w-0">
        {currentTab === 'gestao' && <TimeManagement />}
        {currentTab === 'espelho' && <Timesheet />}
        {currentTab === 'aprovacoes' && <ManagerApprovals />}
        {currentTab === 'jornadas' && <WorkSchedulesList />}
        {currentTab === 'feriados' && <HolidaysList />}
        {currentTab === 'justificativas' && <TimeJustifications />}
      </div>
    </div>
  );
}
