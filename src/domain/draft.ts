import type {
  Lesson,
  LessonKind,
  LessonPlanEntry,
  LearningPlan,
  PlanDraft,
  PlanOutline,
} from "./schemas";
import { assembleLearningPlan, milestoneForIndex } from "./plan";

export type SkillOrder = "focus" | "mix";

export function lessonPlanFromOutline(
  outline: PlanOutline,
  skillOrder: SkillOrder,
): LessonPlanEntry[] {
  const skills = outline.skills.map((skill) => ({ name: skill.name, count: skill.lessons }));
  const order: string[] = [];

  if (skillOrder === "focus") {
    skills.forEach((skill) => {
      for (let count = 0; count < skill.count; count += 1) order.push(skill.name);
    });
  } else {
    while (order.length < outline.totalLessons) {
      const available = skills.filter((skill) => skill.count > 0);
      if (available.length === 0) break;
      const preferred = available.filter(
        (skill) => skill.name !== order[order.length - 1],
      );
      const pool = preferred.length > 0 ? preferred : available;
      const next = pool.reduce((best, skill) => (skill.count > best.count ? skill : best), pool[0]);
      order.push(next.name);
      next.count -= 1;
    }
  }

  return order.map((skill, index) => ({
    index,
    skill,
    kind: milestoneForIndex(index) ? "milestone" : "lesson",
  }));
}

export function chunkCount(draft: Pick<PlanDraft, "lessonPlan">): number {
  return Math.ceil(draft.lessonPlan.length / 7);
}

export function chunkEntries(
  lessonPlan: LessonPlanEntry[],
  chunkIndex: number,
): LessonPlanEntry[] {
  return lessonPlan.slice(chunkIndex * 7, chunkIndex * 7 + 7);
}

export function chunkStartIndex(chunkIndex: number): number {
  return chunkIndex * 7;
}

export function createPlanDraft(input: {
  profileId: string;
  sourceProfileUpdatedAt: string;
  requestedLessons: number;
  optionsPerLesson: number;
  lessonMinutesMin: number;
  lessonMinutesMax: number;
  skillOrder: SkillOrder;
  outline: PlanOutline;
}): PlanDraft {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    profileId: input.profileId,
    sourceProfileUpdatedAt: input.sourceProfileUpdatedAt,
    title: input.outline.title,
    requestedLessons: input.requestedLessons,
    optionsPerLesson: input.optionsPerLesson,
    lessonMinutesMin: input.lessonMinutesMin,
    lessonMinutesMax: input.lessonMinutesMax,
    skillOrder: input.skillOrder,
    outline: input.outline,
    lessonPlan: lessonPlanFromOutline(input.outline, input.skillOrder),
    chunks: [],
    nextChunk: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyOutlineToDraft(
  draft: PlanDraft,
  outline: PlanOutline,
): PlanDraft {
  return {
    ...draft,
    title: outline.title,
    outline,
    lessonPlan: lessonPlanFromOutline(outline, draft.skillOrder),
    chunks: [],
    nextChunk: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function appendLessonChunk(
  draft: PlanDraft,
  lessons: Lesson[],
): PlanDraft {
  return {
    ...draft,
    chunks: [...draft.chunks, lessons],
    nextChunk: draft.nextChunk + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function isDraftComplete(draft: PlanDraft): boolean {
  return draft.nextChunk >= chunkCount(draft);
}

export function lessonsFromDraft(draft: PlanDraft): Lesson[] {
  return draft.chunks.flat();
}

export function planFromDraft(draft: PlanDraft): LearningPlan {
  return assembleLearningPlan({
    title: draft.title,
    profileId: draft.profileId,
    sourceProfileUpdatedAt: draft.sourceProfileUpdatedAt,
    generatedBy: "manual",
    lessons: lessonsFromDraft(draft),
    expectedLessons: draft.lessonPlan.length,
  });
}

export function kindForIndex(index: number): LessonKind {
  return milestoneForIndex(index) ? "milestone" : "lesson";
}
