import { describe, expect, it } from 'vitest';
import { addRelative, families, FamilyError, layout, plural, punnett, removeMember, risk, validParents, type Member } from './engine';
import { conditionKey, conditionLabel, createFamily, decodeFamily } from './model';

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
    expect(conditionKey('  @Мигрень ')).toBe('Мигрень');
    expect(conditionLabel('Мигрень', 'kk')).toBe('Мигрень');
  });
  it('a new tree has no invented diagnoses; the demo is marked as example data', () => {
    expect(createFamily('ru').trees.a.flatMap(m => m.conditions)).toEqual([]);
    expect(createFamily('ru', true).trees.a.flatMap(m => m.conditions)).toEqual(['@hypertension']);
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
    expect(decodeFamily('{not json')).toBeNull();
  });
});
