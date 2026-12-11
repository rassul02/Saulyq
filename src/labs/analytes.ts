import type { Language } from '../diary/model';

/**
 * Biochemistry panel. Codes and plausible bounds must match ANALYTES in backend/saulyq/routes/care.py.
 * Reference ranges are typical adult values in SI units; labs and sex change them, so they are a guide, not a verdict.
 */
export type Analyte = { code: string; ru: string; kk: string; unit: Record<Language, string>; low?: number; high?: number; group: AnalyteGroup };
export type AnalyteGroup = 'sugar' | 'lipids' | 'liver' | 'kidney' | 'protein' | 'minerals';

const MMOL = { ru: 'ммоль/л', kk: 'ммоль/л' }, UMOL = { ru: 'мкмоль/л', kk: 'мкмоль/л' }, UL = { ru: 'Ед/л', kk: 'Б/л' }, GL = { ru: 'г/л', kk: 'г/л' };
const a = (group: AnalyteGroup, code: string, ru: string, kk: string, unit: Record<Language, string>, low?: number, high?: number): Analyte => ({ code, ru, kk, unit, low, high, group });

export const ANALYTES: Analyte[] = [
  a('sugar', 'glucose', 'Глюкоза', 'Глюкоза', MMOL, 3.9, 6.1),
  a('sugar', 'hba1c', 'Гликированный гемоглобин (HbA1c)', 'Гликирленген гемоглобин (HbA1c)', { ru: '%', kk: '%' }, 4, 6),
  a('lipids', 'cholesterol', 'Общий холестерин', 'Жалпы холестерин', MMOL, undefined, 5.2),
  a('lipids', 'ldl', 'ЛПНП («плохой» холестерин)', 'ТТЛП («жаман» холестерин)', MMOL, undefined, 3),
  a('lipids', 'hdl', 'ЛПВП («хороший» холестерин)', 'ЖТЛП («жақсы» холестерин)', MMOL, 1),
  a('lipids', 'triglycerides', 'Триглицериды', 'Триглицеридтер', MMOL, undefined, 1.7),
  a('liver', 'alt', 'АЛТ', 'АЛТ', UL, undefined, 40),
  a('liver', 'ast', 'АСТ', 'АСТ', UL, undefined, 40),
  a('liver', 'ggt', 'ГГТ', 'ГГТ', UL, undefined, 55),
  a('liver', 'alp', 'Щелочная фосфатаза', 'Сілтілі фосфатаза', UL, 30, 120),
  a('liver', 'bilirubin', 'Билирубин общий', 'Жалпы билирубин', UMOL, 3.4, 20.5),
  a('kidney', 'creatinine', 'Креатинин', 'Креатинин', UMOL, 53, 115),
  a('kidney', 'urea', 'Мочевина', 'Несепнәр', MMOL, 2.5, 8.3),
  a('kidney', 'uric_acid', 'Мочевая кислота', 'Несеп қышқылы', UMOL, 142, 416),
  a('protein', 'protein', 'Общий белок', 'Жалпы ақуыз', GL, 64, 83),
  a('protein', 'albumin', 'Альбумин', 'Альбумин', GL, 35, 52),
  a('protein', 'crp', 'С-реактивный белок', 'С-реактивті ақуыз', { ru: 'мг/л', kk: 'мг/л' }, undefined, 5),
  a('minerals', 'potassium', 'Калий', 'Калий', MMOL, 3.5, 5.1),
  a('minerals', 'sodium', 'Натрий', 'Натрий', MMOL, 136, 145),
  a('minerals', 'iron', 'Железо', 'Темір', UMOL, 9, 31.3),
];
export const ANALYTE_GROUPS: Record<AnalyteGroup, Record<Language, string>> = {
  sugar: { ru: 'Углеводный обмен', kk: 'Көмірсу алмасуы' },
  lipids: { ru: 'Липиды', kk: 'Липидтер' },
  liver: { ru: 'Печень', kk: 'Бауыр' },
  kidney: { ru: 'Почки', kk: 'Бүйрек' },
  protein: { ru: 'Белки и воспаление', kk: 'Ақуыздар және қабыну' },
  minerals: { ru: 'Электролиты и железо', kk: 'Электролиттер және темір' },
};
export const analyte = (code: string) => ANALYTES.find(x => x.code === code);

/** 'low' | 'high' when outside the reference range, '' otherwise or when there is no range. */
export function flag(code: string, value: number): 'low' | 'high' | '' {
  const x = analyte(code);
  if (!x) return '';
  if (x.low !== undefined && value < x.low) return 'low';
  if (x.high !== undefined && value > x.high) return 'high';
  return '';
}
const num = (v: number, lang: Language) => v.toLocaleString(lang === 'kk' ? 'kk-KZ' : 'ru-RU', { maximumFractionDigits: 2 });
/** "3,9–6,1", "до 5,2", "от 1" */
export function reference(x: Analyte, lang: Language) {
  if (x.low !== undefined && x.high !== undefined) return `${num(x.low, lang)}–${num(x.high, lang)}`;
  if (x.high !== undefined) return lang === 'ru' ? `до ${num(x.high, lang)}` : `${num(x.high, lang)} дейін`;
  if (x.low !== undefined) return lang === 'ru' ? `от ${num(x.low, lang)}` : `${num(x.low, lang)} бастап`;
  return '';
}
export const formatValue = num;
/** "5,4" or "5.4" → 5.4; null for anything that is not a plain number. */
export function parseValue(raw: string): number | null {
  const s = raw.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
