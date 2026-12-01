import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Cake, Sparkles, PartyPopper, Heart } from 'lucide-react';
import { dhoService } from '../../services/dho/dhoService';

interface BirthdayData {
  worker_id: string;
  first_name: string;
  full_name: string;
  company_name: string;
  celebration_year: number;
}

interface BirthdayCelebrationModalProps {
  /** Ativa a verificação somente quando há usuário autenticado */
  enabled?: boolean;
}

function getLocalStorageKey(workerId: string, year: number): string {
  return `@coupleRH:birthdayDismissed:${workerId}:${year}`;
}

export const BirthdayCelebrationModal: React.FC<BirthdayCelebrationModalProps> = ({
  enabled = true,
}) => {
  const [birthday, setBirthday] = useState<BirthdayData | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    dhoService
      .getBirthdayStatus()
      .then((res) => {
        if (cancelled || !res?.show_modal || !res.worker_id || !res.celebration_year) return;

        // Checa também o fallback local antes de exibir
        try {
          if (localStorage.getItem(getLocalStorageKey(res.worker_id, res.celebration_year)) === '1') {
            return;
          }
        } catch {
          // ignore storage errors
        }

        setBirthday({
          worker_id: res.worker_id,
          first_name: res.first_name || 'Colaborador',
          full_name: res.full_name || res.first_name || 'Colaborador',
          company_name: res.company_name || 'Nossa Equipe',
          celebration_year: res.celebration_year,
        });
        setVisible(true);
      })
      .catch(() => {
        // Silencioso para jamais atrapalhar o carregamento do app
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, birthday]);

  const handleDismiss = () => {
    if (!birthday) {
      setVisible(false);
      return;
    }

    // Fecha instantaneamente e grava no localStorage + PostgreSQL (nunca mais reaparece neste ano)
    setVisible(false);
    try {
      localStorage.setItem(getLocalStorageKey(birthday.worker_id, birthday.celebration_year), '1');
    } catch {
      // ignore storage errors
    }
    dhoService.dismissBirthdayModal(birthday.celebration_year).catch(() => undefined);
  };

  if (!visible || !birthday) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="birthday-modal-title"
    >
      {/* Overlay clicável */}
      <div className="absolute inset-0" onClick={handleDismiss} />

      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden animate-fade-up">
        {/* Cabeçalho Celebrativo com Confetes Vetoriais Elegantes */}
        <div className="relative bg-gradient-to-br from-[#0c1222] via-primary-950 to-primary-700 px-6 pt-8 pb-10 text-center text-white overflow-hidden">
          {/* Confetes decorativos sutis em SVG */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
            viewBox="0 0 400 200"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <circle cx="44" cy="36" r="4" fill="#fbbf24" />
            <circle cx="352" cy="48" r="5" fill="#34d399" />
            <circle cx="96" cy="148" r="3.5" fill="#60a5fa" />
            <circle cx="318" cy="142" r="4" fill="#f472b6" />
            <rect x="74" y="28" width="9" height="4" rx="2" fill="#f472b6" transform="rotate(25 74 28)" />
            <rect x="308" y="26" width="10" height="4" rx="2" fill="#fbbf24" transform="rotate(-30 308 26)" />
            <rect x="42" y="114" width="10" height="4" rx="2" fill="#34d399" transform="rotate(-20 42 114)" />
            <rect x="348" y="108" width="9" height="4" rx="2" fill="#93c5fd" transform="rotate(35 348 108)" />
            <polygon points="122,26 125,33 132,34 127,39 128,46 122,42 116,46 117,39 112,34 119,33" fill="#fde68a" opacity="0.85" />
            <polygon points="282,42 284,48 290,49 286,53 287,59 282,56 277,59 278,53 274,49 280,48" fill="#a5b4fc" opacity="0.85" />
          </svg>

          {/* Botão X no canto superior direito */}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fechar mensagem de aniversário"
            className="absolute top-3.5 right-3.5 z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>

          {/* Medalhão Central */}
          <div className="relative z-10 inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 shadow-xl shadow-amber-500/30 ring-4 ring-white/20 mb-4">
            <Cake size={36} strokeWidth={2.2} />
          </div>

          <div className="relative z-10 space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/15 text-amber-200 border border-white/20">
              <Sparkles size={12} /> Hoje o dia é todo seu
            </span>
            <h2
              id="birthday-modal-title"
              className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight pt-1"
            >
              Feliz Aniversário, {birthday.first_name}!
            </h2>
          </div>
        </div>

        {/* Corpo da Mensagem */}
        <div className="px-6 py-6 text-center space-y-5 bg-white">
          <div className="space-y-2.5">
            <p className="text-sm text-slate-700 leading-relaxed">
              Toda a equipe da <strong className="text-slate-900">{birthday.company_name}</strong> deseja a
              você um novo ciclo repleto de saúde, alegria, realizações e grandes conquistas — tanto
              na vida pessoal quanto na nossa jornada juntos!
            </p>
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 via-primary-50/50 to-emerald-50/60 border border-amber-200/70 flex items-center justify-center gap-2 text-xs font-bold text-slate-700">
              <Heart size={15} className="text-rose-500 fill-rose-500 shrink-0" />
              <span>Obrigado por fazer parte da nossa história!</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-lg shadow-primary-600/25 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <PartyPopper size={17} />
            <span>Obrigado! (OK)</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
