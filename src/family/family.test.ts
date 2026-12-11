import { describe, expect, it } from 'vitest';
import { addRelative, families, FamilyError, layout, plural, punnett, removeMember, risk, setUnion, unions, unionStatus, validParents, type Member } from './engine';
import { CONDITIONS, conditionKey, conditionLabel, conditionNote, conditionText, createFamily, decodeFamily, coursesFor, isCured, validYear, withCourse, withYear } from './model';
import { defaultCoParent } from './PedigreeChart';

let seq = 0;
const uid = () => `new${++seq}`;
const person = (id: string, extra: Partial<Member> = {}): Member => ({ id, name: id, sex: 'u', age: '', parents: [], conditions: [], ...extra });
const find = (ms: Member[], id: string) => ms.find(x => x.id === id)!;

describe('inheritance model', () => {
  it('carrier cross', () => expect(risk('Aa', 'Aa')).toEqual({ AA: 25, Aa: 50, aa: 25 }));
  it('unknown genotype gives no result', () => { expect(risk('?', 'Aa')).toBeNull(); expect(punnett('Aa', '?')).toBeNull(); });
  it('every cross sums to 100 and matches the Punnett square', () => {
    for (const a of ['AA', 'Aa', 'aa'] as const) for (const b of ['AA', 'Aa', 'aa'] as const) {
      const r = risk(a, b)!;
      expect(r.AA + r.Aa + r.aa).toBe(100);
      const cells = punnett(a, b)!.flat();
      expect(cells.filter(c => c === 'aa').length * 25).toBe(r.aa);
    }
  });
});

describe('relationships', () => {
  it('rejects cycles', () => {
    const m = [person('a'), person('b', { parents: ['a'] })];
    expect(validParents(m, 'a', ['b'])).toBe(false);
    expect(validParents(m, 'b', ['a'])).toBe(true);
    expect(layout(m).pos.b.y).toBeGreaterThan(layout(m).pos.a.y);
  });
  it('sibling shares two parents; missing parents become placeholders', () => {
    const m = [person('a', { name: 'Мать' })];
    const r = addRelative(m, 'a', 'brother', uid), a = find(r.members, 'a'), b = find(r.members, r.selected);
    expect(a.parents).toHaveLength(2);
    expect(a.parents).toEqual(b.parents);
    expect([b.sex, b.name]).toEqual(['m', 'Брат']);
    expect(a.parents.every(p => find(r.members, p).unknown)).toBe(true);
    expect(m[0].parents).toHaveLength(0);
    expect(layout(r.members).pos.a.y).toBe(layout(r.members).pos[b.id].y);
  });
  it('labels new relatives in Kazakh', () => {
    const r = addRelative([person('a')], 'a', 'sister', uid, 'kk');
    expect(find(r.members, r.selected).name).toBe('Апа-сіңлі');
    expect(find(r.members, find(r.members, 'a').parents[0]).name).toBe('Белгісіз ата-ана');
  });
  it('placeholder takes the opposite sex of the known parent', () => {
    let r = addRelative([person('a')], 'a', 'father', uid);
    r = addRelative(r.members, 'a', 'sister', uid);
    expect(find(r.members, 'a').parents.map(p => find(r.members, p).sex).sort()).toEqual(['f', 'm']);
  });
  it('adding a parent fills the placeholder and keeps siblings connected', () => {
    let r = addRelative([person('a')], 'a', 'sister', uid);
    const sister = r.selected;
    r = addRelative(r.members, 'a', 'mother', uid);
    const mother = find(r.members, r.selected);
    expect([mother.unknown, mother.name]).toEqual([false, 'Мать']);
    expect(find(r.members, sister).parents).toContain(mother.id);
    expect(find(r.members, 'a').parents).toHaveLength(2);
  });
  it('rejects a duplicate parent with a translatable code', () => {
    const r = addRelative([person('a')], 'a', 'father', uid);
    expect(r.members[0].parents).toEqual([r.selected]);
    expect(() => addRelative(r.members, 'a', 'father', uid)).toThrow(FamilyError);
    try { addRelative(r.members, 'a', 'father', uid); } catch (e) { expect((e as FamilyError).code).toBe('parent-exists'); }
  });
  it('child is linked to the selected parent', () => {
    const r = addRelative([person('a')], 'a', 'daughter', uid);
    expect(find(r.members, r.selected).parents).toEqual(['a']);
  });
  it('remove unlinks children and protects the main person', () => {
    const m = [person('me', { me: true, parents: ['f'] }), person('f')];
    expect(removeMember(m, 'f')[0].parents).toEqual([]);
    expect(() => removeMember(m, 'me')).toThrow(FamilyError);
  });
});

