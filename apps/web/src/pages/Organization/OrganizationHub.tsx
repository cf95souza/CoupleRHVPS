import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Building2, 
  GitBranch, 
  Landmark, 
  Briefcase, 
  MapPin, 
  FileText, 
  Scale 
} from 'lucide-react';
import CompaniesList from '../Companies/List';
import DepartmentsList from './Departments/List';
import SectorsList from './Sectors/List';
import CostCentersList from './CostCenters/List';
import PositionsList from './Positions/List';
import WorkplacesList from './Workplaces/List';
import ContractTypesList from './ContractTypes/List';
import UnionsList from './Unions/List';
import { ScrollableTabs } from '../../components/ui/ScrollableTabs';

type TabKey = 
  | 'empresas' 
  | 'departamentos' 
  | 'setores' 
  | 'centros-de-custo' 
  | 'cargos' 
  | 'lotacoes' 
  | 'contratos' 
  | 'sindicatos';

interface TabItem {
  id: TabKey;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { id: 'empresas', label: 'Empresas & Filiais', icon: Building2 },
  { id: 'departamentos', label: 'Departamentos', icon: Building2 },
  { id: 'setores', label: 'Setores', icon: GitBranch },
  { id: 'centros-de-custo', label: 'Centros de Custo', icon: Landmark },
  { id: 'cargos', label: 'Cargos & CBO', icon: Briefcase },
  { id: 'lotacoes', label: 'Lotações / Locais', icon: MapPin },
  { id: 'contratos', label: 'Tipos de Contrato', icon: FileText },
  { id: 'sindicatos', label: 'Sindicatos & CCT', icon: Scale },
];

export default function OrganizationHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = (searchParams.get('tab') as TabKey) || 'empresas';

  const setTab = (tab: TabKey) => {
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Header do Módulo */}
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 font-display flex items-center gap-2.5">
          <Building2 className="text-primary-600 h-7 w-7" />
          Estrutura Organizacional
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Gerenciamento integrado da hierarquia corporativa, estabelecimentos, centros de custo, cargos e acordos sindicais.
        </p>
      </div>

      {/* Barra de Abas Rolável */}
      <ScrollableTabs
        tabs={TABS}
        activeTab={currentTab}
        onChange={(id) => setTab(id as TabKey)}
        ariaLabel="Abas de Organização"
      />

      {/* Conteúdo da Aba Ativa */}
      <div className="pt-2 min-w-0">
        {currentTab === 'empresas' && <CompaniesList />}
        {currentTab === 'departamentos' && <DepartmentsList />}
        {currentTab === 'setores' && <SectorsList />}
        {currentTab === 'centros-de-custo' && <CostCentersList />}
        {currentTab === 'cargos' && <PositionsList />}
        {currentTab === 'lotacoes' && <WorkplacesList />}
        {currentTab === 'contratos' && <ContractTypesList />}
        {currentTab === 'sindicatos' && <UnionsList />}
      </div>
    </div>
  );
}
