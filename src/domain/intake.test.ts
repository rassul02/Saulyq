import { describe, expect, it } from 'vitest';
import { createIntake, createWorkspace, emptyAnswers, updateAnswers, validateStep } from './intake';
import { buildSummary, isConfirmed, summaryText } from './summary';
import { decodeWorkspace } from './storage';

describe('patient answers and provenance', () => {
  it('does not turn skipped questions into negative medical findings', () => {
    const r = createIntake(crypto.randomUUID());
    const rows = buildSummary(r, 'ru').flatMap(s => s.rows);
    expect(rows.find(v => v.label === 'Аллергии и реакции')).toMatchObject({ value: 'Не указано', missing: true });
    r.answers.allergies.answer = 'unknown';
    expect(buildSummary(r, 'ru')[3].rows[1]).toMatchObject({ value: 'Не знаю', missing: false });
    r.answers.allergies.answer = 'no';
    expect(buildSummary(r, 'ru')[3].rows[1].value).toBe('Нет, со слов пациента');
  });
  it('invalidates confirmation when a patient edits any answer', () => {
    const r = createIntake(crypto.randomUUID());
    r.completedAt = r.updatedAt; r.confirmedRevision = r.revision;
    expect(isConfirmed(r)).toBe(true);
    const edited = updateAnswers(r, { concern: 'Новая жалоба' });
    expect(isConfirmed(edited)).toBe(false);
    expect(edited.revision).toBe(r.revision + 1);
    expect(summaryText(edited, 'ru')).toContain('Черновик');
  });
  it('reports exactly the patient text, including a zero severity', () => {
    const r = createIntake(crypto.randomUUID());
    r.answers.concern = 'Нет жалоб, профилактический визит'; r.answers.severity = '0';
    expect(summaryText(r, 'ru')).toContain('Что беспокоит: Нет жалоб, профилактический визит');
    expect(summaryText(r, 'ru')).toContain('0 / 10');
    expect(summaryText(r, 'ru')).not.toContain('гипертония');
  });
  it('keeps optional fields optional but validates supplied age and sleep', () => {
    const a = emptyAnswers();
    expect(validateStep(a, 0, 'ru')).toBeNull();
    expect(validateStep(a, 1, 'ru')).not.toBeNull();
    a.birthYear = String(new Date().getFullYear() - 12);
    expect(validateStep(a, 0, 'ru')).not.toBeNull();
    a.sleep = '25'; expect(validateStep(a, 4, 'ru')).not.toBeNull();
  });
});
describe('local storage validation', () => {
  it('round-trips a versioned workspace', () => {
    const w = createWorkspace(); const r = createIntake(w.patientId);
    w.records = [r]; w.activeId = r.id;
    expect(decodeWorkspace(JSON.stringify(w))).toEqual(w);
  });
  it('rejects corrupt data, mismatched patients, and dangling active IDs', () => {
    expect(decodeWorkspace('{')).toBeNull();
    expect(decodeWorkspace(JSON.stringify({ version: 99 }))).toBeNull();
    const w = createWorkspace(); w.records = [createIntake(crypto.randomUUID())];
    expect(decodeWorkspace(JSON.stringify(w))).toBeNull();
    w.records = []; w.activeId = crypto.randomUUID();
    expect(decodeWorkspace(JSON.stringify(w))).toBeNull();
  });
  it('rejects malformed nested answers instead of inventing defaults', () => {
    const w = createWorkspace(); w.records = [createIntake(w.patientId)];
    const value = JSON.parse(JSON.stringify(w)); value.records[0].answers.allergies.answer = 'probably';
    expect(decodeWorkspace(JSON.stringify(value))).toBeNull();
  });
});