describe('spouses and partners', () => {
  it('adds a spouse of the opposite sex on the same row, without parents', () => {
    const r = addRelative([person('me', { sex: 'm', me: true })], 'me', 'spouse', uid);
    const s = find(r.members, r.selected);
    expect([s.sex, s.name, s.parents]).toEqual(['f', 'Супруга', []]);
    expect(unions(r.members)).toEqual([{ a: 'me', b: s.id, status: 'married' }]);
    expect(layout(r.members).pos[s.id].y).toBe(layout(r.members).pos.me.y);
  });
  it('names exes and the late spouse by status, in both languages', () => {
    const ex = addRelative([person('me', { sex: 'f' })], 'me', 'spouse', uid, 'ru', { status: 'divorced' });
    expect(find(ex.members, ex.selected).name).toBe('Бывший супруг');
    const late = addRelative([person('me', { sex: 'f' })], 'me', 'spouse', uid, 'kk', { status: 'widowed' });
    expect([find(late.members, late.selected).name, find(late.members, late.selected).deceased]).toEqual(['Марқұм күйеуі', true]);
  });
  it('places a married-in spouse on the partner’s generation, exes left and current spouse right', () => {
    let ms = [person('f'), person('m'), person('me', { parents: ['f', 'm'], me: true })];
    let r = addRelative(ms, 'me', 'spouse', uid, 'ru', { status: 'divorced' }); const ex = r.selected;
    r = addRelative(r.members, 'me', 'spouse', uid, 'ru', { status: 'married' }); const wife = r.selected;
    ms = r.members;
    const { pos } = layout(ms);
    expect([pos[ex].y, pos[wife].y]).toEqual([pos.me.y, pos.me.y]);
    expect(pos[ex].x).toBe(pos.me.x - 150);
    expect(pos[wife].x).toBe(pos.me.x + 150);
  });
  it('a spouse without children still sits next to the partner', () => {
    const ms = [person('a'), person('b'), person('x', { spouses: [{ id: 'b', status: 'partner' }] })];
    const { pos } = layout(ms);
    expect(Math.abs(pos.x.x - pos.b.x)).toBe(150);
  });
  it('a child can get the spouse or the ex as the second parent', () => {
    let r = addRelative([person('me', { me: true })], 'me', 'spouse', uid, 'ru', { status: 'divorced' });
    const ex = r.selected;
    r = addRelative(r.members, 'me', 'son', uid, 'ru', { otherParent: ex });
    expect(find(r.members, r.selected).parents).toEqual(['me', ex]);
    expect(() => addRelative(r.members, 'me', 'son', uid, 'ru', { otherParent: 'me' })).toThrow(FamilyError);
    expect(() => addRelative(r.members, 'me', 'son', uid, 'ru', { otherParent: 'missing' })).toThrow(FamilyError);
  });
  it('union status can change, be removed, and never links ancestors with descendants', () => {
    const ms = [person('f'), person('m'), person('c', { parents: ['f', 'm'] })];
    let next = setUnion(ms, 'f', 'm', 'married');
    expect(unionStatus(next, 'm', 'f')).toBe('married');
    next = setUnion(next, 'm', 'f', 'divorced');
    expect(unions(next)).toEqual([{ a: 'm', b: 'f', status: 'divorced' }]);
    next = setUnion(next, 'f', 'm', null);
    expect(unions(next)).toEqual([]);
    expect(next.every(m => m.spouses === undefined)).toBe(true);
    expect(() => setUnion(ms, 'f', 'c', 'married')).toThrow(FamilyError);
    expect(ms[0].spouses).toBeUndefined();
  });
  it('removing a spouse removes the union', () => {
    const r = addRelative([person('me', { me: true })], 'me', 'spouse', uid);
    const left = removeMember(r.members, r.selected);
    expect(left).toEqual([person('me', { me: true })]);
  });
});

