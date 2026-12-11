// Pure logic for the family tree (ported from GeneTree): inheritance model,
// relationship validation, pedigree layout and relative creation. No React, no DOM.
import type { Language } from '../domain/intake';
import type { Course } from './model';

export type Sex = 'm' | 'f' | 'u';
export type Member = {
  id: string; name: string; sex: Sex; age: string; parents: string[];
  /** Catalog ids (`@diabetes2`) or the user's own wording. */
  conditions: string[];
  /** Year a condition was diagnosed, by condition key. Optional; kept apart from `conditions` so older saves stay valid. */
  diagnosed?: Record<string, number>;
  /** Current course of a condition (remission, cured, …), by condition key; see model.ts. */
  course?: Record<string, Course>;
  /** The main person of the tree ("Я" / "Партнёр"). */
  me?: boolean;
  /** Placeholder created automatically for a missing shared parent. */
  unknown?: boolean;
  deceased?: boolean;
  /** Marriages and partnerships. Each union is stored once, on one of the two people; read them with `unions()`. */
  spouses?: Union[];
};
export type UnionStatus = 'married' | 'partner' | 'divorced' | 'widowed';
export type Union = { id: string; status: UnionStatus };
export const UNION_STATUSES: readonly UnionStatus[] = ['married', 'partner', 'divorced', 'widowed'];
/** Former unions are placed to the left of the person, current ones to the right. */
export const isFormer = (s: UnionStatus | undefined) => s === 'divorced' || s === 'widowed';
export type Genotype = '?' | 'AA' | 'Aa' | 'aa';
export type RelativeKind = 'father' | 'mother' | 'brother' | 'sister' | 'son' | 'daughter' | 'spouse';
export type AddOptions = { status?: UnionStatus; otherParent?: string };
export type Point = { x: number; y: number };
export type FamilyErrorCode = 'no-member' | 'parent-exists' | 'two-parents' | 'remove-main' | 'bad-parent' | 'bad-union';

export class FamilyError extends Error {
  constructor(public code: FamilyErrorCode, public kind?: RelativeKind) { super(code); }
}

export const GENOTYPES = ['AA', 'Aa', 'aa'] as const;
const isGenotype = (g: string): g is 'AA' | 'Aa' | 'aa' => (GENOTYPES as readonly string[]).includes(g);

/** Offspring genotype distribution (in %) for one autosomal recessive gene. */
export function risk(a: Genotype, b: Genotype): { AA: number; Aa: number; aa: number } | null {
  if (!isGenotype(a) || !isGenotype(b)) return null;
  const out = { AA: 0, Aa: 0, aa: 0 };
  for (const x of a) for (const y of b) out[[x, y].sort().join('') as 'AA' | 'Aa' | 'aa'] += 25;
  return out;
}

/** The four equally likely allele combinations (Punnett square), row-major. */
export function punnett(a: Genotype, b: Genotype): string[][] | null {
  if (!isGenotype(a) || !isGenotype(b)) return null;
  return [...a].map(x => [...b].map(y => [x, y].sort().join('')));
}

/** True if `parents` can be set for member `id` without duplicates or cycles. */
export function validParents(members: Member[], id: string, parents: string[]) {
  if (parents.length > 2 || new Set(parents).size !== parents.length) return false;
  const by = new Map(members.map(m => [m.id, m]));
  const reaches = (x: string, seen = new Set<string>()): boolean => {
    if (x === id) return true;
    if (seen.has(x)) return false;
    seen.add(x);
    return (by.get(x)?.parents || []).some(p => reaches(p, seen));
  };
  return parents.every(p => by.has(p) && !reaches(p));
}

/** Russian plural; Kazakh nouns do not change after numerals. */
export function plural(n: number, [one, few, many]: readonly [string, string, string]) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

const pairKey = (a: string, b: string) => [a, b].sort().join('|');

/** All unions of the tree, each pair once. */
export function unions(members: Member[]) {
  const ids = new Set(members.map(m => m.id)), seen = new Set<string>(), out: { a: string; b: string; status: UnionStatus }[] = [];
  for (const m of members) for (const u of m.spouses ?? []) {
    const key = pairKey(m.id, u.id);
    if (u.id === m.id || !ids.has(u.id) || seen.has(key)) continue;
    seen.add(key);
    out.push({ a: m.id, b: u.id, status: u.status });
  }
  return out;
}
export function unionStatus(members: Member[], a: string, b: string) {
  return unions(members).find(u => pairKey(u.a, u.b) === pairKey(a, b))?.status;
}

