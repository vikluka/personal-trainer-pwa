import type { UserProfile } from '../storage/schemas';

export const LEVEL_LABELS: Record<UserProfile['level'], { title: string; hint: string }> = {
  zero: {
    title: 'С нуля',
    hint: 'Щадящий старт на тренажёрах Technogym, 12–15 повторений, длинная разминка',
  },
  beginner: {
    title: 'Начинающий',
    hint: 'Уверенная база, 10–12 повторений, сочетание тренажёров и гантелей',
  },
  intermediate: {
    title: 'Средний уровень',
    hint: 'Плотнее объём, 8–12 повторений, шире свободные веса и прогрессия',
  },
};

export const GOAL_LABELS: Record<UserProfile['goal'], string> = {
  weight_loss_habit: 'Снижение веса и привычка',
  tone_endurance: 'Тонус и выносливость',
  strength: 'Сила и мышцы',
  maintenance: 'Поддержание формы',
};

export const LIMITATION_LABELS: Record<UserProfile['limitations'][number], string> = {
  none: 'Ограничений нет',
  knees: 'Беречь колени',
  back: 'Беречь поясницу / спину',
  shoulders: 'Беречь плечи',
  neck: 'Беречь шею',
  other: 'Другое',
};

export const GYM_LABELS: Record<UserProfile['gymPreset'], { title: string; hint: string }> = {
  ddx_technogym: {
    title: 'DDX Fitness (Сочи)',
    hint: 'Тренажёры Technogym, свободные веса, полная кардиозона и Smart-зоны',
  },
  general_gym: {
    title: 'Обычный зал',
    hint: 'Тренажёры, блоки, гантели, штанги и кардио',
  },
  dumbbells_only: {
    title: 'Только гантели / дом',
    hint: 'Минимальный набор: гантели и собственный вес',
  },
};
