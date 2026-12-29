import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';
import { formatDate } from '../../lib/dateUtils';
import { vacationService, type CancelVacationResult } from '../../services/vacationService';

interface CancelVacationModalProps {
  isOpen: boolean;
  schedule: {
    id: string;
    start_date: string;
    end_date: string;
    days_taken?: number;
    days_count?: number;
    cash_allowance_days?: number;
    sell_days_count?: number;
    status: string;
    employeeName?: string;
  } | null;
  onClose: () => void;
  onCancelled: (result: CancelVacationResult) => Promise<void> | void;
}

export const CancelVacationModal: React.FC<CancelVacationModalProps> = ({
  isOpen,
  schedule,
  onClose,
  onCancelled,
}) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [isOpen, schedule?.id]);

  if (!isOpen || !schedule) return null;

  const daysEnjoyed = Number(schedule.days_taken ?? schedule.days_count ?? 0);
  const daysSold = Number(schedule.cash_allowance_days ?? schedule.sell_days_count ?? 0);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await vacationService.cancelSchedule(schedule.id, reason);
      await onCancelled(result);
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Não foi possível cancelar estas férias.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-vacation-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-md w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
              <AlertTriangle size={18} className="text-rose-600" />
            </div>
            <div className="min-w-0">
              <h2 id="cancel-vacation-title" className="text-base font-bold text-slate-900 truncate">
                Cancelar Programação de Férias
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {schedule.employeeName || 'Colaborador'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Período de gozo:</span>
              <span className="font-bold text-slate-800">
                {formatDate(schedule.start_date)} até {formatDate(schedule.end_date)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Composição:</span>
              <span className="font-semibold text-slate-700">
                {daysEnjoyed} dias de descanso{daysSold > 0 ? ` + ${daysSold} dias de abono` : ''}
              </span>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 text-xs text-amber-900 space-y-1.5 leading-relaxed">
            <p className="font-bold flex items-center gap-1.5">
              <RotateCcw size={14} className="text-amber-700 shrink-0" />
              O que acontece ao cancelar:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-amber-800">
              <li>Os dias programados voltam automaticamente para o saldo do período aquisitivo.</li>
              <li>Se houver holerite em folha de Férias aberta (não fechada), ele será removido para permitir novo cálculo quando a pessoa sair em outra data.</li>
              <li>Avisos e recibos pendentes de assinatura vinculados a este agendamento serão invalidados.</li>
            </ul>
          </div>

          <div>
            <label htmlFor="cancel-vacation-reason" className="block text-xs font-bold text-slate-700 mb-1.5">
              Motivo do cancelamento (opcional)
            </label>
            <textarea
              id="cancel-vacation-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              placeholder="Ex.: Colaborador precisará sair em outra data por necessidade do setor..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 resize-none"
            />
          </div>

          {errorMessage && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Cancelando...
                </>
              ) : (
                'Confirmar Cancelamento'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
