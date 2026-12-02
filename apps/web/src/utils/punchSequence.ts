export type CanonicalPunchType = 'ENTRY' | 'INTERVAL_START' | 'INTERVAL_END' | 'EXIT';

export interface PunchSequenceStep {
  order: number; // 1, 2, 3, 4...
  punchType: CanonicalPunchType;
  label: string;
  shortLabel: string;
  actionLabel: string;
  theme: 'emerald' | 'amber' | 'sky' | 'violet';
}

export const STANDARD_DAILY_STEPS: PunchSequenceStep[] = [
  {
    order: 1,
    punchType: 'ENTRY',
    label: 'Entrada',
    shortLabel: 'Entrada',
    actionLabel: 'Registrar Entrada',
    theme: 'emerald',
  },
  {
    order: 2,
    punchType: 'INTERVAL_START',
    label: 'Saída Almoço',
    shortLabel: 'Almoço',
    actionLabel: 'Saída Almoço',
    theme: 'amber',
  },
  {
    order: 3,
    punchType: 'INTERVAL_END',
    label: 'Retorno Almoço',
    shortLabel: 'Retorno',
    actionLabel: 'Retorno Almoço',
    theme: 'sky',
  },
  {
    order: 4,
    punchType: 'EXIT',
    label: 'Saída',
    shortLabel: 'Saída',
    actionLabel: 'Registrar Saída',
    theme: 'violet',
  },
];

/**
 * Retorna a etapa oficial correspondente ao índice base-0 no dia (0 -> 1ª Entrada, 1 -> 2ª Saída Almoço, etc.)
 */
export function getPunchStepByZeroIndex(zeroBasedIndex: number): PunchSequenceStep {
  if (zeroBasedIndex >= 0 && zeroBasedIndex < STANDARD_DAILY_STEPS.length) {
    return STANDARD_DAILY_STEPS[zeroBasedIndex];
  }
  const order = Math.max(1, zeroBasedIndex + 1);
  const isEntry = zeroBasedIndex % 2 === 0;
  return {
    order,
    punchType: isEntry ? 'ENTRY' : 'EXIT',
    label: isEntry ? 'Entrada Extra' : 'Saída Extra',
    shortLabel: isEntry ? 'Ent. Extra' : 'Saí. Extra',
    actionLabel: isEntry ? 'Entrada Extra' : 'Saída Extra',
    theme: isEntry ? 'emerald' : 'violet',
  };
}

/**
 * Dado o número de batidas já registradas hoje, determina automaticamente a próxima marcação obrigatória.
 */
export function getNextPunchStep(existingTodayCount: number): PunchSequenceStep {
  return getPunchStepByZeroIndex(Math.max(0, existingTodayCount));
}
