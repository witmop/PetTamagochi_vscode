import type { AchievementId, PetState } from './types';

export interface AchievementDefinition {
  id: AchievementId;
  icon: string;
  title: string;
  description: string;
  check: (state: PetState) => boolean;
}

/** All achievements, in display order. */
export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first-line',
    icon: '🌱',
    title: 'Первая строка',
    description: 'Питомец попробовал твой код впервые.',
    check: (s) => s.totalLines >= 1 || s.totalChars >= 20,
  },
  {
    id: 'lines-100',
    icon: '📗',
    title: 'Сто строк',
    description: 'Накормить питомца сотней строк кода.',
    check: (s) => s.totalLines >= 100 || s.totalChars >= 3_500,
  },
  {
    id: 'lines-1000',
    icon: '📚',
    title: 'Тысяча строк',
    description: 'Питомец уже знает, что такое хороший аппетит.',
    check: (s) => s.totalLines >= 1_000 || s.totalChars >= 35_000,
  },
  {
    id: 'lines-10000',
    icon: '🏛️',
    title: 'Десять тысяч строк',
    description: 'Легендарный кормовой район.',
    check: (s) => s.totalLines >= 10_000 || s.totalChars >= 350_000,
  },
  {
    id: 'first-build',
    icon: '🔨',
    title: 'Первая сборка',
    description: 'Успешная компиляция — лучшее лакомство.',
    check: (s) => s.totalBuilds >= 1,
  },
  {
    id: 'builds-10',
    icon: '🧱',
    title: 'Строитель',
    description: 'Десять успешных сборок.',
    check: (s) => s.totalBuilds >= 10,
  },
  {
    id: 'builds-50',
    icon: '🏗️',
    title: 'Мастер сборки',
    description: 'Пятьдесят успешных сборок.',
    check: (s) => s.totalBuilds >= 50,
  },
  {
    id: 'level-5',
    icon: '⭐',
    title: 'Пятый уровень',
    description: 'Питомец дорос до короны.',
    check: (s) => s.level >= 5,
  },
  {
    id: 'level-10',
    icon: '🌟',
    title: 'Десятый уровень',
    description: 'Сеньор среди питомцев.',
    check: (s) => s.level >= 10,
  },
  {
    id: 'level-20',
    icon: '💫',
    title: 'Двадцатый уровень',
    description: 'Космический масштаб заботы.',
    check: (s) => s.level >= 20,
  },
  {
    id: 'first-treat',
    icon: '🍙',
    title: 'Первое угощение',
    description: 'Скормить питомцу вкусняшку.',
    check: (s) => s.treatsEaten >= 1,
  },
  {
    id: 'treats-10',
    icon: '🍱',
    title: 'Десять угощений',
    description: 'Питомец знает толк в перекусах.',
    check: (s) => s.treatsEaten >= 10,
  },
  {
    id: 'pets-20',
    icon: '💗',
    title: 'Ласковые руки',
    description: 'Погладить питомца двадцать раз.',
    check: (s) => s.petsGiven >= 20,
  },
  {
    id: 'streak-3',
    icon: '🔥',
    title: 'Три дня подряд',
    description: 'Заходить к питомцу три дня подряд.',
    check: (s) => s.bestStreak >= 3,
  },
  {
    id: 'streak-7',
    icon: '🌈',
    title: 'Неделя заботы',
    description: 'Семь дней подряд с питомцем.',
    check: (s) => s.bestStreak >= 7,
  },
  {
    id: 'night-owl',
    icon: '🌙',
    title: 'Ночной код',
    description: 'Покормить питомца кодом после полуночи.',
    check: (s) => s.nightsCoded >= 1,
  },
  {
    id: 'first-nap',
    icon: '😴',
    title: 'Тихий час',
    description: 'Уложить питомца спать вручную.',
    check: (s) => s.naps >= 1,
  },
  {
    id: 'comfy',
    icon: '🛋️',
    title: 'Полный уют',
    description: 'Сытость, энергия и настроение одновременно выше 90%.',
    check: (s) => s.satiety >= 90 && s.energy >= 90 && s.happiness >= 90,
  },
  {
    id: 'comeback',
    icon: '🫶',
    title: 'С возвращением',
    description: 'Вернуться к питомцу после долгой разлуки.',
    check: (s) => s.comebacks >= 1,
  },
];

const BY_ID = new Map(ACHIEVEMENTS.map((entry) => [entry.id, entry]));

export function achievementById(id: AchievementId): AchievementDefinition | undefined {
  return BY_ID.get(id);
}

/** Adds every newly satisfied achievement to the state and returns the new ids. */
export function refreshAchievements(state: PetState): AchievementId[] {
  const unlocked: AchievementId[] = [];
  for (const achievement of ACHIEVEMENTS) {
    if (state.achievements.includes(achievement.id)) {
      continue;
    }
    if (achievement.check(state)) {
      state.achievements.push(achievement.id);
      unlocked.push(achievement.id);
    }
  }
  return unlocked;
}
