type Names = { ru: string; kk: string };

const lab = (ru: string, kk: string, unit: string, ...aliases: string[]) => ({
  ru, kk, unit, aliases: [ru, kk, ...aliases],
});

export const labs = {
  hemoglobin: lab('Гемоглобин', 'Гемоглобин', 'г/л', 'HGB', 'Hb'),
  erythrocytes: lab('Эритроциты', 'Эритроциттер', '×10¹²/л', 'RBC'),
  leukocytes: lab('Лейкоциты', 'Лейкоциттер', '×10⁹/л', 'WBC'),
  platelets: lab('Тромбоциты', 'Тромбоциттер', '×10⁹/л', 'PLT'),
  hematocrit: lab('Гематокрит', 'Гематокрит', '%', 'HCT'),
  mcv: lab('Средний объём эритроцита', 'Эритроциттің орташа көлемі', 'фл', 'MCV'),
  mch: lab('Среднее содержание гемоглобина в эритроците', 'Эритроциттегі гемоглобиннің орташа мөлшері', 'пг', 'MCH'),
  cholesterol: lab('Общий холестерин', 'Жалпы холестерин', 'ммоль/л', 'Холестерин', 'TC'),
  hdl: lab('Холестерин ЛПВП', 'ЖТЛП холестерині', 'ммоль/л', 'ЛПВП', 'HDL', 'HDL-C', 'ХС ЛПВП'),
  ldl: lab('Холестерин ЛПНП', 'ТТЛП холестерині', 'ммоль/л', 'ЛПНП', 'LDL', 'LDL-C', 'ХС ЛПНП'),
  triglycerides: lab('Триглицериды', 'Триглицеридтер', 'ммоль/л', 'TG'),
  ferritin: lab('Ферритин', 'Ферритин', 'нг/мл'),
  iron: lab('Сывороточное железо', 'Сарысулық темір', 'мкмоль/л', 'Железо'),
  transferrin: lab('Трансферрин', 'Трансферрин', 'г/л'),
  saturation: lab('Насыщение трансферрина', 'Трансферриннің қанығуы', '%', 'Процент(%) насыщения трансферрина'),
} satisfies Record<string, Names & { unit: string; aliases: string[] }>;

export type LabId = keyof typeof labs;
export type LabValues = Partial<Record<LabId, string>>;
export type LabReport = { id: string; date: string; values: LabValues; source: 'manual' | 'pdf' | 'demo' };

export const panels = [
  { id: 'cbc', ru: 'Общий анализ крови', kk: 'Жалпы қан талдауы', shortRu: 'ОАК', shortKk: 'ЖҚТ', fields: ['hemoglobin', 'erythrocytes', 'leukocytes', 'platelets', 'hematocrit', 'mcv', 'mch'] },
  { id: 'lipids', ru: 'Липидограмма', kk: 'Липидограмма', shortRu: 'Липидограмма', shortKk: 'Липидограмма', fields: ['cholesterol', 'hdl', 'ldl', 'triglycerides'] },
  { id: 'anemia', ru: 'Обследование при анемии', kk: 'Анемия кезіндегі тексеру', shortRu: 'Анемия', shortKk: 'Анемия', fields: ['hemoglobin', 'mcv', 'ferritin', 'iron', 'transferrin', 'saturation'] },
] as const satisfies ReadonlyArray<Names & { id: string; shortRu: string; shortKk: string; fields: readonly LabId[] }>;

export const labIds = Object.keys(labs) as LabId[];

export function isLabValue(value: string) {
  return /^\d{1,8}(?:[.,]\d{1,8})?$/.test(value.trim());
}

const exampleLines = [
  'Гемоглобин 137 г/л',
  'MCV 88 фл',
  'Холестерин 5,64 ммоль/л',
  'Холестерин ЛПВП 1,41 ммоль/л',
  'Холестерин ЛПНП 3,52 ммоль/л',
  'Триглицериды 1,56 ммоль/л',
  'Ферритин 52,8 нг/мл',
  'Железо 15,2 мкмоль/л',
];

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

const aliases = labIds.flatMap(id => labs[id].aliases.map(alias => ({ id, label: normalize(alias) })))
  .sort((a, b) => b.label.length - a.label.length);

function unitKey(unit: string) {
  return normalize(unit)
    .replace(/\s/g, '')
    .replace(/\^/g, '')
    .replace(/^[×x*]/, '')
    .replace('μmol/l', 'мкмоль/л')
    .replace('mmol/l', 'ммоль/л')
    .replace('ng/ml', 'нг/мл')
    .replace('g/l', 'г/л')
    .replace('fl', 'фл')
    .replace('pg', 'пг')
    .replace(/(10(?:9|12))\/l$/, '$1/л');
}

export function extractLabValues(lines: string[]) {
  const values: LabValues = {};
  const omitted = new Set<LabId>();
  for (const line of lines) {
    const row = normalize(line).replace(/^(?:[*↑↓]\s*|\d+[.)]?\s+)*/, '');
    const matched = aliases.find(({ label }) => row.startsWith(label) && /^[ :]/.test(row.slice(label.length)));
    if (!matched) continue;
    const { id, label } = matched;
    // Only accept a result immediately after its label, with an explicit compatible unit.
    const result = row.slice(label.length).match(/^[:\s]+(\d{1,8}(?:[.,]\d{1,8})?)\s*[*↑↓]?\s*((?:[×x*]\s*)?10\^?(?:9|12)\s*\/\s*[лl]|[%\p{L}]+(?:\s*\/\s*\p{L}+)?)\s*(?=$|\d|[-–]|\s)/u);
    if (!result || unitKey(result[2]) !== unitKey(labs[id].unit)) {
      omitted.add(id);
      continue;
    }
    if (values[id] && Number(values[id].replace(',', '.')) !== Number(result[1].replace(',', '.'))) {
      omitted.add(id);
    } else {
      values[id] = result[1];
    }
  }
  for (const id of omitted) delete values[id];
  return { values, omitted: [...omitted] };
}

export const demoLabValues = () => extractLabValues(exampleLines).values;
