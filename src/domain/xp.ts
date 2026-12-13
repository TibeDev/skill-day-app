import type { Difficulty } from "./schemas";

export const XP_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 50,
  medium: 150,
  hard: 300,
};

export const XP_PER_LEVEL = 500;

export type XpProgress = {
  xp: number;
  level: number;
  completedTaskIds: string[];
};

export type CompletionResult = {
  progress: XpProgress;
  xpEarned: number;
};

export function levelForXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function completeTask(
  progress: XpProgress,
  input: {
    taskId: string;
    difficulty: Difficulty;
    kind: "project" | "exam" | "quick";
    title?: string;
  },
): CompletionResult {
  if (progress.completedTaskIds.includes(input.taskId)) {
    return { progress, xpEarned: 0 };
  }

  const xpEarned = XP_BY_DIFFICULTY[input.difficulty];
  const xp = progress.xp + xpEarned;

  return {
    progress: {
      xp,
      level: levelForXp(xp),
      completedTaskIds: [...progress.completedTaskIds, input.taskId],
    },
    xpEarned,
  };
}

export function emptyProgress(): XpProgress {
  return {
    xp: 0,
    level: 1,
    completedTaskIds: [],
  };
}
