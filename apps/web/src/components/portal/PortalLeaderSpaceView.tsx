import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Crown,
  Umbrella,
  Clock,
  Users,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  ChevronRight,
  X,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { dhoService, LEADERSHIP_TYPE_LABELS, LeadershipType } from '../../services/dho/dhoService';

interface PortalLeaderSpaceViewProps {
  scope: any;
  onRefreshScope: () => Promise<void> | void;
}

type LeaderSubTab = 'ferias' | 'banco' | 'ponto' | 'radar';

function fmtDateBr(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(iso);
}

export const PortalLeaderSpaceView: React.FC<PortalLeaderSpaceViewProps> = ({
  scope,
  onRefreshScope,
}) => {
  const [subTab, setSubTab] = useState<LeaderSubTab>('ferias');
  const [loading, setLoading] = useState(true);

  const [vacations, setVacations] = useState<any[]>([]);
  const [timeBank, setTimeBank] = useState<any>(null);
  const [bankFilter, setBankFilter] = useState<'ALL' | 'ALERTS'>('ALL');
  const [adjustments, setAdjustments] = useState<any[]>([]);
  const [radar, setRadar] = useState<any[]>([]);

  // Modal de Extrato de Banco de Horas
  const [extractWorker, setExtractWorker] = useState<any | null>(null);
  const [extractTx, setExtractTx] = useState<any[]>([]);
  const [extractLoading, setExtractLoading] = useState(false);

  // Modal de Recusa com Justificativa
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'vacation' | 'adjustment';
    id: string;
    workerName: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const loadTabData = useCallback(async () => {
    try {
      setLoading(true);
      const [vacRes, bankRes, adjRes, radarRes] = await Promise.all([
        dhoService.getLeaderTeamVacations().catch(() => []),
        dhoService.getLeaderTeamTimeBank(false).catch(() => null),
        dhoService.getLeaderTeamTimeAdjustments().catch(() => []),
        dhoService.getLeaderTodayRadar().catch(() => []),
      ]);
      setVacations(vacRes || []);
      setTimeBank(bankRes);
      setAdjustments(adjRes || []);
      setRadar(radarRes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleApproveVacation = async (v: any) => {
    try {
      setDecidingId(v.id);
      const res = await dhoService.decideTeamVacation(v.id, 'APPROVED', 'Aprovado pela liderança via PWA.');
      if (res?.finalized) {
        toast.success(`Férias de ${v.worker_name} aprovadas com sucesso!`);
      } else {
        toast.info(
          `Sua aprovação foi registrada! Aguardando ${res?.pending_co_leaders} co-líder(es) pela política conjunta da unidade.`
        );
      }
      await Promise.all([loadTabData(), onRefreshScope()]);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao aprovar férias.');
    } finally {
      setDecidingId(null);
    }
  };

  const handleApproveAdjustment = async (adj: any) => {
    try {
      setDecidingId(adj.id);
      await dhoService.decideTeamTimeAdjustment(adj.id, 'APPROVED', 'Aprovado pela liderança via PWA.');
      toast.success(`Ajuste de ponto de ${adj.worker_name} aprovado!`);
      await Promise.all([loadTabData(), onRefreshScope()]);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao aprovar ajuste.');
    } finally {
      setDecidingId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Informe uma justificativa clara para o colaborador.');
      return;
    }

    try {
      setDecidingId(rejectTarget.id);
      if (rejectTarget.kind === 'vacation') {
        await dhoService.decideTeamVacation(rejectTarget.id, 'REJECTED', rejectReason.trim());
        toast.success(`Solicitação de férias de ${rejectTarget.workerName} recusada.`);
      } else {
        await dhoService.decideTeamTimeAdjustment(rejectTarget.id, 'REJECTED', rejectReason.trim());
        toast.success(`Ajuste de ponto de ${rejectTarget.workerName} recusado.`);
      }
      setRejectTarget(null);
      setRejectReason('');
      await Promise.all([loadTabData(), onRefreshScope()]);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao registrar recusa.');
    } finally {
      setDecidingId(null);
    }
  };

  const openBankExtract = async (member: any) => {
    setExtractWorker(member);
    setExtractTx([]);
    try {
      setExtractLoading(true);
      const txs = await dhoService.getLeaderTeamTimeBankTransactions(member.worker_id);
      setExtractTx(txs || []);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar extrato de banco de horas.');
    } finally {
      setExtractLoading(false);
    }
  };

  const pendingVacations = vacations.filter(
    (v) => v.status === 'REQUESTED' && v.leader_status !== 'REJECTED_BY_LEADER'
  );
  const pendingAdjustments = adjustments.filter((a) =>
    ['PENDING', 'PENDING_APPROVAL'].includes(a.status)
  );

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Header do Modo Líder */}
      <div className="bg-gradient-to-br from-[#0c1222] via-primary-950 to-slate-900 rounded-3xl p-5 text-white shadow-xl space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
              <Crown size={11} /> Modo Liderança Ativo
            </span>
            <h2 className="text-lg font-extrabold font-display mt-1.5">Minha Equipe</h2>
            <p className="text-xs text-slate-300">
              {scope?.team_size || 0} liderado(s) direto(s) · {scope?.led_units?.length || 0} unidade(s)
            </p>
          </div>
          <button
            type="button"
            onClick={loadTabData}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            title="Atualizar painel da equipe"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {/* Unidades Lideradas (Badges de Co-Liderança) */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {(scope?.led_units || []).map((u: any) => (
            <span
              key={u.org_unit_id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] font-semibold text-white"
            >
              <span>{u.org_unit_name}</span>
              <span className="text-[10px] text-primary-200">
                ({LEADERSHIP_TYPE_LABELS[u.leadership_type as LeadershipType] || u.leadership_type})
              </span>
              {u.active_leaders_count >= 2 && (
                <span className="text-[9px] px-1.5 py-0.2 rounded bg-primary-500/40 text-white font-bold">
                  Co-Liderança
                </span>
              )}
            </span>
          ))}
        </div>
      </div>

      {/* Sub-abas táteis do Líder */}
      <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          { id: 'ferias' as const, label: 'Férias', icon: Umbrella, badge: pendingVacations.length },
          { id: 'banco' as const, label: 'Banco', icon: Clock, badge: timeBank?.summary?.critical_alerts || 0 },
          { id: 'ponto' as const, label: 'Ponto', icon: ShieldCheck, badge: pendingAdjustments.length },
          { id: 'radar' as const, label: 'Hoje', icon: Radio, badge: 0 },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`relative py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                active
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon size={16} />
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span
                  className={`absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                    active ? 'bg-white text-primary-700' : 'bg-rose-500 text-white'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Loader2 size={24} className="animate-spin text-primary-600 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-500">Carregando dados da equipe...</p>
        </div>
      ) : (
        <>
          {/* 1. CENTRAL DE APROVAÇÕES DE FÉRIAS COM ALERTA DE CONFLITO */}
          {subTab === 'ferias' && (
            <div className="space-y-3">
              {vacations.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                  <Umbrella size={26} className="text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Nenhuma solicitação de férias na equipe</p>
                  <p className="text-xs text-slate-500">
                    Quando um liderado solicitar férias pelo app, ela aparecerá aqui com alerta automático de conflitos.
                  </p>
                </div>
              ) : (
                vacations.map((v) => {
                  const isPending =
                    v.status === 'REQUESTED' && v.leader_status !== 'REJECTED_BY_LEADER';
                  const hasConflicts = Array.isArray(v.conflicts) && v.conflicts.length > 0;
                  const alreadyApprovedByMe = v.my_decision === 'APPROVED';

                  return (
                    <div
                      key={v.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{v.worker_name}</p>
                          <p className="text-xs text-slate-500">
                            {v.position_title || 'Colaborador'} · {v.org_unit_name || 'Equipe'}
                          </p>
                        </div>
                        <span
                          className={
                            v.leader_status === 'REJECTED_BY_LEADER'
                              ? 'badge-danger'
                              : v.status === 'APPROVED' || v.leader_status === 'APPROVED_BY_LEADER'
                                ? 'badge-success'
                                : 'badge-warning'
                          }
                        >
                          {v.leader_status === 'REJECTED_BY_LEADER'
                            ? 'Recusado'
                            : v.status === 'APPROVED' || v.leader_status === 'APPROVED_BY_LEADER'
                              ? 'Aprovado'
                              : 'Aguardando Líder'}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-slate-800 tabular-nums">
                          {fmtDateBr(v.start_date)} até {fmtDateBr(v.end_date)}
                        </span>
                        <span className="font-bold text-primary-700">
                          {v.days_count}d gozo
                          {v.sell_days_count > 0 ? ` + ${v.sell_days_count}d abono` : ''}
                        </span>
                      </div>

                      {v.employee_notes && (
                        <p className="text-xs text-slate-600 italic bg-slate-50/60 px-3 py-2 rounded-lg">
                          &ldquo;{v.employee_notes}&rdquo;
                        </p>
                      )}

                      {/* Alerta de Conflito de Datas no Time */}
                      {hasConflicts && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                          <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                            <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                            Conflito de Cobertura na Equipe ({v.conflicts.length})
                          </p>
                          {v.conflicts.map((c: any) => (
                            <p key={c.schedule_id} className="text-[11px] text-amber-800">
                              • <strong>{c.worker_name}</strong> ({fmtDateBr(c.start_date)}–{fmtDateBr(c.end_date)}) —{' '}
                              <strong>{c.overlap_days} dia(s)</strong> em comum
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Decisões já registradas por co-líderes */}
                      {v.approvals?.length > 0 && (
                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          {v.approvals.map((ap: any, i: number) => (
                            <p key={i}>
                              • {ap.leader_name}:{' '}
                              <strong className={ap.decision === 'APPROVED' ? 'text-emerald-700' : 'text-red-700'}>
                                {ap.decision === 'APPROVED' ? 'Aprovou' : 'Recusou'}
                              </strong>
                            </p>
                          ))}
                        </div>
                      )}

                      {isPending && !alreadyApprovedByMe && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={decidingId === v.id}
                            onClick={() =>
                              setRejectTarget({ kind: 'vacation', id: v.id, workerName: v.worker_name })
                            }
                            className="py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <XCircle size={15} /> Recusar
                          </button>
                          <button
                            type="button"
                            disabled={decidingId === v.id}
                            onClick={() => handleApproveVacation(v)}
                            className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {decidingId === v.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <CheckCircle2 size={15} />
                            )}
                            Aprovar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 2. BANCO DE HORAS DA EQUIPE */}
          {subTab === 'banco' && (
            <div className="space-y-3">
              {timeBank?.summary && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Crédito Total Time</p>
                    <p className="text-lg font-extrabold text-emerald-600 tabular-nums mt-0.5">
                      {timeBank.summary.total_positive_formatted}
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Débito Total Time</p>
                    <p className="text-lg font-extrabold text-rose-600 tabular-nums mt-0.5">
                      {timeBank.summary.total_negative_formatted}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBankFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bankFilter === 'ALL'
                      ? 'bg-primary-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  Toda a Equipe ({timeBank?.items?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setBankFilter('ALERTS')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    bankFilter === 'ALERTS'
                      ? 'bg-amber-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  Alertas ({(timeBank?.summary?.critical_alerts || 0) + (timeBank?.summary?.warning_alerts || 0)})
                </button>
              </div>

              {(timeBank?.items || [])
                .filter((i: any) => bankFilter === 'ALL' || i.alert_level !== 'OK')
                .map((m: any) => (
                  <button
                    key={m.worker_id}
                    type="button"
                    onClick={() => openBankExtract(m)}
                    className="w-full bg-white rounded-2xl border border-slate-200 hover:border-primary-300 p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-extrabold text-slate-900 truncate">{m.full_name}</p>
                        {m.alert_level === 'CRITICAL' && <span className="badge-danger">Crítico</span>}
                        {m.alert_level === 'WARNING' && <span className="badge-warning">Atenção</span>}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {m.org_unit_name}
                        {m.end_date ? ` · Vence em ${fmtDateBr(m.end_date)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p
                          className={`text-sm font-extrabold tabular-nums ${
                            m.balance_minutes >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {m.balance_formatted}
                        </p>
                        <p className="text-[10px] text-slate-400">Ver extrato</p>
                      </div>
                      <ChevronRight size={16} className="text-slate-400" />
                    </div>
                  </button>
                ))}
            </div>
          )}

          {/* 3. AJUSTES DE PONTO DA EQUIPE */}
          {subTab === 'ponto' && (
            <div className="space-y-3">
              {adjustments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                  <ShieldCheck size={26} className="text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Nenhum ajuste de ponto pendente</p>
                </div>
              ) : (
                adjustments.map((adj) => {
                  const isPending = ['PENDING', 'PENDING_APPROVAL'].includes(adj.status);
                  return (
                    <div
                      key={adj.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{adj.worker_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {adj.org_unit_name} ·{' '}
                            {adj.requested_timestamp
                              ? new Date(adj.requested_timestamp).toLocaleString('pt-BR')
                              : 'Ajuste'}
                          </p>
                        </div>
                        <span
                          className={
                            adj.status === 'APPROVED'
                              ? 'badge-success'
                              : adj.status === 'REJECTED'
                                ? 'badge-danger'
                                : 'badge-warning'
                          }
                        >
                          {adj.status === 'APPROVED'
                            ? 'Aprovado'
                            : adj.status === 'REJECTED'
                              ? 'Recusado'
                              : 'Pendente'}
                        </span>
                      </div>
                      {adj.adjustment_reason && (
                        <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">
                          {adj.adjustment_reason}
                        </p>
                      )}
                      {isPending && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={decidingId === adj.id}
                            onClick={() =>
                              setRejectTarget({
                                kind: 'adjustment',
                                id: adj.id,
                                workerName: adj.worker_name,
                              })
                            }
                            className="py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold cursor-pointer"
                          >
                            Recusar
                          </button>
                          <button
                            type="button"
                            disabled={decidingId === adj.id}
                            onClick={() => handleApproveAdjustment(adj)}
                            className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Aprovar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 4. RADAR DIÁRIO DA EQUIPE */}
          {subTab === 'radar' && (
            <div className="space-y-2.5">
              {radar.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                  <Users size={26} className="text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">Sem liderados vinculados</p>
                </div>
              ) : (
                radar.map((r) => (
                  <div
                    key={r.worker_id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{r.full_name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {r.position_title || 'Colaborador'} · {r.org_unit_name}
                      </p>
                    </div>
                    <span
                      className={
                        r.daily_status === 'WORKING'
                          ? 'badge-success shrink-0'
                          : r.daily_status === 'ON_VACATION'
                            ? 'badge-info shrink-0'
                            : 'badge-neutral shrink-0'
                      }
                    >
                      {r.daily_status === 'WORKING'
                        ? `Em expediente (${r.punches_today} bat.)`
                        : r.daily_status === 'ON_VACATION'
                          ? 'Em Férias'
                          : 'Sem batida hoje'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Modal: Extrato Detalhado do Banco de Horas (createPortal) */}
      {extractWorker &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">{extractWorker.full_name}</h3>
                  <p className="text-xs text-slate-500">
                    Saldo atual: <strong className="text-slate-900">{extractWorker.balance_formatted}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExtractWorker(null)}
                  className="p-2 rounded-lg text-slate-400 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {extractLoading ? (
                  <div className="py-10 text-center">
                    <Loader2 size={22} className="animate-spin text-primary-600 mx-auto" />
                  </div>
                ) : extractTx.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    Nenhuma movimentação recente de banco de horas.
                  </p>
                ) : (
                  extractTx.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate">
                          {tx.description || tx.transaction_type}
                        </p>
                        <p className="text-[11px] text-slate-500">{fmtDateBr(tx.reference_date)}</p>
                      </div>
                      <span
                        className={`font-extrabold tabular-nums shrink-0 ${
                          Number(tx.minutes) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {tx.minutes_formatted}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Justificativa de Recusa (createPortal) */}
      {rejectTarget &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Recusar Solicitação — {rejectTarget.workerName}
                </h3>
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleConfirmReject} className="p-5 space-y-4">
                <div>
                  <label className="input-label">Motivo / Orientação ao Colaborador *</label>
                  <textarea
                    required
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Ex.: Há conflito com férias de outro integrante da equipe nessas datas. Podemos ajustar para a semana seguinte?"
                    className="input resize-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectTarget(null)}
                    className="btn-secondary text-xs"
                  >
                    Cancelar
                  </button>
                  <button type="submit" disabled={decidingId !== null} className="btn-danger text-xs">
                    Confirmar Recusa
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
