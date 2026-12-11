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
  blockedPackages: z.array(z.string().min(1)),
});
export type BlockConfig = z.infer<typeof blockConfigSchema>;

export const progressSchema = z.object({
  xp: z.number().int().min(0),
  level: z.number().int().min(1),
  streakDays: z.number().int().min(0),
  lastCompletedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  badges: z.array(z.string()),
  history: z.array(
    z.object({
      taskId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      xpEarned: z.number().int().min(0),
      title: z.string().optional(),
      difficulty: difficultySchema.optional(),
      kind: z.enum(["project", "exam", "quick"]).optional(),
    }),
  ),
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
  publicKeyPem: z.string().min(1),
  pairedAt: z.string().min(1),
});
export type Pairing = z.infer<typeof pairingSchema>;

export const userProfileSchema = z.object({
  id: z.string().min(1),
  goals: z.array(z.string()),
  interests: z.array(z.string()),
  currentLevel: z.string(),
  dailyMinutes: z.number().int().positive(),
  targetSkills: z.array(z.string()),
  createdAt: z.string().min(1),
});
export type UserProfile = z.infer<typeof userProfileSchema>;
