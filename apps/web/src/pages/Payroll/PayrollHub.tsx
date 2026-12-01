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

      {/* Barra de Abas */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 overflow-x-auto pb-px" aria-label="Abas de Folha">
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
