import React from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck, Building2, CalendarDays, Briefcase, Award } from 'lucide-react';

interface PortalDigitalBadgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  fullName: string;
  positionTitle?: string | null;
  departmentName?: string | null;
  companyName?: string | null;
  companyCnpj?: string | null;
  admissionDate?: string | null;
  workerId: string;
}

function getInitials(name: string): string {
  const parts = String(name || '').trim().split(/\s+/);
  if (parts.length <= 1) return (parts[0] || 'CR').slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateBr(iso?: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function buildDeterministicMatrix(seed: string): boolean[][] {
  const size = 9;
  const grid: boolean[][] = [];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const symC = c < 5 ? c : size - 1 - c;
      const bit = ((h >>> ((r * 5 + symC) % 31)) ^ (r * 7 + symC * 13)) & 1;
      const isCorner = (r < 2 && c < 2) || (r < 2 && c >= size - 2) || (r >= size - 2 && c < 2);
      row.push(isCorner ? true : bit === 1);
    }
    grid.push(row);
  }
  return grid;
}

export const PortalDigitalBadgeModal: React.FC<PortalDigitalBadgeModalProps> = ({
  isOpen,
  onClose,
  fullName,
  positionTitle,
  departmentName,
  companyName,
  companyCnpj,
  admissionDate,
  workerId,
}) => {
  if (!isOpen) return null;

  const badgeCode = `CRH-${workerId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const matrix = buildDeterministicMatrix(workerId || fullName);
  const years = admissionDate
    ? Math.max(0, Math.floor((Date.now() - new Date(admissionDate).getTime()) / (365.25 * 86_400_000)))
    : null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        {/* Topo do Crachá Corporativo */}
        <div className="bg-gradient-to-br from-[#0c1222] via-primary-950 to-primary-800 p-6 text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar crachá"
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X size={16} />
          </button>

          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-primary-200">
            <Building2 size={13} />
            <span className="truncate">{companyName || 'coupleRH Enterprise'}</span>
          </div>

          <div className="mt-5 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-400 to-primary-600 border-2 border-white/30 flex items-center justify-center text-xl font-extrabold font-display shadow-lg shrink-0">
              {getInitials(fullName)}
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <ShieldCheck size={10} /> Vínculo Ativo
              </span>
              <h3 className="text-lg font-extrabold font-display leading-tight mt-1 truncate">
                {fullName}
              </h3>
              <p className="text-xs text-primary-100 truncate">
                {positionTitle || 'Colaborador'}
              </p>
            </div>
          </div>
        </div>

        {/* Corpo + QR Code + Linha do Tempo */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="space-y-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Identificação Digital
              </p>
              <p className="text-sm font-extrabold font-mono text-slate-900">{badgeCode}</p>
              {departmentName && (
                <p className="text-xs text-slate-600 flex items-center gap-1 truncate">
                  <Briefcase size={11} className="text-slate-400 shrink-0" /> {departmentName}
                </p>
              )}
              {companyCnpj && (
                <p className="text-[10px] text-slate-400 font-mono">CNPJ: {companyCnpj}</p>
              )}
            </div>

            {/* Matriz QR Visual */}
            <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-2xs shrink-0">
              <svg width="64" height="64" viewBox="0 0 9 9" aria-label="Código QR do crachá">
                {matrix.map((row, r) =>
                  row.map(
                    (filled, c) =>
                      filled && <rect key={`${r}-${c}`} x={c} y={r} width={0.92} height={0.92} rx={0.15} fill="#0c1222" />
                  )
                )}
              </svg>
            </div>
          </div>

          {/* Linha do Tempo de Carreira */}
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Minha Trajetória na Empresa
            </p>
            <div className="p-3.5 rounded-xl border border-slate-100 bg-white space-y-2.5">
              <div className="flex items-center gap-2.5 text-xs">
                <CalendarDays size={15} className="text-primary-600 shrink-0" />
                <div>
                  <p className="font-bold text-slate-800">Admissão na Empresa</p>
                  <p className="text-[11px] text-slate-500">
                    {formatDateBr(admissionDate)}
                    {years !== null && ` · ${years === 0 ? 'Menos de 1 ano' : `${years} ano(s) de casa`}`}
                  </p>
                </div>
              </div>
              {positionTitle && (
                <div className="flex items-center gap-2.5 text-xs">
                  <Award size={15} className="text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-bold text-slate-800">Cargo Atual</p>
                    <p className="text-[11px] text-slate-500">{positionTitle}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button type="button" onClick={onClose} className="btn-primary w-full text-xs">
            Fechar Crachá Digital
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