/** Map of id -> Set of partners: spouses, and people who share at least one child. */
export function partnersOf(members: Member[]) {
  const ids = new Set(members.map(m => m.id));
  const out = new Map(members.map(m => [m.id, new Set<string>()]));
  for (const m of members) {
    const ps = m.parents.filter(p => ids.has(p));
    if (ps.length === 2) { out.get(ps[0])!.add(ps[1]); out.get(ps[1])!.add(ps[0]); }
  }
  for (const u of unions(members)) { out.get(u.a)!.add(u.b); out.get(u.b)!.add(u.a); }
  return out;
}

/** True if `ancestor` is a parent, grandparent, … of `id`. */
export function isAncestor(members: Member[], ancestor: string, id: string): boolean {
  const by = new Map(members.map(m => [m.id, m])), seen = new Set<string>(), stack = [...(by.get(id)?.parents ?? [])];
  while (stack.length) {
    const p = stack.pop()!;
    if (p === ancestor) return true;
    if (seen.has(p)) continue;
    seen.add(p);
    stack.push(...(by.get(p)?.parents ?? []));
  }
  return false;
}
const related = (members: Member[], a: string, b: string) => isAncestor(members, a, b) || isAncestor(members, b, a);

/** Parent–children groups for drawing. */
export function families(members: Member[]) {
  const ids = new Set(members.map(m => m.id));
  const groups = new Map<string, { parents: string[]; children: string[] }>();
  for (const m of members) {
    const ps = m.parents.filter(p => ids.has(p)).sort();
    if (!ps.length) continue;
    const key = ps.join('|');
    if (!groups.has(key)) groups.set(key, { parents: ps, children: [] });
    groups.get(key)!.children.push(m.id);
  }
  return [...groups.values()];
}

export const NODE_GAP = 150, LEVEL_GAP = 150;
const MARGIN = 90, TOP = 80;

