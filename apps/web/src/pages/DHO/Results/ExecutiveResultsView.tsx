import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Lock,
  Presentation,
  FileText,
  Download,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Eye,
  TrendingUp,
  TrendingDown,
  Award,
  Users,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  X,
  MessageSquareQuote,
  Crown,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CYCLE_STATUS_LABELS,
  DhoCycle,
  dhoService,
  OrgUnitFlat,
  PILLAR_LABELS,
  QuestionPillar,
  RELATIONSHIP_LABELS,
  RelationshipType,
} from '../../../services/dho/dhoService';
import { useAuth } from '../../../contexts/AuthContext';
import { useCompany } from '../../../contexts/CompanyContext';
import { Radar360Chart } from './Radar360Chart';
import { exportDhoExecutivePdf, exportDhoResultsCsv } from '../../../utils/dhoReportExporter';

const PILLARS: QuestionPillar[] = ['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'];

const BOX_STYLES: Record<string, { bg: string; border: string; badge: string }> = {
  '3_3': { bg: 'bg-emerald-50/90', border: 'border-emerald-300', badge: 'bg-emerald-600 text-white' },
  '2_3': { bg: 'bg-emerald-50/50', border: 'border-emerald-200', badge: 'bg-emerald-500 text-white' },
  '3_2': { bg: 'bg-blue-50/80', border: 'border-blue-300', badge: 'bg-primary-600 text-white' },
  '2_2': { bg: 'bg-blue-50/40', border: 'border-blue-200', badge: 'bg-primary-500 text-white' },
  '1_3': { bg: 'bg-violet-50/70', border: 'border-violet-200', badge: 'bg-violet-600 text-white' },
  '3_1': { bg: 'bg-sky-50/70', border: 'border-sky-200', badge: 'bg-sky-600 text-white' },
  '2_1': { bg: 'bg-amber-50/60', border: 'border-amber-200', badge: 'bg-amber-500 text-white' },
  '1_2': { bg: 'bg-amber-50/80', border: 'border-amber-300', badge: 'bg-amber-600 text-white' },
  '1_1': { bg: 'bg-red-50/80', border: 'border-red-300', badge: 'bg-red-600 text-white' },
};

function heatCellClass(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'bg-slate-50 text-slate-400';
  if (score >= 4.0) return 'bg-emerald-100 text-emerald-900 font-extrabold';
  if (score >= 3.3) return 'bg-blue-100 text-blue-900 font-bold';
  if (score >= 2.6) return 'bg-amber-100 text-amber-900 font-bold';
  return 'bg-red-100 text-red-900 font-extrabold';
}

function fmtScore(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toFixed(2);
}

