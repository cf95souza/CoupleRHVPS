import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  Target,
  HeartHandshake,
  CheckCircle2,
  Circle,
  Send,
  Loader2,
  Lock,
  IdCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { dhoService, PILLAR_LABELS, QuestionPillar } from '../../services/dho/dhoService';
import { KUDOS_VALUES } from '../../pages/DHO/Engagement/ClimatePdiKudosView';

const MOOD_OPTIONS = [
  { score: 1, emoji: '😫', label: 'Difícil' },
  { score: 2, emoji: '😕', label: 'Desafiadora' },
  { score: 3, emoji: '😐', label: 'Normal' },
  { score: 4, emoji: '🙂', label: 'Boa' },
  { score: 5, emoji: '🚀', label: 'Excelente' },
];

/**
 * Widget de 1 clique no topo do Portal PWA: Termômetro Semanal de Clima 100% Anônimo
 */
export const PortalClimatePulseCard: React.FC = () => {
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [answered, setAnswered] = useState(true);
  const [selectedScore, setSelectedScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    dhoService
      .getMyClimatePulseStatus()
      .then((res) => {
        setAnswered(Boolean(res?.answered_this_week));
      })
      .catch(() => setAnswered(true))
      .finally(() => setStatusLoaded(true));
  }, []);

  if (!statusLoaded || answered) return null;

  const handleSubmit = async () => {
    if (!selectedScore) return;
    try {
      setSubmitting(true);
      await dhoService.submitClimatePulse(selectedScore, comment);
      setAnswered(true);
      toast.success('Obrigado! Seu termômetro semanal foi registrado de forma 100% anônima.');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao registrar termômetro semanal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-primary-100 p-4 shadow-xs space-y-3 animate-fade-up">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold text-primary-700 uppercase tracking-wider">
            Termômetro Semanal de Clima
          </p>
          <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
            Como foi sua semana de trabalho?
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
          <Lock size={10} /> 100% Anônimo
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {MOOD_OPTIONS.map((m) => {
          const active = selectedScore === m.score;
          return (
            <button
              key={m.score}
              type="button"
              onClick={() => setSelectedScore(m.score)}
              className={`py-2 px-1 rounded-xl border flex flex-col items-center gap-1 transition-all cursor-pointer active:scale-95 ${
                active
                  ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-500/20'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
              }`}
            >
              <span className="text-xl leading-none">{m.emoji}</span>
              <span className="text-[10px] font-bold text-slate-600">{m.label}</span>
            </button>
          );
        })}
      </div>

      {selectedScore && (
        <div className="space-y-2 pt-1">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Quer deixar uma sugestão ou comentário anônimo? (opcional)"
            className="input text-xs"
          />
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="btn-primary w-full text-xs py-2.5"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            <span>Enviar Pulse Anônimo</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface PortalEngagementViewProps {
  currentWorkerId: string;
  onOpenDigitalBadge: () => void;
}

/**
 * Aba Cultura & Engajamento do Super-App PWA: Meu PDI, Mural de Kudos e Crachá Digital
 */
export const PortalEngagementView: React.FC<PortalEngagementViewProps> = ({
  currentWorkerId,
  onOpenDigitalBadge,
}) => {
  const [loading, setLoading] = useState(true);
  const [myPdis, setMyPdis] = useState<any[]>([]);
  const [kudosFeed, setKudosFeed] = useState<any[]>([]);
  const [colleagues, setColleagues] = useState<any[]>([]);

  // Enviar Kudos
  const [toWorkerId, setToWorkerId] = useState('');
  const [companyValue, setCompanyValue] = useState('COLABORACAO');
  const [kudosMessage, setKudosMessage] = useState('');
  const [sendingKudos, setSendingKudos] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [pdiRes, kudosRes] = await Promise.all([
        dhoService.listPdis({ mine_only: true }).catch(() => []),
        dhoService.getKudosFeed().catch(() => ({ items: [], colleagues: [], by_value: {} })),
      ]);
      setMyPdis(pdiRes || []);
      setKudosFeed(kudosRes.items || []);
      setColleagues((kudosRes.colleagues || []).filter((c: any) => c.worker_id !== currentWorkerId));
    } finally {
      setLoading(false);
    }
  }, [currentWorkerId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleMyAction = async (actionId: string) => {
    try {
      await dhoService.togglePdiAction(actionId);
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar meta.');
    }
  };

  const handleSendKudos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toWorkerId || kudosMessage.trim().length < 5) {
      toast.error('Escolha um colega e escreva uma mensagem de reconhecimento.');
      return;
    }
    try {
      setSendingKudos(true);
      await dhoService.sendKudos({
        to_worker_id: toWorkerId,
        company_value: companyValue,
        message: kudosMessage.trim(),
      });
      toast.success('Reconhecimento publicado no Mural de Kudos!');
      setToWorkerId('');
      setKudosMessage('');
      await loadData();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar Kudos.');
    } finally {
      setSendingKudos(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Banner Crachá Digital & Trajetória */}
      <button
        type="button"
        onClick={onOpenDigitalBadge}
        className="w-full p-4 rounded-2xl bg-gradient-to-r from-[#0c1222] to-primary-900 text-white shadow-lg flex items-center justify-between gap-3 text-left cursor-pointer active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <IdCard size={20} className="text-primary-300" />
          </div>
          <div>
            <p className="text-sm font-extrabold font-display">Crachá Digital &amp; Carreira</p>
            <p className="text-[11px] text-slate-300">
              Identificação corporativa com QR Code e linha do tempo na empresa
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-primary-200 shrink-0">Abrir →</span>
      </button>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Loader2 size={24} className="animate-spin text-primary-600 mx-auto" />
        </div>
      ) : (
        <>
          {/* MEU PDI */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Target size={18} className="text-primary-600" />
              <h3 className="text-sm font-extrabold text-slate-900 font-display">
                Meu Plano de Desenvolvimento (PDI)
              </h3>
            </div>

            {myPdis.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Você ainda não possui metas de PDI ativas. Após os ciclos 360º e sessões 1:1, seus planos aparecerão aqui.
              </p>
            ) : (
              <div className="space-y-3">
                {myPdis.map((plan) => (
                  <div key={plan.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="badge-info">
                          {PILLAR_LABELS[plan.focus_pillar as QuestionPillar] || plan.focus_pillar}
                        </span>
                        <h4 className="text-xs font-extrabold text-slate-900 mt-1">{plan.title}</h4>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                        {plan.progress_percent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${plan.progress_percent}%` }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      {(plan.actions || []).map((act: any) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => handleToggleMyAction(act.id)}
                          className="w-full p-2 rounded-lg bg-white border border-slate-100 flex items-center gap-2 text-left cursor-pointer"
                        >
                          {act.is_completed ? (
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                          ) : (
                            <Circle size={15} className="text-slate-300 shrink-0" />
                          )}
                          <span
                            className={`text-xs font-medium ${
                              act.is_completed ? 'line-through text-slate-400' : 'text-slate-800'
                            }`}
                          >
                            {act.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ENVIAR KUDOS */}
          <form
            onSubmit={handleSendKudos}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <HeartHandshake size={18} className="text-rose-500" />
              <h3 className="text-sm font-extrabold text-slate-900 font-display">
                Reconhecer um Colega (Kudos)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                required
                value={toWorkerId}
                onChange={(e) => setToWorkerId(e.target.value)}
                className="input text-xs"
              >
                <option value="">Quem você quer reconhecer?</option>
                {colleagues.map((c) => (
                  <option key={c.worker_id} value={c.worker_id}>
                    {c.full_name}
                  </option>
                ))}
              </select>

              <select
                value={companyValue}
                onChange={(e) => setCompanyValue(e.target.value)}
                className="input text-xs"
              >
                {Object.entries(KUDOS_VALUES).map(([k, v]) => (
                  <option key={k} value={k}>
                    Valor: {v.label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              required
              rows={2}
              value={kudosMessage}
              onChange={(e) => setKudosMessage(e.target.value)}
              placeholder="Conte por que essa pessoa fez a diferença no time..."
              className="input text-xs resize-none"
            />

            <button
              type="submit"
              disabled={sendingKudos || !toWorkerId}
              className="btn-primary w-full text-xs py-2.5"
            >
              {sendingKudos ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>Publicar Reconhecimento</span>
            </button>
          </form>

          {/* FEED DE KUDOS */}
          {kudosFeed.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
                Mural de Reconhecimento da Empresa
              </h3>
              {kudosFeed.slice(0, 10).map((k) => {
                const meta = KUDOS_VALUES[k.company_value] || KUDOS_VALUES.COLABORACAO;
                return (
                  <div key={k.id} className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(k.created_at).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong className="text-slate-900">{k.from_worker_name}</strong> reconheceu{' '}
                      <strong className="text-primary-700">{k.to_worker_name}</strong>
                    </p>
                    <p className="text-xs text-slate-800">&ldquo;{k.message}&rdquo;</p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
