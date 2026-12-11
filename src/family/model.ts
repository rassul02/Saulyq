import type { Language } from '../domain/intake';
import { UNION_STATUSES, type Genotype, type Member, type Sex } from './engine';

export type Side = 'a' | 'b';
export type FamilyData = { version: 1; trees: Record<Side, Member[]>; consent: boolean; ga: Genotype; gb: Genotype };
export const FAMILY_KEY = 'saulyq.family.v1';

/**
 * How a condition usually runs decides which course statuses make sense for it:
 * chronic — lifelong but can be controlled or go into remission; cancer — treated, may go into remission, recur or be cured;
 * infection — curable, may recur; event — something that happened once (stroke, infarction); lifelong — congenital or hereditary.
 */
export type ConditionKind = 'chronic' | 'cancer' | 'infection' | 'event' | 'lifelong';
export type ConditionGroup = 'heart' | 'metabolic' | 'cancer' | 'neuro' | 'organs' | 'infection' | 'hereditary';
type CatalogEntry = { ru: string; kk: string; kind: ConditionKind; group: ConditionGroup };
const entry = (group: ConditionGroup, kind: ConditionKind, ru: string, kk: string): CatalogEntry => ({ ru, kk, kind, group });

/** Catalog conditions are stored as `@id`, so the label follows the interface language. Ids are never renamed: saved trees refer to them. */
export const CONDITIONS: Record<string, CatalogEntry> = {
  '@hypertension': entry('heart', 'chronic', 'Артериальная гипертензия', 'Артериялық гипертензия'),
  '@chd': entry('heart', 'chronic', 'Ишемическая болезнь сердца', 'Жүректің ишемиялық ауруы'),
  '@mi': entry('heart', 'event', 'Инфаркт миокарда', 'Миокард инфарктісі'),
  '@stroke': entry('heart', 'event', 'Инсульт', 'Инсульт'),
  '@heart-failure': entry('heart', 'chronic', 'Сердечная недостаточность', 'Жүрек жеткіліксіздігі'),
  '@atrial-fibrillation': entry('heart', 'chronic', 'Фибрилляция предсердий', 'Жүрекшелер фибрилляциясы'),
  '@thrombosis': entry('heart', 'event', 'Тромбоз или тромбоэмболия', 'Тромбоз немесе тромбоэмболия'),
  '@sudden-death': entry('heart', 'event', 'Внезапная смерть до 50 лет', '50 жасқа дейін кенеттен қайтыс болу'),
  '@diabetes1': entry('metabolic', 'chronic', 'Сахарный диабет 1 типа', '1 типті қант диабеті'),
  '@diabetes2': entry('metabolic', 'chronic', 'Сахарный диабет 2 типа', '2 типті қант диабеті'),
  '@cholesterol': entry('metabolic', 'chronic', 'Повышенный холестерин', 'Жоғары холестерин'),
  '@obesity': entry('metabolic', 'chronic', 'Ожирение', 'Семіздік'),
  '@hypothyroidism': entry('metabolic', 'chronic', 'Гипотиреоз', 'Гипотиреоз'),
  '@hyperthyroidism': entry('metabolic', 'chronic', 'Гипертиреоз', 'Гипертиреоз'),
  '@gout': entry('metabolic', 'chronic', 'Подагра', 'Подагра'),
  '@osteoporosis': entry('metabolic', 'chronic', 'Остеопороз', 'Остеопороз'),
  '@breast-cancer': entry('cancer', 'cancer', 'Рак молочной железы', 'Сүт безі обыры'),
  '@ovarian-cancer': entry('cancer', 'cancer', 'Рак яичников', 'Аналық без обыры'),
  '@cervical-cancer': entry('cancer', 'cancer', 'Рак шейки матки', 'Жатыр мойны обыры'),
  '@uterine-cancer': entry('cancer', 'cancer', 'Рак тела матки', 'Жатыр денесінің обыры'),
  '@prostate-cancer': entry('cancer', 'cancer', 'Рак предстательной железы', 'Қуықасты безі обыры'),
  '@colorectal-cancer': entry('cancer', 'cancer', 'Рак толстой или прямой кишки', 'Тоқ немесе тік ішек обыры'),
  '@stomach-cancer': entry('cancer', 'cancer', 'Рак желудка', 'Асқазан обыры'),
  '@esophageal-cancer': entry('cancer', 'cancer', 'Рак пищевода', 'Өңеш обыры'),
  '@liver-cancer': entry('cancer', 'cancer', 'Рак печени', 'Бауыр обыры'),
  '@pancreatic-cancer': entry('cancer', 'cancer', 'Рак поджелудочной железы', 'Ұйқы безі обыры'),
  '@lung-cancer': entry('cancer', 'cancer', 'Рак лёгкого', 'Өкпе обыры'),
  '@thyroid-cancer': entry('cancer', 'cancer', 'Рак щитовидной железы', 'Қалқанша без обыры'),
  '@kidney-cancer': entry('cancer', 'cancer', 'Рак почки', 'Бүйрек обыры'),
  '@melanoma': entry('cancer', 'cancer', 'Меланома', 'Меланома'),
  '@leukemia': entry('cancer', 'cancer', 'Лейкоз', 'Лейкоз'),
  '@lymphoma': entry('cancer', 'cancer', 'Лимфома', 'Лимфома'),
  '@epilepsy': entry('neuro', 'chronic', 'Эпилепсия', 'Эпилепсия'),
  '@migraine': entry('neuro', 'chronic', 'Мигрень', 'Мигрень'),
  '@parkinson': entry('neuro', 'chronic', 'Болезнь Паркинсона', 'Паркинсон ауруы'),
  '@dementia': entry('neuro', 'chronic', 'Болезнь Альцгеймера или другая деменция', 'Альцгеймер ауруы немесе басқа деменция'),
  '@multiple-sclerosis': entry('neuro', 'chronic', 'Рассеянный склероз', 'Шашыраңқы склероз'),
  '@depression': entry('neuro', 'chronic', 'Депрессия', 'Депрессия'),
  '@bipolar': entry('neuro', 'chronic', 'Биполярное расстройство', 'Биполярлы бұзылыс'),
  '@schizophrenia': entry('neuro', 'chronic', 'Шизофрения', 'Шизофрения'),
  '@alcohol': entry('neuro', 'chronic', 'Алкогольная зависимость', 'Алкогольге тәуелділік'),
  '@autism': entry('neuro', 'lifelong', 'Расстройство аутистического спектра', 'Аутистік спектрдің бұзылысы'),
  '@asthma': entry('organs', 'chronic', 'Бронхиальная астма', 'Бронх демікпесі'),
  '@copd': entry('organs', 'chronic', 'ХОБЛ (хроническая обструктивная болезнь лёгких)', 'Өкпенің созылмалы обструктивті ауруы'),
  '@ckd': entry('organs', 'chronic', 'Хроническая болезнь почек', 'Бүйректің созылмалы ауруы'),
  '@cirrhosis': entry('organs', 'chronic', 'Цирроз печени', 'Бауыр циррозы'),
  '@ulcer': entry('organs', 'chronic', 'Язвенная болезнь желудка или кишки', 'Асқазан немесе ішектің ойық жара ауруы'),
  '@ibd': entry('organs', 'chronic', 'Болезнь Крона или язвенный колит', 'Крон ауруы немесе ойық жаралы колит'),
  '@celiac': entry('organs', 'chronic', 'Целиакия', 'Целиакия'),
  '@rheumatoid-arthritis': entry('organs', 'chronic', 'Ревматоидный артрит', 'Ревматоидты артрит'),
  '@lupus': entry('organs', 'chronic', 'Системная красная волчанка', 'Жүйелі қызыл жегі'),
  '@psoriasis': entry('organs', 'chronic', 'Псориаз', 'Псориаз'),
  '@glaucoma': entry('organs', 'chronic', 'Глаукома', 'Глаукома'),
  '@tuberculosis': entry('infection', 'infection', 'Туберкулёз', 'Туберкулез'),
  '@hepatitis-b': entry('infection', 'chronic', 'Хронический гепатит B', 'Созылмалы В гепатиті'),
  '@hepatitis-c': entry('infection', 'infection', 'Гепатит C', 'С гепатиті'),
  '@hiv': entry('infection', 'chronic', 'ВИЧ-инфекция', 'АИТВ инфекциясы'),
  '@cystic-fibrosis': entry('hereditary', 'lifelong', 'Муковисцидоз', 'Муковисцидоз'),
  '@pku': entry('hereditary', 'lifelong', 'Фенилкетонурия', 'Фенилкетонурия'),
  '@huntington': entry('hereditary', 'lifelong', 'Болезнь Хантингтона', 'Хантингтон ауруы'),
  '@hemophilia': entry('hereditary', 'lifelong', 'Гемофилия', 'Гемофилия'),
  '@down': entry('hereditary', 'lifelong', 'Синдром Дауна', 'Даун синдромы'),
  '@sma': entry('hereditary', 'lifelong', 'Спинальная мышечная атрофия', 'Жұлындық бұлшықет атрофиясы'),
  '@familial-hypercholesterolemia': entry('hereditary', 'chronic', 'Семейная гиперхолестеринемия', 'Отбасылық гиперхолестеринемия'),
};
export const CONDITION_GROUPS: Record<ConditionGroup, Record<Language, string>> = {
  heart: { ru: 'Сердце и сосуды', kk: 'Жүрек және тамырлар' },
  metabolic: { ru: 'Обмен веществ и гормоны', kk: 'Зат алмасу және гормондар' },
  cancer: { ru: 'Онкология', kk: 'Онкология' },
  neuro: { ru: 'Нервная система и психика', kk: 'Жүйке жүйесі және психика' },
  organs: { ru: 'Лёгкие, пищеварение, почки, суставы, кожа, глаза', kk: 'Өкпе, ас қорыту, бүйрек, буындар, тері, көз' },
  infection: { ru: 'Хронические инфекции', kk: 'Созылмалы инфекциялар' },
  hereditary: { ru: 'Наследственные', kk: 'Тұқым қуалайтын' },
};
export const conditionLabel = (c: string, lang: Language) => CONDITIONS[c]?.[lang] ?? c;
export const YEAR_MIN = 1900;
export const validYear = (y: number) => Number.isInteger(y) && y >= YEAR_MIN && y <= new Date().getFullYear();

