import type { Language } from '../domain/intake';
import { UNION_STATUSES, type Genotype, type Member, type Sex } from './engine';

export type Side = 'a' | 'b';
export type FamilyData = { version: 1; trees: Record<Side, Member[]>; consent: boolean; ga: Genotype; gb: Genotype };
export const FAMILY_KEY = 'saulyq.family.v1';

/** Catalog conditions are stored as `@id`, so the label follows the interface language. */
export const CONDITIONS: Record<string, Record<Language, string>> = {
  '@diabetes2': { ru: 'Сахарный диабет 2 типа', kk: '2 типті қант диабеті' },
  '@hypertension': { ru: 'Артериальная гипертензия', kk: 'Артериялық гипертензия' },
  '@cystic-fibrosis': { ru: 'Муковисцидоз', kk: 'Муковисцидоз' },
  '@pku': { ru: 'Фенилкетонурия', kk: 'Фенилкетонурия' },
  '@huntington': { ru: 'Болезнь Хантингтона', kk: 'Хантингтон ауруы' },
  '@hemophilia': { ru: 'Гемофилия', kk: 'Гемофилия' },
  '@breast-cancer': { ru: 'Рак молочной железы', kk: 'Сүт безі обыры' },
  '@epilepsy': { ru: 'Эпилепсия', kk: 'Эпилепсия' },
};
export const conditionLabel = (c: string, lang: Language) => CONDITIONS[c]?.[lang] ?? c;
export const YEAR_MIN = 1900;
export const validYear = (y: number) => Number.isInteger(y) && y >= YEAR_MIN && y <= new Date().getFullYear();
type ConditionInfo = Pick<Member, 'diagnosed' | 'resolved'>;
export const isCured = (m: ConditionInfo, c: string) => !!m.resolved && c in m.resolved;
/** "с 2015, вылечено в 2019" — what is known about a condition beyond its name; '' when nothing. */
export function conditionNote(m: ConditionInfo, c: string, lang: Language) {
  const since = m.diagnosed?.[c], cured = isCured(m, c), until = m.resolved?.[c];
  const parts = lang === 'ru'
    ? [since ? `с ${since}` : '', cured ? (until ? `вылечено в ${until}` : 'вылечено') : '']
    : [since ? `${since} жылдан` : '', cured ? (until ? `${until} жылы емделді` : 'емделді') : ''];
  return parts.filter(Boolean).join(', ');
}
/** "Эпилепсия (с 2015, вылечено в 2019)" — the condition with its years and outcome, when known. */
export function conditionText(m: ConditionInfo, c: string, lang: Language) {
  const note = conditionNote(m, c, lang);
  return conditionLabel(c, lang) + (note ? ` (${note})` : '');
}
/** Marks a condition cured (`year` or `null` when the year is unknown) or not cured (`undefined`). */
export function withResolved(m: Pick<Member, 'resolved'>, c: string, year: number | null | undefined): Record<string, number | null> | undefined {
  const next = { ...m.resolved };
  if (year === undefined) delete next[c]; else next[c] = year;
  return Object.keys(next).length ? next : undefined;
}
/** Sets or clears (`null`) the year of diagnosis; returns the new `diagnosed` value for a member patch. */
export function withYear(m: Pick<Member, 'diagnosed'>, c: string, year: number | null): Record<string, number> | undefined {
  const next = { ...m.diagnosed };
  if (year === null) delete next[c]; else next[c] = year;
  return Object.keys(next).length ? next : undefined;
}
/** Typed text that matches a catalog label in either language becomes the catalog id. */
export function conditionKey(typed: string) {
  const value = typed.trim().replace(/^@+/, ''), lower = value.toLocaleLowerCase();
  return Object.entries(CONDITIONS).find(([, l]) => l.ru.toLocaleLowerCase() === lower || l.kk.toLocaleLowerCase() === lower)?.[0] ?? value;
}

const NAMES: Record<Language, { father: string; mother: string; me: string; partner: string }> = {
  ru: { father: 'Отец', mother: 'Мать', me: 'Я', partner: 'Партнёр' },
  kk: { father: 'Әке', mother: 'Ана', me: 'Мен', partner: 'Серіктес' },
};
export const mainLabel = (side: Side, lang: Language) => side === 'a' ? NAMES[lang].me : NAMES[lang].partner;