describe('layout', () => {
  it('partners share a row next to each other, above their children', () => {
    const m = [person('g1'), person('x'), person('g2'), person('me', { parents: ['g1', 'g2'] }), person('p'), person('c', { parents: ['me', 'p'] })];
    const { pos } = layout(m);
    expect(pos.p.y).toBe(pos.me.y);
    expect(Math.abs(pos.g1.x - pos.g2.x)).toBe(150);
    expect(Math.abs(pos.me.x - pos.p.x)).toBe(150);
    expect(pos.c.x).toBe((pos.me.x + pos.p.x) / 2);
  });
  it('siblings are centred under their parents', () => {
    const m = [person('f'), person('m'), person('a', { parents: ['f', 'm'] }), person('b', { parents: ['f', 'm'] })];
    const { pos } = layout(m);
    expect((pos.a.x + pos.b.x) / 2).toBe((pos.f.x + pos.m.x) / 2);
    expect(families(m)).toEqual([{ parents: ['f', 'm'], children: ['a', 'b'] }]);
  });
});

describe('family data', () => {
  it('russian plural', () => {
    const forms = ['запись', 'записи', 'записей'] as const;
    expect([1, 3, 11, 21].map(n => plural(n, forms))).toEqual(['запись', 'записи', 'записей', 'запись']);
  });
  it('catalog conditions follow the interface language; own wording is kept', () => {
    expect(conditionKey('эпилепсия')).toBe('@epilepsy');
    expect(conditionKey('2 типті қант диабеті')).toBe('@diabetes2');
    expect(conditionLabel('@epilepsy', 'kk')).toBe('Эпилепсия');
    expect(conditionKey('  @Поллиноз ')).toBe('Поллиноз');
    expect(conditionLabel('Поллиноз', 'kk')).toBe('Поллиноз');
  });
  it('a new tree has no invented diagnoses; the demo is marked as example data', () => {
    expect(createFamily('ru').trees.a.flatMap(m => m.conditions)).toEqual([]);
    expect(createFamily('ru', true).trees.a.flatMap(m => m.conditions)).toEqual(['@hypertension', '@breast-cancer']);
  });
  it('keeps the year of diagnosis per condition', () => {
    let m: Member = person('x', { conditions: ['@epilepsy', 'Поллиноз'] });
    m = { ...m, diagnosed: withYear(m, '@epilepsy', 2015) };
    expect(conditionText(m, '@epilepsy', 'ru')).toBe('Эпилепсия (с 2015)');
    expect(conditionText(m, '@epilepsy', 'kk')).toBe('Эпилепсия (2015 жылдан)');
    expect(conditionText(m, 'Поллиноз', 'ru')).toBe('Поллиноз');
    expect(withYear(m, '@epilepsy', null)).toBeUndefined();
    expect([1899, 1900, new Date().getFullYear(), new Date().getFullYear() + 1, 2015.5].map(validYear)).toEqual([false, true, true, false, false]);
  });
  it('records the course of a condition: remission, cured, …, with or without a year', () => {
    let m: Member = person('x', { conditions: ['@epilepsy', '@breast-cancer', 'Поллиноз'], diagnosed: { '@epilepsy': 2010, '@breast-cancer': 2012 } });
    expect(isCured(m, '@breast-cancer')).toBe(false);
    m = { ...m, course: withCourse(m, '@epilepsy', { status: 'remission' }) };
    expect(conditionText(m, '@epilepsy', 'ru')).toBe('Эпилепсия (с 2010, ремиссия)');
    m = { ...m, course: withCourse(m, '@epilepsy', { status: 'remission', year: 2016 }) };
    expect(conditionText(m, '@epilepsy', 'ru')).toBe('Эпилепсия (с 2010, ремиссия с 2016)');
    expect(conditionNote(m, '@epilepsy', 'kk')).toBe('2010 жылдан, 2016 жылдан ремиссия');
    m = { ...m, course: withCourse(m, '@breast-cancer', { status: 'cured', year: 2014 }) };
    expect([isCured(m, '@breast-cancer'), conditionText(m, '@breast-cancer', 'ru')]).toEqual([true, 'Рак молочной железы (с 2012, вылечено в 2014)']);
    expect(conditionNote(m, '@breast-cancer', 'kk')).toBe('2012 жылдан, 2014 жылы емделді');
    expect(withCourse(withCourse(m, '@breast-cancer', undefined) ? { course: withCourse(m, '@breast-cancer', undefined) } : {}, '@epilepsy', undefined)).toBeUndefined();
  });
  it('offers only course statuses that fit the condition', () => {
    expect(coursesFor('@diabetes2')).not.toContain('cured'); // chronic: lifelong
    expect(coursesFor('@epilepsy')).toEqual(['controlled', 'flare', 'remission']);
    expect(coursesFor('@breast-cancer')).toEqual(['treatment', 'remission', 'relapse', 'cured']);
    expect(coursesFor('@tuberculosis')).toContain('cured');
    expect(coursesFor('@stroke')).toEqual([]);
    expect(coursesFor('@huntington')).toEqual([]);
    expect(coursesFor('Мигрень с аурой')).toHaveLength(6); // the user's own wording: any
  });
  it('keeps every catalog id that older trees may refer to, and labels in both languages', () => {
    for (const id of ['@diabetes2', '@hypertension', '@cystic-fibrosis', '@pku', '@huntington', '@hemophilia', '@breast-cancer', '@epilepsy']) expect(CONDITIONS[id]).toBeDefined();
    for (const [id, c] of Object.entries(CONDITIONS)) { expect(id).toMatch(/^@[a-z0-9-]+$/); expect(c.ru && c.kk).toBeTruthy(); }
    const labels = Object.values(CONDITIONS).flatMap(c => [c.ru.toLocaleLowerCase(), c.kk.toLocaleLowerCase()]);
    expect(new Set(Object.values(CONDITIONS).map(c => c.ru)).size).toBe(Object.keys(CONDITIONS).length);
    expect(labels.length).toBeGreaterThan(100);
  });
  it('round-trips through storage and rejects broken records', () => {
    const data = createFamily('kk', true);
    expect(decodeFamily(JSON.stringify(data))).toEqual(data);
    const broken = (patch: (d: ReturnType<typeof createFamily>) => unknown) => { const d = structuredClone(data); return decodeFamily(JSON.stringify(patch(d) ?? d)); };
    expect(broken(d => { d.trees.a[0].parents = ['missing']; })).toBeNull();
    expect(broken(d => { d.trees.a[2].me = false; })).toBeNull();
    expect(broken(d => { d.trees.b[0].sex = 'x' as never; })).toBeNull();
    expect(broken(d => { d.ga = 'AB' as never; })).toBeNull();
    expect(broken(d => { d.trees.a[0].age = '1000'; })).toBeNull();
    expect(broken(d => { d.trees.a[0].spouses = [{ id: 'nobody', status: 'married' }]; })).toBeNull();
    expect(broken(d => { d.trees.a[0].spouses = [{ id: 'a2', status: 'engaged' as never }]; })).toBeNull();
    expect(broken(d => { d.trees.a[0].deceased = 'yes' as never; })).toBeNull();
    expect(broken(d => { d.trees.a[0].diagnosed = { '@epilepsy': 2015 }; })).toBeNull(); // year for a condition not recorded
    expect(broken(d => { d.trees.a[0].diagnosed = { '@hypertension': 1850 }; })).toBeNull();
    expect(broken(d => { d.trees.a[0].diagnosed = { '@hypertension': 2003 }; })?.trees.a[0].diagnosed).toEqual({ '@hypertension': 2003 });
    expect(broken(d => { d.trees.a[1].course = { '@epilepsy': { status: 'cured' } }; })).toBeNull(); // course for a condition not recorded
    expect(broken(d => { d.trees.a[1].course = { '@breast-cancer': { status: 'healed' as never } }; })).toBeNull();
    expect(broken(d => { d.trees.a[1].course = { '@breast-cancer': { status: 'cured', year: 1700 } }; })).toBeNull();
    expect(broken(d => { d.trees.a[1].course = { '@breast-cancer': { status: 'relapse', year: 2010 } }; })).not.toBeNull(); // before diagnosis: warned in the form, still readable
    // Trees saved with the old "cured" checkbox keep the answer.
    const old = (resolved: unknown) => broken(d => { delete d.trees.a[1].course; (d.trees.a[1] as Record<string, unknown>).resolved = resolved; });
    expect(old({ '@breast-cancer': 2014 })?.trees.a[1]).toMatchObject({ course: { '@breast-cancer': { status: 'cured', year: 2014 } } });
    expect(old({ '@breast-cancer': null })?.trees.a[1].course).toEqual({ '@breast-cancer': { status: 'cured' } });
    expect(old({ '@breast-cancer': null })?.trees.a[1]).not.toHaveProperty('resolved');
    expect(old({ '@epilepsy': 2014 })).toBeNull();
    // Own wording that is now in the catalog moves to the catalog id, with its years.
    const typed = broken(d => { d.trees.a[0].conditions = ['мигрень', 'Поллиноз']; d.trees.a[0].diagnosed = { 'мигрень': 2001 }; d.trees.a[0].course = { 'мигрень': { status: 'remission' } }; });
    expect(typed?.trees.a[0]).toMatchObject({ conditions: ['@migraine', 'Поллиноз'], diagnosed: { '@migraine': 2001 }, course: { '@migraine': { status: 'remission' } } });
    const legacy = structuredClone(data); delete legacy.trees.a[0].diagnosed;
    expect(decodeFamily(JSON.stringify(legacy))).not.toBeNull(); // trees saved before years existed still load
    expect(decodeFamily('{not json')).toBeNull();
  });
});

