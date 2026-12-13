import { learningPlanSchema } from "./schemas";
import type {
  Lesson,
  LearningPlan,
  PlannedTask,
  Progress,
} from "./schemas";
import { completeTask, type CompletionResult } from "./xp";

export function milestoneForIndex(index: number): boolean {
  return (index + 1) % 7 === 0;
}

export function validateLearningPlan(plan: LearningPlan): string[] {
  const issues: string[] = [];
  if (plan.lessons.length < 1 || plan.lessons.length > 31) {
    issues.push("Plan must contain 1 to 31 lessons.");
  }
  const seenTaskIds = new Set<string>();
  const seenLessonIds = new Set<string>();
  plan.lessons.forEach((lesson, index) => {
    if (lesson.index !== index) issues.push(`Lesson ${index + 1} has the wrong index.`);
    if (!lesson.skill.trim()) issues.push(`Lesson ${index + 1} has no skill.`);
    if (!lesson.topic.trim()) issues.push(`Lesson ${index + 1} has no topic.`);
    if (seenLessonIds.has(lesson.id)) issues.push(`Duplicate lesson id ${lesson.id}.`);
    seenLessonIds.add(lesson.id);
    if (lesson.tasks.length < 1 || lesson.tasks.length > 5) {
      issues.push(`Lesson ${index + 1} must have 1 to 5 tasks.`);
    }
    if (lesson.kind === "milestone") {
      if (lesson.tasks.length !== 1 || lesson.tasks[0].kind !== "project") {
        issues.push(`Milestone lesson ${index + 1} must be one project task.`);
      }
    }
    lesson.tasks.forEach((task) => {
      if (seenTaskIds.has(task.id)) issues.push(`Duplicate task id ${task.id}.`);
      seenTaskIds.add(task.id);
    });
  });
  if (plan.profileId.length === 0) issues.push("Plan has no profile id.");
  return issues;
}

export function parseLearningPlan(value: unknown): LearningPlan {
  const plan = learningPlanSchema.parse(value);
  const issues = validateLearningPlan(plan);
  if (issues.length > 0) throw new Error(issues[0]);
  return plan;
}

export function assembleLearningPlan(input: {
  title: string;
  profileId: string;
  sourceProfileUpdatedAt: string;
  generatedBy: LearningPlan["generatedBy"];
  lessons: {
    skill: string;
    topic: string;
    kind?: Lesson["kind"];
    tasks: PlannedTask[];
  }[];
  expectedLessons?: number;
}): LearningPlan {
  const plan: LearningPlan = {
    id: crypto.randomUUID(),
    version: 2,
    title: input.title,
    createdAt: new Date().toISOString(),
    lessons: input.lessons.map((lesson, index) => ({
      id: crypto.randomUUID(),
      index,
      skill: lesson.skill,
      topic: lesson.topic,
      kind: lesson.kind ?? "lesson",
      tasks: lesson.tasks,
    })),
    profileId: input.profileId,
    generatedBy: input.generatedBy,
    sourceProfileUpdatedAt: input.sourceProfileUpdatedAt,
  };
  const issues = validateLearningPlan(plan);
  if (input.expectedLessons !== undefined && plan.lessons.length !== input.expectedLessons) {
    issues.push(`Plan must contain exactly ${input.expectedLessons} lessons.`);
  }
  if (issues.length > 0) throw new Error(issues[0]);
  return plan;
}

export function isTaskComplete(progress: Progress, taskId: string): boolean {
  return progress.completedTaskIds.includes(taskId);
}

export function isLessonComplete(lesson: Lesson, progress: Progress): boolean {
  return lesson.tasks.some((task) => isTaskComplete(progress, task.id));
}

export function currentLesson(plan: LearningPlan, progress: Progress): Lesson | null {
  return plan.lessons.find((lesson) => !isLessonComplete(lesson, progress)) ?? null;
}

export function currentLessonIndex(plan: LearningPlan, progress: Progress): number {
  return plan.lessons.findIndex((lesson) => !isLessonComplete(lesson, progress));
}

export function chosenTaskForLesson(
  lesson: Lesson,
  chosenTaskId?: string,
): PlannedTask | null {
  const chosen = chosenTaskId
    ? lesson.tasks.find((task) => task.id === chosenTaskId)
    : undefined;
  if (chosen) return chosen;
  return lesson.tasks.length === 1 ? lesson.tasks[0] : null;
}

export function completeTaskDirect(
  progress: Progress,
  task: PlannedTask,
): CompletionResult {
  if (isTaskComplete(progress, task.id)) {
    throw new Error("Task is already complete.");
  }
  return completeTask(progress, {
    taskId: task.id,
    difficulty: task.difficulty,
    kind: task.kind,
    title: task.title,
  });
}

export function isPlanComplete(plan: LearningPlan, progress: Progress): boolean {
  return plan.lessons.length > 0 && plan.lessons.every((lesson) => isLessonComplete(lesson, progress));
}

export type LessonStatus = "done" | "current" | "upcoming";

export function lessonStatus(
  lesson: Lesson,
  progress: Progress,
  currentId: string | null,
): LessonStatus {
  if (isLessonComplete(lesson, progress)) return "done";
  if (lesson.id === currentId) return "current";
  return "upcoming";
}

export function lessonsDone(plan: LearningPlan, progress: Progress): number {
  return plan.lessons.filter((lesson) => isLessonComplete(lesson, progress)).length;
}

export function planSkills(plan: LearningPlan): string[] {
  return plan.lessons.reduce<string[]>(
    (skills, lesson) => (skills.includes(lesson.skill) ? skills : [...skills, lesson.skill]),
    [],
  );
}
