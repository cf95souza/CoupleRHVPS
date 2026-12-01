import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Play,
  CheckCircle2,
  Clock,
  GitFork,
  HelpCircle,
  Users,
  Trash2,
  X,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  BarChart3,
  ChevronRight,
  ChevronLeft,
  Lock,
  Sparkles,
  Check,
  Archive,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AvailableOrgWorker,
  CYCLE_STATUS_LABELS,
  DhoCycle,
  DhoQuestion,
  dhoService,
  EvaluationCycleType,
  PILLAR_LABELS,
  QuestionPillar,
  RELATIONSHIP_LABELS,
  RelationshipType,
} from '../../../services/dho/dhoService';
import { useCompany } from '../../../contexts/CompanyContext';
import { useAuth } from '../../../contexts/AuthContext';
import { confirmDialog } from '../../../components/ConfirmDialogProvider';

const STATUS_BADGE: Record<DhoCycle['status'], string> = {
  DRAFT: 'badge-neutral',
  OPEN: 'badge-info',
  CALIBRATION: 'badge-warning',
  CLOSED: 'badge-success',
  ARCHIVED: 'badge-neutral',
};

const ASSIGNMENT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Pendente', cls: 'badge-warning' },
  IN_PROGRESS: { label: 'Em andamento', cls: 'badge-info' },
  SUBMITTED: { label: 'Concluída', cls: 'badge-success' },
  EXEMPT: { label: 'Dispensada', cls: 'badge-neutral' },
};

function formatDateBr(iso?: string | null): string {
  if (!iso) return '—';
  const part = String(iso).slice(0, 10);
  const [y, m, d] = part.split('-');
  return y && m && d ? `${d}/${m}/${y}` : part;
}

