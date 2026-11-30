import { emptyProfile, type Diary, type Day, type Profile } from './model';
import { visitLimits, visitProgressions } from './visit';
export const DIARY_KEY = 'saulyq.diary.v2';
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const id = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const finite = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
const stamp = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const time = (v: unknown) => typeof v === 'string' && (v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
function validProfile(p: unknown): p is Profile {
  if (!object(p)) return false;
  for (const [key, value] of Object.entries(emptyProfile())) {
    const actual = p[key];
    if (typeof value === 'string' && (typeof actual !== 'string' || actual.length > 2000)) return false;
  }
  if (!['', 'male', 'female', 'unknown'].includes(p.sex as string) || !['', 'never', 'former', 'current', 'unknown'].includes(p.smoking as string) || !['', 'mixed', 'vegetarian', 'prescribed'].includes(p.diet as string) || !['', '1.2', '1.375', '1.55', '1.725'].includes(p.activity as string)) return false;
  if (!['snore', 'sleepy', 'insomnia', 'shift'].every(k => ['', 'yes', 'no', 'unknown'].includes(p[k] as string))) return false;
  if (!['conditions', 'medications', 'allergies', 'family'].every(k => { const d = p[k]; return object(d) && ['unanswered', 'unknown', 'yes', 'no'].includes(d.answer as string) && typeof d.details === 'string' && d.details.length <= 2000; })) return false;
  return Array.isArray(p.kinds) && p.kinds.length <= 5 && p.kinds.every(k => ['cigarettes', 'vape', 'heated', 'nasvay', 'hookah'].includes(k)) && Array.isArray(p.audit) && p.audit.length === 3 && p.audit.every(n => n === null || (finite(n, 0, 4) && Number.isInteger(n)));
}
function validDay(d: unknown): d is Day {
  if (!object(d) || !['foodComplete', 'nicotineComplete', 'alcoholComplete'].every(k => typeof d[k] === 'boolean') || !time(d.bed) || !time(d.wake)) return false;
  if (!['cigarettes', 'sessions'].every(k => d[k] === null || (finite(d[k], 0, 500) && Number.isInteger(d[k])))) return false;
  if (!(d.quality === null || (finite(d.quality, 1, 5) && Number.isInteger(d.quality)))) return false;
  if (d.nicotineComplete && (d.cigarettes === null || d.sessions === null)) return false;
  if (!Array.isArray(d.meals) || d.meals.length > 100 || !Array.isArray(d.drinks) || d.drinks.length > 100) return false;
  if (!d.meals.every(m => object(m) && id(m.id) && typeof m.name === 'string' && m.name.length > 0 && m.name.length <= 200 && ['catalog', 'manual'].includes(m.source as string) && (m.unit === undefined || m.unit === 'g' || m.unit === 'ml') && (m.catalogId === undefined || typeof m.catalogId === 'string') && (m.grams === null || finite(m.grams, 1, 5000)) && finite(m.kcal, 0, 10000) && ['protein', 'fat', 'carbs'].every(k => m[k] === null || finite(m[k], 0, 2000)))) return false;
  return d.drinks.every(m => object(m) && id(m.id) && typeof m.name === 'string' && m.name.length > 0 && m.name.length <= 200 && finite(m.ml, 1, 5000) && finite(m.abv, 0, 96));
}
function validVisit(v: unknown): boolean {
  if (!object(v) || typeof v.concern !== 'string' || !v.concern.trim()) return false;
  return Object.entries(visitLimits).every(([key, max]) => typeof v[key] === 'string' && v[key].length <= max)
    && typeof v.progression === 'string' && (v.progression === '' || Object.hasOwn(visitProgressions, v.progression));
}
export function decodeDiary(raw: string): Diary | null {
  try {
    const d: unknown = JSON.parse(raw);
    if (!object(d) || d.version !== 2 || !id(d.patientId) || !['ru', 'kk'].includes(d.lang as string) || !validProfile(d.profile) || !Number.isInteger(d.profileStep) || !finite(d.profileStep, 0, 5) || (d.profileCompletedAt !== null && !stamp(d.profileCompletedAt)) || !Number.isInteger(d.revision) || !finite(d.revision, 0, Number.MAX_SAFE_INTEGER) || !stamp(d.updatedAt)) return null;
    if (!object(d.days) || Object.keys(d.days).length > 4000 || !Object.entries(d.days).every(([key, value]) => date(key) && validDay(value))) return null;
    if (!Array.isArray(d.weights) || d.weights.length > 4000 || !d.weights.every(w => object(w) && date(w.date) && finite(w.kg, 30, 300))) return null;
    if (d.confirmed !== null && (!object(d.confirmed) || d.confirmed.revision !== d.revision || !stamp(d.confirmed.at))) return null;
    if (d.goal !== null && (!object(d.goal) || !['sleep', 'cigarettes'].includes(d.goal.metric as string) || !finite(d.goal.target, 0, d.goal.metric === 'sleep' ? 24 : 200) || !date(d.goal.from))) return null;
    if (d.visit != null && !validVisit(d.visit)) return null;
    return { ...d, visit: d.visit ?? null } as unknown as Diary;
  } catch { return null; }
}
export function readDiary() {
  try { const raw = localStorage.getItem(DIARY_KEY); const diary = raw ? decodeDiary(raw) : null; return { diary, error: !!raw && !diary }; }
  catch { return { diary: null, error: true }; }
}
export function storeDiary(diary: Diary): boolean { try { localStorage.setItem(DIARY_KEY, JSON.stringify(diary)); return true; } catch { return false; } }
export function removeDiary(): boolean { try { localStorage.removeItem(DIARY_KEY); return true; } catch { return false; } }