/** The current course of a condition, as the user knows it; `year` — since when (for "cured" and "relapse": the year it happened). */
export type CourseStatus = 'treatment' | 'controlled' | 'flare' | 'remission' | 'relapse' | 'cured';
export type Course = { status: CourseStatus; year?: number };
export const COURSE_STATUSES: readonly CourseStatus[] = ['treatment', 'controlled', 'flare', 'remission', 'relapse', 'cured'];
const COURSES_BY_KIND: Record<ConditionKind, readonly CourseStatus[]> = {
  chronic: ['controlled', 'flare', 'remission'], // no "cured": these are lifelong
  cancer: ['treatment', 'remission', 'relapse', 'cured'],
  infection: ['treatment', 'cured', 'relapse'],
  event: [],
  lifelong: [],
};
/** Course statuses offered for a condition; the user's own conditions get all of them. */
export const coursesFor = (c: string) => CONDITIONS[c] ? COURSES_BY_KIND[CONDITIONS[c].kind] : COURSE_STATUSES;
const COURSE_TEXT: Record<CourseStatus, { ru: [string, string]; kk: [string, string]; short: Record<Language, string> }> = {
  // [label, phrase with {y}]
  treatment: { ru: ['Лечится сейчас', 'лечится с {y}'], kk: ['Қазір емделуде', '{y} жылдан емделуде'], short: { ru: 'лечение', kk: 'емделуде' } },
  controlled: { ru: ['Под контролем', 'под контролем с {y}'], kk: ['Бақылауда', '{y} жылдан бақылауда'], short: { ru: 'контроль', kk: 'бақылауда' } },
  flare: { ru: ['Обострение', 'обострение с {y}'], kk: ['Өршу кезеңі', '{y} жылдан өршу кезеңі'], short: { ru: 'обострение', kk: 'өршу' } },
  remission: { ru: ['Ремиссия', 'ремиссия с {y}'], kk: ['Ремиссия', '{y} жылдан ремиссия'], short: { ru: 'ремиссия', kk: 'ремиссия' } },
  relapse: { ru: ['Рецидив', 'рецидив в {y}'], kk: ['Рецидив', '{y} жылы рецидив'], short: { ru: 'рецидив', kk: 'рецидив' } },
  cured: { ru: ['Вылечено', 'вылечено в {y}'], kk: ['Емделді', '{y} жылы емделді'], short: { ru: '✓', kk: '✓' } },
};
export const courseLabel = (s: CourseStatus, lang: Language) => COURSE_TEXT[s][lang][0];
/** Short mark for the chart: "ремиссия", "✓". */
export const courseShort = (s: CourseStatus, lang: Language) => COURSE_TEXT[s].short[lang];
type ConditionInfo = Pick<Member, 'diagnosed' | 'course'>;
export const courseOf = (m: ConditionInfo, c: string): Course | undefined => m.course?.[c];
export const isCured = (m: ConditionInfo, c: string) => courseOf(m, c)?.status === 'cured';
/** "с 2015, ремиссия с 2019" — what is known about a condition beyond its name; '' when nothing. */
export function conditionNote(m: ConditionInfo, c: string, lang: Language) {
  const since = m.diagnosed?.[c], course = courseOf(m, c);
  const state = !course ? '' : course.year ? COURSE_TEXT[course.status][lang][1].replace('{y}', String(course.year)) : courseLabel(course.status, lang).toLocaleLowerCase(lang);
  return [since ? (lang === 'ru' ? `с ${since}` : `${since} жылдан`) : '', state].filter(Boolean).join(', ');
}
/** "Эпилепсия (с 2015, ремиссия с 2019)" — the condition with its years and course, when known. */
export function conditionText(m: ConditionInfo, c: string, lang: Language) {
  const note = conditionNote(m, c, lang);
  return conditionLabel(c, lang) + (note ? ` (${note})` : '');
}
/** Sets (`course`) or clears (`undefined`) the course of a condition; returns the new `course` value for a member patch. */
export function withCourse(m: Pick<Member, 'course'>, c: string, course: Course | undefined): Record<string, Course> | undefined {
  const next = { ...m.course };
  if (course === undefined) delete next[c]; else next[c] = course;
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
    { id: side + '2', name: n.mother, sex: 'f', age: demo ? '51' : '', parents: [], ...(!demo ? { conditions: [] } : side === 'b' ? { conditions: ['@diabetes2'], diagnosed: { '@diabetes2': 2019 } } : { conditions: ['@breast-cancer'], diagnosed: { '@breast-cancer': 2012 }, course: { '@breast-cancer': { status: 'remission' as const, year: 2014 } } }) },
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
    // `resolved` — the earlier "cured" flag (year or null), read once and turned into `course` by decodeFamily.
    if (m.resolved !== undefined && (!object(m.resolved) || !Object.entries(m.resolved).every(([c, y]) => (m.conditions as string[]).includes(c) && (y === null || (typeof y === 'number' && validYear(y)))))) return false;
    if (m.course !== undefined && (!object(m.course) || !Object.entries(m.course).every(([c, v]) => (m.conditions as string[]).includes(c) && object(v)
      && (COURSE_STATUSES as readonly unknown[]).includes(v.status) && (v.year === undefined || (typeof v.year === 'number' && validYear(v.year)))
      && Object.keys(v).every(k => k === 'status' || k === 'year')))) return false;
    if ([m.me, m.unknown, m.deceased].some(v => v !== undefined && typeof v !== 'boolean')) return false;
    if (m.spouses !== undefined && (!Array.isArray(m.spouses) || m.spouses.length > 20 || !m.spouses.every(u => object(u) && short(u.id, 64) && (UNION_STATUSES as readonly unknown[]).includes(u.status)))) return false;
  }
  return tree.filter(m => m.me).length === 1 && tree.every(m => m.parents.every((p: string) => ids.has(p) && p !== m.id)
    && (m.spouses ?? []).every((u: { id: string }) => ids.has(u.id) && u.id !== m.id));
}
/**
 * Brings a stored member up to date: the old "cured" checkbox (`resolved`) becomes the course "cured", and the user's own
 * wording that has since been added to the catalog ("Мигрень") becomes the catalog id, so it is not listed twice.
 */
