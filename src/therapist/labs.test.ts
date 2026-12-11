import { describe, expect, it } from 'vitest';
import { demoLabValues, extractLabValues, isLabValue, panels } from './labs';

describe('laboratory report extraction', () => {
  it('keeps total, HDL and LDL independent when they share a name', () => {
    expect(extractLabValues([
      'Холестерин 5,64 ммоль/л 3,00 - 6,00',
      'Холестерин ЛПВП 1,41 ммоль/л',
      'Холестерин ЛПНП 3,52 mmol/L',
      'АЛТ 20,1 Ед/л',
    ])).toEqual({ values: { cholesterol: '5,64', hdl: '1,41', ldl: '3,52' }, omitted: [] });
  });

  it('leaves missing markers, unsupported units and conflicting results unfilled', () => {
    expect(extractLabValues([
      'Холестерин ЛПВП 1,41 мг/дл',
      'Ферритин 21,5 нг/мл',
      'Ферритин 52,8 нг/мл',
      'Насыщение трансферрина < 1 %',
    ])).toEqual({ values: {}, omitted: ['hdl', 'ferritin', 'saturation'] });
  });

  it('accepts the same reading in both panels without duplicating the value', () => {
    const { values } = extractLabValues(['* HGB 137 g/L', 'Гемоглобин 137,0 г/л', 'RBC 4,1 × 10^12 / л']);
    expect(values).toEqual({ hemoglobin: '137,0', erythrocytes: '4,1' });
    const [cbc, , anemia] = panels;
    expect(cbc.fields).toContain('hemoglobin');
    expect(anemia.fields).toContain('hemoglobin');
    expect(demoLabValues()).toHaveProperty('hdl', '1,41');
  });

  it('requires a whole numeric value while preserving an explicit zero', () => {
    expect(['0', '1,23', '1.23'].every(isLabValue)).toBe(true);
    expect(['', '1,', '1.2.3', '3 mg', '<3'].some(isLabValue)).toBe(false);
  });
});