function seed(side: Side, lang: Language, sex: Sex, demo: boolean): Member[] {
  const n = NAMES[lang];
  return [
    { id: side + '1', name: n.father, sex: 'm', age: demo ? '53' : '', parents: [], conditions: demo && side === 'a' ? ['@hypertension'] : [], ...(demo && side === 'a' ? { diagnosed: { '@hypertension': 2015 } } : {}), ...(demo ? { spouses: [{ id: side + '2', status: side === 'a' ? 'married' as const : 'divorced' as const }] } : {}) },
    { id: side + '2', name: n.mother, sex: 'f', age: demo ? '51' : '', parents: [], ...(!demo ? { conditions: [] } : side === 'b' ? { conditions: ['@diabetes2'], diagnosed: { '@diabetes2': 2019 } } : { conditions: ['@breast-cancer'], diagnosed: { '@breast-cancer': 2012 }, resolved: { '@breast-cancer': 2014 } }) },
    { id: side + '3', name: mainLabel(side, lang), sex, age: demo ? '29' : '', parents: [side + '1', side + '2'], conditions: [], me: true },
  ];
}
export function createFamily(lang: Language, demo = false): FamilyData {
  return { version: 1, trees: { a: seed('a', lang, 'u', demo), b: seed('b', lang, 'u', demo) }, consent: false, ga: '?', gb: '?' };
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const short = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
function validTree(tree: unknown): tree is Member[] {
  if (!Array.isArray(tree) || !tree.length || tree.length > 300) return false;
  const ids = new Set<string>();
  for (const m of tree) {
    if (!object(m) || !short(m.id, 64) || !(m.id as string) || ids.has(m.id as string)) return false;
    ids.add(m.id as string);
    if (!short(m.name, 200) || !['m', 'f', 'u'].includes(m.sex as string) || !short(m.age, 3) || (m.age !== '' && !/^\d{1,3}$/.test(m.age as string))) return false;
    if (!Array.isArray(m.parents) || m.parents.length > 2 || !m.parents.every(p => short(p, 64))) return false;
    if (!Array.isArray(m.conditions) || m.conditions.length > 50 || !m.conditions.every(c => short(c, 200) && c)) return false;
    if (m.diagnosed !== undefined && (!object(m.diagnosed) || !Object.entries(m.diagnosed).every(([c, y]) => (m.conditions as string[]).includes(c) && typeof y === 'number' && validYear(y)))) return false;
    // Year order is only a soft warning in the form, so it is not enforced here: a stored tree must never become unreadable.
    if (m.resolved !== undefined && (!object(m.resolved) || !Object.entries(m.resolved).every(([c, y]) => (m.conditions as string[]).includes(c) && (y === null || (typeof y === 'number' && validYear(y)))))) return false;
    if ([m.me, m.unknown, m.deceased].some(v => v !== undefined && typeof v !== 'boolean')) return false;
    if (m.spouses !== undefined && (!Array.isArray(m.spouses) || m.spouses.length > 20 || !m.spouses.every(u => object(u) && short(u.id, 64) && (UNION_STATUSES as readonly unknown[]).includes(u.status)))) return false;
  }
  return tree.filter(m => m.me).length === 1 && tree.every(m => m.parents.every((p: string) => ids.has(p) && p !== m.id)
    && (m.spouses ?? []).every((u: { id: string }) => ids.has(u.id) && u.id !== m.id));
}
export function decodeFamily(raw: string): FamilyData | null {
  try {
    const d: unknown = JSON.parse(raw);
    if (!object(d) || d.version !== 1 || !object(d.trees) || !validTree(d.trees.a) || !validTree(d.trees.b) || typeof d.consent !== 'boolean') return null;
    if (![d.ga, d.gb].every(g => ['?', 'AA', 'Aa', 'aa'].includes(g as string))) return null;
    return { version: 1, trees: { a: d.trees.a, b: d.trees.b }, consent: d.consent, ga: d.ga as Genotype, gb: d.gb as Genotype };
  } catch { return null; }
}
export function readFamily() {
  try { const raw = localStorage.getItem(FAMILY_KEY); const family = raw ? decodeFamily(raw) : null; return { family, error: !!raw && !family }; }
  catch { return { family: null, error: true }; }
}
export function storeFamily(family: FamilyData): boolean { try { localStorage.setItem(FAMILY_KEY, JSON.stringify(family)); return true; } catch { return false; } }
export function removeFamily(): boolean { try { localStorage.removeItem(FAMILY_KEY); return true; } catch { return false; } }
