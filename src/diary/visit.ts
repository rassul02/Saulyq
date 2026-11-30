import type { Answers, Language } from '../domain/intake';

export type VisitAnswers = Pick<Answers, 'concern' | 'onset' | 'progression' | 'context'>;

export const emptyVisit: VisitAnswers = { concern: '', onset: '', progression: '', context: '' };

export const visitLimits = { concern: 2000, onset: 500, context: 2000 } as const;

export const visitProgressions = {
  better: { ru: 'Становится лучше', kk: 'Жақсарып келеді' },
  same: { ru: 'Без изменений', kk: 'Өзгеріссіз' },
  worse: { ru: 'Становится хуже', kk: 'Нашарлап келеді' },
  unknown: { ru: 'Не знаю', kk: 'Білмеймін' },
} satisfies Record<Exclude<VisitAnswers['progression'], ''>, Record<Language, string>>;
