import { describe, expect, it } from 'vitest';
import { addDays, ageAt, changeDiary, createDiary, emptyDay, finalizeProfile, localDate, sleepHours, updateDay, validateProfile } from './model';
import { ethanolGrams, metrics, statistics } from './metrics';
import { dishes, portion } from './catalog';
import { decodeDiary } from './storage';
import { diaryReportText, reportSections } from './report';
import { createDiaryDemo } from './demo';
import { emptyVisit } from './visit';
const end = '2026-11-13';
describe('observations without invented data', () => {
  it('a sleep-only day does not count as no smoking, no alcohol, or no food', () => {
    const d = updateDay(createDiary(), end, { bed: '23:30', wake: '07:00' });
    const s = statistics(d, 7, end);
    expect(s.sleepDays).toBe(1); expect(s.sleep).toBe(7.5);
    expect(s.food).toBeNull(); expect(s.cigarettes).toBeNull(); expect(s.alcoholDays).toBe(0);
    expect(s.series.at(-1)?.alcohol).toBeNull();
  });
  it('excludes partial food days and divides by recorded days, not calendar days', () => {
    const d = createDiary();
    d.days[end] = { ...emptyDay(), meals: [portion(dishes[0], 300, 'ru')], foodComplete: true };
    d.days[addDays(end, -1)] = { ...emptyDay(), meals: [portion(dishes[0], 600, 'ru')] };
    const s = statistics(d, 7, end);
    expect(s.foodDays).toBe(1); expect(s.food).toBe(540); expect(s.meals).toBe(2);
  });
  it('includes a confirmed zero but keeps an unconfirmed zero missing', () => {
    const d = createDiary();
    d.days[end] = { ...emptyDay(), cigarettes: 0, sessions: 0, nicotineComplete: true, alcoholComplete: true };
    d.days[addDays(end, -1)] = { ...emptyDay(), cigarettes: 0, sessions: 0 };
    const s = statistics(d, 7, end);
    expect(s.cigarettes).toBe(0); expect(s.cigaretteDays).toBe(1); expect(s.alcoholDays).toBe(1);
    expect(s.series.at(-1)?.alcohol).toBe(0); expect(s.series.at(-2)?.alcohol).toBeNull();
  });
  it('sums actual alcohol and does not scale two logged days into a full week', () => {
    const drink = { id: crypto.randomUUID(), name: 'Пиво', ml: 500, abv: 5 };
    expect(ethanolGrams(drink)).toBeCloseTo(19.725);
    const d = createDiary(); d.days[end] = { ...emptyDay(), drinks: [drink], alcoholComplete: true };
    expect(statistics(d, 7, end).alcohol).toBeCloseTo(19.725);
    expect(statistics(d, 30, end).alcohol).toBeCloseTo(19.725);
    expect(statistics(d, 7, addDays(end, -1)).alcoholDays).toBe(0);
  });
  it('keeps unknown macros unknown instead of reporting zero protein', () => {
    const d = createDiary(); d.days[end] = { ...emptyDay(), foodComplete: true, meals: [{ id: crypto.randomUUID(), name: 'Обед', grams: null, kcal: 600, protein: null, fat: null, carbs: null, source: 'manual' }] };
    expect(statistics(d, 7, end).food).toBe(600); expect(statistics(d, 7, end).macros).toBeNull();
  });
  it('scales liquid portions in millilitres without presenting them as grams', () => {
    const milk = portion(dishes[9], 500, 'ru');
    expect(milk.unit).toBe('ml'); expect(milk.grams).toBe(500); expect(milk.kcal).toBe(250);
    expect(portion(dishes[0], 150, 'ru')).toMatchObject({ unit: 'g', kcal: 270 });
  });
  it('handles midnight and rejects ambiguous identical sleep times', () => {
    expect(sleepHours('23:30', '07:00')).toBe(7.5); expect(sleepHours('00:00', '00:00')).toBeNull(); expect(sleepHours('24:00', '07:00')).toBeNull();
    const d = createDiary(); ['23:30', '00:00', '00:30'].forEach((bed, i) => { d.days[addDays(end, -i)] = { ...emptyDay(), bed, wake: '07:00' }; });
    expect(statistics(d, 7, end).bedDeviation).toBeCloseTo(Math.sqrt(600));
  });
});
describe('profile calculations and versioning', () => {
  it('does not overwrite a real weigh-in when the baseline profile is saved again', () => {
    const d = createDiary(); d.profile.weight = '80'; d.weights = [{ date: end, kg: 82 }];
    expect(finalizeProfile(d, end).weights).toEqual([{ date: end, kg: 82 }]);
    d.weights = []; expect(finalizeProfile(d, end).weights).toEqual([{ date: end, kg: 80 }]);
  });
  it('calculates age on the actual birthday and checks profile bounds', () => {
    expect(ageAt('2008-11-14', end)).toBe(17); expect(ageAt('2008-11-13', end)).toBe(18);
    const p = createDiary().profile; p.birthDate = '2008-11-14'; expect(validateProfile(p, 0, end)).toBe('birthDate');
    p.birthDate = '1990-02-30'; expect(validateProfile(p, 0, end)).toBe('birthDate');
  });
  it('does not invent sex, activity, or missing AUDIT answers', () => {
    const d = createDiary(); d.profile = { ...d.profile, height: '180', weight: '90', birthDate: '1990-01-01' };
    expect(metrics(d, end).bmi).toBeCloseTo(27.7778); expect(metrics(d, end).tdee).toBeNull(); expect(metrics(d, end).audit).toBeNull();
    d.profile.audit = [0, null, null]; expect(metrics(d, end).audit).toBe(0); expect(metrics(d, end).auditThreshold).toBeNull();
    d.profile.height = '900'; expect(metrics(d, end).bmi).toBeNull();
  });
  it('does not use a future weigh-in when displaying a past date', () => {
    const d = createDiary(); d.profile.weight = '90'; d.weights = [{ date: '2026-11-14', kg: 95 }];
    expect(metrics(d, end).weight).toBeNull();
  });
  it('calculates pack-years only from cigarette history with a known end', () => {
    const d = createDiary(); d.profile = { ...d.profile, birthDate: '1986-01-01', smoking: 'former', startAge: '20', cigarettes: '20', kinds: ['vape'] };
    expect(metrics(d, end).packYears).toBeNull(); d.profile.kinds = ['cigarettes']; expect(metrics(d, end).packYears).toBeNull();
    d.profile.quitAge = '30'; expect(metrics(d, end).packYears).toBe(10);
  });
  it('invalidates the report when diary entries change', () => {
    const d = createDiary(); d.confirmed = { revision: d.revision, at: new Date().toISOString() };
    const next = updateDay(d, localDate(), { quality: 3 });
    expect(next.revision).toBe(d.revision + 1); expect(next.confirmed).toBeNull();
  });
});
describe('storage and report integrity', () => {
  it('restores the full diary without filling missing fields', () => {
    const d = createDiaryDemo(); expect(decodeDiary(JSON.stringify(d))).toEqual(d);
    expect(decodeDiary(JSON.stringify(createDiary()))).toEqual(expect.objectContaining({ version: 2 }));
  });
  it('rejects bad dates, negative quantities, invalid time, and incompatible versions', () => {
    expect(decodeDiary('{')).toBeNull(); expect(decodeDiary(JSON.stringify({ version: 1 }))).toBeNull();
    const d = createDiary(); d.days['2026-02-30'] = emptyDay(); expect(decodeDiary(JSON.stringify(d))).toBeNull();
    d.days = { [end]: { ...emptyDay(), cigarettes: -1 } }; expect(decodeDiary(JSON.stringify(d))).toBeNull();
    d.days[end] = { ...emptyDay(), bed: '25:00' }; expect(decodeDiary(JSON.stringify(d))).toBeNull();
    d.days[end] = { ...emptyDay(), nicotineComplete: true }; expect(decodeDiary(JSON.stringify(d))).toBeNull();
  });
  it('labels absent alcohol data and missing health answers honestly', () => {
    const d = createDiary(); const sections = reportSections(d, 'ru', end);
    expect(sections[3].rows[1][1]).toBe('Нет подтверждённых дней (0/7)');
    expect(sections[0].rows.find(r => r[0] === 'Аллергии')?.[1]).toBe('Не указано');
    d.profile.allergies.answer = 'unknown'; expect(diaryReportText(d, 'ru', false, end)).toContain('Аллергии: Не знаю');
    expect(diaryReportText(d, 'ru', true, end)).toContain('ВЫМЫШЛЕННЫЙ ПРИМЕР');
  });
});

