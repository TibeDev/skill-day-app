import {
  learningPlanSchema,
  syncPackageSchema,
} from "./schemas";
import type {
  CompletePayload,
} from "./qr";
import type {
  DailyTask,
  LearningPlan,
  PlanDay,
  PlannedTask,
  Progress,
  SyncPackage,
} from "./schemas";
import { deadlineFor, localDateISO } from "./deadline";
import { completeTask, type CompletionResult } from "./xp";

const DAY_MS = 86_400_000;

export function addDaysISO(dateISO: string, days: number): string {
  const date = new Date(`${dateISO}T00:00:00Z`);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function planDates(startDate: string, days: number): string[] {
  return Array.from({ length: days }, (_, index) => addDaysISO(startDate, index));
}

export function validateLearningPlan(plan: LearningPlan): string[] {
  const issues: string[] = [];
  if (plan.days.length < 1 || plan.days.length > 31) {
    issues.push("Plan must contain 1 to 31 days.");
  }
  const expectedDates = planDates(plan.startDate, plan.days.length);
  const seenIds = new Set<string>();
  plan.days.forEach((day, index) => {
    if (day.index !== index) issues.push(`Day ${index + 1} has the wrong index.`);
    if (day.date !== expectedDates[index]) issues.push(`Day ${index + 1} has a non-consecutive date.`);
    if (day.tasks.length < 1 || day.tasks.length > 5) {
      issues.push(`Day ${index + 1} must have 1 to 5 options.`);
    }
    day.tasks.forEach((task) => {
      if (task.date !== day.date) issues.push(`Day ${index + 1} option date does not match its day.`);
      if (seenIds.has(task.id)) issues.push(`Duplicate task id ${task.id}.`);
      seenIds.add(task.id);
      if (!specMatchesKind(task)) issues.push(`Day ${index + 1} task kind does not match its spec.`);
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

export function parseSyncPackage(value: unknown): SyncPackage {
  const pkg = syncPackageSchema.parse(value);
  const issues = validateLearningPlan(pkg.plan);
  if (issues.length > 0) throw new Error(issues[0]);
  if (pkg.plan.profileId !== pkg.profile.id) throw new Error("Sync package profile and plan do not match.");
  return pkg;
}

export function createSyncPackage(profile: SyncPackage["profile"], plan: LearningPlan): SyncPackage {
  return {
    version: 1,
    profile,
    plan,
    issuedAt: Math.floor(Date.now() / 1000),
  };
}

export function specsMatchKind(task: PlannedTask): boolean {
  return specMatchesKind(task);
}

function specMatchesKind(task: PlannedTask): boolean {
  if (task.kind === "quick") return "summary" in task.spec && "checklist" in task.spec;
  if (task.kind === "project") return "brief" in task.spec && "requirements" in task.spec;
  return "questions" in task.spec && "passScore" in task.spec;
}

export function assembleLearningPlan(input: {
  title: string;
  startDate: string;
  profileId: string;
  sourceProfileUpdatedAt: string;
  generatedBy: LearningPlan["generatedBy"];
  days: { date: string; tasks: PlannedTask[] }[];
}): LearningPlan {
  const plan: LearningPlan = {
    id: crypto.randomUUID(),
    version: 1,
    title: input.title,
    createdAt: new Date().toISOString(),
    startDate: input.startDate,
    days: input.days.map((day, index) => ({
      date: day.date,
      index,
      tasks: day.tasks,
    })),
    profileId: input.profileId,
    generatedBy: input.generatedBy,
    sourceProfileUpdatedAt: input.sourceProfileUpdatedAt,
  };
  const issues = validateLearningPlan(plan);
  if (issues.length > 0) throw new Error(issues[0]);
  return plan;
}

export function planDayForDate(plan: LearningPlan, date = localDateISO()): PlanDay | null {
  return plan.days.find((day) => day.date === date) ?? null;
}

export function isTaskComplete(progress: Progress, taskId: string): boolean {
  return progress.completedTaskIds.includes(taskId);
}

export function chosenTaskForDay(day: PlanDay, chosenTaskId?: string): PlannedTask | null {
  const chosen = chosenTaskId ? day.tasks.find((task) => task.id === chosenTaskId) : undefined;
  if (chosen) return chosen;
  return day.tasks.length === 1 ? day.tasks[0] : null;
}

export function materializeTask(
  task: PlannedTask,
  progress: Progress,
  deadlineTime: string,
): DailyTask {
  return {
    ...task,
    deadlineISO: deadlineFor(task.date, deadlineTime),
    status: isTaskComplete(progress, task.id) ? "passed" : "todo",
  };
}

export function materializeDailyTask(
  day: PlanDay,
  progress: Progress,
  deadlineTime: string,
  chosenTaskId?: string,
): DailyTask | null {
  const task = chosenTaskForDay(day, chosenTaskId);
  return task ? materializeTask(task, progress, deadlineTime) : null;
}

export function activeBlockingTask(
  plan: LearningPlan,
  progress: Progress,
  deadlineTime: string,
  date = localDateISO(),
  chosenTaskId?: string,
): DailyTask | null {
  const day = planDayForDate(plan, date);
  if (!day) return null;
  const task = materializeDailyTask(day, progress, deadlineTime, chosenTaskId);
  return task?.status === "passed" ? null : task;
}

export function requiresDesktopProof(task: Pick<PlannedTask, "kind">): boolean {
  return task.kind !== "quick";
}

export function canCompleteOnPhone(task: DailyTask): boolean {
  return !requiresDesktopProof(task) && task.status !== "passed";
}

export function completeQuickTask(progress: Progress, task: DailyTask): CompletionResult {
  if (!canCompleteOnPhone(task)) {
    throw new Error("Only unfinished quick tasks can be completed on the phone.");
  }
  return completeTask(progress, {
    taskId: task.id,
    date: task.date,
    difficulty: task.difficulty,
    kind: task.kind,
    title: task.title,
  });
}

export function completeTaskFromProof(
  progress: Progress,
  task: DailyTask,
  payload: CompletePayload,
): CompletionResult {
  if (!requiresDesktopProof(task)) {
    throw new Error("Quick tasks are completed on the phone.");
  }
  if (payload.taskId !== task.id || payload.date !== task.date) {
    throw new Error("Completion QR does not match today's task.");
  }
  return completeTask(progress, {
    taskId: task.id,
    date: task.date,
    difficulty: task.difficulty,
    kind: task.kind,
    title: task.title,
    score: payload.score,
  });
}

export type PlanDayStatus = "done" | "today" | "missed" | "upcoming";

export function planDayStatus(
  day: PlanDay,
  progress: Progress,
  today = localDateISO(),
): PlanDayStatus {
  if (day.tasks.some((task) => isTaskComplete(progress, task.id))) return "done";
  if (day.date === today) return "today";
  return day.date < today ? "missed" : "upcoming";
}
