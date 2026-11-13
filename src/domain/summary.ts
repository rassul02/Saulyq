import { text, type Language, type Intake, type DetailAnswer, formatDate } from './intake';

export type SummarySection = { title: string; rows: { label: string; value: string; missing: boolean }[] };
export function buildSummary(intake: Intake, lang: Language): SummarySection[] {
  const a = intake.answers;
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const absent = t('Не указано', 'Көрсетілмеген');
  const unknown = t('Не знаю', 'Білмеймін');
  const row = (label: string, value: string, missing = !value) => ({ label, value: value || absent, missing });
  const detail = (label: string, field: DetailAnswer) => {
    const value = field.answer === 'unanswered' ? absent : field.answer === 'unknown' ? unknown : field.answer === 'no'
      ? t('Нет, со слов пациента', 'Пациенттің айтуынша, жоқ')
      : field.details.trim() || t('Да, без уточнения', 'Иә, нақтылаусыз');
    return row(label, value, field.answer === 'unanswered');
  };
  const progression = { better: t('Становится лучше', 'Жақсарып келеді'), same: t('Без изменений', 'Өзгеріссіз'),
    worse: t('Становится хуже', 'Нашарлап келеді'), unknown };
  const activity = { low: t('В основном сижу', 'Көбіне отырамын'), moderate: t('Регулярно хожу пешком', 'Үнемі жаяу жүремін'),
    high: t('Регулярные тренировки или физический труд', 'Тұрақты жаттығу немесе дене еңбегі'), unknown };
  return [
    { title: t('Общие сведения', 'Жалпы мәліметтер'), rows: [
      row(t('Год рождения', 'Туған жылы'), a.birthYear),
      row(t('Пол', 'Жынысы'), a.sex === 'male' ? t('Мужской', 'Ер') : a.sex === 'female' ? t('Женский', 'Әйел') : a.sex === 'unknown' ? t('Не указан по выбору пациента', 'Пациенттің таңдауы бойынша көрсетілмеген') : ''),
    ] },
    { title: t('Причина обращения', 'Жүгіну себебі'), rows: [
      row(t('Что беспокоит', 'Не мазалайды'), a.concern.trim()), row(t('Когда началось', 'Қашан басталды'), a.onset.trim()),
      row(t('Как меняется состояние', 'Жағдай қалай өзгереді'), a.progression ? progression[a.progression] : ''),
      row(t('Влияние на повседневную жизнь', 'Күнделікті өмірге әсері'), a.severity === 'unknown' ? unknown : a.severity ? `${a.severity} / 10` : ''),
      row(t('Что усиливает или облегчает', 'Не күшейтеді немесе жеңілдетеді'), a.context.trim()),
    ] },
    { title: t('История здоровья', 'Денсаулық тарихы'), rows: [
      detail(t('Хронические заболевания', 'Созылмалы аурулар'), a.conditions),
      detail(t('Операции и госпитализации', 'Операциялар мен ауруханаға жату'), a.surgeries),
      detail(t('Семейный анамнез', 'Отбасылық анамнез'), a.family),
    ] },
    { title: t('Лекарства и аллергии', 'Дәрілер мен аллергия'), rows: [
      detail(t('Принимаемые препараты', 'Қабылдайтын дәрілер'), a.medications),
      detail(t('Аллергии и реакции', 'Аллергия мен реакциялар'), a.allergies),
    ] },
    { title: t('Образ жизни', 'Өмір салты'), rows: [
      detail(t('Курение и никотин', 'Темекі мен никотин'), a.smoking), detail(t('Алкоголь', 'Алкоголь'), a.alcohol),
      row(t('Сон в сутки', 'Тәуліктік ұйқы'), a.sleep ? (Number.isFinite(Number(a.sleep)) ? new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'kk-KZ').format(Number(a.sleep)) : a.sleep) + t(' ч, со слов пациента', ' сағ, пациенттің айтуынша') : ''),
      row(t('Физическая активность', 'Дене белсенділігі'), a.activity ? activity[a.activity] : ''),
    ] },
  ];
}
export const isConfirmed = (intake: Intake) => intake.confirmedRevision === intake.revision && intake.completedAt !== null;
export function summaryText(intake: Intake, lang: Language): string {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return [t('Саулық — сводка перед приёмом', 'Саулық — қабылдау алдындағы мәлімет'),
    t('Обновлено: ', 'Жаңартылды: ') + formatDate(intake.updatedAt, lang, true),
    t('Источник: ответы пациента. Врачом не проверено.', 'Дереккөз: пациенттің жауаптары. Дәрігер тексермеген.'),
    isConfirmed(intake) ? t('Пациент проверил ответы.', 'Пациент жауаптарды тексерді.') : t('Черновик. Пациент ещё не подтвердил ответы.', 'Жоба. Пациент жауаптарды әлі растамаған.'),
    ...buildSummary(intake, lang).flatMap(section => ['', section.title, ...section.rows.map(row => `${row.label}: ${row.value}`)]),
    '', t('Сводка составлена по шаблону без ИИ. Не является диагнозом или назначением лечения.', 'Мәлімет ЖИ-сыз үлгі бойынша жасалды. Диагноз немесе ем тағайындау емес.'),
  ].join('\n');
}
