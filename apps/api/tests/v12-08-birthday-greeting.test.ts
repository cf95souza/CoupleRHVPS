import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isBirthdayOnDate, isLeapYear } from '../src/modules/dho/birthdayHelper.js';

describe('FASE V12-08 — Modal Celebrativo de Aniversário & Migration 0064', () => {
  it('identifica corretamente o dia do aniversário e ignora outros dias', () => {
    expect(isBirthdayOnDate('1994-12-01', { year: 2026, month: 12, day: 1 })).toBe(true);
    expect(isBirthdayOnDate('1994-12-01', { year: 2026, month: 12, day: 2 })).toBe(false);
    expect(isBirthdayOnDate('1994-11-01', { year: 2026, month: 12, day: 1 })).toBe(false);
    expect(isBirthdayOnDate(null, { year: 2026, month: 12, day: 1 })).toBe(false);
  });

  it('trata corretamente nascidos em 29/02 em anos bissextos e não-bissextos', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isBirthdayOnDate('1996-02-29', { year: 2024, month: 2, day: 29 })).toBe(true);
    expect(isBirthdayOnDate('1996-02-29', { year: 2024, month: 2, day: 28 })).toBe(false);
    expect(isBirthdayOnDate('1996-02-29', { year: 2026, month: 2, day: 28 })).toBe(true);
  });

  it('valida RLS ENABLE + FORCE e unicidade anual na Migration 0064', () => {
    const sql = readFileSync(
      resolve(__dirname, '../db/migrations/0064_dho_birthday_greetings.sql'),
      'utf-8'
    );
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.dho_birthday_dismissals');
    expect(sql).toContain('UNIQUE (tenant_id, worker_id, celebration_year)');
    expect(sql).toContain('ALTER TABLE public.dho_birthday_dismissals ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.dho_birthday_dismissals FORCE ROW LEVEL SECURITY;');
    expect(sql).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON public.dho_birthday_dismissals TO couplerh_app;');
  });
});
