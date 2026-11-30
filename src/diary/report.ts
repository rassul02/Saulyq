import { localDate, number, parseDate, text, type DetailAnswer, type Diary, type Language } from './model';
import { metrics, observations, sources, statistics } from './metrics';
import { visitProgressions } from './visit';

export function hasReportCoverage(s: ReturnType<typeof statistics>) {
  return s.foodDays + s.cigaretteDays + s.alcoholDays + s.sleepDays > 0;
}

export function reportDate(lang: Language, end: string, start?: string) {
  const format = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'kk-KZ', { dateStyle: 'long' });
  return start ? format.formatRange(parseDate(start), parseDate(end)) : format.format(parseDate(end));
}
export function reportSections(d: Diary, lang: Language, end = localDate()) {
  const t = (ru: string, kk: string) => text(lang, ru, kk), m = metrics(d, end), s = statistics(d, 30, end), week = statistics(d, 7, end), p = d.profile;
  const missing = t('Не указано', 'Көрсетілмеген');
  const detail = (v: DetailAnswer) => v.answer === 'no' ? t('Нет, со слов пациента', 'Пациенттің айтуынша, жоқ') : v.answer === 'unknown' ? t('Не знаю', 'Білмеймін') : v.answer === 'unanswered' ? missing : v.details || t('Да, без уточнения', 'Иә, нақтылаусыз');
  const coverage = (value: number | null, days: number, unit: string) => value === null ? t('Нет завершённых записей', 'Аяқталған жазбалар жоқ') : `${number(value, lang)} ${unit} · ${days}/30 ${t('дней', 'күн')}`;
  const sections = [
    { hasData: !!(p.birthDate || p.sex || p.height || p.waist || m.weight !== null || [p.conditions, p.medications, p.allergies, p.family].some(answer => answer.answer !== 'unanswered')),
      title: t('Профиль и здоровье', 'Профиль мен денсаулық'), rows: [
      [t('Дата рождения', 'Туған күні'), p.birthDate || missing], [t('Пол', 'Жынысы'), p.sex === 'male' ? t('Мужской', 'Ер') : p.sex === 'female' ? t('Женский', 'Әйел') : missing],
      [t('Рост / вес / талия', 'Бой / салмақ / бел'), `${p.height || '—'} ${t('см', 'см')} / ${number(m.weight, lang)} ${t('кг', 'кг')} / ${p.waist || '—'} ${t('см', 'см')}`], ['ИМТ', number(m.bmi, lang)],
      [t('Хронические заболевания', 'Созылмалы аурулар'), detail(p.conditions)], [t('Лекарства', 'Дәрілер'), detail(p.medications)], [t('Аллергии', 'Аллергия'), detail(p.allergies)], [t('Семейный анамнез', 'Отбасылық анамнез'), detail(p.family)],
    ] },
    { hasData: s.foodDays > 0 || m.tdee !== null, title: t('Питание', 'Тамақтану'), rows: [
      [t('Средняя записанная калорийность', 'Жазылған орташа калория'), coverage(s.food, s.foodDays, t('ккал/день', 'ккал/күн'))],
      [t('Расчётная потребность', 'Есептік қажеттілік'), m.tdee === null ? t('Недостаточно данных профиля', 'Профиль деректері жеткіліксіз') : `${number(m.tdee, lang)} ${t('ккал/день, приблизительно', 'ккал/күн, шамамен')}`],
      [t('Белки / жиры / углеводы', 'Ақуыз / май / көмірсу'), s.macros ? `${number(s.macros.protein, lang)} / ${number(s.macros.fat, lang)} / ${number(s.macros.carbs, lang)} ${t('г/день; дней с полными БЖУ:', 'г/күн; толық БЖУ бар күндер:')} ${s.macros.days}` : t('Нет полных данных БЖУ', 'Толық БЖУ деректері жоқ')],
    ] },
    { hasData: !!p.smoking || s.cigaretteDays > 0 || s.sessionDays > 0, title: t('Никотин', 'Никотин'), rows: [
      [t('Статус по анкете', 'Сауалнамадағы мәртебе'), p.smoking === 'never' ? t('Никогда не курил(а)', 'Ешқашан шекпеген') : p.smoking === 'former' ? t('Курение в прошлом', 'Бұрын темекі шеккен') : p.smoking === 'current' ? t('Курит сейчас', 'Қазір шегеді') : missing],
      [t('Пачко-лет, по анкете', 'Қорап-жыл, сауалнама бойынша'), number(m.packYears, lang)],
      [t('Сигарет в день', 'Күніне темекі'), coverage(s.cigarettes, s.cigaretteDays, '')], [t('Других сессий в день', 'Күніне басқа сессиялар'), coverage(s.sessions, s.sessionDays, '')],
    ] },
    { hasData: m.audit !== null || s.alcoholDays > 0, title: t('Алкоголь', 'Алкоголь'), rows: [
      ['AUDIT-C', m.audit === null ? t('Не все ответы заполнены', 'Барлық жауаптар толтырылмаған') : `${m.audit}/12${m.auditThreshold === null ? '' : t(', порог ', ', шек ') + m.auditThreshold}`],
      [t('Этанол за последние 7 дней', 'Соңғы 7 күндегі этанол'), week.alcoholDays ? `${number(week.alcohol, lang)} ${t('г, подтверждено дней:', 'г, расталған күндер:')} ${week.alcoholDays}/7` : t('Нет подтверждённых дней (0/7)', 'Расталған күндер жоқ (0/7)')],
      [t('За выбранные 30 дней', 'Таңдалған 30 күнде'), s.alcoholDays ? `${number(s.alcohol / 10, lang)} ${t('доз по 10 г, подтверждено дней:', '10 г дозалар, расталған күндер:')} ${s.alcoholDays}/30` : t('Нет подтверждённых дней (0/30)', 'Расталған күндер жоқ (0/30)')],
    ] },
    { hasData: !!(p.bed || p.wake) || s.sleepDays > 0, title: t('Сон', 'Ұйқы'), rows: [
      [t('Интервал от отбоя до подъёма', 'Жатудан тұруға дейінгі аралық'), coverage(s.sleep, s.sleepDays, t('ч/ночь', 'сағ/түн'))], [t('Среднее качество, 1–5', 'Орташа сапа, 1–5'), number(s.quality, lang)],
      [t('Обычный режим по анкете', 'Сауалнамадағы әдеттегі режим'), `${p.bed || '—'} – ${p.wake || '—'}`],
      [t('Разброс времени отбоя', 'Жату уақытының ауытқуы'), s.bedDeviation === null ? t('Нужно минимум 3 ночи', 'Кемінде 3 түн қажет') : `±${number(s.bedDeviation, lang, 0)} ${t('мин', 'мин')}`],
    ] },
  ];
  if (!d.visit) return sections;

  const { concern, onset, progression, context } = d.visit;
  return [
    { title: t('Причина обращения', 'Жүгіну себебі'), rows: [
      [t('Со слов пациента', 'Пациенттің айтуынша'), concern],
      ...(onset ? [[t('Когда началось', 'Қашан басталды'), onset]] : []),
      ...(progression ? [[t('Как меняется состояние', 'Жағдай қалай өзгеріп жатыр'), visitProgressions[progression][lang]]] : []),
      ...(context ? [[t('Что усиливает или облегчает', 'Не күшейтеді немесе жеңілдетеді'), context]] : []),
    ] },
    ...sections.filter(section => section.hasData),
  ];
}
export function diaryReportText(d: Diary, lang: Language, demo = false, end = localDate()): string {
  const t = (ru: string, kk: string) => text(lang, ru, kk), s = statistics(d, 30, end);
  const sections = reportSections(d, lang, end);
  const showRules = !d.visit || sections.length > 1;
  const showRange = !d.visit || hasReportCoverage(s);
  return [d.visit ? t('Саулық — сводка перед приёмом', 'Саулық — қабылдау алдындағы мәлімет') : t('Саулық — анамнез образа жизни', 'Саулық — өмір салты анамнезі'),
    ...(demo ? [t('ВЫМЫШЛЕННЫЙ ПРИМЕР', 'ОЙДАН ШЫҒАРЫЛҒАН МЫСАЛ')] : []),
    reportDate(lang, end, showRange ? s.dates[0] : undefined),
    t('Источник: записи пациента. Врачом не проверено.', 'Дереккөз: пациент жазбалары. Дәрігер тексермеген.'),
    d.confirmed?.revision === d.revision && localDate(new Date(d.confirmed.at)) === end ? t('Пациент проверил текущую версию.', 'Пациент ағымдағы нұсқаны тексерді.') : t('Текущая версия ещё не подтверждена пациентом.', 'Ағымдағы нұсқа пациентпен әлі расталмаған.'),
    ...sections.flatMap(s => ['', s.title, ...s.rows.map(([label, value]) => `${label}: ${value}`)]),
    ...(showRules ? [
    '', t('Предварительные наблюдения', 'Алдын ала бақылаулар'),
    ...observations(d, lang, end).map(o => `${o.title}: ${o.detail} (${o.source})`),
    '', t('Правила: ИМТ — общие ориентиры для взрослых; AUDIT-C — 4 для мужчин и 3 для женщин, при неизвестном поле порог не применяется. Для сна — ориентир 7 часов; для алкоголя — 100 г/7 дней. Калории: +20% к расчётной потребности при минимум 3 завершённых днях — черновое правило ТЗ. Источники:', 'Ережелер: ДСИ — ересектерге арналған жалпы бағдар; AUDIT-C — ерлерге 4, әйелдерге 3, жыныс белгісіз болса шек қолданылмайды. Ұйқы — 7 сағат; алкоголь — 100 г/7 күн. Калория: кемінде 3 аяқталған күнде +20% — ТЗ-ның алдын ала ережесі. Дереккөздер:'),
    ...sources.map(s => `${s.title}: ${s.url}`),
    '', t('Средние рассчитаны по завершённым записям. Пропуски не считаются нулями. Пищевая ценность приблизительная. Время в постели не равно фактическому сну. Пороги требуют проверки врачом для целевой аудитории. SCORE2 не рассчитывается. Сводка составлена без ИИ, не является диагнозом или назначением лечения.', 'Орташа мәндер аяқталған жазбалардан есептелген. Бос күндер нөл болып саналмайды. Тағам құндылығы шамамен. Төсекте жатқан уақыт нақты ұйқыға тең емес. Шектерді дәрігер тексеруі керек. SCORE2 есептелмейді. Мәлімет ЖИ-сыз жасалды, диагноз немесе ем тағайындау емес.'),
    ] : []),
  ].join('\n');
}
