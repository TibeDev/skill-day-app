import { z } from "zod";

export const difficultySchema = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof difficultySchema>;

export const lessonKindSchema = z.enum(["lesson", "milestone"]);
export type LessonKind = z.infer<typeof lessonKindSchema>;

export const resourceSchema = z.object({
  label: z.string().min(1),
  url: z.string().min(1),
});
export type Resource = z.infer<typeof resourceSchema>;

export const quickSpecSchema = z.object({
  summary: z.string().min(1),
  checklist: z.array(z.string().min(1)).min(1),
});
export type QuickSpec = z.infer<typeof quickSpecSchema>;

export const projectSpecSchema = z.object({
  brief: z.string().min(1),
  deliverables: z.array(z.string().min(1)).min(1),
  requirements: z.array(z.string().min(1)).min(1),
  rubric: z.array(z.string().min(1)).min(1),
});
export type ProjectSpec = z.infer<typeof projectSpecSchema>;

export const examQuestionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["mcq", "short", "scenario"]),
  prompt: z.string().min(1),
  choices: z.array(z.string().min(1)).optional(),
  answerKey: z.string().optional(),
});
export type ExamQuestion = z.infer<typeof examQuestionSchema>;

export const examSpecSchema = z.object({
  topic: z.string().min(1),
  passScore: z.number().min(0).max(100),
  questions: z.array(examQuestionSchema).min(1),
});
export type ExamSpec = z.infer<typeof examSpecSchema>;

const taskFields = {
  difficulty: difficultySchema,
  title: z.string().min(1),
  objectives: z.array(z.string().min(1)).min(1),
  steps: z.array(z.string().min(1)).min(1),
  resources: z.array(resourceSchema),
  estMinutes: z.number().int().positive(),
};

function taskVariants<T extends z.ZodRawShape>(fields: T) {
  return [
    z.object({ ...fields, kind: z.literal("quick"), spec: quickSpecSchema }),
    z.object({ ...fields, kind: z.literal("project"), spec: projectSpecSchema }),
    z.object({ ...fields, kind: z.literal("exam"), spec: examSpecSchema }),
  ] as const;
}

export const plannedTaskInputSchema = z.discriminatedUnion("kind", [
  z.object({ ...taskFields, kind: z.literal("quick"), spec: quickSpecSchema }),
  z.object({ ...taskFields, kind: z.literal("project"), spec: projectSpecSchema }),
]);
export type PlannedTaskInput = z.infer<typeof plannedTaskInputSchema>;

export const plannedTaskSchema = z.discriminatedUnion(
  "kind",
  taskVariants({ id: z.string().min(1), ...taskFields }),
);
export type PlannedTask = z.infer<typeof plannedTaskSchema>;

export const lessonSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().min(0),
  skill: z.string().min(1),
  topic: z.string().min(1),
  kind: lessonKindSchema,
  tasks: z.array(plannedTaskSchema).min(1).max(5),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const learningPlanSchema = z.object({
  id: z.string().min(1),
  version: z.literal(2),
  title: z.string().min(1),
  createdAt: z.string().min(1),
  lessons: z.array(lessonSchema).min(1).max(31),
  profileId: z.string().min(1),
  generatedBy: z.enum(["api", "cli", "manual"]),
  sourceProfileUpdatedAt: z.string().min(1),
});
export type LearningPlan = z.infer<typeof learningPlanSchema>;

const legacyTaskFields = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ...taskFields,
};

export const legacyPlannedTaskSchema = z.discriminatedUnion(
  "kind",
  taskVariants({ id: z.string().min(1), ...legacyTaskFields }),
);
export type LegacyPlannedTask = z.infer<typeof legacyPlannedTaskSchema>;

export const legacyPlanDaySchema = z.union([
  z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    index: z.number().int().min(0).optional(),
    tasks: z.array(legacyPlannedTaskSchema).min(1).max(5),
  }),
  z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      index: z.number().int().min(0).optional(),
      task: legacyPlannedTaskSchema,
    })
    .transform((day) => ({ date: day.date, index: day.index, tasks: [day.task] })),
]);
export type LegacyPlanDay = z.infer<typeof legacyPlanDaySchema>;