export const ExecutiveResultsView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission, isSystemAdmin } = useAuth();
  const { selectedCompany } = useCompany();
  const canViewResults = isSystemAdmin || hasPermission('view_dho_results');

  const [loadingCycles, setLoadingCycles] = useState(true);
  const [cycles, setCycles] = useState<DhoCycle[]>([]);
  const [orgUnits, setOrgUnits] = useState<OrgUnitFlat[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<string>(searchParams.get('cycleId') || '');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');

  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);

  // Interações
  const [selectedBoxCode, setSelectedBoxCode] = useState<string | null>(null);
  const [selectedParticipant, setSelectedParticipant] = useState<any | null>(null);
  const [qualitativeFilter, setQualitativeFilter] = useState<string>('ALL');

  // Modo Apresentação Fullscreen (Slides para Diretoria)
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  const loadBootstrap = useCallback(async () => {
    try {
      setLoadingCycles(true);
      const [cyclesRes, orgRes] = await Promise.all([
        dhoService.listCycles(),
        dhoService.getOrgChartTree().catch(() => ({ flat_units: [] as OrgUnitFlat[] })),
      ]);
      setCycles(cyclesRes);
      setOrgUnits(orgRes.flat_units || []);

      const urlCycle = searchParams.get('cycleId');
      if (urlCycle && cyclesRes.some((c) => c.id === urlCycle)) {
        setSelectedCycleId(urlCycle);
      } else if (cyclesRes.length > 0 && !selectedCycleId) {
        const preferred =
          cyclesRes.find((c) => c.status === 'CLOSED' || c.status === 'OPEN') || cyclesRes[0];
        setSelectedCycleId(preferred.id);
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar ciclos disponíveis.');
    } finally {
      setLoadingCycles(false);
    }
  }, [searchParams, selectedCycleId]);

  useEffect(() => {
    if (canViewResults) loadBootstrap();
  }, [canViewResults, loadBootstrap]);

  const loadAnalytics = useCallback(async () => {
    if (!selectedCycleId) {
      setAnalytics(null);
      return;
    }
    try {
      setLoadingAnalytics(true);
      setError(null);
      setSelectedBoxCode(null);
      const res = await dhoService.getCycleAnalytics(
        selectedCycleId,
        selectedUnitId || undefined
      );
      setAnalytics(res);
    } catch (err: any) {
      setError(err.message || 'Erro ao calcular resultados executivos 360º.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [selectedCycleId, selectedUnitId]);

  useEffect(() => {
    if (canViewResults && selectedCycleId) loadAnalytics();
  }, [canViewResults, selectedCycleId, selectedUnitId, loadAnalytics]);

  // Navegação de teclado no Modo Apresentação
  useEffect(() => {
    if (!presentationOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresentationOpen(false);
      if (e.key === 'ArrowRight') setSlideIndex((s) => Math.min(3, s + 1));
      if (e.key === 'ArrowLeft') setSlideIndex((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentationOpen]);

  const filteredParticipants = useMemo(() => {
    const list = analytics?.nine_box?.participants || [];
    if (!selectedBoxCode) return list;
    return list.filter((p: any) => p.box_code === selectedBoxCode);
  }, [analytics, selectedBoxCode]);

  const filteredQualitative = useMemo(() => {
    const list = analytics?.qualitative_highlights || [];
    if (qualitativeFilter === 'ALL') return list;
    return list.filter((q: any) => q.relationship_type === qualitativeFilter);
  }, [analytics, qualitativeFilter]);

  if (!canViewResults) {
    return (
      <div className="panel p-12 text-center space-y-3 border-amber-200 bg-amber-50/40">
        <Lock size={30} className="text-amber-600 mx-auto" />
        <h2 className="text-base font-extrabold text-slate-900 font-display">
          Acesso Restrito à Gerência de RH
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
          Os resultados consolidados 360º, Matriz 9-Box e feedbacks confidenciais exigem a
          permissão dedicada <code>view_dho_results</code>.
        </p>
      </div>
    );
  }

  const companyLabel =
    selectedCompany?.trade_name || selectedCompany?.corporate_name || 'Organização';

  const handleExportPdf = () => {
    if (!analytics) return;
    exportDhoExecutivePdf(analytics, companyLabel);
    toast.success('Relatório Executivo 360º exportado em PDF!');
  };

  const handleExportCsv = () => {
    if (!analytics) return;
    exportDhoResultsCsv(analytics, companyLabel);
    toast.success('Planilha de resultados 360º exportada em CSV!');
  };

  const renderNineBoxGrid = (compact = false) => {
    const distMap = new Map<string, any>(
      (analytics?.nine_box?.distribution || []).map((d: any) => [d.box_code, d])
    );
    const allParts = analytics?.nine_box?.participants || [];

    return (
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[3, 2, 1].map((y) =>
            [1, 2, 3].map((x) => {
              const code = `${x}_${y}`;
              const cell = distMap.get(code) || { box_code: code, label: code, count: 0, percentage: 0 };
              const style = BOX_STYLES[code] || BOX_STYLES['2_2'];
              const isSelected = selectedBoxCode === code;
              const cellPeople = allParts.filter((p: any) => p.box_code === code);

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedBoxCode(isSelected ? null : code)}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                    compact ? 'min-h-[118px]' : 'min-h-[132px]'
                  } ${style.bg} ${style.border} ${
                    isSelected ? 'ring-2 ring-primary-600 shadow-md scale-[1.01]' : 'hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-slate-800 leading-tight">
                      {cell.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums shrink-0 ${style.badge}`}
                    >
                      {cell.count}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1">
                    {cellPeople.slice(0, compact ? 2 : 3).map((p: any) => (
                      <div
                        key={p.worker_id}
                        className="text-[11px] font-semibold text-slate-700 bg-white/80 rounded px-2 py-0.5 truncate border border-white"
                      >
                        {p.full_name}
                      </div>
                    ))}
                    {cellPeople.length > (compact ? 2 : 3) && (
                      <p className="text-[10px] font-bold text-slate-500 pl-1">
                        +{cellPeople.length - (compact ? 2 : 3)} pessoa(s)
                      </p>
                    )}
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-black/5 flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span>
                      Desemp. {x === 1 ? 'Baixo' : x === 2 ? 'Médio' : 'Alto'} · Pot.{' '}
                      {y === 1 ? 'Baixo' : y === 2 ? 'Médio' : 'Alto'}
                    </span>
                    <span className="tabular-nums">{Number(cell.percentage).toFixed(0)}%</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 px-1">
          <span>← Menor Desempenho (Eixo X)</span>
          <span>Maior Desempenho (Eixo X) →</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Barra Executiva de Filtros e Exportação */}
      <div className="panel p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="sm:min-w-[260px] flex-1 max-w-md">
            <label className="input-label">Ciclo de Avaliação</label>
            <select
              value={selectedCycleId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedCycleId(val);
                setSearchParams({ tab: 'resultados', cycleId: val });
              }}
              className="input"
            >
              {cycles.length === 0 && <option value="">Nenhum ciclo cadastrado</option>}
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} — {CYCLE_STATUS_LABELS[c.status]}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:w-60">
            <label className="input-label">Filtrar por Unidade / Área</label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="input"
            >
              <option value="">Toda a Organização</option>
              {orgUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 xl:pt-5">
          <button
            type="button"
            disabled={!analytics}
            onClick={() => {
              setSlideIndex(0);
              setPresentationOpen(true);
            }}
            className="btn-primary text-xs bg-[#0c1222] hover:bg-slate-800"
          >
            <Presentation size={15} />
            <span>Modo Apresentação</span>
          </button>
          <button
            type="button"
            disabled={!analytics}
            onClick={handleExportPdf}
            className="btn-primary text-xs"
          >
            <FileText size={15} />
            <span>PDF Executivo</span>
          </button>
          <button
            type="button"
            disabled={!analytics}
            onClick={handleExportCsv}
            className="btn-secondary text-xs"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Estados de Carregamento / Erro / Vazio */}
      {loadingCycles || loadingAnalytics ? (
        <div className="panel p-14 text-center">
          <Loader2 size={28} className="animate-spin text-primary-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">
            Consolidando Matriz 9-Box, Radar 360º e Mapa de Calor...
          </p>
        </div>
      ) : error ? (
        <div className="panel p-10 text-center space-y-3 border-red-200 bg-red-50/30">
          <AlertTriangle size={26} className="text-red-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900">Erro ao carregar resultados</p>
          <p className="text-xs text-slate-600">{error}</p>
          <button type="button" onClick={loadAnalytics} className="btn-secondary text-xs">
            <RefreshCw size={14} /> Tentar Novamente
          </button>
        </div>
      ) : !analytics ? (
        <div className="panel p-12 text-center space-y-3">
          <BarChart3 size={30} className="text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Nenhum ciclo selecionado</p>
          <p className="text-xs text-slate-500">
            Crie e abra um ciclo na aba <strong>Ciclos 360º</strong> para visualizar o painel executivo.
          </p>
        </div>
      ) : (
        <>
          {/* 1. KPIs EXECUTIVOS DO CICLO */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="kpi-card p-4">
              <p className="kpi-label">Taxa de Adesão</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-primary-600 font-display tabular-nums">
                {Number(analytics.kpis.adherence_rate || 0).toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.kpis.submitted_assignments} de {analytics.kpis.total_assignments} avaliações
              </p>
              <Users size={34} className="kpi-icon" />
            </div>

            <div className="kpi-card p-4">
              <p className="kpi-label">Média Geral da Empresa</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tabular-nums">
                {fmtScore(analytics.kpis.company_average_score)}
                <span className="text-sm font-semibold text-slate-400"> /5</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {analytics.kpis.evaluated_participants_count} avaliado(s) consolidado(s)
              </p>
              <Award size={34} className="kpi-icon" />
            </div>

            <div className="kpi-card p-4">
              <p className="kpi-label">Índice de Liderança</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 font-display tabular-nums">
                {fmtScore(analytics.kpis.leadership_index)}
                <span className="text-sm font-semibold text-slate-400"> /5</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Pilar Liderança (Escala 1 a 5)</p>
              <Crown size={34} className="kpi-icon" />
            </div>

            <div className="kpi-card p-4">
              <p className="kpi-label">Blind Spots Detectados</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 font-display tabular-nums">
                {analytics.kpis.blind_spots_count}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Lacunas |Auto − Outros| ≥ 0,8
              </p>
              <ShieldAlert size={34} className="kpi-icon" />
            </div>
          </div>

          {/* 2. MATRIZ 9-BOX INTERATIVA + LISTA DE COLABORADORES */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8 panel p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 font-display">
                    Matriz 9-Box Corporativa (Desempenho × Potencial)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Clique em qualquer quadrante para filtrar a lista lateral e inspecionar perfis individuais.
                  </p>
                </div>
                {selectedBoxCode && (
                  <button
                    type="button"
                    onClick={() => setSelectedBoxCode(null)}
                    className="text-xs font-bold text-primary-600 hover:underline cursor-pointer"
                  >
                    Limpar filtro ({selectedBoxCode})
                  </button>
                )}
              </div>
              {renderNineBoxGrid(false)}
            </div>

            <div className="xl:col-span-4 panel-flush flex flex-col max-h-[560px]">
              <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Avaliados ({filteredParticipants.length})
                </h3>
                <span className="text-[11px] text-slate-500">Clique para abrir 360º</span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {filteredParticipants.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Nenhum colaborador avaliado neste filtro.
                  </div>
                ) : (
                  filteredParticipants.map((p: any) => (
                    <button
                      key={p.worker_id}
                      type="button"
                      onClick={() => setSelectedParticipant(p)}
                      className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 truncate">{p.full_name}</p>
                          {p.is_leader && <Crown size={12} className="text-amber-500 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {p.org_unit_name || 'Sem unidade'} · {p.box_label}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold text-primary-600 tabular-nums">
                          {fmtScore(p.overall_score)}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400 inline-flex items-center gap-0.5">
                          <Eye size={10} /> Detalhar
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 3. RADAR 360º + BLIND SPOTS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 panel p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-display">
                  Gráfico Radar 360º por Pilar & Perspectiva
                </h2>
                <p className="text-xs text-slate-500">
                  Compare Autoavaliação, Líderes, Liderados e Pares. Clique na legenda para isolar curvas.
                </p>
              </div>
              <Radar360Chart data={analytics.radar_by_pillar || []} />
            </div>

            <div className="lg:col-span-5 panel-flush flex flex-col">
              <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200">
                <h2 className="text-sm font-extrabold text-slate-900 font-display flex items-center gap-2">
                  <ShieldAlert size={16} className="text-amber-600" />
                  Blind Spots — Lacunas de Percepção
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Diferença ≥ 0,8 ponto entre Autoavaliação e percepção de Líderes/Equipe.
                </p>
              </div>
              <div className="flex-1 overflow-y-auto max-h-[380px] divide-y divide-slate-100">
                {(analytics.blind_spots || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Excelente alinhamento! Nenhum Blind Spot crítico detectado neste ciclo.
                  </div>
                ) : (
                  analytics.blind_spots.map((b: any) => (
                    <div key={b.worker_id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{b.full_name}</p>
                        <p className="text-[11px] text-slate-500">{b.org_unit_name || 'Sem unidade'}</p>
                        <div className="mt-1.5 flex items-center gap-2 text-xs">
                          <span className="font-semibold text-amber-700 tabular-nums">
                            Auto: {fmtScore(b.self_score)}
                          </span>
                          <span className="text-slate-300">vs</span>
                          <span className="font-semibold text-primary-700 tabular-nums">
                            Outros: {fmtScore(b.others_score)}
                          </span>
                        </div>
                      </div>
                      <span
                        className={
                          b.direction === 'OVERESTIMATED' ? 'badge-danger shrink-0' : 'badge-info shrink-0'
                        }
                      >
                        {b.direction === 'OVERESTIMATED' ? (
                          <>
                            <TrendingUp size={11} /> Ponto Cego (+{Math.abs(b.gap).toFixed(1)})
                          </>
                        ) : (
                          <>
                            <TrendingDown size={11} /> Potencial Oculto (-{Math.abs(b.gap).toFixed(1)})
                          </>
                        )}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 4. MAPA DE CALOR POR UNIDADE DO ORGANOGRAMA */}
          <div className="panel-flush">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 font-display">
                  Mapa de Calor por Unidade Organizacional
                </h2>
                <p className="text-xs text-slate-500">
                  Identifique rapidamente áreas de alta performance e times que precisam de apoio de DHO.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">≥ 4.0 Excelente</span>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900">3.3–3.9 Bom</span>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900">2.6–3.2 Atenção</span>
                <span className="px-2 py-0.5 rounded bg-red-100 text-red-900">&lt; 2.6 Crítico</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-white">
                    <th className="table-header px-5 py-3">Unidade</th>
                    <th className="table-header px-3 py-3 text-center">Adesão</th>
                    <th className="table-header px-3 py-3 text-center">Pessoas</th>
                    {PILLARS.map((p) => (
                      <th key={p} className="table-header px-3 py-3 text-center whitespace-nowrap">
                        {PILLAR_LABELS[p].split('&')[0].trim()}
                      </th>
                    ))}
                    <th className="table-header px-4 py-3 text-center">Geral</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analytics.heatmap_by_unit || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-5 py-8 text-center text-slate-400">
                        Nenhuma unidade com avaliações concluídas neste ciclo ainda.
                      </td>
                    </tr>
                  ) : (
                    analytics.heatmap_by_unit.map((u: any) => (
                      <tr key={u.org_unit_id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-bold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: u.color_hex || '#3366ff' }}
                            />
                            {u.org_unit_name}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-slate-600 tabular-nums">
                          {Number(u.adherence_rate || 0).toFixed(0)}%
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-slate-700 tabular-nums">
                          {u.participants_count}
                        </td>
                        {PILLARS.map((p) => (
                          <td
                            key={p}
                            className={`px-3 py-3 text-center tabular-nums ${heatCellClass(u.pillar_scores?.[p])}`}
                          >
                            {fmtScore(u.pillar_scores?.[p])}
                          </td>
                        ))}
                        <td
                          className={`px-4 py-3 text-center tabular-nums ${heatCellClass(u.overall_score)}`}
                        >
                          {fmtScore(u.overall_score)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. FEEDBACKS QUALITATIVOS (COMENTÁRIOS ABERTOS) */}
          <div className="panel-flush">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareQuote size={18} className="text-primary-600" />
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 font-display">
                    Feedbacks Qualitativos ({filteredQualitative.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Agrupados por relação para apoio ao PDI e devolutivas executivas.
                  </p>
                </div>
              </div>
              <select
                value={qualitativeFilter}
                onChange={(e) => setQualitativeFilter(e.target.value)}
                className="input w-full sm:w-52 text-xs"
              >
                <option value="ALL">Todas as Relações</option>
                <option value="LEADER_TO_SUBORDINATE">Líder → Liderado</option>
                <option value="SUBORDINATE_TO_LEADER">Liderado → Líder</option>
                <option value="PEER">Avaliação de Pares</option>
                <option value="SELF">Autoavaliação</option>
              </select>
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto">
              {filteredQualitative.length === 0 ? (
                <p className="text-xs text-slate-400 col-span-full text-center py-6">
                  Nenhum comentário qualitativo registrado para este filtro.
                </p>
              ) : (
                filteredQualitative.map((item: any, idx: number) => (
                  <div
                    key={`${item.evaluated_worker_id}-${idx}`}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900">
                        Sobre: {item.evaluated_name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="badge-info">
                          {RELATIONSHIP_LABELS[item.relationship_type as RelationshipType] ||
                            item.relationship_type}
                        </span>
                        {item.anonymity_shielded && (
                          <span
                            className="badge-warning"
                            title="Grupo com menos respondentes que o mínimo de anonimato — não projetar individualmente em apresentações públicas"
                          >
                            <Lock size={10} /> Uso Interno RH
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500">{item.question_text}</p>
                    <p className="text-xs text-slate-800 leading-relaxed bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      &ldquo;{item.text_answer}&rdquo;
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* ====================================================================
          MODAL: PERFIL INDIVIDUAL 360º DO COLABORADOR (createPortal)
         ==================================================================== */}
      {selectedParticipant &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 font-display truncate">
                      {selectedParticipant.full_name}
                    </h3>
                    {selectedParticipant.is_leader && (
                      <span className="badge-warning">
                        <Crown size={10} /> Líder
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedParticipant.position_title || 'Colaborador'} ·{' '}
                    {selectedParticipant.org_unit_name || 'Sem unidade'} ·{' '}
                    <strong>{selectedParticipant.box_label}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedParticipant(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="panel p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Nota Geral</p>
                    <p className="text-2xl font-extrabold text-primary-600 tabular-nums">
                      {fmtScore(selectedParticipant.overall_score)}
                    </p>
                  </div>
                  <div className="panel p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Desempenho (X)</p>
                    <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {fmtScore(selectedParticipant.performance_score)}
                    </p>
                  </div>
                  <div className="panel p-3.5 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Potencial (Y)</p>
                    <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {fmtScore(selectedParticipant.potential_score)}
                    </p>
                  </div>
                </div>

                {/* Notas por Perspectiva */}
                <div className="panel p-4 space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Notas por Perspectiva
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(
                      ['SELF', 'LEADER_TO_SUBORDINATE', 'SUBORDINATE_TO_LEADER', 'PEER'] as RelationshipType[]
                    ).map((rel) => (
                      <div key={rel} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-[10px] font-bold text-slate-500">
                          {RELATIONSHIP_LABELS[rel]}
                        </p>
                        <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                          {fmtScore(selectedParticipant.perspective_scores?.[rel])}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Notas por Pilar */}
                <div className="panel p-4 space-y-2.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Desempenho por Pilar
                  </h4>
                  <div className="space-y-2">
                    {PILLARS.map((pl) => {
                      const val = selectedParticipant.pillar_scores?.[pl];
                      const pct = val ? Math.min(100, (Number(val) / 5) * 100) : 0;
                      return (
                        <div key={pl} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-slate-700">{PILLAR_LABELS[pl]}</span>
                            <span className="font-extrabold text-slate-900 tabular-nums">
                              {fmtScore(val)} / 5.0
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedParticipant(null)}
                  className="btn-primary text-xs"
                >
                  Fechar Perfil
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ====================================================================
          MODO APRESENTAÇÃO FULLSCREEN — SLIDES PARA DIRETORIA (createPortal)
         ==================================================================== */}
      {presentationOpen &&
        analytics &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-[#0c1222] text-white flex flex-col">
            {/* Barra Superior do Apresentador */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-primary-400">
                  coupleRH Enterprise · Apresentação Executiva para Diretoria
                </p>
                <h2 className="text-lg font-extrabold font-display truncate">
                  {analytics.cycle.title} — {companyLabel}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-slate-400 tabular-nums mr-2">
                  Slide {slideIndex + 1} / 4
                </span>
                <button
                  type="button"
                  disabled={slideIndex === 0}
                  onClick={() => setSlideIndex((s) => Math.max(0, s - 1))}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  disabled={slideIndex === 3}
                  onClick={() => setSlideIndex((s) => Math.min(3, s + 1))}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setPresentationOpen(false)}
                  className="ml-2 px-3 py-2 rounded-lg bg-red-600/90 hover:bg-red-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <X size={15} /> Sair (Esc)
                </button>
              </div>
            </div>

            {/* Palco do Slide */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-10 flex items-center justify-center">
              <div className="w-full max-w-6xl bg-white text-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6">
                {slideIndex === 0 && (
                  <div className="space-y-6">
                    <div>
                      <span className="badge-info">Slide 1 de 4 · Resumo Executivo</span>
                      <h3 className="text-2xl font-extrabold text-slate-900 font-display mt-2">
                        Panorama Geral do Ciclo 360º
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold text-slate-500 uppercase">Adesão</p>
                        <p className="text-4xl font-extrabold text-primary-600 tabular-nums mt-2">
                          {Number(analytics.kpis.adherence_rate || 0).toFixed(1)}%
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          {analytics.kpis.submitted_assignments}/{analytics.kpis.total_assignments} concluídas
                        </p>
                      </div>
                      <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold text-slate-500 uppercase">Média Empresa</p>
                        <p className="text-4xl font-extrabold text-slate-900 tabular-nums mt-2">
                          {fmtScore(analytics.kpis.company_average_score)}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">Escala de 1.0 a 5.0</p>
                      </div>
                      <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold text-slate-500 uppercase">Liderança</p>
                        <p className="text-4xl font-extrabold text-emerald-600 tabular-nums mt-2">
                          {fmtScore(analytics.kpis.leadership_index)}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">Índice médio de líderes</p>
                      </div>
                      <div className="p-5 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-xs font-bold text-slate-500 uppercase">Blind Spots</p>
                        <p className="text-4xl font-extrabold text-amber-600 tabular-nums mt-2">
                          {analytics.kpis.blind_spots_count}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">Prioridades para PDI</p>
                      </div>
                    </div>
                  </div>
                )}

                {slideIndex === 1 && (
                  <div className="space-y-4">
                    <div>
                      <span className="badge-info">Slide 2 de 4 · Gestão de Talentos</span>
                      <h3 className="text-2xl font-extrabold text-slate-900 font-display mt-1">
                        Matriz 9-Box Corporativa
                      </h3>
                    </div>
                    {renderNineBoxGrid(true)}
                  </div>
                )}

                {slideIndex === 2 && (
                  <div className="space-y-4">
                    <div>
                      <span className="badge-info">Slide 3 de 4 · Radar de Competências</span>
                      <h3 className="text-2xl font-extrabold text-slate-900 font-display mt-1">
                        Percepção 360º por Pilar & Pontos de Atenção
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
                      <Radar360Chart data={analytics.radar_by_pillar || []} size={360} />
                      <div className="space-y-3">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                          Principais Blind Spots (|Auto − Outros| ≥ 0,8)
                        </h4>
                        {(analytics.blind_spots || []).slice(0, 5).map((b: any) => (
                          <div
                            key={b.worker_id}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-bold text-slate-900">{b.full_name}</p>
                              <p className="text-xs text-slate-500">
                                Auto {fmtScore(b.self_score)} vs Outros {fmtScore(b.others_score)}
                              </p>
                            </div>
                            <span
                              className={
                                b.direction === 'OVERESTIMATED' ? 'badge-danger' : 'badge-info'
                              }
                            >
                              {b.direction === 'OVERESTIMATED' ? 'Ponto Cego' : 'Potencial Oculto'}
                            </span>
                          </div>
                        ))}
                        {(analytics.blind_spots || []).length === 0 && (
                          <p className="text-sm text-emerald-700 font-semibold">
                            Nenhum Blind Spot crítico identificado!
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {slideIndex === 3 && (
                  <div className="space-y-4">
                    <div>
                      <span className="badge-info">Slide 4 de 4 · Mapa de Calor Organizacional</span>
                      <h3 className="text-2xl font-extrabold text-slate-900 font-display mt-1">
                        Performance Comparativa por Unidade
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200">
                            <th className="table-header py-3 px-3">Unidade</th>
                            <th className="table-header py-3 px-3 text-center">Adesão</th>
                            {PILLARS.map((p) => (
                              <th key={p} className="table-header py-3 px-3 text-center">
                                {PILLAR_LABELS[p].split('&')[0].trim()}
                              </th>
                            ))}
                            <th className="table-header py-3 px-3 text-center">Geral</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(analytics.heatmap_by_unit || []).map((u: any) => (
                            <tr key={u.org_unit_id}>
                              <td className="py-3 px-3 font-bold text-slate-900">
                                {u.org_unit_name}
                              </td>
                              <td className="py-3 px-3 text-center tabular-nums">
                                {Number(u.adherence_rate || 0).toFixed(0)}%
                              </td>
                              {PILLARS.map((p) => (
                                <td
                                  key={p}
                                  className={`py-3 px-3 text-center tabular-nums ${heatCellClass(u.pillar_scores?.[p])}`}
                                >
                                  {fmtScore(u.pillar_scores?.[p])}
                                </td>
                              ))}
                              <td
                                className={`py-3 px-3 text-center tabular-nums ${heatCellClass(u.overall_score)}`}
                              >
                                {fmtScore(u.overall_score)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
