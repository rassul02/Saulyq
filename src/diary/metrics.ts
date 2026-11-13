import { ageAt, dateRange, localDate, number, sleepHours, text, validateProfile, type Diary, type DrinkEntry, type Language } from './model';
export const ethanolGrams = (drink: Pick<DrinkEntry, 'ml' | 'abv'>) => drink.ml * drink.abv / 100 * .789;
export const doses = (drink: Pick<DrinkEntry, 'ml' | 'abv'>) => ethanolGrams(drink) / 10;
const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
export function metrics(diary: Diary, end = localDate()) {
  const p = diary.profile, rawAge = ageAt(p.birthDate, end), age = rawAge !== null && rawAge >= 18 && rawAge <= 125 ? rawAge : null;
  const weights = diary.weights.filter(w => w.date <= end).sort((a, b) => a.date.localeCompare(b.date));
  const profileWeight = p.weight && Number.isFinite(+p.weight) && +p.weight >= 30 && +p.weight <= 300 ? +p.weight : null;
  const w = weights.at(-1)?.kg ?? (diary.weights.length === 0 ? profileWeight : null);
  const height = p.height && Number.isFinite(+p.height) && +p.height >= 100 && +p.height <= 230 ? +p.height : null;
  const bmi = w !== null && height !== null ? w / (height / 100) ** 2 : null;
  const tdee = w !== null && height !== null && age !== null && p.activity && ['male', 'female'].includes(p.sex)
    ? Math.round((10 * w + 6.25 * height - 5 * age + (p.sex === 'male' ? 5 : -161)) * +p.activity / 10) * 10 : null;
  const smokingYears = p.startAge && age !== null && ['current', 'former'].includes(p.smoking) && (p.smoking !== 'former' || p.quitAge)
    ? Math.max(0, (p.smoking === 'former' ? +p.quitAge : age) - +p.startAge) : null;
  const packYears = smokingYears !== null && validateProfile(p, 3, end) === null && p.cigarettes !== '' && p.kinds.includes('cigarettes') ? +p.cigarettes / 20 * smokingYears : null;
  const audit = p.audit[0] === 0 ? 0 : p.audit.every(v => v !== null) ? p.audit.reduce<number>((sum, v) => sum + (v ?? 0), 0) : null;
  const auditThreshold = p.sex === 'male' ? 4 : p.sex === 'female' ? 3 : null;
  return { age, weight: w, bmi, tdee, packYears, audit, auditThreshold };
}
export function statistics(diary: Diary, count: number, end = localDate()) {
  const dates = dateRange(end, count);
  const food: number[] = [], cigarettes: number[] = [], sessions: number[] = [], sleep: number[] = [], quality: number[] = [], beds: number[] = [];
  let alcohol = 0, alcoholDays = 0, meals = 0, macroDays = 0, protein = 0, fat = 0, carbs = 0;
  const series = dates.map(date => {
    const d = diary.days[date];
    if (!d) return { date, food: null, cigarettes: null, alcohol: null, sleep: null };
    meals += d.meals.length;
    const kc = d.foodComplete ? d.meals.reduce((sum, m) => sum + m.kcal, 0) : null;
    if (kc !== null) { food.push(kc); if (d.meals.every(m => m.protein !== null && m.fat !== null && m.carbs !== null)) { macroDays++; d.meals.forEach(m => { protein += m.protein!; fat += m.fat!; carbs += m.carbs!; }); } }
    const cg = d.nicotineComplete ? d.cigarettes : null;
    if (cg !== null) cigarettes.push(cg);
    if (d.nicotineComplete && d.sessions !== null) sessions.push(d.sessions);
    const grams = d.alcoholComplete ? d.drinks.reduce((s, d) => s + ethanolGrams(d), 0) : null;
    if (grams !== null) { alcohol += grams; alcoholDays++; }
    const h = sleepHours(d.bed, d.wake);
    if (h !== null) { sleep.push(h); beds.push(+d.bed.slice(0, 2) * 60 + +d.bed.slice(3)); if (d.quality !== null) quality.push(d.quality); }
    return { date, food: kc, cigarettes: cg, alcohol: grams, sleep: h };
  });
  const unwrapped = beds.map(x => { const delta = ((x - beds[0] + 2160) % 1440) - 720; return beds[0] + delta; });
  const mean = average(unwrapped);
  const bedDeviation = beds.length >= 3 && mean !== null ? Math.sqrt(unwrapped.reduce((s, x) => s + (x - mean) ** 2, 0) / beds.length) : null;
  return { count, dates, series, meals, food: average(food), foodDays: food.length, cigarettes: average(cigarettes), cigaretteDays: cigarettes.length,
    sessions: average(sessions), sessionDays: sessions.length, alcohol, alcoholDays, sleep: average(sleep), sleepDays: sleep.length, quality: average(quality), bedDeviation,
    macros: macroDays ? { protein: protein / macroDays, fat: fat / macroDays, carbs: carbs / macroDays, days: macroDays } : null };
}
export const sources = [
  { title: 'ИМТ: NHLBI', url: 'https://www.nhlbi.nih.gov/calculate-your-bmi' },
  { title: 'Сон: CDC', url: 'https://www.cdc.gov/sleep/about/' },
  { title: 'AUDIT-C: VA', url: 'https://www.hepatitis.va.gov/pdf/auditC-card.pdf' },
  { title: 'Алкоголь: ESC 2021', url: 'https://www.escardio.org/static-file/Escardio/Advocacy/Documents/ESC%20CVD%20prevention%20guidelines%20-%20final%20PDF.pdf' },
  { title: 'Миффлин–Сан Жеор, 1990', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
];
export function observations(diary: Diary, lang: Language, end = localDate()) {
  const m = metrics(diary, end), s = statistics(diary, 7, end), p = diary.profile;
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const result: { title: string; detail: string; source: string }[] = [];
  if (m.bmi !== null && (m.bmi >= 25 || m.bmi < 18.5)) result.push({ title: `ИМТ ${number(m.bmi, lang)}`, detail: t('Вне общего справочного диапазона 18,5–24,9. Обсудите интерпретацию с врачом.', 'Жалпы анықтамалық 18,5–24,9 ауқымынан тыс. Дәрігермен талқылаңыз.'), source: sources[0].title });
  if (s.foodDays >= 3 && s.food !== null && m.tdee !== null && s.food > m.tdee * 1.2) result.push({ title: t('Записанная калорийность выше расчётной потребности', 'Жазылған калория есептік қажеттіліктен жоғары'), detail: t('Разница больше 20% по завершённым дням за неделю. Обе величины приблизительные; этот ориентир из ТЗ требует проверки врачом.', 'Аптадағы аяқталған күндер бойынша айырма 20%-дан көп. Екі мән де шамамен; бұл ТЗ бағдары дәрігер тексеруін қажет етеді.'), source: sources[4].title + t(' (формула; +20% — черновое правило)', ' (формула; +20% — алдын ала ереже)') });
  if (p.smoking === 'current') result.push({ title: t('Курение по анкете', 'Сауалнама бойынша темекі шегу'), detail: t('Сообщите врачу о видах никотина и стаже. Пачко-лет относится только к сигаретам.', 'Дәрігерге никотин түрлері мен өтілін айтыңыз. Қорап-жыл тек темекіге қатысты.'), source: t('Ответ пациента', 'Пациент жауабы') });
  if (s.sleepDays >= 3 && s.sleep !== null && s.sleep < 7) result.push({ title: t('Короткий интервал отдыха', 'Қысқа демалыс аралығы'), detail: `${number(s.sleep, lang)} ${t('ч в среднем по', 'сағ орташа,')} ${s.sleepDays} ${t('ночам. Время в постели не равно времени сна.', 'түн бойынша. Төсекте жатқан уақыт ұйқы уақытына тең емес.')}`, source: sources[1].title });
  if (m.audit !== null && m.auditThreshold !== null && m.audit >= m.auditThreshold) result.push({ title: `AUDIT-C: ${m.audit}/12`, detail: t('Результат выше скринингового порога. Это повод обсудить употребление с врачом, не диагноз.', 'Нәтиже скрининг шегінен жоғары. Бұл диагноз емес, дәрігермен талқылауға себеп.'), source: sources[2].title });
  if (s.alcohol > 100) result.push({ title: t('Записано больше 100 г этанола за 7 дней', '7 күнде 100 г-нан көп этанол жазылған'), detail: t('Это выше ориентира ESC 2021. Ориентир не означает безопасную дозу.', 'Бұл ESC 2021 бағдарынан жоғары. Бұл қауіпсіз доза дегенді білдірмейді.'), source: sources[3].title });
  return result;
}
