export type Language = 'ru' | 'kk';
export type Answer = 'unanswered' | 'yes' | 'no' | 'unknown';
export type DetailAnswer = { answer: Answer; details: string };
export type Answers = {
  birthYear: string;
  sex: '' | 'female' | 'male' | 'unknown';
  concern: string;
  onset: string;
  progression: '' | 'better' | 'same' | 'worse' | 'unknown';
  severity: string;
  context: string;
  conditions: DetailAnswer;
  surgeries: DetailAnswer;
  family: DetailAnswer;
  medications: DetailAnswer;
  allergies: DetailAnswer;
  smoking: DetailAnswer;
  alcohol: DetailAnswer;
  sleep: string;
  activity: '' | 'low' | 'moderate' | 'high' | 'unknown';
};
export type Intake = {
  id: string;
  patientId: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  confirmedRevision: number | null;
  completedAt: string | null;
  furthestStep: number;
  answers: Answers;
};
export type Workspace = { version: 1; patientId: string; records: Intake[]; activeId: string | null };

export const steps = [
  ['О вас', 'Сіз туралы'],
  ['Что беспокоит', 'Не мазалайды'],
  ['История здоровья', 'Денсаулық тарихы'],
  ['Лекарства и аллергии', 'Дәрілер мен аллергия'],
  ['Образ жизни', 'Өмір салты'],
  ['Проверка ответов', 'Жауаптарды тексеру'],
] as const;

export const text = (lang: Language, ru: string, kk: string) => lang === 'ru' ? ru : kk;
const emptyDetail = (): DetailAnswer => ({ answer: 'unanswered', details: '' });
export function emptyAnswers(): Answers {
  return {
    birthYear: '', sex: '', concern: '', onset: '', progression: '', severity: '', context: '',
    conditions: emptyDetail(), surgeries: emptyDetail(), family: emptyDetail(),
    medications: emptyDetail(), allergies: emptyDetail(), smoking: emptyDetail(), alcohol: emptyDetail(),
    sleep: '', activity: '',
  };
}
export function createWorkspace(): Workspace {
  return { version: 1, patientId: crypto.randomUUID(), records: [], activeId: null };
}
export function createIntake(patientId: string): Intake {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), patientId, createdAt: now, updatedAt: now, revision: 0,
    confirmedRevision: null, completedAt: null, furthestStep: 0, answers: emptyAnswers() };
}
export function updateAnswers(intake: Intake, patch: Partial<Answers>): Intake {
  return { ...intake, answers: { ...intake.answers, ...patch }, revision: intake.revision + 1,
    updatedAt: new Date().toISOString(), completedAt: null, confirmedRevision: null };
}
export function validateStep(answers: Answers, step: number, lang: Language): string | null {
  const year = Number(answers.birthYear);
  if (step === 0 && answers.birthYear && (!/^\d{4}$/.test(answers.birthYear) || year < 1900 || year > new Date().getFullYear() - 18)) {
    return text(lang, 'Укажите год рождения из 4 цифр. Анкета предназначена для взрослых от 18 лет.', 'Туған жылды 4 санмен енгізіңіз. Сауалнама 18 жастан асқан ересектерге арналған.');
  }
  if (step === 1 && answers.concern.trim().length < 5) {
    return text(lang, 'Кратко опишите причину обращения — хотя бы 5 символов.', 'Жүгіну себебін қысқаша жазыңыз — кемінде 5 таңба.');
  }
  if (step === 4 && answers.sleep && (!Number.isFinite(Number(answers.sleep)) || Number(answers.sleep) < 0 || Number(answers.sleep) > 24)) {
    return text(lang, 'Укажите длительность сна от 0 до 24 часов или оставьте поле пустым.', 'Ұйқы ұзақтығын 0–24 сағат аралығында көрсетіңіз немесе бос қалдырыңыз.');
  }
  return null;
}
export function createDemo(): Intake {
  const r = createIntake(crypto.randomUUID());
  r.answers = { ...emptyAnswers(), birthYear: '1988', sex: 'male',
    concern: 'Быстро устаю в течение дня, особенно после обеда.',
    onset: 'Около трёх недель назад', progression: 'same', severity: '4',
    context: 'После короткого сна усталость сильнее. В выходные чувствую себя лучше.',
    conditions: { answer: 'yes', details: 'Гипертония, со слов пациента с 2022 года.' },
    surgeries: { answer: 'no', details: '' }, family: { answer: 'unknown', details: '' },
    medications: { answer: 'yes', details: 'Лизиноприл 10 мг утром, по назначению врача.' },
    allergies: { answer: 'unknown', details: '' }, smoking: { answer: 'no', details: '' },
    alcohol: { answer: 'yes', details: 'Примерно 1–2 раза в месяц.' }, sleep: '6', activity: 'low' };
  r.furthestStep = 5; r.confirmedRevision = r.revision; r.completedAt = r.updatedAt;
  return r;
}
export function formatDate(date: string, lang: Language, withTime = false) {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'kk-KZ', {
    day: 'numeric', month: lang === 'kk' ? '2-digit' : 'long', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } as const : {}),
  }).format(new Date(date));
}
