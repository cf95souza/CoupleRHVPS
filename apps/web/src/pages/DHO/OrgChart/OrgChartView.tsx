import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Crown,
  Users,
  Plus,
  Search,
  ZoomIn,
  ZoomOut,
  Maximize2,
  GitFork,
  ListTree,
  Download,
  FileText,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  APPROVAL_POLICY_LABELS,
  AvailableOrgWorker,
  dhoService,
  LEADERSHIP_TYPE_LABELS,
  OrgChartTreeResponse,
  OrgTreeNode,
  UNIT_TYPE_LABELS,
} from '../../../services/dho/dhoService';
import { useCompany } from '../../../contexts/CompanyContext';
import { useAuth } from '../../../contexts/AuthContext';
import { exportOrgChartAsPdf, exportOrgChartAsPng } from '../../../utils/orgChartExporter';
import { OrgUnitDrawer } from './OrgUnitDrawer';

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function findNodeById(nodes: OrgTreeNode[], id: string | null): OrgTreeNode | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNodeById(n.children, id);
    if (found) return found;
  }
  return null;
}

function collectMatchingPaths(nodes: OrgTreeNode[], query: string): {
  matchedIds: Set<string>;
  ancestorIds: Set<string>;
} {
  const matchedIds = new Set<string>();
  const ancestorIds = new Set<string>();
  const q = query.trim().toLowerCase();
  if (!q) return { matchedIds, ancestorIds };

  const dfs = (node: OrgTreeNode): boolean => {
    const selfMatch =
      node.name.toLowerCase().includes(q) ||
      (node.code || '').toLowerCase().includes(q) ||
      node.leaders.some((l) => (l.worker_name || '').toLowerCase().includes(q)) ||
      node.members.some((m) => (m.worker_name || '').toLowerCase().includes(q));

    if (selfMatch) matchedIds.add(node.id);

    let childHasMatch = false;
    for (const c of node.children) {
      if (dfs(c)) childHasMatch = true;
    }
    if (childHasMatch) ancestorIds.add(node.id);
    return selfMatch || childHasMatch;
  };

  for (const r of nodes) dfs(r);
  return { matchedIds, ancestorIds };
}

