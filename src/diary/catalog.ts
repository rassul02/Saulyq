import type { FoodEntry, Language } from './model';
export type Dish = { id: string; ru: string; kk: string; grams: number; unit: 'g' | 'ml'; kcal: number; protein: number; fat: number; carbs: number };
// Approximate portions inherited from the teammate's prototype. Not a verified nutrition database.
const rows: [string, string, number, number, number, number, number][] = [
  ['Плов', 'Палау', 300, 540, 18, 24, 62], ['Бешбармак', 'Бешбармақ', 350, 520, 30, 24, 45], ['Баурсаки, 3 шт.', 'Бауырсақ, 3 дана', 90, 300, 6, 12, 42],
  ['Манты, 5 шт.', 'Мәнті, 5 дана', 300, 450, 22, 22, 40], ['Лагман', 'Лағман', 400, 480, 22, 18, 58], ['Куырдак', 'Қуырдақ', 250, 430, 26, 28, 18],
  ['Самса с мясом', 'Етті самса', 120, 320, 11, 18, 28], ['Казы', 'Қазы', 50, 190, 8, 17, 0], ['Курт', 'Құрт', 30, 80, 8, 3, 3],
  ['Кумыс, 250 мл', 'Қымыз, 250 мл', 250, 125, 5, 5, 12], ['Шубат, 250 мл', 'Шұбат, 250 мл', 250, 150, 8, 8, 11], ['Чай с молоком, 200 мл', 'Сүт қосылған шай, 200 мл', 200, 30, 1, 1, 3],
  ['Лепёшка', 'Нан', 100, 270, 8, 2, 55], ['Шашлык', 'Кәуап', 200, 440, 36, 32, 2], ['Донер', 'Донер', 300, 550, 28, 26, 50],
  ['Борщ, 300 мл', 'Борщ, 300 мл', 300, 150, 6, 7, 15], ['Гречка с курицей', 'Қарақұмық пен тауық еті', 300, 380, 30, 9, 44], ['Овсяная каша', 'Сұлы ботқасы', 250, 220, 7, 5, 37],
  ['Яичница из 2 яиц', 'Қуырылған жұмыртқа, 2 дана', 120, 200, 13, 15, 1], ['Овощной салат', 'Көкөніс салаты', 150, 90, 2, 6, 7], ['Яблоко', 'Алма', 150, 80, 0, 0, 20],
  ['Бургер', 'Бургер', 200, 500, 25, 26, 40], ['Картофель фри', 'Фри картобы', 150, 320, 4, 15, 41], ['Кола, 500 мл', 'Кола, 500 мл', 500, 210, 0, 0, 53], ['Шоколадный батончик', 'Шоколад батончигі', 50, 250, 4, 12, 32],
];
export const dishes: Dish[] = rows.map(([ru, kk, grams, kcal, protein, fat, carbs], i) => ({ id: `dish-${i}`, ru: ru.replace(/, \d+ мл$/, ''), kk: kk.replace(/, \d+ мл$/, ''), grams, unit: [9, 10, 11, 15, 23].includes(i) ? 'ml' : 'g', kcal, protein, fat, carbs }));
export function portion(dish: Dish, grams: number, lang: Language): FoodEntry {
  const ratio = grams / dish.grams;
  return { id: crypto.randomUUID(), catalogId: dish.id, name: dish[lang], grams, unit: dish.unit, kcal: Math.round(dish.kcal * ratio), protein: dish.protein * ratio, fat: dish.fat * ratio, carbs: dish.carbs * ratio, source: 'catalog' };
}
export const drinks = [
  { ru: 'Пиво', kk: 'Сыра', ml: 500, abv: 5 }, { ru: 'Вино', kk: 'Шарап', ml: 150, abv: 12 }, { ru: 'Крепкий алкоголь', kk: 'Күшті алкоголь', ml: 50, abv: 40 },
];
