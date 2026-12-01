import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Umbrella,
  CalendarDays,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Info,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { dhoService } from '../../services/dho/dhoService';

interface PortalVacationRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  vacationPeriodId: string;
  daysRemaining: number;
  existingRequests?: Array<{ days_count?: number; days_taken?: number; status?: string; leader_status?: string }>;
  concessiveEndDate?: string | null;
  onSuccess: () => Promise<void> | void;
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatBr(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export const PortalVacationRequestModal: React.FC<PortalVacationRequestModalProps> = ({
  isOpen,
  onClose,
  vacationPeriodId,
  daysRemaining,
  existingRequests = [],
  concessiveEndDate,
  onSuccess,
}) => {
  const defaultStart = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 30);
    // Ajusta para segunda-feira se cair em sex/sab/dom
    while ([0, 5, 6].includes(dt.getDay())) {
      dt.setDate(dt.getDate() + 1);
    }
    return dt.toISOString().slice(0, 10);
  }, []);

  const [startDate, setStartDate] = useState(defaultStart);
  const [daysCount, setDaysCount] = useState(Math.min(Math.max(15, 5), Math.max(5, daysRemaining)));
  const [sellDaysCount, setSellDaysCount] = useState(0);
  const [wants13th, setWants13th] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const simulation = useMemo(() => {
    const warnings: string[] = [];
    const blockers: string[] = [];
    const endDate = startDate ? addDaysIso(startDate, Math.max(1, daysCount) - 1) : '';
    const returnDate = endDate ? addDaysIso(endDate, 1) : '';
    const paymentLimitDate = startDate ? addDaysIso(startDate, -2) : '';
    const totalUsed = daysCount + sellDaysCount;

    if (!startDate) {
      blockers.push('Selecione uma data de início.');
    } else {
      const dow = new Date(`${startDate}T12:00:00Z`).getUTCDay();
      if (dow === 5 || dow === 6 || dow === 0) {
        blockers.push(
          'CLT Art. 134 §3º: Proibido iniciar férias na sexta-feira, sábado ou domingo (2 dias antes do descanso semanal).'
        );
      }
      if (dow === 4) {
        warnings.push(
          'Atenção: iniciar na quinta-feira só é permitido se sábado for dia útil compensado na sua escala (verifique com o DP).'
        );
      }
    }

    if (daysCount < 5) {
      blockers.push('CLT Art. 134 §1º: Cada fração de férias deve ter no mínimo 5 dias corridos.');
    }

    if (sellDaysCount > 10) {
      blockers.push('CLT Art. 143: O abono pecuniário (venda de férias) é limitado a no máximo 10 dias.');
    }

    if (totalUsed > daysRemaining) {
      blockers.push(
        `Saldo insuficiente: você está solicitando ${totalUsed} dias (${daysCount} gozo + ${sellDaysCount} abono), mas possui ${daysRemaining} dias disponíveis.`
      );
    }

    const activeExisting = existingRequests.filter(
      (r) => r.status !== 'CANCELLED' && r.leader_status !== 'REJECTED_BY_LEADER'
    );
    if (activeExisting.length >= 3) {
      blockers.push('CLT Art. 134 §1º: As férias podem ser fracionadas em no máximo 3 períodos.');
    }
    const alreadyHas14 = activeExisting.some((r) => Number(r.days_count ?? r.days_taken ?? 0) >= 14);
    const remainingAfter = daysRemaining - totalUsed;
    if (!alreadyHas14 && daysCount < 14 && remainingAfter < 14) {
      blockers.push(
        'CLT Art. 134 §1º: Pelo menos um dos períodos de férias precisa ter no mínimo 14 dias corridos.'
      );
    }

    if (concessiveEndDate && endDate && endDate > concessiveEndDate.slice(0, 10)) {
      warnings.push(
        `Atenção: o término ultrapassa o limite concessivo (${formatBr(concessiveEndDate)}).`
      );
    }

    return { endDate, returnDate, paymentLimitDate, totalUsed, warnings, blockers };
  }, [startDate, daysCount, sellDaysCount, daysRemaining, existingRequests, concessiveEndDate]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simulation.blockers.length > 0) {
      toast.error(simulation.blockers[0]);
      return;
    }

    try {
      setSubmitting(true);
      const res = await dhoService.requestPortalVacation({
        vacationPeriodId,
        startDate,
        endDate: simulation.endDate,
        daysCount,
        sellDaysCount,
        wantsThirteenthAdvance: wants13th,
        employeeNotes: notes.trim() || undefined,
      });
      toast.success(
        res?.routed_to_leader
          ? 'Férias solicitadas! Encaminhadas para aprovação da sua liderança.'
          : 'Solicitação de férias enviada para programação do DP!'
      );
      await onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Não foi possível enviar a solicitação de férias.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Umbrella size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 font-display">
                Solicitar Férias (Simulador CLT)
              </h3>
              <p className="text-xs text-slate-500">
                Saldo disponível: <strong className="text-slate-800">{daysRemaining} dias</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {/* Atalhos rápidos de fracionamento CLT */}
          <div className="space-y-1.5">
            <label className="input-label">Atalhos Populares CLT</label>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '30 dias', days: 30, sell: 0 },
                { label: '20d + 10d Abono', days: 20, sell: 10 },
                { label: '15 dias', days: 15, sell: 0 },
                { label: '14 dias (mín. fração)', days: 14, sell: 0 },
                { label: '10 dias', days: 10, sell: 0 },
              ]
                .filter((p) => p.days + p.sell <= daysRemaining)
                .map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDaysCount(preset.days);
                      setSellDaysCount(preset.sell);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      daysCount === preset.days && sellDaysCount === preset.sell
                        ? 'border-primary-600 bg-primary-50 text-primary-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="input-label">Data de Início *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="input-label">Dias de Descanso (Gozo) *</label>
              <input
                type="number"
                min={5}
                max={Math.min(30, daysRemaining)}
                value={daysCount}
                onChange={(e) => setDaysCount(Number(e.target.value))}
                className="input tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
            <div>
              <label className="input-label">Abono Pecuniário (Vender dias)</label>
              <select
                value={sellDaysCount}
                onChange={(e) => setSellDaysCount(Number(e.target.value))}
                className="input"
              >
                <option value={0}>Não vender dias (0 dias)</option>
                {[5, 10]
                  .filter((v) => v <= daysRemaining)
                  .map((v) => (
                    <option key={v} value={v}>
                      Vender {v} dias (Abono CLT)
                    </option>
                  ))}
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={wants13th}
                onChange={(e) => setWants13th(e.target.checked)}
                className="rounded border-slate-300 text-primary-600"
              />
              Solicitar adiantamento da 1ª parcela do 13º salário
            </label>
          </div>

          {/* Card de Simulação Visual */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} className="text-primary-600" />
                Resumo do Período Simulado
              </span>
              <span className="tabular-nums text-primary-700">
                {simulation.totalUsed} de {daysRemaining} dias
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Início</p>
                <p className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatBr(startDate)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Término</p>
                <p className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatBr(simulation.endDate)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-white border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Retorno</p>
                <p className="text-xs font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  {formatBr(simulation.returnDate)}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Info size={12} className="text-primary-500 shrink-0" />
              Pagamento legal previsto até <strong className="text-slate-700">{formatBr(simulation.paymentLimitDate)}</strong> (Art. 145 CLT).
            </p>
          </div>

          {/* Alertas / Bloqueios CLT */}
          {simulation.blockers.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1">
              {simulation.blockers.map((b, i) => (
                <p key={i} className="text-xs font-semibold text-red-700 flex items-start gap-2">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{b}</span>
                </p>
              ))}
            </div>
          )}

          {simulation.blockers.length === 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>Simulação em conformidade com as regras da CLT!</span>
            </div>
          )}

          {simulation.warnings.map((w, i) => (
            <div
              key={i}
              className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800"
            >
              {w}
            </div>
          ))}

          <div>
            <label className="input-label">Observação para seu Líder (Opcional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Cobertura alinhada com a equipe, viagem programada..."
              className="input resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || simulation.blockers.length > 0}
              className="btn-primary"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              <span>Enviar Solicitação</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
