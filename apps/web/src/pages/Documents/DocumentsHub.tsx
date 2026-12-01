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
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';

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

      {/* Barra de Abas Rolável */}
      <ScrollableTabs
        tabs={TABS}
        activeTab={currentTab}
        onChange={(id) => setTab(id as TabKey)}
        ariaLabel="Abas de Documentos"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2 min-w-0">
        {currentTab === 'cofre' && <SignaturesVault />}
        {currentTab === 'recepcao' && <PersonalDocsInbox />}
        {currentTab === 'modelos' && <Templates />}
      </div>
    </div>
  );
}