export const CyclesManagementView: React.FC = () => {
  const navigate = useNavigate();
  const { selectedCompanyId } = useCompany();
  const { hasPermission, isSystemAdmin } = useAuth();
  const canManage = isSystemAdmin || hasPermission('manage_dho');
  const canViewResults = isSystemAdmin || hasPermission('view_dho_results');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cycles, setCycles] = useState<DhoCycle[]>([]);
  const [bankQuestions, setBankQuestions] = useState<DhoQuestion[]>([]);
  const [workers, setWorkers] = useState<AvailableOrgWorker[]>([]);

  // Assistente 4 etapas
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [activeCycle, setActiveCycle] = useState<DhoCycle | null>(null);
  const [saving, setSaving] = useState(false);

  // Etapa 1: Configuração & Pesos
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cycleType, setCycleType] = useState<EvaluationCycleType>('360');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 10);
  });
  const [weightSelf, setWeightSelf] = useState(15);
  const [weightLeader, setWeightLeader] = useState(45);
  const [weightSub, setWeightSub] = useState(25);
  const [weightPeer, setWeightPeer] = useState(15);
  const [minAnon, setMinAnon] = useState(2);
  const [allowPeer, setAllowPeer] = useState(true);

  // Etapa 2: Seleção de Perguntas
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const [qPillarFilter, setQPillarFilter] = useState<string>('ALL');

  // Etapa 3: Matriz Automática
  const [matrixAssignments, setMatrixAssignments] = useState<any[]>([]);
  const [matrixSummary, setMatrixSummary] = useState<any>(null);
  const [manualEvaluatorId, setManualEvaluatorId] = useState('');
  const [manualEvaluatedId, setManualEvaluatedId] = useState('');
  const [manualRel, setManualRel] = useState<RelationshipType>('PEER');

  // Modal de Adesão em Tempo Real
  const [adherenceCycle, setAdherenceCycle] = useState<DhoCycle | null>(null);
  const [adherenceData, setAdherenceData] = useState<any>(null);
  const [adherenceLoading, setAdherenceLoading] = useState(false);
  const [adherenceFilter, setAdherenceFilter] = useState<string>('ALL');

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cyclesRes, qRes, wRes] = await Promise.all([
        dhoService.listCycles(),
        dhoService.listQuestions(),
        dhoService.getAvailableWorkers({ company_id: selectedCompanyId }),
      ]);
      setCycles(cyclesRes);
      setBankQuestions(qRes);
      setWorkers(wRes);
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar ciclos de avaliação 360º.');
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const weightsSum = Number(weightSelf) + Number(weightLeader) + Number(weightSub) + Number(weightPeer);

  const openNewWizard = () => {
    setActiveCycle(null);
    setWizardStep(1);
    setTitle(`Avaliação 360º — ${new Date().getFullYear()}`);
    setDescription('');
    setCycleType('360');
    const now = new Date();
    const end = new Date();
    end.setDate(now.getDate() + 21);
    setStartDate(now.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
    setWeightSelf(15);
    setWeightLeader(45);
    setWeightSub(25);
    setWeightPeer(15);
    setMinAnon(2);
    setAllowPeer(true);
    setSelectedQuestionIds(new Set(bankQuestions.map((q) => q.id)));
    setMatrixAssignments([]);
    setMatrixSummary(null);
    setWizardOpen(true);
  };

  const openEditWizard = async (cycle: DhoCycle) => {
    try {
      setSaving(true);
      const [detail, assignRes] = await Promise.all([
        dhoService.getCycle(cycle.id),
        dhoService.getCycleAssignments(cycle.id),
      ]);
      setActiveCycle(detail);
      setTitle(detail.title);
      setDescription(detail.description || '');
      setCycleType(detail.cycle_type);
      setStartDate(String(detail.start_date).slice(0, 10));
      setEndDate(String(detail.end_date).slice(0, 10));
      setWeightSelf(Number(detail.weight_self));
      setWeightLeader(Number(detail.weight_leader));
      setWeightSub(Number(detail.weight_subordinate));
      setWeightPeer(Number(detail.weight_peer));
      setMinAnon(Number(detail.min_responses_anonymity) || 2);
      setAllowPeer(Boolean(detail.allow_peer_evaluation));

      const existingQIds = new Set<string>(
        (detail.questions || []).map((q: any) => q.question_id).filter(Boolean)
      );
      setSelectedQuestionIds(
        existingQIds.size > 0 ? existingQIds : new Set(bankQuestions.map((q) => q.id))
      );
      setMatrixAssignments(assignRes.items || []);
      setMatrixSummary(null);
      setWizardStep(1);
      setWizardOpen(true);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao abrir assistente do ciclo.');
    } finally {
      setSaving(false);
    }
  };

  const handleStep1Next = async () => {
    if (title.trim().length < 3) {
      toast.error('Informe um título com ao menos 3 caracteres.');
      return;
    }
    if (endDate < startDate) {
      toast.error('A data de encerramento deve ser posterior à data de início.');
      return;
    }
    if (weightsSum <= 0) {
      toast.error('A soma dos pesos precisa ser maior que zero.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        company_id: selectedCompanyId && selectedCompanyId !== 'ALL' ? selectedCompanyId : null,
        title: title.trim(),
        description: description.trim() || null,
        cycle_type: cycleType,
        start_date: startDate,
        end_date: endDate,
        weight_self: Number(weightSelf),
        weight_leader: Number(weightLeader),
        weight_subordinate: Number(weightSub),
        weight_peer: Number(weightPeer),
        min_responses_anonymity: Number(minAnon) || 2,
        allow_peer_evaluation: allowPeer,
      };
      if (activeCycle) {
        const updated = await dhoService.updateCycle(activeCycle.id, payload);
        setActiveCycle(updated);
      } else {
        const created = await dhoService.createCycle(payload);
        setActiveCycle(created);
      }
      setWizardStep(2);
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar configuração do ciclo.');
    } finally {
      setSaving(false);
    }
  };

  const handleStep2Next = async () => {
    if (!activeCycle) return;
    if (selectedQuestionIds.size === 0) {
      toast.error('Selecione ao menos uma pergunta para o ciclo.');
      return;
    }

    try {
      setSaving(true);
      const ordered = bankQuestions
        .filter((q) => selectedQuestionIds.has(q.id))
        .map((q, idx) => ({
          question_id: q.id,
          target_relationship: q.target_audience === 'LEADERS_ONLY' ? 'SUBORDINATE_TO_LEADER' : 'ALL',
          weight: Number(q.weight) || 1,
          is_required: q.is_required,
          sort_order: idx,
        }));
      await dhoService.setCycleQuestions(activeCycle.id, ordered);
      const assignRes = await dhoService.getCycleAssignments(activeCycle.id);
      setMatrixAssignments(assignRes.items || []);
      toast.success(`${ordered.length} perguntas vinculadas ao ciclo!`);
      setWizardStep(3);
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar perguntas do ciclo.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateMatrix = async () => {
    if (!activeCycle) return;
    try {
      setSaving(true);
      const res = await dhoService.generateCycleMatrix(activeCycle.id, {
        preview_only: false,
        replace_existing: true,
        include_peers: allowPeer,
      });
      setMatrixSummary(res);
      const assignRes = await dhoService.getCycleAssignments(activeCycle.id);
      setMatrixAssignments(assignRes.items || []);
      if (res.total_generated === 0) {
        toast.warning(
          'Nenhuma atribuição foi gerada. Verifique se há unidades, líderes e colaboradores vinculados no Organograma Vivo.'
        );
      } else {
        toast.success(
          `Matriz gerada automaticamente pelo Organograma: ${res.total_generated} avaliações para ${res.unique_participants} participantes!`
        );
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao gerar matriz pelo organograma.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddManualAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCycle || !manualEvaluatorId || !manualEvaluatedId) return;
    if (manualRel !== 'SELF' && manualEvaluatorId === manualEvaluatedId) {
      toast.error('Avaliador e avaliado devem ser pessoas diferentes (exceto em Autoavaliação).');
      return;
    }
    try {
      setSaving(true);
      await dhoService.addManualAssignment(activeCycle.id, {
        evaluator_worker_id: manualEvaluatorId,
        evaluated_worker_id: manualRel === 'SELF' ? manualEvaluatorId : manualEvaluatedId,
        relationship_type: manualRel,
      });
      const assignRes = await dhoService.getCycleAssignments(activeCycle.id);
      setMatrixAssignments(assignRes.items || []);
      setManualEvaluatorId('');
      setManualEvaluatedId('');
      toast.success('Avaliação adicionada à matriz.');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar avaliação manual.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    if (!activeCycle) return;
    try {
      await dhoService.removeManualAssignment(activeCycle.id, assignmentId);
      setMatrixAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao remover avaliação.');
    }
  };

  const handleStatusTransition = async (cycle: DhoCycle, nextStatus: DhoCycle['status']) => {
    const label = CYCLE_STATUS_LABELS[nextStatus];
    const ok = await confirmDialog({
      title: `Alterar ciclo para "${label}"?`,
      message:
        nextStatus === 'OPEN'
          ? 'Ao abrir o ciclo, os formulários 360º ficam imediatamente disponíveis para cada colaborador e líder responder com sigilo.'
          : nextStatus === 'CLOSED'
            ? 'Ao encerrar o ciclo, novas respostas serão bloqueadas e o relatório executivo final ficará consolidado para o RH.'
            : `Confirmar mudança de status de "${cycle.title}" para "${label}"?`,
      confirmText: `Sim, mudar para ${label}`,
    });
    if (!ok) return;

    try {
      setSaving(true);
      const updated = await dhoService.updateCycleStatus(cycle.id, nextStatus);
      toast.success(`Ciclo "${updated.title}" agora está em: ${label}.`);
      setWizardOpen(false);
      if (adherenceCycle?.id === cycle.id) {
        setAdherenceCycle(updated);
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao alterar status do ciclo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCycle = async (cycle: DhoCycle) => {
    const ok = await confirmDialog({
      title: `Excluir rascunho "${cycle.title}"?`,
      message: 'Esta ação exclui permanentemente o rascunho do ciclo e sua matriz pendente.',
      confirmText: 'Excluir Rascunho',
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await dhoService.deleteCycle(cycle.id);
      toast.success('Rascunho excluído.');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir ciclo.');
    }
  };

  const openAdherenceModal = async (cycle: DhoCycle) => {
    setAdherenceCycle(cycle);
    setAdherenceFilter('ALL');
    try {
      setAdherenceLoading(true);
      const res = await dhoService.getCycleAssignments(cycle.id);
      setAdherenceData(res);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar painel de adesão.');
    } finally {
      setAdherenceLoading(false);
    }
  };

  const filteredBankQuestions = useMemo(() => {
    if (qPillarFilter === 'ALL') return bankQuestions;
    return bankQuestions.filter((q) => q.pillar === qPillarFilter);
  }, [bankQuestions, qPillarFilter]);

  const kpis = useMemo(() => {
    const open = cycles.filter((c) => c.status === 'OPEN').length;
    const draft = cycles.filter((c) => c.status === 'DRAFT').length;
    const closed = cycles.filter((c) => c.status === 'CLOSED' || c.status === 'CALIBRATION').length;
    const activeWithAssignments = cycles.filter((c) => (c.total_assignments || 0) > 0);
    const avgAdherence =
      activeWithAssignments.length > 0
        ? Math.round(
            activeWithAssignments.reduce((acc, c) => acc + (c.adherence_rate || 0), 0) /
              activeWithAssignments.length
          )
        : 0;
    return { open, draft, closed, avgAdherence };
  }, [cycles]);

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="kpi-card p-4">
          <p className="kpi-label">Ciclos Abertos</p>
          <p className="text-2xl font-extrabold text-primary-600 font-display tabular-nums">
            {kpis.open}
          </p>
          <Play size={30} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Em Preparação (Rascunho)</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
            {kpis.draft}
          </p>
          <SlidersHorizontal size={30} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Calibração / Encerrados</p>
          <p className="text-2xl font-extrabold text-emerald-600 font-display tabular-nums">
            {kpis.closed}
          </p>
          <CheckCircle2 size={30} className="kpi-icon" />
        </div>
        <div className="kpi-card p-4">
          <p className="kpi-label">Adesão Média Global</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums">
            {kpis.avgAdherence}%
          </p>
          <Users size={30} className="kpi-icon" />
        </div>
      </div>

      {/* Cabeçalho de Ações */}
      <div className="panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 font-display">
            Ciclos de Avaliação 90º / 180º / 360º
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Geração automática de participantes a partir do Organograma Vivo com suporte a Liderança Compartilhada.
          </p>
        </div>
        {canManage && (
          <button type="button" onClick={openNewWizard} className="btn-primary text-xs">
            <Plus size={15} />
            <span>Novo Ciclo 360º</span>
          </button>
        )}
      </div>

      {/* Lista de Ciclos */}
      {loading ? (
        <div className="panel p-14 text-center">
          <Loader2 size={28} className="animate-spin text-primary-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">Carregando ciclos de avaliação...</p>
        </div>
      ) : error ? (
        <div className="panel p-10 text-center space-y-3 border-red-200 bg-red-50/30">
          <AlertTriangle size={26} className="text-red-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900">Erro ao carregar ciclos</p>
          <p className="text-xs text-slate-600">{error}</p>
          <button type="button" onClick={loadAll} className="btn-secondary text-xs">
            <RefreshCw size={14} /> Tentar Novamente
          </button>
        </div>
      ) : cycles.length === 0 ? (
        <div className="panel p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center mx-auto border border-primary-100">
            <Sparkles size={26} />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-lg font-extrabold text-slate-900 font-display">
              Crie seu primeiro Ciclo de Avaliação 360º
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Nosso assistente em 4 etapas lê seu Organograma Vivo, monta automaticamente quem avalia
              quem (incluindo todos os co-líderes) e protege 100% das respostas sob sigilo no servidor.
            </p>
          </div>
          {canManage && (
            <button type="button" onClick={openNewWizard} className="btn-primary">
              <Plus size={16} /> Iniciar Assistente de Ciclo 360º
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {cycles.map((cycle) => {
            const total = cycle.total_assignments || 0;
            const submitted = cycle.submitted_assignments || 0;
            const rate = cycle.adherence_rate || 0;
            return (
              <div key={cycle.id} className="panel p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={STATUS_BADGE[cycle.status]}>
                        {CYCLE_STATUS_LABELS[cycle.status]}
                      </span>
                      <span className="badge-neutral font-mono">Modelo {cycle.cycle_type}º</span>
                      <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                        <Clock size={12} /> {formatDateBr(cycle.start_date)} até {formatDateBr(cycle.end_date)}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 font-display">
                      {cycle.title}
                    </h3>
                    {cycle.description && (
                      <p className="text-xs text-slate-500">{cycle.description}</p>
                    )}
                  </div>

                  {/* Ações do Ciclo */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cycle.status === 'DRAFT' && canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditWizard(cycle)}
                          className="btn-primary text-xs px-3 py-2"
                        >
                          <SlidersHorizontal size={14} /> Configurar Ciclo
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCycle(cycle)}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 cursor-pointer"
                          title="Excluir rascunho"
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}

                    {cycle.status !== 'DRAFT' && (
                      <button
                        type="button"
                        onClick={() => openAdherenceModal(cycle)}
                        className="btn-secondary text-xs px-3 py-2"
                      >
                        <Users size={14} /> Acompanhar Adesão
                      </button>
                    )}

                    {cycle.status === 'OPEN' && canManage && (
                      <button
                        type="button"
                        onClick={() => handleStatusTransition(cycle, 'CLOSED')}
                        className="btn-secondary text-xs px-3 py-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                      >
                        <CheckCircle2 size={14} /> Encerrar Ciclo
                      </button>
                    )}

                    {canViewResults && (cycle.status === 'OPEN' || cycle.status === 'CALIBRATION' || cycle.status === 'CLOSED') && (
                      <button
                        type="button"
                        onClick={() => navigate(`/dho?tab=resultados&cycleId=${cycle.id}`)}
                        className="btn-primary text-xs px-3 py-2"
                      >
                        <BarChart3 size={14} /> Resultados 9-Box
                      </button>
                    )}
                  </div>
                </div>

                {/* Barra de Progresso & Metadados */}
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <HelpCircle size={13} className="text-primary-500" />
                      {cycle.questions_count || 0} perguntas
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <GitFork size={13} className="text-primary-500" />
                      {total} avaliações na matriz
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Lock size={12} /> Anonimato ≥ {cycle.min_responses_anonymity}
                    </span>
                  </div>

                  <div className="md:col-span-7 flex items-center gap-3">
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary-600 transition-all duration-300"
                        style={{ width: `${Math.min(100, rate)}%` }}
                      />
                    </div>
                    <span className="text-xs font-extrabold text-slate-800 tabular-nums whitespace-nowrap">
                      {submitted}/{total} ({rate}%)
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ====================================================================
          MODAL 1: ASSISTENTE DE CRIAÇÃO E CONFIGURAÇÃO EM 4 ETAPAS (Portal)
         ==================================================================== */}
      {wizardOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
              {/* Header */}
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display truncate">
                    {activeCycle ? `Configurar Ciclo: ${activeCycle.title}` : 'Assistente de Novo Ciclo 360º'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Etapa {wizardStep} de 4 — Fluxo guiado com geração automática pelo Organograma Vivo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWizardOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Stepper */}
              <div className="px-5 py-3 border-b border-slate-200 bg-white grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { step: 1 as const, label: '1. Parâmetros & Pesos' },
                  { step: 2 as const, label: '2. Perguntas' },
                  { step: 3 as const, label: '3. Matriz Organograma' },
                  { step: 4 as const, label: '4. Lançar Ciclo' },
                ].map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    disabled={s.step > 1 && !activeCycle}
                    onClick={() => setWizardStep(s.step)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border text-left transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      wizardStep === s.step
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : wizardStep > s.step
                          ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Conteúdo da Etapa */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* ETAPA 1 */}
                {wizardStep === 1 && (
                  <div className="space-y-4">
                    <div>
                      <label className="input-label">Título do Ciclo *</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ex.: Ciclo de Avaliação 360º — 2º Semestre 2026"
                        className="input"
                      />
                    </div>

                    <div>
                      <label className="input-label">Descrição / Objetivo (Opcional)</label>
                      <textarea
                        rows={2}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Diretrizes do ciclo para comunicação interna..."
                        className="input resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="input-label">Modalidade</label>
                        <select
                          value={cycleType}
                          onChange={(e) => setCycleType(e.target.value as EvaluationCycleType)}
                          className="input"
                        >
                          <option value="360">360º Completa (Auto + Líder + Liderados + Pares)</option>
                          <option value="180">180º (Autoavaliação + Líder)</option>
                          <option value="90">90º (Somente Líder → Liderado)</option>
                        </select>
                      </div>
                      <div>
                        <label className="input-label">Início das Respostas *</label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="input"
                        />
                      </div>
                      <div>
                        <label className="input-label">Prazo Final *</label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="input"
                        />
                      </div>
                    </div>

                    {/* Pesos das Perspectivas */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Pesos na Nota Consolidada (%)
                        </span>
                        <span
                          className={`text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-full ${
                            weightsSum === 100
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          Soma: {weightsSum}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="input-label">Autoavaliação</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={weightSelf}
                            onChange={(e) => setWeightSelf(Number(e.target.value))}
                            className="input tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="input-label">Líderes</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={weightLeader}
                            onChange={(e) => setWeightLeader(Number(e.target.value))}
                            className="input tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="input-label">Liderados</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={weightSub}
                            onChange={(e) => setWeightSub(Number(e.target.value))}
                            className="input tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="input-label">Pares</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={weightPeer}
                            onChange={(e) => setWeightPeer(Number(e.target.value))}
                            className="input tabular-nums"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                      <div>
                        <label className="input-label">
                          Mínimo de respondentes para exibir comentários abertos (Anonimato)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={minAnon}
                          onChange={(e) => setMinAnon(Number(e.target.value))}
                          className="input tabular-nums"
                        />
                      </div>
                      <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 pt-4 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowPeer}
                          onChange={(e) => setAllowPeer(e.target.checked)}
                          className="rounded border-slate-300 text-primary-600"
                        />
                        Incluir avaliação cruzada entre Pares (membros da mesma unidade e co-líderes)
                      </label>
                    </div>
                  </div>
                )}

                {/* ETAPA 2: SELEÇÃO DE PERGUNTAS */}
                {wizardStep === 2 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['ALL', 'PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'] as const).map(
                          (p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setQPillarFilter(p)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                qPillarFilter === p
                                  ? 'border-primary-600 bg-primary-50 text-primary-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {p === 'ALL' ? 'Todos os Pilares' : PILLAR_LABELS[p as QuestionPillar]}
                            </button>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedQuestionIds(new Set(bankQuestions.map((q) => q.id)))}
                          className="text-xs font-bold text-primary-600 hover:underline cursor-pointer"
                        >
                          Selecionar todas ({bankQuestions.length})
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedQuestionIds(new Set())}
                          className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      Selecionadas: <strong className="text-slate-900">{selectedQuestionIds.size}</strong> pergunta(s).
                      Perguntas marcadas como <em>Somente Líderes</em> são automaticamente aplicadas apenas na avaliação de liderados para líderes.
                    </p>

                    <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
                      {filteredBankQuestions.map((q) => {
                        const checked = selectedQuestionIds.has(q.id);
                        return (
                          <label
                            key={q.id}
                            className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-colors ${
                              checked
                                ? 'border-primary-400 bg-primary-50/40'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setSelectedQuestionIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(q.id)) next.delete(q.id);
                                  else next.add(q.id);
                                  return next;
                                });
                              }}
                              className="mt-1 rounded border-slate-300 text-primary-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="badge-neutral">{PILLAR_LABELS[q.pillar]}</span>
                                <span className="text-xs font-bold text-slate-800">{q.category}</span>
                                {q.target_audience === 'LEADERS_ONLY' && (
                                  <span className="badge-warning">Só Líderes</span>
                                )}
                              </div>
                              <p className="text-xs text-slate-700 mt-1">{q.question_text}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ETAPA 3: MATRIZ AUTOMÁTICA DO ORGANOGRAMA */}
                {wizardStep === 3 && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-primary-50/70 border border-primary-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-extrabold text-primary-950 font-display flex items-center gap-1.5">
                          <GitFork size={16} className="text-primary-600" />
                          Gerar Matriz Automaticamente pelo Organograma Vivo
                        </h4>
                        <p className="text-xs text-primary-800 mt-0.5">
                          Lê todas as unidades ativas, vincula co-líderes (Liderança Compartilhada), subordinados e pares em 1 clique.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleGenerateMatrix}
                        className="btn-primary text-xs shrink-0"
                      >
                        {saving ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                        <span>Gerar Matriz Agora</span>
                      </button>
                    </div>

                    {matrixSummary && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {(Object.keys(matrixSummary.by_relationship) as RelationshipType[]).map((rel) => (
                          <div key={rel} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {RELATIONSHIP_LABELS[rel]}
                            </p>
                            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                              {matrixSummary.by_relationship[rel]}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Ajuste manual opcional */}
                    <form
                      onSubmit={handleAddManualAssignment}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
                    >
                      <div>
                        <label className="input-label">Avaliador</label>
                        <select
                          value={manualEvaluatorId}
                          onChange={(e) => setManualEvaluatorId(e.target.value)}
                          className="input text-xs"
                        >
                          <option value="">Selecione...</option>
                          {workers.map((w) => (
                            <option key={w.worker_id} value={w.worker_id}>
                              {w.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="input-label">Relação</label>
                        <select
                          value={manualRel}
                          onChange={(e) => setManualRel(e.target.value as RelationshipType)}
                          className="input text-xs"
                        >
                          <option value="LEADER_TO_SUBORDINATE">Líder → Liderado</option>
                          <option value="SUBORDINATE_TO_LEADER">Liderado → Líder</option>
                          <option value="PEER">Par</option>
                          <option value="SELF">Autoavaliação</option>
                        </select>
                      </div>
                      <div>
                        <label className="input-label">Avaliado</label>
                        <select
                          disabled={manualRel === 'SELF'}
                          value={manualRel === 'SELF' ? manualEvaluatorId : manualEvaluatedId}
                          onChange={(e) => setManualEvaluatedId(e.target.value)}
                          className="input text-xs"
                        >
                          <option value="">Selecione...</option>
                          {workers.map((w) => (
                            <option key={w.worker_id} value={w.worker_id}>
                              {w.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={saving || !manualEvaluatorId}
                        className="btn-secondary text-xs h-[38px]"
                      >
                        <Plus size={14} /> Adicionar Par
                      </button>
                    </form>

                    {/* Tabela da Matriz */}
                    <div className="panel-flush">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 flex items-center justify-between">
                        <span>Atribuições da Matriz ({matrixAssignments.length})</span>
                      </div>
                      <div className="max-h-[260px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-white sticky top-0">
                              <th className="table-header px-4 py-2.5">Avaliador</th>
                              <th className="table-header px-4 py-2.5">Relação</th>
                              <th className="table-header px-4 py-2.5">Avaliado</th>
                              <th className="table-header px-4 py-2.5">Unidade</th>
                              <th className="table-header px-4 py-2.5 text-right">Remover</th>
                            </tr>
                          </thead>
                          <tbody>
                            {matrixAssignments.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                  Clique em &ldquo;Gerar Matriz Agora&rdquo; para preencher automaticamente pelo Organograma Vivo.
                                </td>
                              </tr>
                            ) : (
                              matrixAssignments.map((a) => (
                                <tr key={a.id} className="table-row">
                                  <td className="px-4 py-2 font-semibold text-slate-800">
                                    {a.evaluator_name}
                                  </td>
                                  <td className="px-4 py-2">
                                    <span className="badge-neutral">
                                      {RELATIONSHIP_LABELS[a.relationship_type as RelationshipType] ||
                                        a.relationship_type}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2 font-semibold text-slate-800">
                                    {a.evaluated_name}
                                  </td>
                                  <td className="px-4 py-2 text-slate-500">
                                    {a.org_unit_name || '—'}
                                  </td>
                                  <td className="px-4 py-2 text-right">
                                    {a.status !== 'SUBMITTED' && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveAssignment(a.id)}
                                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ETAPA 4: REVISÃO & LANÇAMENTO */}
                {wizardStep === 4 && activeCycle && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-3">
                      <Shield size={18} className="text-emerald-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-emerald-900 space-y-1">
                        <p className="font-extrabold">Blindagem de Sigilo Server-Side Ativa</p>
                        <p>
                          Todas as respostas serão gravadas sob <strong>RLS FORCE</strong> no PostgreSQL 17.
                          Líderes e colaboradores <strong>jamais</strong> conseguem consultar notas individuais
                          de terceiros — o acesso analítico é exclusivo da permissão <code>view_dho_results</code> (Gerência de RH).
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="panel p-4">
                        <p className="text-xs text-slate-500 font-semibold">Perguntas no Snapshot</p>
                        <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                          {selectedQuestionIds.size}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                          <Check size={12} /> Snapshot configurado
                        </p>
                      </div>
                      <div className="panel p-4">
                        <p className="text-xs text-slate-500 font-semibold">Avaliações na Matriz</p>
                        <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                          {matrixAssignments.length}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                          <Check size={12} /> Pronto para disparo
                        </p>
                      </div>
                      <div className="panel p-4">
                        <p className="text-xs text-slate-500 font-semibold">Janela do Ciclo</p>
                        <p className="text-sm font-extrabold text-slate-900 mt-1.5">
                          {formatDateBr(startDate)} → {formatDateBr(endDate)}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">Modelo {cycleType}º</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer do Wizard */}
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    wizardStep === 1
                      ? setWizardOpen(false)
                      : setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4)
                  }
                  className="btn-secondary text-xs"
                >
                  {wizardStep === 1 ? (
                    'Cancelar'
                  ) : (
                    <>
                      <ChevronLeft size={14} /> Voltar
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2">
                  {wizardStep === 1 && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleStep1Next}
                      className="btn-primary text-xs"
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      <span>Salvar e Selecionar Perguntas</span>
                      <ChevronRight size={14} />
                    </button>
                  )}
                  {wizardStep === 2 && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleStep2Next}
                      className="btn-primary text-xs"
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      <span>Salvar Perguntas e Gerar Matriz</span>
                      <ChevronRight size={14} />
                    </button>
                  )}
                  {wizardStep === 3 && (
                    <button
                      type="button"
                      disabled={matrixAssignments.length === 0}
                      onClick={() => setWizardStep(4)}
                      className="btn-primary text-xs"
                    >
                      <span>Revisar e Lançar</span>
                      <ChevronRight size={14} />
                    </button>
                  )}
                  {wizardStep === 4 && activeCycle && (
                    <button
                      type="button"
                      disabled={saving || matrixAssignments.length === 0 || selectedQuestionIds.size === 0}
                      onClick={() => handleStatusTransition(activeCycle, 'OPEN')}
                      className="btn-primary text-xs bg-emerald-600 hover:bg-emerald-700"
                    >
                      {saving ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                      <span>Abrir Ciclo 360º Agora</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ====================================================================
          MODAL 2: PAINEL DE ADESÃO EM TEMPO REAL (SEM EXPOR RESPOSTAS)
         ==================================================================== */}
      {adherenceCycle &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 font-display truncate">
                    Adesão em Tempo Real — {adherenceCycle.title}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <Lock size={12} className="text-emerald-600" />
                    Apenas status de preenchimento — nenhuma nota ou resposta individual é exibida aqui.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAdherenceCycle(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {adherenceLoading || !adherenceData ? (
                  <div className="py-14 text-center">
                    <Loader2 size={26} className="animate-spin text-primary-600 mx-auto mb-2" />
                    <p className="text-xs text-slate-500">Carregando adesão do ciclo...</p>
                  </div>
                ) : (
                  <>
                    {/* Resumo numérico */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="panel p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Adesão Global</p>
                        <p className="text-2xl font-extrabold text-primary-600 tabular-nums">
                          {adherenceData.adherence.rate}%
                        </p>
                      </div>
                      <div className="panel p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Concluídas</p>
                        <p className="text-2xl font-extrabold text-emerald-600 tabular-nums">
                          {adherenceData.adherence.submitted}
                        </p>
                      </div>
                      <div className="panel p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Em Andamento</p>
                        <p className="text-2xl font-extrabold text-blue-600 tabular-nums">
                          {adherenceData.adherence.in_progress}
                        </p>
                      </div>
                      <div className="panel p-3.5">
                        <p className="text-[11px] font-semibold text-slate-500">Pendentes</p>
                        <p className="text-2xl font-extrabold text-amber-600 tabular-nums">
                          {adherenceData.adherence.pending}
                        </p>
                      </div>
                    </div>

                    {/* Adesão por Unidade */}
                    {adherenceData.adherence.by_unit?.length > 0 && (
                      <div className="panel p-4 space-y-3">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                          Progresso por Unidade do Organograma
                        </h4>
                        <div className="space-y-2.5">
                          {adherenceData.adherence.by_unit.map((u: any) => (
                            <div key={u.org_unit_id || u.org_unit_name} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-800">{u.org_unit_name}</span>
                                <span className="font-semibold text-slate-600 tabular-nums">
                                  {u.submitted}/{u.total} ({u.rate}%)
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-primary-600"
                                  style={{ width: `${Math.min(100, u.rate)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tabela de status individual */}
                    <div className="panel-flush">
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700">
                          Status por Avaliador
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {['ALL', 'PENDING', 'IN_PROGRESS', 'SUBMITTED'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setAdherenceFilter(st)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                                adherenceFilter === st
                                  ? 'bg-primary-600 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200'
                              }`}
                            >
                              {st === 'ALL' ? 'Todos' : ASSIGNMENT_STATUS_LABELS[st]?.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="max-h-[280px] overflow-y-auto overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-white sticky top-0">
                              <th className="table-header px-4 py-2.5">Avaliador</th>
                              <th className="table-header px-4 py-2.5">Relação</th>
                              <th className="table-header px-4 py-2.5">Avaliado</th>
                              <th className="table-header px-4 py-2.5">Unidade</th>
                              <th className="table-header px-4 py-2.5 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(adherenceData.items || [])
                              .filter((i: any) => adherenceFilter === 'ALL' || i.status === adherenceFilter)
                              .map((i: any) => {
                                const badge = ASSIGNMENT_STATUS_LABELS[i.status] || {
                                  label: i.status,
                                  cls: 'badge-neutral',
                                };
                                return (
                                  <tr key={i.id} className="table-row">
                                    <td className="px-4 py-2 font-semibold text-slate-800">
                                      {i.evaluator_name}
                                    </td>
                                    <td className="px-4 py-2 text-slate-600">
                                      {RELATIONSHIP_LABELS[i.relationship_type as RelationshipType] ||
                                        i.relationship_type}
                                    </td>
                                    <td className="px-4 py-2 font-semibold text-slate-800">
                                      {i.evaluated_name}
                                    </td>
                                    <td className="px-4 py-2 text-slate-500">
                                      {i.org_unit_name || '—'}
                                    </td>
                                    <td className="px-4 py-2 text-right">
                                      <span className={badge.cls}>{badge.label}</span>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {canManage && adherenceCycle.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => handleStatusTransition(adherenceCycle, 'CALIBRATION')}
                      className="btn-secondary text-xs"
                    >
                      Mover para Calibração
                    </button>
                  )}
                  {canManage && (adherenceCycle.status === 'OPEN' || adherenceCycle.status === 'CALIBRATION') && (
                    <button
                      type="button"
                      onClick={() => handleStatusTransition(adherenceCycle, 'CLOSED')}
                      className="btn-secondary text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                    >
                      <CheckCircle2 size={14} /> Encerrar Ciclo
                    </button>
                  )}
                  {canManage && adherenceCycle.status === 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => handleStatusTransition(adherenceCycle, 'ARCHIVED')}
                      className="btn-secondary text-xs"
                    >
                      <Archive size={14} /> Arquivar
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAdherenceCycle(null)}
                  className="btn-primary text-xs"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
