import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Network, 
  Activity, 
  ShieldAlert, 
  Landmark 
} from 'lucide-react';
import ESocialDashboard from '../eSocial/Dashboard';
import SstDashboard from '../SST/Dashboard';
import AccountingHub from '../Accounting/AccountingHub';

type TabKey = 'esocial' | 'sst' | 'contabilidade';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { id: 'esocial', label: 'eSocial Governamental', icon: Activity },
  { id: 'sst', label: 'Saúde e Segurança (SST)', icon: ShieldAlert },
  { id: 'contabilidade', label: 'Contabilidade & ERP', icon: Landmark },
];

export default function IntegrationsHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'esocial';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <Network className="text-primary-600 h-7 w-7" />
          Exportações & Integrações
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Transmissão de eventos para o eSocial, gestão de eventos de SST (S-2210, S-2220, S-2240) e exportação contábil para ERP.
        </p>
      </div>

      {/* Barra de Abas */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 overflow-x-auto pb-px" aria-label="Abas de Integrações">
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
        {currentTab === 'esocial' && <ESocialDashboard />}
        {currentTab === 'sst' && <SstDashboard />}
        {currentTab === 'contabilidade' && <AccountingHub />}
      </div>
    </div>
  );
}
