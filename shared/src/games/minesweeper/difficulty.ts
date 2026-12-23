export type Difficulty = 'beginner' | 'intermediate' | 'expert';

export interface BoardConfig {
  width: number;
  height: number;
  mines: number;
}

export const DIFFICULTIES: Record<Difficulty, BoardConfig & { label: string }> = {
  beginner: { label: 'Beginner', width: 8, height: 8, mines: 10 },
  intermediate: { label: 'Intermediate', width: 16, height: 16, mines: 40 },
  expert: { label: 'Expert', width: 30, height: 16, mines: 99 },
};

export const DIFFICULTY_KEYS = Object.keys(DIFFICULTIES) as Difficulty[];

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(DIFFICULTIES, v);
}
