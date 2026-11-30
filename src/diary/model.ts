import type { DetailAnswer, Language } from '../domain/intake';
import type { VisitAnswers } from './visit';
export type { Language, DetailAnswer } from '../domain/intake';
export { text } from '../domain/intake';
export type Profile = {
  birthDate: string; sex: '' | 'male' | 'female' | 'unknown'; height: string; weight: string; waist: string;
  activity: '' | '1.2' | '1.375' | '1.55' | '1.725';
  conditions: DetailAnswer; medications: DetailAnswer; allergies: DetailAnswer; family: DetailAnswer;
  diet: '' | 'mixed' | 'vegetarian' | 'prescribed'; meals: string; fastfood: string; sugary: string; vegetables: string;
  smoking: '' | 'never' | 'former' | 'current' | 'unknown'; kinds: string[]; startAge: string; quitAge: string; cigarettes: string; attempts: string;
  audit: [number | null, number | null, number | null]; bed: string; wake: string;
  snore: '' | 'no' | 'yes' | 'unknown'; sleepy: '' | 'no' | 'yes' | 'unknown'; insomnia: '' | 'no' | 'yes' | 'unknown'; shift: '' | 'no' | 'yes' | 'unknown';
};
export type FoodEntry = { id: string; catalogId?: string; name: string; grams: number | null; unit?: 'g' | 'ml'; kcal: number; protein: number | null; fat: number | null; carbs: number | null; source: 'catalog' | 'manual' };
export type DrinkEntry = { id: string; name: string; ml: number; abv: number };
export type Day = {
  meals: FoodEntry[]; foodComplete: boolean;
  cigarettes: number | null; sessions: number | null; nicotineComplete: boolean;
  drinks: DrinkEntry[]; alcoholComplete: boolean;
  bed: string; wake: string; quality: number | null;
};
export type Diary = {
  version: 2; patientId: string; lang: Language; profile: Profile; profileStep: number; profileCompletedAt: string | null;
  visit: VisitAnswers | null;
  days: Record<string, Day>; weights: { date: string; kg: number }[];
  goal: { metric: 'cigarettes' | 'sleep'; target: number; from: string } | null;
  revision: number; confirmed: { revision: number; at: string } | null; updatedAt: string;
};
export function localDate(date = new Date()): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
export function parseDate(date: string): Date { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 12); }
export function addDays(date: string, amount: number): string { const d = parseDate(date); d.setDate(d.getDate() + amount); return localDate(d); }
export function dateRange(end: string, count: number): string[] { return Array.from({ length: count }, (_, i) => addDays(end, i + 1 - count)); }
export function displayDate(date: string, lang: Language, short = false): string {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'kk-KZ', { day: 'numeric', month: short || lang === 'kk' ? '2-digit' : 'long' }).format(parseDate(date));
}
export function number(value: number | null, lang: Language, digits = 1): string {
  return value === null ? '—' : new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'kk-KZ', { maximumFractionDigits: digits }).format(value);
}
export const emptyDay = (): Day => ({ meals: [], foodComplete: false, cigarettes: null, sessions: null, nicotineComplete: false, drinks: [], alcoholComplete: false, bed: '', wake: '', quality: null });
const emptyDetail = (): DetailAnswer => ({ answer: 'unanswered', details: '' });
export function emptyProfile(): Profile {
  return { birthDate: '', sex: '', height: '', weight: '', waist: '', activity: '',
    conditions: emptyDetail(), medications: emptyDetail(), allergies: emptyDetail(), family: emptyDetail(),
    diet: '', meals: '', fastfood: '', sugary: '', vegetables: '', smoking: '', kinds: [], startAge: '', quitAge: '', cigarettes: '', attempts: '',
    audit: [null, null, null], bed: '', wake: '', snore: '', sleepy: '', insomnia: '', shift: '' };
}
export function createDiary(patientId: string = crypto.randomUUID()): Diary {
  return { version: 2, patientId, lang: 'ru', profile: emptyProfile(), profileStep: 0, profileCompletedAt: null, visit: null, days: {}, weights: [], goal: null, revision: 0, confirmed: null, updatedAt: new Date().toISOString() };
}
export function changeDiary(diary: Diary, patch: Partial<Diary>): Diary {
  return { ...diary, ...patch, revision: diary.revision + 1, confirmed: null, updatedAt: new Date().toISOString() };
}
export function updateDay(diary: Diary, date: string, patch: Partial<Day>): Diary {
  return changeDiary(diary, { days: { ...diary.days, [date]: { ...(diary.days[date] || emptyDay()), ...patch } } });
}
export function finalizeProfile(diary: Diary, today = localDate()): Diary {
  const weights = diary.profile.weight && !diary.weights.some(w => w.date === today)
    ? [...diary.weights, { date: today, kg: +diary.profile.weight }].sort((a, b) => a.date.localeCompare(b.date)) : diary.weights;
  return changeDiary(diary, { profileCompletedAt: new Date().toISOString(), profileStep: 5, weights });
}
export function ageAt(birthDate: string, date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || localDate(parseDate(birthDate)) !== birthDate) return null;
  const birth = parseDate(birthDate), end = parseDate(date);
  return end.getFullYear() - birth.getFullYear() - (end.getMonth() < birth.getMonth() || (end.getMonth() === birth.getMonth() && end.getDate() < birth.getDate()) ? 1 : 0);
}
export function sleepHours(bed: string, wake: string): number | null {
  const valid = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  if (!valid(bed) || !valid(wake) || bed === wake) return null;
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return ((minutes(wake) - minutes(bed) + 1440) % 1440) / 60;
}
export function completedSpheres(day: Day): number { return Number(day.foodComplete) + Number(day.nicotineComplete) + Number(day.alcoholComplete) + Number(sleepHours(day.bed, day.wake) !== null); }
export function validateProfile(profile: Profile, step: number, today = localDate()): string | null {
  if (step === 0) {
    const age = ageAt(profile.birthDate, today);
    if (profile.birthDate && (age === null || age < 18 || age > 125)) return 'birthDate';
    for (const [key, min, max] of [['height', 100, 230], ['weight', 30, 300], ['waist', 30, 250]] as const) {
      if (profile[key] && (!Number.isFinite(Number(profile[key])) || Number(profile[key]) < min || Number(profile[key]) > max)) return key;
    }
  }
  if (step === 2) for (const key of ['meals', 'fastfood', 'sugary', 'vegetables'] as const) if (profile[key] && (!Number.isFinite(+profile[key]) || +profile[key] < 0 || +profile[key] > (key === 'fastfood' ? 7 : 30))) return key;
  if (step === 3 && ['current', 'former'].includes(profile.smoking)) {
    const age = ageAt(profile.birthDate, today);
    for (const key of ['startAge', 'quitAge', 'cigarettes', 'attempts'] as const) {
      if (key === 'quitAge' && profile.smoking !== 'former') continue;
      if (key === 'cigarettes' && !profile.kinds.includes('cigarettes')) continue;
      if (profile[key] && (!Number.isInteger(+profile[key]) || +profile[key] < (key.includes('Age') ? 1 : 0) || +profile[key] > (key.includes('Age') ? age ?? 125 : 200))) return key;
    }
    if (profile.smoking === 'former' && profile.startAge && profile.quitAge && +profile.quitAge < +profile.startAge) return 'quitAge';
  }
  if (step === 5 && ((profile.bed && !/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.bed)) || (profile.wake && !/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.wake)) || (profile.bed && profile.wake && sleepHours(profile.bed, profile.wake) === null))) return 'bed';
  return null;
}