/** Generation-based layout: partners share a row, siblings are centred under their parents. */
export function layout(members: Member[]) {
  const by = new Map(members.map(m => [m.id, m]));
  const order = new Map(members.map((m, i) => [m.id, i]));
  const parentsOf = (id: string) => (by.get(id)?.parents || []).filter(p => by.has(p));

  // 1. Depth = generation: longest path from a root…
  const depth = new Map<string, number>();
  const base = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const ps = parentsOf(id);
    const d = ps.length ? 1 + Math.max(...ps.map(p => base(p, new Set(seen)))) : 0;
    depth.set(id, d);
    return d;
  };
  members.forEach(m => base(m.id));
  // …then pull co-parents onto the same row, and married-in spouses next to their partner.
  const allUnions = unions(members);
  for (let i = 0, changed = true; changed && i < members.length * 2 + 2; i++) {
    changed = false;
    for (const u of allUnions) for (const [p, q] of [[u.a, u.b], [u.b, u.a]]) {
      if (!parentsOf(p).length && depth.get(p)! < depth.get(q)!) { depth.set(p, depth.get(q)!); changed = true; }
    }
    for (const m of members) {
      const ps = parentsOf(m.id);
      if (!ps.length) continue;
      const need = 1 + Math.max(...ps.map(p => depth.get(p)!));
      if (depth.get(m.id)! < need) { depth.set(m.id, need); changed = true; }
      for (const p of ps) if (depth.get(p)! < depth.get(m.id)! - 1) { depth.set(p, depth.get(m.id)! - 1); changed = true; }
    }
  }

  const partners = partnersOf(members), statusOf = new Map(allUnions.map(u => [pairKey(u.a, u.b), u.status]));
  const levels = new Map<number, string[]>();
  for (const m of members) {
    const d = depth.get(m.id)!;
    if (!levels.has(d)) levels.set(d, []);
    levels.get(d)!.push(m.id);
  }

  // 2. Place row by row, top-down.
  const x = new Map<string, number>();
  for (const d of [...levels.keys()].sort((a, b) => a - b)) {
    const row = levels.get(d)!.sort((a, b) => order.get(a)! - order.get(b)!);
    const inRow = new Set(row), used = new Set<string>();
    // People without parents who married into a family follow their partner.
    const anchorOf = (id: string) => parentsOf(id).length ? null : [...partners.get(id)!].find(p => inRow.has(p) && parentsOf(p).length) ?? null;
    const withPartners = (id: string) => {
      used.add(id);
      const free = [...partners.get(id)!].filter(p => inRow.has(p) && !used.has(p) && !parentsOf(p).length);
      free.forEach(p => used.add(p));
      const former = free.filter(p => isFormer(statusOf.get(pairKey(id, p))));
      return [...former.reverse(), id, ...free.filter(p => !former.includes(p))];
    };
    const blocks = new Map<string, { center: number; ids: string[] }>();
    for (const id of row) {
      const ps = parentsOf(id);
      if (!ps.length) continue;
      const key = [...ps].sort().join('|');
      if (!blocks.has(key)) {
        const xs = ps.map(p => x.get(p)).filter((v): v is number => v !== undefined);
        blocks.set(key, { center: xs.length ? xs.reduce((a, b) => a + b) / xs.length : 0, ids: [] });
      }
    }
    for (const id of row) {
      if (used.has(id)) continue;
      const ps = parentsOf(id);
      if (ps.length) blocks.get([...ps].sort().join('|'))!.ids.push(...withPartners(id));
    }
    const roots: string[] = [];
    for (const id of row) if (!used.has(id) && anchorOf(id) === null) roots.push(...withPartners(id));
    for (const id of row) if (!used.has(id)) { roots.push(id); used.add(id); }

    let cursor = -Infinity;
    for (const b of [...blocks.values()].sort((a, b) => a.center - b.center)) {
      const start = Math.max(b.center - (b.ids.length - 1) * NODE_GAP / 2, cursor + NODE_GAP);
      b.ids.forEach((id, i) => x.set(id, start + i * NODE_GAP));
      cursor = start + (b.ids.length - 1) * NODE_GAP;
    }
    const start = cursor === -Infinity ? 0 : cursor + NODE_GAP;
    roots.forEach((id, i) => x.set(id, start + i * NODE_GAP));
  }

  // 3. Normalise into the visible area.
  const xs = [...x.values()], minX = xs.length ? Math.min(...xs) : 0;
  const pos: Record<string, Point> = {};
  for (const m of members) pos[m.id] = { x: x.get(m.id)! - minX + MARGIN, y: TOP + depth.get(m.id)! * LEVEL_GAP };
  const all = Object.values(pos);
  return { pos, width: Math.max(680, ...all.map(p => p.x + MARGIN)), height: Math.max(220, ...all.map(p => p.y + 110)) };
}

export const RELATIVE_LABELS: Record<Language, Record<RelativeKind, string>> = {
  ru: { father: 'Отец', mother: 'Мать', brother: 'Брат', sister: 'Сестра', son: 'Сын', daughter: 'Дочь', spouse: 'Супруг(а)' },
  kk: { father: 'Әке', mother: 'Ана', brother: 'Аға-іні', sister: 'Апа-сіңлі', son: 'Ұл', daughter: 'Қыз', spouse: 'Жұбайы' },
};
export const UNKNOWN_NAME: Record<Language, string> = { ru: 'Неизвестный родитель', kk: 'Белгісіз ата-ана' };
const SEX: Record<Exclude<RelativeKind, 'spouse'>, Sex> = { father: 'm', mother: 'f', brother: 'm', sister: 'f', son: 'm', daughter: 'f' };
/** Default card name for a new spouse: [male, female, unknown sex]. */
const SPOUSE_NAMES: Record<Language, Record<UnionStatus, [string, string, string]>> = {
  ru: { married: ['Супруг', 'Супруга', 'Супруг(а)'], partner: ['Партнёр', 'Партнёрша', 'Партнёр'], divorced: ['Бывший супруг', 'Бывшая супруга', 'Бывший(ая) супруг(а)'], widowed: ['Покойный супруг', 'Покойная супруга', 'Покойный(ая) супруг(а)'] },
  kk: { married: ['Күйеуі', 'Әйелі', 'Жұбайы'], partner: ['Серігі', 'Серігі', 'Серігі'], divorced: ['Бұрынғы күйеуі', 'Бұрынғы әйелі', 'Бұрынғы жұбайы'], widowed: ['Марқұм күйеуі', 'Марқұм әйелі', 'Марқұм жұбайы'] },
};
export const spouseName = (lang: Language, sex: Sex, status: UnionStatus) => SPOUSE_NAMES[lang][status][sex === 'm' ? 0 : sex === 'f' ? 1 : 2];

