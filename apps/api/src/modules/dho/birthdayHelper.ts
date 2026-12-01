/**
 * Helper puro para verificação de aniversário no fuso horário da empresa
 * (inclui tratamento de ano bissexto: nascidos em 29/02 comemoram em 28/02 nos anos não-bissextos).
 */

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDatePartsInTimeZone(
  now: Date = new Date(),
  timeZone: string = 'America/Sao_Paulo'
): { year: number; month: number; day: number } {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (year && month && day) return { year, month, day };
  } catch {
    // Fallback para UTC-3 caso timezone inválido
  }
  const fallback = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return {
    year: fallback.getUTCFullYear(),
    month: fallback.getUTCMonth() + 1,
    day: fallback.getUTCDate(),
  };
}

export function isBirthdayOnDate(
  birthDateIso: string | Date | null | undefined,
  today: { year: number; month: number; day: number }
): boolean {
  if (!birthDateIso) return false;
  const iso =
    birthDateIso instanceof Date
      ? birthDateIso.toISOString().slice(0, 10)
      : String(birthDateIso).slice(0, 10);

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return false;

  const birthMonth = Number(match[2]);
  const birthDay = Number(match[3]);

  // Tratamento de 29/02 em anos não-bissextos
  if (birthMonth === 2 && birthDay === 29 && !isLeapYear(today.year)) {
    return today.month === 2 && today.day === 28;
  }

  return today.month === birthMonth && today.day === birthDay;
}
