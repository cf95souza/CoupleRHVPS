import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  FolderLock, 
  ShieldCheck, 
  Inbox, 
  FileText 
} from 'lucide-react';
import SignaturesVault from './SignaturesVault';
import PersonalDocsInbox from './PersonalDocsInbox';
import Templates from './Templates';

type TabKey = 'cofre' | 'recepcao' | 'modelos';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { id: 'cofre', label: 'Cofre Digital & Assinaturas', icon: ShieldCheck },
  { id: 'recepcao', label: 'Recepção / Auditoria', icon: Inbox },
  { id: 'modelos', label: 'Modelos de Documentos', icon: FileText },
];

export default function DocumentsHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'cofre';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <FolderLock className="text-primary-600 h-7 w-7" />
          Central de Documentos
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Cofre digital seguro, recepção de documentos comprobatórios de admissão e modelos padronizados de contratos e aditivos.
        </p>
      </div>

      {/* Barra de Abas */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 overflow-x-auto pb-px" aria-label="Abas de Documentos">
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
        {currentTab === 'cofre' && <SignaturesVault />}
        {currentTab === 'recepcao' && <PersonalDocsInbox />}
        {currentTab === 'modelos' && <Templates />}
      </div>
    </div>
  );
}