function upgrade(stored: Member & { resolved?: Record<string, number | null> }): Member {
  const { resolved, ...m } = stored;
  let course = m.course;
  if (resolved) {
    course = { ...course };
    for (const [c, year] of Object.entries(resolved)) course[c] ??= year === null ? { status: 'cured' } : { status: 'cured', year };
  }
  const rename = new Map(m.conditions.filter(c => !c.startsWith('@')).map(c => [c, conditionKey(c)] as const)
    .filter(([c, id]) => id !== c && CONDITIONS[id] && !m.conditions.includes(id)));
  if (!rename.size) return course === m.course ? m : { ...m, course };
  const key = (c: string) => rename.get(c) ?? c;
  const remap = <T,>(r: Record<string, T> | undefined) => r && Object.fromEntries(Object.entries(r).map(([c, v]) => [key(c), v]));
  return { ...m, conditions: [...new Set(m.conditions.map(key))], diagnosed: remap(m.diagnosed), course: remap(course) };
}
export function decodeFamily(raw: string): FamilyData | null {
  try {
    const d: unknown = JSON.parse(raw);
    if (!object(d) || d.version !== 1 || !object(d.trees) || !validTree(d.trees.a) || !validTree(d.trees.b) || typeof d.consent !== 'boolean') return null;
    if (![d.ga, d.gb].every(g => ['?', 'AA', 'Aa', 'aa'].includes(g as string))) return null;
    return { version: 1, trees: { a: d.trees.a.map(upgrade), b: d.trees.b.map(upgrade) }, consent: d.consent, ga: d.ga as Genotype, gb: d.gb as Genotype };
  } catch { return null; }
}
export function readFamily() {
  try { const raw = localStorage.getItem(FAMILY_KEY); const family = raw ? decodeFamily(raw) : null; return { family, error: !!raw && !family }; }
  catch { return { family: null, error: true }; }
}
export function storeFamily(family: FamilyData): boolean { try { localStorage.setItem(FAMILY_KEY, JSON.stringify(family)); return true; } catch { return false; } }
export function removeFamily(): boolean { try { localStorage.removeItem(FAMILY_KEY); return true; } catch { return false; } }
