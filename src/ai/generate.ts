import { z } from "zod";
import {
  difficultySchema,
  examSpecSchema,
  lessonKindSchema,
  planOutlineSchema,
  plannedTaskInputSchema,
  plannedTaskSchema,
  projectSpecSchema,
  quickSpecSchema,
  resourceSchema,
} from "../domain/schemas";
import type {
  Lesson,
  LessonPlanEntry,
  PlanOutline,
  PlannedTask,
  PlannedTaskInput,
} from "../domain/schemas";
import { milestoneForIndex } from "../domain/plan";

export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("No JSON object found in AI response");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function withIds(tasks: PlannedTaskInput[]): PlannedTask[] {
  return tasks.map((task) => ({
    ...task,
    id: crypto.randomUUID(),
  }));
}

const existingTaskInputSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().optional(),
    date: z.string().optional(),
    difficulty: difficultySchema,
    title: z.string().min(1),
    objectives: z.array(z.string().min(1)).min(1),
    steps: z.array(z.string().min(1)).min(1),
    resources: z.array(resourceSchema),
    estMinutes: z.number().int().positive(),
    kind: z.literal("quick"),
    spec: quickSpecSchema,
  }),
  z.object({
    id: z.string().optional(),
    date: z.string().optional(),
    difficulty: difficultySchema,
    title: z.string().min(1),
    objectives: z.array(z.string().min(1)).min(1),
    steps: z.array(z.string().min(1)).min(1),
    resources: z.array(resourceSchema),
    estMinutes: z.number().int().positive(),
    kind: z.literal("project"),
    spec: projectSpecSchema,
  }),
  z.object({
    id: z.string().optional(),
    date: z.string().optional(),
    difficulty: difficultySchema,
    title: z.string().min(1),
    objectives: z.array(z.string().min(1)).min(1),
    steps: z.array(z.string().min(1)).min(1),
    resources: z.array(resourceSchema),
    estMinutes: z.number().int().positive(),
    kind: z.literal("exam"),
    spec: examSpecSchema,
  }),
]);
type ExistingTaskInput = z.infer<typeof existingTaskInputSchema>;

const inputLessonSchema = z.object({
  skill: z.string().min(1),
  topic: z.string().min(1),
  kind: lessonKindSchema.default("lesson"),
  tasks: z.array(plannedTaskInputSchema).min(1).max(5),
});
type InputLesson = z.infer<typeof inputLessonSchema>;

const manualPlanInputSchema = z.object({
  title: z.string().min(1),
  lessons: z.array(inputLessonSchema),
});

function normalizeTask(task: ExistingTaskInput): PlannedTask {
  return plannedTaskSchema.parse({
    ...task,
    id: task.id ?? crypto.randomUUID(),
  });
}

function checkLessonTasks(
  lesson: Lesson,
  input: {
    index: number;
    optionsPerLesson: number;
    lessonMinutesMin: number;
    lessonMinutesMax: number;
    expectedKind?: Lesson["kind"];
  },
): void {
  if (input.expectedKind && lesson.kind !== input.expectedKind) {
    throw new Error(
      `Lesson ${input.index + 1} must be kind "${input.expectedKind}".`,
    );
  }
  if (lesson.kind === "milestone") {
    if (lesson.tasks.length !== 1 || lesson.tasks[0]?.kind !== "project") {
      throw new Error(`Lesson ${input.index + 1} milestone must be one project task.`);
    }
    return;
  }
  if (lesson.tasks.length !== input.optionsPerLesson) {
    throw new Error(
      `Lesson ${input.index + 1} must have exactly ${input.optionsPerLesson} task option(s).`,
    );
  }
  lesson.tasks.forEach((task) => {
    if (task.estMinutes < input.lessonMinutesMin || task.estMinutes > input.lessonMinutesMax) {
      throw new Error(
        `Lesson ${input.index + 1} task estimates must be between ${input.lessonMinutesMin} and ${input.lessonMinutesMax} minutes.`,
      );
    }
  });
}

function normalizeNewLessons(
  lessons: InputLesson[],
  indexOffset = 0,
): Lesson[] {
  return lessons.map((lesson, index) => ({
    id: crypto.randomUUID(),
    index: indexOffset + index,
    skill: lesson.skill.trim(),
    topic: lesson.topic.trim(),
    kind: lesson.kind,
    tasks: withIds(lesson.tasks),
  }));
}