/**
 * Adds a biological relative of the selected member. Missing shared parents
 * are explicit "unknown" placeholders, not inferred identities. Adding a
 * father/mother fills an existing placeholder instead of creating a third
 * parent, so siblings that share it stay connected.
 */
export function addRelative(members: Member[], id: string, kind: RelativeKind, newId: () => string, lang: Language = 'ru', options: AddOptions = {}) {
  if (!members.some(m => m.id === id)) throw new FamilyError('no-member');
  const labels = RELATIVE_LABELS[lang];
  const next = members.map(m => ({ ...m, parents: [...m.parents], conditions: [...m.conditions], ...(m.spouses ? { spouses: m.spouses.map(u => ({ ...u })) } : {}) }));
  const find = (pid: string) => next.find(m => m.id === pid);
  const person = find(id)!;
  const create = (name: string, sex: Sex, parents: string[] = [], extra: Partial<Member> = {}) => {
    const m: Member = { id: newId(), name, sex, age: '', parents: [...parents], conditions: [], ...extra };
    next.push(m);
    return m;
  };

  if (kind === 'father' || kind === 'mother') {
    const sex = SEX[kind];
    const ps = person.parents.map(find).filter((p): p is Member => !!p);
    if (ps.some(p => p.sex === sex && !p.unknown)) throw new FamilyError('parent-exists', kind);
    const placeholder = ps.find(p => p.unknown && (p.sex === sex || p.sex === 'u'));
    if (placeholder) {
      Object.assign(placeholder, { name: labels[kind], sex, unknown: false });
      return { members: next, selected: placeholder.id };
    }
    if (ps.length >= 2) throw new FamilyError('two-parents');
    const p = create(labels[kind], sex);
    person.parents.push(p.id);
    return { members: next, selected: p.id };
  }

  if (kind === 'brother' || kind === 'sister') {
    while (person.parents.filter(find).length < 2) {
      const known = person.parents.map(find).find(Boolean);
      const sex: Sex = known?.sex === 'm' ? 'f' : known?.sex === 'f' ? 'm' : 'u';
      person.parents = person.parents.filter(find);
      person.parents.push(create(UNKNOWN_NAME[lang], sex, [], { unknown: true }).id);
    }
    const sibling = create(labels[kind], SEX[kind], person.parents);
    return { members: next, selected: sibling.id };
  }

  if (kind === 'spouse') {
    const status = options.status ?? 'married';
    const sex: Sex = person.sex === 'm' ? 'f' : person.sex === 'f' ? 'm' : 'u';
    const spouse = create(spouseName(lang, sex, status), sex, [], status === 'widowed' ? { deceased: true } : {});
    person.spouses = [...(person.spouses ?? []), { id: spouse.id, status }];
    return { members: next, selected: spouse.id };
  }

  // Son or daughter, optionally with a second parent (a spouse, ex-spouse or another co-parent).
  const other = options.otherParent;
  if (other !== undefined && (other === id || !find(other) || related(members, other, id))) throw new FamilyError('bad-parent');
  const child = create(labels[kind], SEX[kind], other ? [id, other] : [id]);
  return { members: next, selected: child.id };
}

/** Sets, changes (`status`) or removes (`null`) the union between two people of the tree. */
export function setUnion(members: Member[], a: string, b: string, status: UnionStatus | null) {
  if (a === b || !members.some(m => m.id === a) || !members.some(m => m.id === b) || (status && related(members, a, b))) throw new FamilyError('bad-union');
  const next = members.map(m => m.id === a || m.id === b ? { ...m, spouses: (m.spouses ?? []).filter(u => u.id !== (m.id === a ? b : a)) } : m);
  if (status) next.find(m => m.id === a)!.spouses!.push({ id: b, status });
  for (const m of next) if ((m.id === a || m.id === b) && !m.spouses!.length) delete m.spouses; // only a and b are fresh copies
  return next;
}

/** Removes a member and unlinks them from their children and spouses. */
export function removeMember(members: Member[], id: string) {
  const target = members.find(m => m.id === id);
  if (!target) return members;
  if (target.me) throw new FamilyError('remove-main');
  return members.filter(m => m.id !== id).map(m => {
    const out: Member = { ...m, parents: m.parents.filter(p => p !== id) };
    if (m.spouses) { const left = m.spouses.filter(u => u.id !== id); if (left.length) out.spouses = left; else delete out.spouses; }
    return out;
  });
}
