import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Calculator, 
  Activity, 
  FileText, 
  CalendarDays, 
  Stethoscope, 
  Briefcase, 
  Settings, 
  TrendingUp 
} from 'lucide-react';
import PayrollCalculations from './Calculations';
import PayrollEvents from './Events';
import Payslips from './Payslips';
import VacationsList from '../Vacations/List';
import LeavesList from '../Leaves/List';
import BenefitsList from '../Benefits/List';
import PayrollRubrics from './Rubrics';
import PayrollReports from './Reports';
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';

type TabKey = 
  | 'processamento' 
  | 'lancamentos' 
  | 'holerites' 
  | 'ferias' 
  | 'afastamentos' 
  | 'beneficios' 
  | 'rubricas' 
  | 'relatorios';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { id: 'processamento', label: 'Motor de Cálculo', icon: Calculator },
  { id: 'lancamentos', label: 'Lançamentos Variáveis', icon: Activity },
  { id: 'holerites', label: 'Holerites', icon: FileText },
  { id: 'ferias', label: 'Férias', icon: CalendarDays },
  { id: 'afastamentos', label: 'Afastamentos', icon: Stethoscope },
  { id: 'beneficios', label: 'Benefícios', icon: Briefcase },
  { id: 'rubricas', label: 'Rubricas & Regras', icon: Settings },
  { id: 'relatorios', label: 'Relatórios Analíticos', icon: TrendingUp },
];

export default function PayrollHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'processamento';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <Calculator className="text-primary-600 h-7 w-7" />
          Folha de Pagamento
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Ciclo de processamento mensal, variáveis, apuração de tributos (INSS, IRRF, FGTS), férias, licenças e geração de contracheques.
        </p>
      </div>

      {/* Barra de Abas Rolável */}
      <ScrollableTabs
        tabs={TABS}
        activeTab={currentTab}
        onChange={(id) => setTab(id as TabKey)}
        ariaLabel="Abas de Folha"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2 min-w-0">
        {currentTab === 'processamento' && <PayrollCalculations />}
        {currentTab === 'lancamentos' && <PayrollEvents />}
        {currentTab === 'holerites' && <Payslips />}
        {currentTab === 'ferias' && <VacationsList />}
        {currentTab === 'afastamentos' && <LeavesList />}
        {currentTab === 'beneficios' && <BenefitsList />}
        {currentTab === 'rubricas' && <PayrollRubrics />}
        {currentTab === 'relatorios' && <PayrollReports />}
      </div>
    </div>
  );
}
