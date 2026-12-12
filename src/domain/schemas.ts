import { z } from "zod";

export const difficultySchema = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof difficultySchema>;

export const taskStatusSchema = z.enum([
  "todo",
  "in_progress",
  "passed",
  "failed",
  "expired",
]);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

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

export const taskSpecSchema = z.union([
  quickSpecSchema,
  projectSpecSchema,
  examSpecSchema,
]);
export type TaskSpec = z.infer<typeof taskSpecSchema>;

export const dailyTaskSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  difficulty: difficultySchema,
  title: z.string().min(1),
  objectives: z.array(z.string().min(1)).min(1),
  steps: z.array(z.string().min(1)).min(1),
  resources: z.array(resourceSchema),
  estMinutes: z.number().int().positive(),
  deadlineISO: z.string().min(1),
  kind: z.enum(["project", "exam", "quick"]),
  spec: taskSpecSchema,
  status: taskStatusSchema,
  evaluationId: z.string().optional(),
});
export type DailyTask = z.infer<typeof dailyTaskSchema>;

export const plannedTaskSchema = dailyTaskSchema.omit({
  deadlineISO: true,
  status: true,
  evaluationId: true,
});
export type PlannedTask = z.infer<typeof plannedTaskSchema>;

const planDayDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const planDayIndex = z.number().int().min(0);

export const planDaySchema = z.union([
  z.object({
    date: planDayDate,
    index: planDayIndex,
    tasks: z.array(plannedTaskSchema).min(1).max(5),
  }),
  z
    .object({
      date: planDayDate,
      index: planDayIndex,
      task: plannedTaskSchema,
    })
    .transform((day) => ({ date: day.date, index: day.index, tasks: [day.task] })),
]);
export type PlanDay = z.infer<typeof planDaySchema>;

export const learningPlanSchema = z.object({
  id: z.string().min(1),
  version: z.literal(1),
  title: z.string().min(1),
  createdAt: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.array(planDaySchema).min(1).max(31),
  profileId: z.string().min(1),
  generatedBy: z.enum(["api", "cli", "manual"]),
  sourceProfileUpdatedAt: z.string().min(1),
});
export type LearningPlan = z.infer<typeof learningPlanSchema>;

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

export const learnerProfileSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().default(""),
  goals: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([]),
  currentLevel: z.string().default(""),
  dailyMinutes: z.number().int().positive().default(60),
  targetSkills: z.array(z.string()).default([]),
  existingSkills: z.array(z.object({ name: z.string(), level: z.string() })).default([]),
  desiredOutcome: z.string().default(""),
  pastAttempts: z.string().default(""),
  pace: z.string().default(""),
  scheduleNote: z.string().default(""),
  preferredFormats: z.array(preferredFormatSchema).default([]),
  constraints: z.string().default(""),
  motivation: z.string().default(""),
  surveyResponses: z.array(surveyAnswerSchema).default([]),
  agentBrief: z.string().default(""),
  onboardingCompletedAt: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().optional(),
});
export type LearnerProfile = z.infer<typeof learnerProfileSchema>;

export const userProfileSchema = learnerProfileSchema;
export type UserProfile = LearnerProfile;

export const syncPackageSchema = z.object({
  version: z.literal(1),
  profile: learnerProfileSchema,
  plan: learningPlanSchema,
  issuedAt: z.number(),
});
export type SyncPackage = z.infer<typeof syncPackageSchema>;

export const submissionSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  kind: z.enum(["text", "files", "images"]),
  text: z.string().optional(),
  fileRefs: z.array(z.string()),
  submittedAt: z.string().min(1),
});
export type Submission = z.infer<typeof submissionSchema>;

export const evaluationSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().optional(),
  submissionId: z.string().min(1),
  verdict: z.enum(["pass", "fail"]),
  score: z.number().min(0).max(100).optional(),
  feedback: z.string(),
  metRequirements: z.array(z.string()),
  gaps: z.array(z.string()),
  rawResponse: z.string(),
  provider: z.string().min(1),
});
export type Evaluation = z.infer<typeof evaluationSchema>;

export const blockConfigSchema = z.object({
  enabled: z.boolean(),
  deadlineTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  screenTimeLimitMinutes: z.number().int().min(5).max(1440).default(120),
  blockedPackages: z.array(z.string().min(1)),
});
export type BlockConfig = z.infer<typeof blockConfigSchema>;

export const progressSchema = z.object({
  xp: z.number().int().min(0),
  level: z.number().int().min(1),
  streakDays: z.number().int().min(0),
  lastCompletedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  completedTaskIds: z.array(z.string().min(1)),
});
export type Progress = z.infer<typeof progressSchema>;

export const aiSettingsSchema = z.object({
  mode: z.enum(["api", "acp", "manual"]),
  provider: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  acpCommand: z.string().optional(),
  acpArgs: z.array(z.string()).optional(),
});
export type AiSettings = z.infer<typeof aiSettingsSchema>;

export const pairingSchema = z.object({
  deviceId: z.string().min(1),
  publicKey: z.string().min(1),
  pairedAt: z.string().min(1),
});
export type Pairing = z.infer<typeof pairingSchema>;