describe('tree picture as PDF', () => {
  it('wraps a JPEG in a one-page PDF with a correct cross-reference table', async () => {
    const { jpegToPdf } = await import('./treeExport');
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = jpegToPdf(jpeg, 1200, 800), raw = new TextDecoder('latin1').decode(pdf);
    expect(raw.startsWith('%PDF-1.4')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(raw).toContain('/MediaBox [0 0 842 595]'); // wide picture — landscape page
    expect(raw).toContain('/Width 1200 /Height 800');
    expect(raw).toContain('/Length 7 >>');
    const offsets = [...raw.matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]));
    offsets.forEach((o, i) => expect(raw.startsWith(`${i + 1} 0 obj\n`, o)).toBe(true));
    expect(Number(raw.match(/startxref\n(\d+)/)![1])).toBe(raw.indexOf('xref\n'));
    expect(new TextDecoder('latin1').decode(jpegToPdf(jpeg, 600, 900))).toContain('/MediaBox [0 0 595 842]');
  });
});

describe('second parent of a new child', () => {
  const ids = () => { let n = 0; return () => `n${++n}`; };
  const me: Member = { id: 'me', name: 'Я', sex: 'm', age: '', parents: [], conditions: [], me: true };

  it('defaults to a late or former wife when there is no current one', () => {
    for (const status of ['widowed', 'divorced'] as const) {
      const id = ids();
      const wife = addRelative([me], 'me', 'spouse', id, 'ru', { status });
      const other = defaultCoParent(wife.members, 'me');
      expect(other).toBe(wife.selected);
      const child = addRelative(wife.members, 'me', 'son', id, 'ru', { otherParent: other });
      expect(families(child.members)).toEqual([{ parents: ['me', wife.selected].sort(), children: [child.selected] }]);
      expect(defaultCoParent(wife.members, wife.selected)).toBe('me'); // also from her card
    }
  });

  it('prefers the current wife over a former one', () => {
    const id = ids();
    const ex = addRelative([me], 'me', 'spouse', id, 'ru', { status: 'divorced' });
    const now = addRelative(ex.members, 'me', 'spouse', id, 'ru', { status: 'married' });
    expect(defaultCoParent(now.members, 'me')).toBe(now.selected);
  });
});