export const OrgChartView: React.FC = () => {
  const { selectedCompanyId, selectedCompany } = useCompany();
  const { hasPermission, isSystemAdmin } = useAuth();
  const canManage = isSystemAdmin || hasPermission(['manage_dho', 'manage_org_structure']);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orgData, setOrgData] = useState<OrgChartTreeResponse | null>(null);
  const [availableWorkers, setAvailableWorkers] = useState<AvailableOrgWorker[]>([]);

  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [zoom, setZoom] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

  // Estado do Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'manage'>('manage');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [createParentId, setCreateParentId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [treeRes, workersRes] = await Promise.all([
        dhoService.getOrgChartTree({ company_id: selectedCompanyId }),
        dhoService.getAvailableWorkers({ company_id: selectedCompanyId }),
      ]);
      setOrgData(treeRes);
      setAvailableWorkers(workersRes);
    } catch (err: any) {
      console.error('[DHO] Erro ao carregar organograma:', err);
      setError(err.message || 'Não foi possível carregar o organograma vivo.');
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { matchedIds, ancestorIds } = useMemo(
    () => collectMatchingPaths(orgData?.tree || [], searchTerm),
    [orgData, searchTerm]
  );

  // Expande automaticamente ancestrais de nós encontrados na busca
  useEffect(() => {
    if (searchTerm.trim() && ancestorIds.size > 0) {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        for (const id of ancestorIds) next.delete(id);
        return next;
      });
    }
  }, [searchTerm, ancestorIds]);

  const selectedUnit = useMemo(
    () => findNodeById(orgData?.tree || [], selectedUnitId),
    [orgData, selectedUnitId]
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateUnit = (parentId: string | null = null) => {
    setDrawerMode('create');
    setCreateParentId(parentId);
    setSelectedUnitId(null);
    setDrawerOpen(true);
  };

  const openManageUnit = (unitId: string) => {
    setDrawerMode('manage');
    setSelectedUnitId(unitId);
    setCreateParentId(null);
    setDrawerOpen(true);
  };

  const handleExport = async (type: 'png' | 'pdf') => {
    if (!orgData || orgData.tree.length === 0) {
      toast.info('Crie ao menos uma unidade antes de exportar o organograma.');
      return;
    }
    const label = selectedCompany?.trade_name || selectedCompany?.corporate_name || 'Empresa';
    try {
      setExporting(type);
      if (type === 'png') {
        await exportOrgChartAsPng(orgData.tree, label);
        toast.success('Organograma exportado em PNG de alta resolução!');
      } else {
        await exportOrgChartAsPdf(orgData.tree, label);
        toast.success('Organograma executivo exportado em PDF!');
      }
    } catch (err: any) {
      toast.error(err.message || 'Erro ao exportar organograma.');
    } finally {
      setExporting(null);
    }
  };

  // Renderização recursiva da Árvore Visual
  const renderTreeBranch = (node: OrgTreeNode) => {
    const isCollapsed = collapsedIds.has(node.id);
    const hasChildren = node.children.length > 0;
    const isMatched = matchedIds.has(node.id);
    const isAncestor = ancestorIds.has(node.id);
    const isDimmed = searchTerm.trim().length > 0 && !isMatched && !isAncestor;

    return (
      <div key={node.id} className="flex flex-col items-center">
        {/* Card da Unidade */}
        <div
          onClick={() => openManageUnit(node.id)}
          className={`w-[272px] rounded-xl bg-white border transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
            isMatched
              ? 'border-primary-500 ring-2 ring-primary-500/30 shadow-md'
              : 'border-slate-200 hover:border-primary-300'
          } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
        >
          {/* Faixa de cor da unidade */}
          <div
            className="h-1.5 rounded-t-xl w-full"
            style={{ backgroundColor: node.color_hex || '#3366ff' }}
          />

          <div className="p-3.5 space-y-2.5">
            {/* Linha Tipo + Selo Co-Liderança */}
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                {UNIT_TYPE_LABELS[node.unit_type] || node.unit_type}
                {node.code ? ` · ${node.code}` : ''}
              </span>
              {node.has_shared_leadership && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-50 text-primary-700 border border-primary-200 shrink-0">
                  <Crown size={10} /> Co-Liderança ({node.active_leaders_count})
                </span>
              )}
            </div>

            {/* Nome da Unidade */}
            <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2 font-display">
              {node.name}
            </h3>

            {/* Lista de Líderes */}
            <div className="space-y-1.5 pt-1">
              {node.leaders.length === 0 ? (
                <p className="text-[11px] italic text-slate-400">Sem líder atribuído</p>
              ) : (
                node.leaders.slice(0, 3).map((leader) => (
                  <div key={leader.id} className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-primary-50 text-primary-700 border border-primary-100 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {getInitials(leader.worker_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 truncate leading-tight">
                        {leader.worker_name}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate leading-tight">
                        {LEADERSHIP_TYPE_LABELS[leader.leadership_type]}
                        {leader.leadership_type === 'INTERIM' && leader.valid_until
                          ? ` · até ${leader.valid_until.split('-').reverse().join('/')}`
                          : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
              {node.leaders.length > 3 && (
                <p className="text-[10px] font-semibold text-primary-600 pl-8">
                  +{node.leaders.length - 3} líder(es)
                </p>
              )}
            </div>

            {/* Rodapé do Card: Contagem + Política */}
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <Users size={12} className="text-slate-400" />
                {node.direct_member_count} diretos · {node.total_headcount} total
              </span>
              {node.has_shared_leadership && (
                <span
                  className="text-[10px] font-medium text-slate-500 truncate"
                  title={APPROVAL_POLICY_LABELS[node.approval_policy]}
                >
                  {node.approval_policy === 'ALL_LEADERS' ? 'Conjunta' : '1 líder aprova'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Botão Colapsar/Expandir + Conector para Filhos */}
        {hasChildren && (
          <div className="flex flex-col items-center">
            <div className="w-px h-4 bg-slate-300" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCollapse(node.id);
              }}
              className="w-6 h-6 rounded-full bg-white border border-slate-300 shadow-2xs flex items-center justify-center text-slate-500 hover:text-primary-600 hover:border-primary-400 transition-colors cursor-pointer z-10"
              title={isCollapsed ? 'Expandir subunidades' : 'Recolher subunidades'}
            >
              {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
            </button>

            {!isCollapsed && (
              <>
                <div className="w-px h-4 bg-slate-300" />
                <div className="relative flex items-start gap-6 pt-4">
                  {/* Barra horizontal conectando irmãos */}
                  {node.children.length > 1 && (
                    <div
                      className="absolute top-0 left-[136px] right-[136px] h-px bg-slate-300"
                      aria-hidden="true"
                    />
                  )}
                  {node.children.map((child) => (
                    <div key={child.id} className="relative flex flex-col items-center">
                      <div className="w-px h-4 bg-slate-300 -mt-4" />
                      {renderTreeBranch(child)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  // Renderização recursiva da Lista Estruturada (excelente em Celular e Auditoria)
  const renderListRows = (nodes: OrgTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const isMatched = matchedIds.has(node.id);
      const isCollapsed = collapsedIds.has(node.id);
      const hasChildren = node.children.length > 0;

      return (
        <React.Fragment key={node.id}>
          <div
            onClick={() => openManageUnit(node.id)}
            style={{ paddingLeft: `${12 + depth * 18}px` }}
            className={`pr-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/90 transition-colors cursor-pointer ${
              isMatched ? 'bg-primary-50/60' : 'bg-white'
            }`}
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                  className="p-1 rounded hover:bg-slate-200/70 text-slate-500 shrink-0 cursor-pointer"
                >
                  {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                </button>
              ) : (
                <span className="w-6 shrink-0" />
              )}
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5 sm:mt-0"
                style={{ backgroundColor: node.color_hex || '#3366ff' }}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{node.name}</span>
                  <span className="badge-neutral">{UNIT_TYPE_LABELS[node.unit_type]}</span>
                  {node.has_shared_leadership && (
                    <span className="badge-info">
                      <Crown size={10} /> Co-Liderança ({node.active_leaders_count})
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {node.leaders.length > 0
                    ? `Liderança: ${node.leaders
                        .map((l) => `${l.worker_name} (${LEADERSHIP_TYPE_LABELS[l.leadership_type]})`)
                        .join(' · ')}`
                    : 'Sem líder vinculado'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 pl-8 sm:pl-0 shrink-0">
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {node.direct_member_count} diretos / {node.total_headcount} total
              </span>
              <span className="text-xs font-semibold text-primary-600">Gerenciar →</span>
            </div>
          </div>
          {hasChildren && !isCollapsed && renderListRows(node.children, depth + 1)}
        </React.Fragment>
      );
    });
  };

  const summary = orgData?.summary || {
    total_units: 0,
    total_allocated_workers: 0,
    shared_leadership_units: 0,
    total_leader_assignments: 0,
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* KPIs do Organograma */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="kpi-card p-4">
          <p className="kpi-label">Unidades Ativas</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
            {summary.total_units}
          </p>
          <Building2 size={32} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Pessoas no Organograma</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
            {summary.total_allocated_workers}
          </p>
          <Users size={32} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Liderança Compartilhada</p>
          <p className="text-2xl font-extrabold text-primary-600 font-display tabular-nums">
            {summary.shared_leadership_units}
          </p>
          <Crown size={32} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Vínculos de Liderança</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
            {summary.total_leader_assignments}
          </p>
          <ShieldCheck size={32} className="kpi-icon" />
        </div>
      </div>

      {/* Toolbar Principal */}
      <div className="panel p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Busca */}
        <div className="relative flex-1 min-w-0 lg:max-w-md">
          <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar área, líder ou colaborador no organograma..."
            className="input pl-9"
          />
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Árvore / Lista */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'tree'
                  ? 'bg-white text-primary-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitFork size={14} /> Árvore
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-primary-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListTree size={14} /> Lista
            </button>
          </div>

          {/* Controles de Zoom (modo Árvore) */}
          {viewMode === 'tree' && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
                className="p-2 text-slate-600 hover:text-primary-600 hover:bg-slate-50 rounded-l-lg cursor-pointer"
                title="Reduzir zoom"
              >
                <ZoomOut size={14} />
              </button>
              <span className="px-2 text-xs font-bold text-slate-700 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                className="p-2 text-slate-600 hover:text-primary-600 hover:bg-slate-50 cursor-pointer"
                title="Aumentar zoom"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-2 text-slate-600 hover:text-primary-600 hover:bg-slate-50 border-l border-slate-200 rounded-r-lg cursor-pointer"
                title="Resetar zoom (100%)"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}

          {/* Exportações PNG / PDF */}
          <button
            type="button"
            disabled={exporting !== null || (orgData?.tree.length || 0) === 0}
            onClick={() => handleExport('png')}
            className="btn-secondary px-3 py-2 text-xs"
            title="Exportar imagem PNG de alta definição"
          >
            {exporting === 'png' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>PNG</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null || (orgData?.tree.length || 0) === 0}
            onClick={() => handleExport('pdf')}
            className="btn-secondary px-3 py-2 text-xs"
            title="Exportar documento executivo PDF"
          >
            {exporting === 'pdf' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <FileText size={14} />
            )}
            <span>PDF</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => openCreateUnit(null)}
              className="btn-primary px-3.5 py-2 text-xs"
            >
              <Plus size={15} />
              <span>Nova Unidade</span>
            </button>
          )}
        </div>
      </div>

      {/* Área Principal do Organograma */}
      {loading ? (
        <div className="panel p-14 text-center">
          <Loader2 size={28} className="animate-spin text-primary-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">Carregando Organograma Vivo...</p>
        </div>
      ) : error ? (
        <div className="panel p-10 text-center space-y-3 border-red-200 bg-red-50/30">
          <AlertTriangle size={28} className="text-red-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900">Não foi possível carregar o organograma</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">{error}</p>
          <button type="button" onClick={loadData} className="btn-secondary text-xs">
            <RefreshCw size={14} /> Tentar Novamente
          </button>
        </div>
      ) : !orgData || orgData.tree.length === 0 ? (
        <div className="panel p-10 sm:p-14 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center mx-auto border border-primary-100">
            <Sparkles size={26} />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-lg font-extrabold text-slate-900 font-display">
              Construa o Organograma Vivo da sua Empresa
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Estruture diretorias, gerências, áreas e squads com suporte nativo a{' '}
              <strong>Liderança Compartilhada (2+ líderes)</strong>. O organograma alimenta
              automaticamente as aprovações de férias/ponto no PWA e a matriz da Avaliação 360º.
            </p>
          </div>
          {canManage && (
            <button type="button" onClick={() => openCreateUnit(null)} className="btn-primary">
              <Plus size={16} /> Criar Primeira Unidade (Topo)
            </button>
          )}
        </div>
      ) : viewMode === 'tree' ? (
        <div className="panel-flush bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:18px_18px] bg-slate-50/70">
          <div className="overflow-x-auto overflow-y-auto min-h-[460px] max-h-[72vh] p-6 sm:p-10">
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
              }}
              className="inline-flex min-w-full justify-center gap-10 transition-transform duration-150"
            >
              {orgData.tree.map((root) => renderTreeBranch(root))}
            </div>
          </div>
          <div className="px-4 py-2.5 border-t border-slate-200 bg-white/90 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>Clique em qualquer card para editar, adicionar co-líderes, subáreas ou vincular colaboradores.</span>
            {searchTerm.trim() && (
              <span className="font-semibold text-primary-700">
                {matchedIds.size} unidade(s) correspondente(s) a "{searchTerm.trim()}"
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="panel-flush">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
            <span>Estrutura Hierárquica</span>
            <span>Headcount</span>
          </div>
          <div>{renderListRows(orgData.tree)}</div>
        </div>
      )}

      {/* Drawer Lateral de Gestão da Unidade */}
      <OrgUnitDrawer
        isOpen={drawerOpen}
        mode={drawerMode}
        unit={selectedUnit}
        defaultParentId={createParentId}
        defaultCompanyId={selectedCompanyId}
        allUnits={orgData?.flat_units || []}
        availableWorkers={availableWorkers}
        canManage={canManage}
        onClose={() => setDrawerOpen(false)}
        onSaved={loadData}
        onCreateSubunit={(parentId) => openCreateUnit(parentId)}
      />
    </div>
  );
};
