import { describe, expect, it } from 'vitest';
// @ts-expect-error -- Vite imports the file as text; there are no typings for a .py module
import server from '../../backend/saulyq/routes/care.py?raw';
import { ANALYTES, flag, parseValue, reference } from './analytes';

describe('lab analytes', () => {
  it('match the codes the server accepts', () => {
    const source = server as string;
    const codes = [...source.slice(source.indexOf('ANALYTES')).matchAll(/^ {4}"([a-z0-9_]+)": \(/gm)].map(m => m[1]);
    expect(ANALYTES.map(a => a.code).sort()).toEqual(codes.sort());
  });
  it('flags values outside the reference range', () => {
    expect([flag('glucose', 3.5), flag('glucose', 5.4), flag('glucose', 7.2)]).toEqual(['low', '', 'high']);
    expect([flag('hdl', 0.8), flag('hdl', 2.5), flag('cholesterol', 6)]).toEqual(['low', '', 'high']);
    expect(flag('unknown', 1)).toBe('');
  });
  it('reads numbers typed with a comma or a dot, nothing else', () => {
    expect(['5,4', ' 5.4 ', '12', '5,', '5,4,1', '-1', 'abc', ''].map(parseValue)).toEqual([5.4, 5.4, 12, null, null, null, null, null]);
  });
  it('writes reference ranges in both languages', () => {
    const glucose = ANALYTES.find(a => a.code === 'glucose')!, chol = ANALYTES.find(a => a.code === 'cholesterol')!;
    expect(reference(glucose, 'ru')).toBe('3,9–6,1');
    expect([reference(chol, 'ru'), reference(chol, 'kk')]).toEqual(['до 5,2', '5,2 дейін']);
  });
});