describe('visit preparation', () => {
  it('loads a v2 diary saved before visit preparation was added', () => {
    const diary = updateDay(createDiary(), end, { bed: '23:00', wake: '07:00' });
    const legacy = JSON.stringify(diary, (key, value) => key === 'visit' ? undefined : value);
    expect(decodeDiary(legacy)).toEqual(diary);
  });

  it('exports the patient’s words without requiring a profile or diary', () => {
    const diary = changeDiary(createDiary(), { visit: { ...emptyVisit, concern: 'Профилактический приём' } });
    const report = diaryReportText(diary, 'ru', false, end);
    expect(report).toContain('Причина обращения\nСо слов пациента: Профилактический приём');
    expect(report).not.toMatch(/Когда началось|Профиль и здоровье|Питание|Предварительные наблюдения/);
  });

  it('keeps populated profile and diary sections after the visit and localizes choices', () => {
    const diary = updateDay(createDiary(), end, { bed: '23:00', wake: '07:00' });
    diary.profile.allergies.answer = 'no';
    const next = changeDiary(diary, { visit: { ...emptyVisit, concern: 'Шаршау', progression: 'better' } });
    expect(reportSections(next, 'kk', end).map(section => section.title)).toEqual(['Жүгіну себебі', 'Профиль мен денсаулық', 'Ұйқы']);
    expect(diaryReportText(next, 'kk', false, end)).toContain('Жағдай қалай өзгеріп жатыр: Жақсарып келеді');
  });
});