export function parseManualPlan(
  text: string,
  input: {
    optionsPerLesson: number;
    expectedLessons?: number;
    lessonMinutesMin: number;
    lessonMinutesMax: number;
    allowedSkills?: string[];
  },
): { title: string; lessons: Lesson[] } {
  const parsed = manualPlanInputSchema.parse(extractJson(text));
  if (input.expectedLessons !== undefined && parsed.lessons.length !== input.expectedLessons) {
    throw new Error(`Plan must contain exactly ${input.expectedLessons} lessons.`);
  }
  if (parsed.lessons.length < 1 || parsed.lessons.length > 31) {
    throw new Error("Plan must contain 1 to 31 lessons.");
  }
  const allowed = input.allowedSkills
    ? new Set(input.allowedSkills.map((skill) => skill.trim().toLowerCase()))
    : null;
  const lessons = normalizeNewLessons(parsed.lessons);
  lessons.forEach((lesson, index) => {
    if (allowed && !allowed.has(lesson.skill.toLowerCase())) {
      throw new Error(`Lesson ${index + 1} uses a skill outside the plan.`);
    }
    checkLessonTasks(lesson, {
      index,
      optionsPerLesson: input.optionsPerLesson,
      lessonMinutesMin: input.lessonMinutesMin,
      lessonMinutesMax: input.lessonMinutesMax,
      expectedKind: milestoneForIndex(index) ? "milestone" : "lesson",
    });
  });
  return { title: parsed.title, lessons };
}

export function parseLessonChunk(
  text: string,
  input: {
    expected: LessonPlanEntry[];
    optionsPerLesson: number;
    lessonMinutesMin: number;
    lessonMinutesMax: number;
    title?: string;
  },
): { title: string; lessons: Lesson[] } {
  const parsed = manualPlanInputSchema.parse(extractJson(text));
  if (parsed.lessons.length !== input.expected.length) {
    throw new Error(`This chunk must contain exactly ${input.expected.length} lessons.`);
  }
  const lessons = normalizeNewLessons(parsed.lessons, input.expected[0]?.index ?? 0);
  input.expected.forEach((entry, index) => {
    const lesson = lessons[index];
    if (!lesson) throw new Error(`Lesson ${entry.index + 1} is missing.`);
    if (lesson.skill.toLowerCase() !== entry.skill.trim().toLowerCase()) {
      throw new Error(`Lesson ${entry.index + 1} must use skill "${entry.skill}".`);
    }
    checkLessonTasks(lesson, {
      index: entry.index,
      optionsPerLesson: input.optionsPerLesson,
      lessonMinutesMin: input.lessonMinutesMin,
      lessonMinutesMax: input.lessonMinutesMax,
      expectedKind: entry.kind,
    });
  });
  return { title: parsed.title || input.title || "Learning plan", lessons };
}

export function parsePlanOutline(text: string): PlanOutline {
  const outline = planOutlineSchema.parse(extractJson(text));
  const sum = outline.skills.reduce((total, skill) => total + skill.lessons, 0);
  if (sum !== outline.totalLessons) {
    throw new Error(
      `Outline totalLessons must equal the sum of skill lessons (${sum}).`,
    );
  }
  return outline;
}

function normalizeExistingTask(task: ExistingTaskInput): PlannedTask {
  return normalizeTask(task);
}

export function parseExistingPlan(
  text: string,
  fallback: { skill: string },
): { title: string; lessons: Lesson[] } {
  const value = extractJson(text) as Record<string, unknown>;
  if (Array.isArray(value.lessons)) {
    const lessons = z
      .array(
        z.object({
          skill: z.string().optional(),
          topic: z.string().optional(),
          kind: lessonKindSchema.optional(),
          tasks: z.array(existingTaskInputSchema).min(1).max(5),
        }),
      )
      .min(1)
      .max(31)
      .parse(value.lessons);
    const title = z.string().min(1).parse(value.title);
    return {
      title,
      lessons: lessons.map((lesson, index) => {
        const tasks = lesson.tasks.map(normalizeExistingTask);
        return {
          id: crypto.randomUUID(),
          index,
          skill: lesson.skill?.trim() || fallback.skill.trim() || title,
          topic: lesson.topic?.trim() || tasks[0]?.title || `Lesson ${index + 1}`,
          kind: lesson.kind ?? "lesson",
          tasks,
        };
      }),
    };
  }

  const parsed = z
    .object({
      title: z.string().min(1),
      days: z
        .array(
          z.union([
            z.object({
              date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              tasks: z.array(existingTaskInputSchema),
            }),
            z
              .object({
                date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                task: existingTaskInputSchema,
              })
              .transform((day) => ({ date: day.date, tasks: [day.task] })),
          ]),
        )
        .min(1),
    })
    .parse(value);
  const sorted = [...parsed.days].sort((left, right) => left.date.localeCompare(right.date));
  return {
    title: parsed.title,
    lessons: sorted.map((day, index) => {
      const tasks = day.tasks.map(normalizeExistingTask);
      return {
        id: crypto.randomUUID(),
        index,
        skill: fallback.skill.trim() || parsed.title,
        topic: tasks[0]?.title || `Lesson ${index + 1}`,
        kind: "lesson",
        tasks,
      };
    }),
  };
}
