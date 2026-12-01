import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Star,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Send,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  dhoService,
  PILLAR_LABELS,
  QuestionPillar,
  RELATIONSHIP_LABELS,
  RelationshipType,
} from '../../services/dho/dhoService';

interface PortalEvaluation360ViewProps {
  onPendingCountChange?: (count: number) => void;
}

const SCALE_5_LABELS = ['', 'Abaixo do esperado', 'Em desenvolvimento', 'Atende plenamente', 'Supera expectativas', 'Referência / Excepcional'];

export const PortalEvaluation360View: React.FC<PortalEvaluation360ViewProps> = ({
  onPendingCountChange,
}) => {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [activeForm, setActiveForm] = useState<any | null>(null);
  const [loadingForm, setLoadingForm] = useState(false);

  const [draftAnswers, setDraftAnswers] = useState<
    Record<string, { score_value: number | null; text_answer: string }>
  >({});
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadList = useCallback(async () => {
    try {
      setLoading(true);
      const data = await dhoService.getMyEvaluations();
      setItems(data || []);
      const pending = (data || []).filter(
        (i: any) => i.cycle_status === 'OPEN' && i.status !== 'SUBMITTED'
      ).length;
      onPendingCountChange?.(pending);
    } catch {
      setItems([]);
      onPendingCountChange?.(0);
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openAssignment = async (assignmentId: string) => {
    try {
      setLoadingForm(true);
      const form = await dhoService.getAssignmentForm(assignmentId);
      setActiveForm(form);

      const initial: Record<string, { score_value: number | null; text_answer: string }> = {};
      for (const q of form.questions || []) {
        initial[q.id] = { score_value: null, text_answer: '' };
      }
      for (const a of form.answers || []) {
        initial[a.cycle_question_id] = {
          score_value: a.score_value !== null && a.score_value !== undefined ? Number(a.score_value) : null,
          text_answer: a.text_answer || '',
        };
      }
      setDraftAnswers(initial);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao abrir formulário de avaliação.');
    } finally {
      setLoadingForm(false);
    }
  };

  const buildPayloadAnswers = () => {
    return Object.entries(draftAnswers)
      .map(([cycle_question_id, val]) => ({
        cycle_question_id,
        score_value: val.score_value,
        text_answer: val.text_answer.trim() || null,
      }))
      .filter((a) => a.score_value !== null || (a.text_answer && a.text_answer.length > 0));
  };

  const handleSaveDraft = async (silent = false) => {
    if (!activeForm || activeForm.assignment.status === 'SUBMITTED') return;
    const payload = buildPayloadAnswers();
    if (payload.length === 0) return;

    try {
      setSavingDraft(true);
      await dhoService.saveAssignmentAnswers(activeForm.assignment.id, payload);
      if (!silent) toast.success('Rascunho salvo com segurança!');
    } catch (err: any) {
      if (!silent) toast.error(err.message || 'Erro ao salvar rascunho.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async () => {
    if (!activeForm) return;
    const questions = activeForm.questions || [];
    const missing = questions.filter((q: any) => {
      if (!q.is_required) return false;
      const ans = draftAnswers[q.id];
      if (!ans) return true;
      if (q.answer_type === 'OPEN_TEXT') return !ans.text_answer.trim();
      return ans.score_value === null;
    });

    if (missing.length > 0) {
      toast.error(`Responda todas as perguntas obrigatórias (${missing.length} pendente(s)).`);
      return;
    }

    try {
      setSubmitting(true);
      await dhoService.submitAssignment(activeForm.assignment.id, buildPayloadAnswers());
      toast.success('Avaliação 360º enviada com sucesso! Obrigado pela contribuição.');
      setActiveForm(null);
      await loadList();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao enviar avaliação.');
    } finally {
      setSubmitting(false);
    }
  };

  const formProgress = useMemo(() => {
    if (!activeForm) return { answered: 0, total: 0, pct: 0 };
    const qs = activeForm.questions || [];
    const answered = qs.filter((q: any) => {
      const a = draftAnswers[q.id];
      if (!a) return false;
      return q.answer_type === 'OPEN_TEXT' ? a.text_answer.trim().length > 0 : a.score_value !== null;
    }).length;
    return {
      answered,
      total: qs.length,
      pct: qs.length > 0 ? Math.round((answered / qs.length) * 100) : 0,
    };
  }, [activeForm, draftAnswers]);

  // ── TELA DE RESPOSTA DO FORMULÁRIO ──
  if (activeForm) {
    const isReadOnly =
      activeForm.assignment.status === 'SUBMITTED' || activeForm.assignment.cycle_status !== 'OPEN';

    return (
      <div className="space-y-4 animate-fade-up">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={async () => {
              if (!isReadOnly) await handleSaveDraft(true);
              setActiveForm(null);
              loadList();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-primary-600 cursor-pointer"
          >
            <ChevronLeft size={16} /> Voltar às Avaliações
          </button>
          {!isReadOnly && (
            <button
              type="button"
              disabled={savingDraft}
              onClick={() => handleSaveDraft(false)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-700 cursor-pointer"
            >
              {savingDraft ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              Salvar Rascunho
            </button>
          )}
        </div>

        {/* Cabeçalho do Avaliado + Barra de Progresso */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="badge-info">
                {RELATIONSHIP_LABELS[activeForm.assignment.relationship_type as RelationshipType] ||
                  activeForm.assignment.relationship_type}
              </span>
              <h3 className="text-base font-extrabold text-slate-900 font-display mt-1.5">
                {activeForm.assignment.evaluated_name}
              </h3>
              <p className="text-xs text-slate-500">
                {activeForm.assignment.cycle_title}
                {activeForm.assignment.org_unit_name ? ` · ${activeForm.assignment.org_unit_name}` : ''}
              </p>
            </div>
            <span className="text-xs font-extrabold text-primary-600 tabular-nums">
              {formProgress.answered}/{formProgress.total}
            </span>
          </div>

          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary-600 transition-all duration-300"
              style={{ width: `${formProgress.pct}%` }}
            />
          </div>

          <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-start gap-2 text-[11px] text-emerald-900">
            <Lock size={14} className="text-emerald-700 shrink-0 mt-0.5" />
            <span>{activeForm.confidentiality_notice}</span>
          </div>
        </div>

        {/* Perguntas */}
        <div className="space-y-3">
          {(activeForm.questions || []).map((q: any, idx: number) => {
            const ans = draftAnswers[q.id] || { score_value: null, text_answer: '' };
            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary-600">
                    {idx + 1}. {PILLAR_LABELS[q.pillar as QuestionPillar] || q.pillar} · {q.category_snapshot}
                  </span>
                  {q.is_required && (
                    <span className="text-[10px] font-bold text-rose-500">Obrigatória</span>
                  )}
                </div>

                <p className="text-sm font-bold text-slate-900 leading-snug">
                  {q.question_text_snapshot}
                </p>
                {q.helper_text_snapshot && (
                  <p className="text-xs text-slate-500">{q.helper_text_snapshot}</p>
                )}

                {/* Escala 1 a 5 (Estrelas táteis grandes para celular) */}
                {q.answer_type === 'SCALE_1_5' && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const selected = ans.score_value !== null && star <= ans.score_value;
                        const exact = ans.score_value === star;
                        return (
                          <button
                            key={star}
                            type="button"
                            disabled={isReadOnly}
                            onClick={() =>
                              setDraftAnswers((prev) => ({
                                ...prev,
                                [q.id]: { ...ans, score_value: star },
                              }))
                            }
                            className={`py-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer active:scale-95 ${
                              exact
                                ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-400/30'
                                : selected
                                  ? 'border-amber-200 bg-amber-50/50'
                                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                            }`}
                          >
                            <Star
                              size={20}
                              className={selected ? 'text-amber-500 fill-amber-400' : 'text-slate-300'}
                            />
                            <span className="text-[11px] font-extrabold text-slate-700 tabular-nums">
                              {star}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {ans.score_value && (
                      <p className="text-center text-xs font-bold text-amber-700">
                        {SCALE_5_LABELS[Math.round(ans.score_value)]}
                      </p>
                    )}
                  </div>
                )}

                {/* Escala 1 a 10 */}
                {q.answer_type === 'SCALE_1_10' && (
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 pt-1">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <button
                        key={num}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          setDraftAnswers((prev) => ({
                            ...prev,
                            [q.id]: { ...ans, score_value: num },
                          }))
                        }
                        className={`py-2 rounded-lg text-xs font-extrabold border cursor-pointer ${
                          ans.score_value === num
                            ? 'border-primary-600 bg-primary-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                )}

                {/* Sim / Não */}
                {q.answer_type === 'YES_NO' && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {[
                      { label: 'Sim', val: 1 },
                      { label: 'Não', val: 0 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          setDraftAnswers((prev) => ({
                            ...prev,
                            [q.id]: { ...ans, score_value: opt.val },
                          }))
                        }
                        className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          ans.score_value === opt.val
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Texto Aberto */}
                {q.answer_type === 'OPEN_TEXT' && (
                  <textarea
                    rows={3}
                    disabled={isReadOnly}
                    value={ans.text_answer}
                    onChange={(e) =>
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [q.id]: { ...ans, text_answer: e.target.value },
                      }))
                    }
                    placeholder="Escreva seu feedback de forma construtiva e objetiva..."
                    className="input resize-none"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Botão Final de Envio */}
        {!isReadOnly ? (
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={savingDraft}
              onClick={() => handleSaveDraft(false)}
              className="btn-secondary flex-1 py-3"
            >
              <Save size={15} /> Salvar para depois
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="btn-primary flex-1 py-3 bg-emerald-600 hover:bg-emerald-700"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              <span>Concluir e Enviar Avaliação</span>
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center text-xs font-bold text-emerald-800 flex items-center justify-center gap-2">
            <CheckCircle2 size={16} /> Avaliação já concluída e selada com sigilo!
          </div>
        )}
      </div>
    );
  }

  // ── LISTAGEM DE AVALIAÇÕES DO COLABORADOR ──
  return (
    <div className="space-y-4 animate-fade-up">
      <div className="bg-gradient-to-br from-[#0c1222] to-primary-950 rounded-2xl p-5 text-white space-y-2 shadow-lg">
        <div className="flex items-center gap-2">
          <Award size={20} className="text-amber-400" />
          <h2 className="text-base font-extrabold font-display">Minhas Avaliações 360º</h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Participe dos ciclos de desenvolvimento da sua equipe. Suas respostas são{' '}
          <strong className="text-white">100% confidenciais</strong> e acessíveis exclusivamente à
          Gerência de RH.
        </p>
      </div>

      {loading || loadingForm ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Loader2 size={24} className="animate-spin text-primary-600 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-500">Carregando avaliações...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <ShieldCheck size={28} className="text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Nenhuma avaliação 360º aberta no momento</p>
          <p className="text-xs text-slate-500">
            Quando o RH abrir um novo ciclo de avaliação, suas fichas aparecerão aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const done = item.status === 'SUBMITTED';
            const totalQ = Number(item.total_questions) || 0;
            const answeredQ = Number(item.answered_questions) || 0;
            const pct = totalQ > 0 ? Math.round((answeredQ / totalQ) * 100) : 0;

            return (
              <button
                key={item.assignment_id}
                type="button"
                onClick={() => openAssignment(item.assignment_id)}
                className="w-full bg-white rounded-2xl border border-slate-200 hover:border-primary-300 p-4 text-left transition-all shadow-2xs flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99]"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={done ? 'badge-success' : 'badge-warning'}>
                      {done ? 'Concluída' : item.status === 'IN_PROGRESS' ? 'Em andamento' : 'Pendente'}
                    </span>
                    <span className="badge-info">
                      {RELATIONSHIP_LABELS[item.relationship_type as RelationshipType] ||
                        item.relationship_type}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-slate-900 truncate">
                    {item.evaluated_name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate flex items-center gap-1.5">
                    <Clock size={11} /> {item.cycle_title} · Prazo:{' '}
                    {String(item.cycle_end_date || '').split('-').reverse().join('/')}
                  </p>
                  {!done && totalQ > 0 && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                        {answeredQ}/{totalQ}
                      </span>
                    </div>
                  )}
                </div>
                <ChevronRight size={18} className="text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
