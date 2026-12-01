import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Thermometer,
  Target,
  HeartHandshake,
  Plus,
  CheckCircle2,
  Circle,
  Loader2,
  Trash2,
  X,
  TrendingUp,
  TrendingDown,
  Lock,
  Sparkles,
  Award,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AvailableOrgWorker,
  dhoService,
  PILLAR_LABELS,
  QuestionPillar,
} from '../../../services/dho/dhoService';
import { confirmDialog } from '../../../components/ConfirmDialogProvider';

type SubTab = 'clima' | 'pdi' | 'kudos';

const ACTION_TYPE_LABELS: Record<string, string> = {
  COURSE: 'Curso / Treinamento',
  MENTORING: 'Mentoria',
  PROJECT: 'Projeto Prático',
  READING: 'Leitura / Estudo',
  ONE_ON_ONE: 'Sessão 1:1',
};

export const KUDOS_VALUES: Record<string, { label: string; cls: string }> = {
  COLABORACAO: { label: 'Colaboração', cls: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' },
  EXCELENCIA: { label: 'Excelência', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' },
  DONO: { label: 'Senso de Dono', cls: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' },
  INOVACAO: { label: 'Inovação', cls: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200' },
  LIDERANCA: { label: 'Liderança', cls: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200' },
  CLIENTE: { label: 'Foco no Cliente', cls: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200' },
};

function fmtWeek(iso: string): string {
  const [, m, d] = String(iso || '').slice(0, 10).split('-');
  return d && m ? `${d}/${m}` : iso;
}

export const ClimatePdiKudosView: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('clima');
  const [loading, setLoading] = useState(true);

  const [climate, setClimate] = useState<any>(null);
  const [pdis, setPdis] = useState<any[]>([]);
  const [kudos, setKudos] = useState<{ items: any[]; by_value: Record<string, number> }>({
    items: [],
    by_value: {},
  });
  const [workers, setWorkers] = useState<AvailableOrgWorker[]>([]);

  // Modal Novo PDI
  const [pdiModalOpen, setPdiModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdiWorkerId, setPdiWorkerId] = useState('');
  const [pdiTitle, setPdiTitle] = useState('');
  const [pdiPillar, setPdiPillar] = useState<QuestionPillar>('POTENTIAL');
  const [pdiTargetDate, setPdiTargetDate] = useState('');
  const [pdiDesc, setPdiDesc] = useState('');
  const [pdiFirstAction, setPdiFirstAction] = useState('');
  const [pdiFirstActionType, setPdiFirstActionType] = useState('COURSE');

  // Nova ação rápida em PDI existente
  const [newActionByPlan, setNewActionByPlan] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [cRes, pRes, kRes, wRes] = await Promise.all([
        dhoService.getClimateAnalytics().catch(() => null),
        dhoService.listPdis().catch(() => []),
        dhoService.getKudosFeed().catch(() => ({ items: [], colleagues: [], by_value: {} })),
        dhoService.getAvailableWorkers().catch(() => []),
      ]);
      setClimate(cRes);
      setPdis(pRes || []);
      setKudos({ items: kRes.items || [], by_value: kRes.by_value || {} });
      setWorkers(wRes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreatePdi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdiWorkerId || pdiTitle.trim().length < 3) {
      toast.error('Selecione o colaborador e informe o título do PDI.');
      return;
    }
    try {
      setSaving(true);
      await dhoService.createPdi({
        worker_id: pdiWorkerId,
        title: pdiTitle.trim(),
        focus_pillar: pdiPillar,
        target_date: pdiTargetDate || null,
        description: pdiDesc.trim() || null,
        actions: pdiFirstAction.trim()
          ? [{ title: pdiFirstAction.trim(), action_type: pdiFirstActionType }]
          : [],
      });
      toast.success('Plano de Desenvolvimento Individual (PDI) criado!');
      setPdiModalOpen(false);
      setPdiTitle('');
      setPdiDesc('');
      setPdiFirstAction('');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao criar PDI.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAction = async (planId: string) => {
    const title = (newActionByPlan[planId] || '').trim();
    if (title.length < 2) return;
    try {
      await dhoService.addPdiAction(planId, { title, action_type: 'PROJECT' });
      setNewActionByPlan((prev) => ({ ...prev, [planId]: '' }));
      toast.success('Meta adicionada ao PDI!');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar meta.');
    }
  };

  const handleToggleAction = async (actionId: string) => {
    try {
      await dhoService.togglePdiAction(actionId);
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar meta.');
    }
  };

  const handleDeletePdi = async (plan: any) => {
    const ok = await confirmDialog({
      title: `Excluir PDI "${plan.title}"?`,
      message: `Esta ação removerá o plano de desenvolvimento de ${plan.worker_name} e todas as suas metas.`,
      confirmText: 'Excluir PDI',
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await dhoService.deletePdi(plan.id);
      toast.success('PDI excluído.');
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir PDI.');
    }
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Navegação interna */}
      <div className="panel p-2 flex flex-wrap items-center gap-2">
        {[
          { id: 'clima' as const, label: 'Termômetro de Clima (Pulse)', icon: Thermometer },
          { id: 'pdi' as const, label: `PDI & Metas 1:1 (${pdis.length})`, icon: Target },
          { id: 'kudos' as const, label: `Mural de Kudos (${kudos.items.length})`, icon: HeartHandshake },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="panel p-14 text-center">
          <Loader2 size={26} className="animate-spin text-primary-600 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-500">Carregando indicadores de engajamento...</p>
        </div>
      ) : (
        <>
          {/* 1. TERMÔMETRO DE CLIMA (PULSE ANÔNIMO) */}
          {subTab === 'clima' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="kpi-card p-4">
                  <p className="kpi-label">Clima desta Semana</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-primary-600 font-display tabular-nums">
                    {climate?.current_week_avg ? `${climate.current_week_avg.toFixed(2)} /5` : '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {climate?.current_week_responses || 0} resposta(s) anônima(s)
                  </p>
                </div>
                <div className="kpi-card p-4">
                  <p className="kpi-label">Tendência Semanal</p>
                  <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums flex items-center gap-1.5 mt-1">
                    {climate?.trend_delta === null || climate?.trend_delta === undefined ? (
                      '—'
                    ) : climate.trend_delta >= 0 ? (
                      <span className="text-emerald-600 inline-flex items-center gap-1">
                        <TrendingUp size={20} /> +{climate.trend_delta.toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-rose-600 inline-flex items-center gap-1">
                        <TrendingDown size={20} /> {climate.trend_delta.toFixed(2)}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">vs. semana anterior</p>
                </div>
                <div className="kpi-card p-4">
                  <p className="kpi-label">Votos (Últimas 8 Semanas)</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tabular-nums">
                    {climate?.total_responses_8w || 0}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Anonimato SHA-256</p>
                </div>
                <div className="kpi-card p-4">
                  <p className="kpi-label">Unidades Monitoradas</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tabular-nums">
                    {climate?.by_unit?.length || 0}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Pelo Organograma Vivo</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Gráfico de Tendência Semanal */}
                <div className="lg:col-span-7 panel p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 font-display">
                      Evolução Semanal do Clima (Últimas 8 Semanas)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Alimentado automaticamente pelo Pulse de 1 clique no Portal PWA do Colaborador.
                    </p>
                  </div>
                  {(climate?.weekly_series || []).length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Ainda não há votos semanais registrados. Os colaboradores verão o Pulse no topo do PWA.
                    </div>
                  ) : (
                    <div className="h-52 flex items-end gap-3 pt-6 px-2">
                      {climate.weekly_series.map((w: any) => {
                        const pct = Math.max(8, Math.min(100, (w.avg_score / 5) * 100));
                        const barColor =
                          w.avg_score >= 4
                            ? 'bg-emerald-500'
                            : w.avg_score >= 3
                              ? 'bg-primary-500'
                              : 'bg-amber-500';
                        return (
                          <div key={w.week_start_date} className="flex-1 flex flex-col items-center gap-1.5">
                            <span className="text-[11px] font-extrabold text-slate-800 tabular-nums">
                              {w.avg_score.toFixed(1)}
                            </span>
                            <div className="w-full max-w-[44px] h-36 bg-slate-100 rounded-t-lg flex items-end overflow-hidden">
                              <div
                                className={`w-full rounded-t-lg transition-all ${barColor}`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                              {fmtWeek(w.week_start_date)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Clima por Unidade */}
                <div className="lg:col-span-5 panel p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900 font-display">
                    Termômetro por Unidade (Últimos 30 dias)
                  </h3>
                  {(climate?.by_unit || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">Sem dados por unidade ainda.</p>
                  ) : (
                    <div className="space-y-3">
                      {climate.by_unit.map((u: any) => (
                        <div key={u.org_unit_name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800">{u.org_unit_name}</span>
                            <span className="font-extrabold text-slate-900 tabular-nums">
                              {u.avg_score.toFixed(2)} / 5 ({u.responses_count})
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(u.avg_score / 5) * 100}%`,
                                backgroundColor: u.color_hex || '#3366ff',
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Comentários Anônimos */}
              <div className="panel p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 font-display">
                    Voz da Equipe — Comentários 100% Anônimos
                  </h3>
                  <span className="badge-success">
                    <Lock size={10} /> Protegido (mín. 2 votos/semana)
                  </span>
                </div>
                {(climate?.anonymous_comments || []).length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Comentários anônimos aparecerão aqui assim que houver ao menos 2 participações na semana.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {climate.anonymous_comments.map((c: any, idx: number) => (
                      <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                          <span>{c.org_unit_name} · Semana {fmtWeek(c.week_start_date)}</span>
                          <span className="text-primary-700">Nota {c.mood_score}/5</span>
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed">&ldquo;{c.comment}&rdquo;</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. PDI & METAS 1:1 */}
          {subTab === 'pdi' && (
            <div className="space-y-4">
              <div className="panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 font-display">
                    Planos de Desenvolvimento Individual (PDI) &amp; 1:1
                  </h3>
                  <p className="text-xs text-slate-500">
                    Desdobre os insights da Avaliação 360º em metas práticas acompanháveis pelo colaborador no PWA.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPdiModalOpen(true)}
                  className="btn-primary text-xs"
                >
                  <Plus size={15} /> Novo PDI
                </button>
              </div>

              {pdis.length === 0 ? (
                <div className="panel p-12 text-center space-y-3">
                  <Target size={28} className="text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Nenhum PDI cadastrado ainda</p>
                  <button type="button" onClick={() => setPdiModalOpen(true)} className="btn-primary text-xs">
                    <Plus size={14} /> Criar Primeiro PDI
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {pdis.map((plan) => (
                    <div key={plan.id} className="panel p-4 sm:p-5 space-y-3.5 flex flex-col justify-between">
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="badge-info">
                                {PILLAR_LABELS[plan.focus_pillar as QuestionPillar] || plan.focus_pillar}
                              </span>
                              <span
                                className={
                                  plan.status === 'COMPLETED' ? 'badge-success' : 'badge-neutral'
                                }
                              >
                                {plan.status === 'COMPLETED' ? 'Concluído' : 'Em Andamento'}
                              </span>
                            </div>
                            <h4 className="text-sm font-extrabold text-slate-900 mt-1.5">
                              {plan.title}
                            </h4>
                            <p className="text-xs text-slate-500">
                              {plan.worker_name}
                              {plan.position_title ? ` · ${plan.position_title}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeletePdi(plan)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {/* Progresso */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-slate-600">Progresso das Metas</span>
                            <span className="text-primary-600 tabular-nums">{plan.progress_percent}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${plan.progress_percent}%` }}
                            />
                          </div>
                        </div>

                        {/* Ações / Metas */}
                        <div className="space-y-1.5 pt-1">
                          {(plan.actions || []).map((act: any) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleToggleAction(act.id)}
                              className="w-full p-2 rounded-lg border border-slate-100 hover:bg-slate-50 flex items-center gap-2.5 text-left cursor-pointer"
                            >
                              {act.is_completed ? (
                                <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                              ) : (
                                <Circle size={16} className="text-slate-300 shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-xs font-semibold ${
                                    act.is_completed ? 'line-through text-slate-400' : 'text-slate-800'
                                  }`}
                                >
                                  {act.title}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {ACTION_TYPE_LABELS[act.action_type] || act.action_type}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Adicionar ação rápida */}
                      <div className="pt-2 border-t border-slate-100 flex gap-2">
                        <input
                          type="text"
                          value={newActionByPlan[plan.id] || ''}
                          onChange={(e) =>
                            setNewActionByPlan((prev) => ({ ...prev, [plan.id]: e.target.value }))
                          }
                          placeholder="Adicionar nova meta/ação prática..."
                          className="input text-xs py-1.5"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddAction(plan.id);
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleAddAction(plan.id)}
                          className="btn-secondary text-xs px-3 py-1.5"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. MURAL DE RECONHECIMENTO (KUDOS) */}
          {subTab === 'kudos' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {Object.entries(KUDOS_VALUES).map(([key, meta]) => (
                  <div key={key} className="panel p-3 text-center">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}>
                      {meta.label}
                    </span>
                    <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-1.5">
                      {kudos.by_value[key] || 0}
                    </p>
                  </div>
                ))}
              </div>

              {kudos.items.length === 0 ? (
                <div className="panel p-12 text-center space-y-2">
                  <Award size={28} className="text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Mural de Kudos aguardando os primeiros reconhecimentos</p>
                  <p className="text-xs text-slate-500">
                    Colaboradores podem enviar reconhecimentos positivos vinculados aos valores da empresa direto pelo Super-App PWA.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {kudos.items.map((k) => {
                    const meta = KUDOS_VALUES[k.company_value] || KUDOS_VALUES.COLABORACAO;
                    return (
                      <div key={k.id} className="panel p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}>
                            <Sparkles size={10} className="mr-1" /> {meta.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(k.created_at).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-600">
                          <strong className="text-slate-900">{k.from_worker_name}</strong> reconheceu{' '}
                          <strong className="text-primary-700">{k.to_worker_name}</strong>
                        </p>
                        <p className="text-xs text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
                          &ldquo;{k.message}&rdquo;
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Modal Criar PDI (createPortal) */}
      {pdiModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900 font-display">
                  Novo Plano de Desenvolvimento Individual (PDI)
                </h3>
                <button
                  type="button"
                  onClick={() => setPdiModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleCreatePdi} className="p-5 space-y-4">
                <div>
                  <label className="input-label">Colaborador *</label>
                  <select
                    required
                    value={pdiWorkerId}
                    onChange={(e) => setPdiWorkerId(e.target.value)}
                    className="input"
                  >
                    <option value="">Selecione o colaborador...</option>
                    {workers.map((w) => (
                      <option key={w.worker_id} value={w.worker_id}>
                        {w.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="input-label">Objetivo Principal do PDI *</label>
                  <input
                    type="text"
                    required
                    value={pdiTitle}
                    onChange={(e) => setPdiTitle(e.target.value)}
                    placeholder="Ex.: Desenvolver comunicação executiva e liderança de equipe"
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="input-label">Pilar de Foco</label>
                    <select
                      value={pdiPillar}
                      onChange={(e) => setPdiPillar(e.target.value as QuestionPillar)}
                      className="input"
                    >
                      {(Object.keys(PILLAR_LABELS) as QuestionPillar[]).map((k) => (
                        <option key={k} value={k}>
                          {PILLAR_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="input-label">Prazo Alvo (Opcional)</label>
                    <input
                      type="date"
                      value={pdiTargetDate}
                      onChange={(e) => setPdiTargetDate(e.target.value)}
                      className="input"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="input-label">Primeira Meta Prática (Opcional)</label>
                  <input
                    type="text"
                    value={pdiFirstAction}
                    onChange={(e) => setPdiFirstAction(e.target.value)}
                    placeholder="Ex.: Concluir curso de Gestão de Pessoas ou conduzir 1:1 quinzenal"
                    className="input"
                  />
                  <select
                    value={pdiFirstActionType}
                    onChange={(e) => setPdiFirstActionType(e.target.value)}
                    className="input text-xs"
                  >
                    {Object.entries(ACTION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPdiModalOpen(false)}
                    className="btn-secondary text-xs"
                  >
                    Cancelar
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary text-xs">
                    {saving && <Loader2 size={14} className="animate-spin" />}
                    <span>Criar PDI</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
