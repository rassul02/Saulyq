import { addDays, createDiary, dateRange, emptyDay, localDate } from './model';
import { dishes, portion } from './catalog';
export function createDiaryDemo() {
  const d = createDiary();
  d.visit = {
    concern: 'Быстро устаю в течение дня.', onset: 'Около трёх недель назад',
    progression: 'same', context: 'После короткого сна усталость сильнее. После отдыха становится легче.',
  };
  d.profile = { ...d.profile, birthDate: '1984-05-20', sex: 'male', height: '178', weight: '87', waist: '96', activity: '1.375', diet: 'mixed', meals: '3', fastfood: '2', vegetables: '2', sugary: '1',
    conditions: { answer: 'yes', details: 'Гипертония, со слов пациента.' }, medications: { answer: 'unknown', details: '' }, allergies: { answer: 'unknown', details: '' }, family: { answer: 'yes', details: 'У отца гипертония.' },
    smoking: 'current', kinds: ['cigarettes'], cigarettes: '12', startAge: '22', audit: [2, 0, 1], bed: '23:30', wake: '07:00', snore: 'unknown', sleepy: 'no' };
  d.profileCompletedAt = new Date().toISOString(); d.profileStep = 5;
  dateRange(localDate(), 14).forEach((date, i) => {
    const day = emptyDay();
    day.meals = [portion(dishes[17], 250, 'ru'), portion(dishes[0], 300, 'ru'), portion(dishes[16], 350, 'ru'), portion(dishes[20], 150, 'ru')];
    day.foodComplete = i !== 3 && i !== 13;
    day.cigarettes = 12 - Math.floor(i / 5); day.sessions = 0; day.nicotineComplete = i !== 5 && i !== 13;
    day.alcoholComplete = i !== 8 && i !== 13;
    if (i === 4 || i === 11) day.drinks = [{ id: crypto.randomUUID(), name: 'Пиво', ml: 500, abv: 5 }];
    if (i !== 6 && i !== 12) { day.bed = i % 3 === 0 ? '00:15' : '23:30'; day.wake = '07:00'; day.quality = 3 + i % 2; }
    if (i === 13) day.meals = day.meals.slice(0, 1);
    d.days[date] = day;
  });
  d.weights = [{ date: addDays(localDate(), -13), kg: 87.5 }, { date: addDays(localDate(), -6), kg: 87 }];
  d.goal = { metric: 'sleep', target: 7.5, from: addDays(localDate(), -2) };
  return d;
}
