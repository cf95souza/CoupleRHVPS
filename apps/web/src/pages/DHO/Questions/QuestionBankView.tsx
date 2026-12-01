import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  Plus,
  Search,
  Sparkles,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Crown,
  Star,
  MessageSquareText,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ANSWER_TYPE_LABELS,
  DhoQuestion,
  dhoService,
  PILLAR_LABELS,
  QuestionAnswerType,
  QuestionPillar,
  QuestionTargetAudience,
  TARGET_AUDIENCE_LABELS,
} from '../../../services/dho/dhoService';
import { useAuth } from '../../../contexts/AuthContext';
import { confirmDialog } from '../../../components/ConfirmDialogProvider';

const PILLARS: QuestionPillar[] = ['PERFORMANCE', 'POTENTIAL', 'CULTURE', 'LEADERSHIP', 'TECHNICAL'];

const PILLAR_BADGE_STYLES: Record<QuestionPillar, string> = {
  PERFORMANCE: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  POTENTIAL: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
  CULTURE: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  LEADERSHIP: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  TECHNICAL: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
};

export const QuestionBankView: React.FC = () => {
  const { hasPermission, isSystemAdmin } = useAuth();
  const canManage = isSystemAdmin || hasPermission('manage_dho');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DhoQuestion[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Filtros
  const [search, setSearch] = useState('');
  const [pillarFilter, setPillarFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [audienceFilter, setAudienceFilter] = useState<string>('ALL');

  // Modal Criar/Editar
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DhoQuestion | null>(null);
  const [saving, setSaving] = useState(false);
  const [pillar, setPillar] = useState<QuestionPillar>('PERFORMANCE');
  const [category, setCategory] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [helperText, setHelperText] = useState('');
  const [answerType, setAnswerType] = useState<QuestionAnswerType>('SCALE_1_5');
  const [targetAudience, setTargetAudience] = useState<QuestionTargetAudience>('ALL');
  const [weight, setWeight] = useState<number>(1);
  const [isRequired, setIsRequired] = useState<boolean>(true);

  const loadQuestions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await dhoService.listQuestions();
      setQuestions(data);
    } catch (err: any) {
      setError(err.message || 'Não foi possível carregar o banco de perguntas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (pillarFilter !== 'ALL' && item.pillar !== pillarFilter) return false;
      if (typeFilter !== 'ALL' && item.answer_type !== typeFilter) return false;
      if (audienceFilter !== 'ALL' && item.target_audience !== audienceFilter) return false;
      if (
        q &&
        !item.question_text.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q) &&
        !(item.helper_text || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [questions, search, pillarFilter, typeFilter, audienceFilter]);

  const countsByPillar = useMemo(() => {
    const map: Record<QuestionPillar, number> = {
      PERFORMANCE: 0,
      POTENTIAL: 0,
      CULTURE: 0,
      LEADERSHIP: 0,
      TECHNICAL: 0,
    };
    for (const item of questions) {
      if (map[item.pillar] !== undefined) map[item.pillar]++;
    }
    return map;
  }, [questions]);

  const openCreateModal = () => {
    setEditing(null);
    setPillar('PERFORMANCE');
    setCategory('');
    setQuestionText('');
    setHelperText('');
    setAnswerType('SCALE_1_5');
    setTargetAudience('ALL');
    setWeight(1);
    setIsRequired(true);
    setModalOpen(true);
  };

  const openEditModal = (item: DhoQuestion) => {
    setEditing(item);
    setPillar(item.pillar);
    setCategory(item.category);
    setQuestionText(item.question_text);
    setHelperText(item.helper_text || '');
    setAnswerType(item.answer_type);
    setTargetAudience(item.target_audience);
    setWeight(Number(item.weight) || 1);
    setIsRequired(Boolean(item.is_required));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (category.trim().length < 2 || questionText.trim().length < 5) {
      toast.error('Preencha a categoria e o enunciado da pergunta.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        pillar,
        category: category.trim(),
        question_text: questionText.trim(),
        helper_text: helperText.trim() || null,
        answer_type: answerType,
        target_audience: targetAudience,
        weight: Number(weight) || 1,
        is_required: isRequired,
      };
      if (editing) {
        await dhoService.updateQuestion(editing.id, payload);
        toast.success('Pergunta atualizada no banco de competências!');
      } else {
        await dhoService.createQuestion(payload);
        toast.success('Nova pergunta adicionada ao banco de competências!');
      }
      setModalOpen(false);
      await loadQuestions();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar pergunta.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: DhoQuestion) => {
    const ok = await confirmDialog({
      title: 'Desativar pergunta?',
      message: `A pergunta "${item.category}" será removida de novos ciclos (ciclos já criados mantêm seu snapshot intacto).`,
      confirmText: 'Desativar',
      isDestructive: true,
    });
    if (!ok) return;

    try {
      await dhoService.deleteQuestion(item.id);
      toast.success('Pergunta desativada.');
      await loadQuestions();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao desativar pergunta.');
    }
  };

  const handleSeedDefaults = async () => {
    try {
      setSeeding(true);
      const res = await dhoService.seedDefaultQuestions();
      if (res.inserted_count > 0) {
        toast.success(`${res.inserted_count} perguntas corporativas carregadas com sucesso!`);
        await loadQuestions();
      } else {
        toast.info('As perguntas modelo padrão já estão carregadas neste tenant.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar perguntas modelo.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Resumo por Pilar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {PILLARS.map((p) => {
          const active = pillarFilter === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setPillarFilter(active ? 'ALL' : p)}
              className={`panel p-3.5 text-left transition-all cursor-pointer ${
                active
                  ? 'border-primary-500 ring-2 ring-primary-500/20 bg-primary-50/40'
                  : 'hover:border-slate-300'
              }`}
            >
              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${PILLAR_BADGE_STYLES[p]}`}>
                {PILLAR_LABELS[p]}
              </span>
              <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums mt-2">
                {countsByPillar[p]}
              </p>
              <p className="text-[11px] text-slate-500">perguntas ativas</p>
            </button>
          );
        })}
      </div>

      {/* Toolbar de Filtros & Ações */}
      <div className="panel p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por competência ou texto da pergunta..."
              className="input pl-9"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="input sm:w-44"
          >
            <option value="ALL">Todos os Tipos</option>
            {(Object.keys(ANSWER_TYPE_LABELS) as QuestionAnswerType[]).map((k) => (
              <option key={k} value={k}>
                {ANSWER_TYPE_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="input sm:w-44"
          >
            <option value="ALL">Todos os Públicos</option>
            {(Object.keys(TARGET_AUDIENCE_LABELS) as QuestionTargetAudience[]).map((k) => (
              <option key={k} value={k}>
                {TARGET_AUDIENCE_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDefaults}
              className="btn-secondary text-xs"
            >
              {seeding ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>Carregar Modelo (24)</span>
            </button>
            <button type="button" onClick={openCreateModal} className="btn-primary text-xs">
              <Plus size={15} />
              <span>Nova Pergunta</span>
            </button>
          </div>
        )}
      </div>

      {/* Lista de Perguntas */}
      {loading ? (
        <div className="panel p-14 text-center">
          <Loader2 size={28} className="animate-spin text-primary-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600">Carregando banco de perguntas...</p>
        </div>
      ) : error ? (
        <div className="panel p-10 text-center space-y-3 border-red-200 bg-red-50/30">
          <AlertTriangle size={26} className="text-red-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900">Erro ao carregar perguntas</p>
          <p className="text-xs text-slate-600">{error}</p>
          <button type="button" onClick={loadQuestions} className="btn-secondary text-xs">
            <RefreshCw size={14} /> Tentar Novamente
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel p-12 text-center space-y-3">
          <HelpCircle size={30} className="text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Nenhuma pergunta encontrada</p>
          <p className="text-xs text-slate-500">
            Ajuste os filtros ou clique em &ldquo;Carregar Modelo (24)&rdquo; / &ldquo;Nova Pergunta&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="panel p-4 flex flex-col justify-between gap-3 hover:border-primary-300 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${PILLAR_BADGE_STYLES[item.pillar]}`}
                    >
                      {PILLAR_LABELS[item.pillar]}
                    </span>
                    <span className="text-xs font-bold text-slate-700">{item.category}</span>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
                        title="Editar pergunta"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        title="Desativar pergunta"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {item.question_text}
                </p>
                {item.helper_text && (
                  <p className="text-xs text-slate-500 leading-relaxed">{item.helper_text}</p>
                )}
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    {item.answer_type === 'OPEN_TEXT' ? (
                      <MessageSquareText size={12} className="text-slate-400" />
                    ) : (
                      <Star size={12} className="text-amber-500" />
                    )}
                    {ANSWER_TYPE_LABELS[item.answer_type]}
                  </span>
                  {item.target_audience === 'LEADERS_ONLY' && (
                    <span className="badge-warning">
                      <Crown size={10} /> Só Líderes
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 tabular-nums">
                    Peso {Number(item.weight).toFixed(1)}
                  </span>
                  {item.is_required && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                      <CheckCircle2 size={11} /> Obrigatória
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Pergunta (createPortal) */}
      {modalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <h3 className="text-base font-extrabold text-slate-900 font-display">
                  {editing ? 'Editar Pergunta de Competência' : 'Nova Pergunta no Banco DHO'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="input-label">Pilar (Eixo 9-Box / Radar) *</label>
                    <select
                      value={pillar}
                      onChange={(e) => setPillar(e.target.value as QuestionPillar)}
                      className="input"
                    >
                      {PILLARS.map((p) => (
                        <option key={p} value={p}>
                          {PILLAR_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="input-label">Competência / Categoria *</label>
                    <input
                      type="text"
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Ex.: Visão Sistêmica, Qualidade de Entrega"
                      className="input"
                    />
                  </div>
                </div>

                <div>
                  <label className="input-label">Enunciado da Pergunta *</label>
                  <textarea
                    required
                    rows={3}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="Escreva a pergunta de forma clara e observável..."
                    className="input resize-none"
                  />
                </div>

                <div>
                  <label className="input-label">Orientação de Apoio ao Avaliador (Opcional)</label>
                  <input
                    type="text"
                    value={helperText}
                    onChange={(e) => setHelperText(e.target.value)}
                    placeholder="Ex.: Considere entregas consistentes nos últimos 6 meses."
                    className="input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="input-label">Tipo de Resposta</label>
                    <select
                      value={answerType}
                      onChange={(e) => setAnswerType(e.target.value as QuestionAnswerType)}
                      className="input"
                    >
                      {(Object.keys(ANSWER_TYPE_LABELS) as QuestionAnswerType[]).map((k) => (
                        <option key={k} value={k}>
                          {ANSWER_TYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="input-label">Público-Alvo</label>
                    <select
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value as QuestionTargetAudience)}
                      className="input"
                    >
                      {(Object.keys(TARGET_AUDIENCE_LABELS) as QuestionTargetAudience[]).map((k) => (
                        <option key={k} value={k}>
                          {TARGET_AUDIENCE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="input-label">Peso na Média</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="10"
                      value={weight}
                      onChange={(e) => setWeight(Number(e.target.value))}
                      className="input tabular-nums"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRequired}
                    onChange={(e) => setIsRequired(e.target.checked)}
                    className="rounded border-slate-300 text-primary-600"
                  />
                  Resposta obrigatória para concluir o formulário
                </label>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="btn-secondary"
                  >
                    Cancelar
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary">
                    {saving && <Loader2 size={15} className="animate-spin" />}
                    <span>{editing ? 'Salvar Alterações' : 'Criar Pergunta'}</span>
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