export const legacyLearningPlanSchema = z.object({
  id: z.string().min(1),
  version: z.literal(1),
  title: z.string().min(1),
  createdAt: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  days: z.array(legacyPlanDaySchema).min(1).max(31),
  profileId: z.string().min(1),
  generatedBy: z.enum(["api", "cli", "manual"]),
  sourceProfileUpdatedAt: z.string().min(1),
});
export type LegacyLearningPlan = z.infer<typeof legacyLearningPlanSchema>;

export const surveyAnswerSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  answer: z.string(),
});
export type SurveyAnswer = z.infer<typeof surveyAnswerSchema>;

export const preferredFormatSchema = z.enum([
  "video",
  "article",
  "project",
  "exam",
  "practice",
]);
export type PreferredFormat = z.infer<typeof preferredFormatSchema>;

const lessonMinutesSchema = z.number().int().min(5).max(720);

export const learnerProfileSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().default(""),
  lessonMinutesMin: lessonMinutesSchema.default(60),
  lessonMinutesMax: lessonMinutesSchema.default(120),
  targetSkills: z.array(z.string()).default([]),
  skillLevels: z
    .array(z.object({ name: z.string(), level: z.string(), focus: z.string().default("") }))
    .default([]),
  desiredOutcome: z.string().default(""),
  preferredFormats: z.array(preferredFormatSchema).default([]),
  constraints: z.string().default(""),
  motivation: z.string().default(""),
  anythingElse: z.string().default(""),
  surveyResponses: z.array(surveyAnswerSchema).default([]),
  agentBrief: z.string().default(""),
  onboardingCompletedAt: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().optional(),
});
export type LearnerProfile = z.infer<typeof learnerProfileSchema>;

export const progressSchema = z.object({
  xp: z.number().int().min(0),
  level: z.number().int().min(1),
  completedTaskIds: z.array(z.string().min(1)),
});
export type Progress = z.infer<typeof progressSchema>;

export const savedSkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  level: z.string().default(""),
  focus: z.string().default(""),
  preferredFormats: z.array(preferredFormatSchema).default([]),
  lessonMinutesMin: lessonMinutesSchema.default(60),
  lessonMinutesMax: lessonMinutesSchema.default(120),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type SavedSkill = z.infer<typeof savedSkillSchema>;

export const planOutlineSkillSchema = z.object({
  name: z.string().min(1),
  lessons: z.number().int().min(1).max(31),
  goals: z.array(z.string()).default([]),
  projectArc: z.string().default(""),
});
export type PlanOutlineSkill = z.infer<typeof planOutlineSkillSchema>;

export const planOutlineSchema = z.object({
  title: z.string().min(1),
  skills: z.array(planOutlineSkillSchema).min(1),
  totalLessons: z.number().int().min(1).max(31),
  warnings: z.array(z.string()).default([]),
});
export type PlanOutline = z.infer<typeof planOutlineSchema>;

export const lessonPlanEntrySchema = z.object({
  index: z.number().int().min(0),
  skill: z.string().min(1),
  kind: lessonKindSchema,
});
export type LessonPlanEntry = z.infer<typeof lessonPlanEntrySchema>;

export const planDraftSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  sourceProfileUpdatedAt: z.string().min(1),
  title: z.string().min(1),
  requestedLessons: z.number().int().min(1).max(31),
  optionsPerLesson: z.number().int().min(1).max(5),
  lessonMinutesMin: lessonMinutesSchema,
  lessonMinutesMax: lessonMinutesSchema,
  skillOrder: z.enum(["focus", "mix"]),
  outline: planOutlineSchema.nullable(),
  lessonPlan: z.array(lessonPlanEntrySchema).max(31),
  chunks: z.array(z.array(lessonSchema).min(1).max(7)),
  nextChunk: z.number().int().min(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type PlanDraft = z.infer<typeof planDraftSchema>;

export const aiSettingsSchema = z.object({
  mode: z.enum(["api", "acp", "manual"]),
  provider: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  acpCommand: z.string().optional(),
  acpArgs: z.array(z.string()).optional(),
});
export type AiSettings = z.infer<typeof aiSettingsSchema>;
