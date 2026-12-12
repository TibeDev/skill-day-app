import type { Difficulty } from "./schemas";

export const XP_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 50,
  medium: 150,
  hard: 300,
};

export const STREAK_BONUS_PER_DAY = 10;
export const STREAK_BONUS_CAP = 50;
export const XP_PER_LEVEL = 500;

export type XpProgress = {
  xp: number;
  level: number;
  streakDays: number;
  lastCompletedDate: string | null;
  completedTaskIds: string[];
};

export type CompletionResult = {
  progress: XpProgress;
  xpEarned: number;
};

export function levelForXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function dayBefore(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day - 1));
  return date.toISOString().slice(0, 10);
}

export function streakBonus(streakDays: number): number {
  return Math.min(streakDays * STREAK_BONUS_PER_DAY, STREAK_BONUS_CAP);
}

export function completeTask(
  progress: XpProgress,
  input: {
    taskId: string;
    date: string;
    difficulty: Difficulty;
    kind: "project" | "exam" | "quick";
    title?: string;
    score?: number;
  },
): CompletionResult {
  if (progress.completedTaskIds.includes(input.taskId)) {
    return { progress, xpEarned: 0 };
  }

  const continuesStreak = progress.lastCompletedDate === dayBefore(input.date);
  const alreadyToday = progress.lastCompletedDate === input.date;
  const nextStreak = alreadyToday
    ? progress.streakDays
    : continuesStreak
      ? progress.streakDays + 1
      : 1;

  const baseXp = XP_BY_DIFFICULTY[input.difficulty];
  const xpEarned = baseXp + streakBonus(nextStreak);
  const xp = progress.xp + xpEarned;

  return {
    progress: {
      xp,
      level: levelForXp(xp),
      streakDays: nextStreak,
      lastCompletedDate: input.date,
      completedTaskIds: [...progress.completedTaskIds, input.taskId],
    },
    xpEarned,
  };
}

export function emptyProgress(): XpProgress {
  return {
    xp: 0,
    level: 1,
    streakDays: 0,
    lastCompletedDate: null,
    completedTaskIds: [],
  };
}
