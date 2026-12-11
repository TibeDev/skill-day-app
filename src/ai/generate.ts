import { z } from "zod";
import { dailyTaskSchema, plannedTaskSchema, userProfileSchema } from "../domain/schemas";
import type { DailyTask, LearnerProfile, PlannedTask } from "../domain/schemas";
import { deadlineFor, localDateISO } from "../domain/deadline";
import {
  assembleLearningPlan,
  planDates,
  specsMatchKind,
  validateLearningPlan,
} from "../domain/plan";
import type { LearningPlan } from "../domain/schemas";
import type { AiProvider, ChatMessage, Difficulty, TaskKind } from "./types";
import {
  buildAgentBriefPrompt,
  buildPlanBatchPrompt,
  buildPlanOutlinePrompt,
  buildProfilePrompt,
  buildTaskPrompt,
} from "./prompts";
import type { PlanOutline, PlanOutlineDay } from "./prompts";

export const generatedTaskSchema = dailyTaskSchema
  .omit({ id: true, date: true, deadlineISO: true, status: true })
  .superRefine((task, ctx) => {
    if (task.kind === "quick" && !("summary" in task.spec)) {
      ctx.addIssue({ code: "custom", path: ["spec"], message: "quick task needs a summary" });
    }
    if (task.kind === "project" && !("brief" in task.spec)) {
      ctx.addIssue({ code: "custom", path: ["spec"], message: "project task needs a brief" });
    }
    if (task.kind === "exam" && !("questions" in task.spec)) {
      ctx.addIssue({ code: "custom", path: ["spec"], message: "exam task needs questions" });
    }
  });

export type GeneratedTask = z.infer<typeof generatedTaskSchema>;

export const profileSummarySchema = userProfileSchema.omit({ id: true, createdAt: true });
export type ProfileSummary = z.infer<typeof profileSummarySchema>;

export class AiGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiGenerationError";
  }
}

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

export async function runStructured<T>(
  provider: AiProvider,
  messages: ChatMessage[],
  schema: z.ZodType<T>,
  label: string,
): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const content = await provider.complete(messages);
    try {
      return schema.parse(extractJson(content));
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt === 0) {
        messages = [
          ...messages,
          { role: "assistant", content },
          {
            role: "user",
            content:
              `Your last reply was not valid ${label} JSON. Fix it and reply with JSON only. ` +
              `Validation error: ${lastError}`,
          },
        ];
      }
    }
  }
  throw new AiGenerationError(`AI did not return valid ${label} after one repair: ${lastError}`);
}

export function generateTask(
  provider: AiProvider,
  input: { profile: LearnerProfile; difficulty: Difficulty; kind: TaskKind },
): Promise<GeneratedTask> {
  return runStructured(provider, buildTaskPrompt(input), generatedTaskSchema, "task");
}

export function summarizeProfile(
  provider: AiProvider,
  raw: string,
): Promise<ProfileSummary> {
  return runStructured(provider, buildProfilePrompt(raw), profileSummarySchema, "profile");
}

export function parseTaskResponse(text: string): GeneratedTask {
  return generatedTaskSchema.parse(extractJson(text));
}

export function parseProfileResponse(text: string): ProfileSummary {
  return profileSummarySchema.parse(extractJson(text));
}

export function materializeTask(generated: GeneratedTask, deadlineTime: string): DailyTask {
  const date = localDateISO();
  return {
    ...generated,
    id: crypto.randomUUID(),
    date,
    deadlineISO: deadlineFor(date, deadlineTime),
    status: "todo",
  };
}

export function materializeProfile(summary: ProfileSummary): LearnerProfile {
  return {
    ...summary,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
}


export const agentBriefSchema = z.object({
  brief: z.string().min(1),
});

const plannedTaskInputSchema = plannedTaskSchema.omit({ id: true });
export type PlannedTaskInput = z.infer<typeof plannedTaskInputSchema>;

function outlineSchema(startDate: string, days: number) {
  return z
    .object({
      title: z.string().min(1),
      days: z.array(
        z.object({
          index: z.number().int().min(0),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          focus: z.string().min(1),
          kind: z.enum(["quick", "project", "exam"]),
          difficulty: z.enum(["easy", "medium", "hard"]),
        }),
      ),
    })
    .superRefine((outline, ctx) => {
      const expected = planDates(startDate, days);
      if (outline.days.length !== days) {
        ctx.addIssue({
          code: "custom",
          path: ["days"],
          message: `Outline must contain exactly ${days} days.`,
        });
        return;
      }
      outline.days.forEach((day, index) => {
        if (day.index !== index) {
          ctx.addIssue({ code: "custom", path: ["days", index, "index"], message: "Wrong day index." });
        }
        if (day.date !== expected[index]) {
          ctx.addIssue({
            code: "custom",
            path: ["days", index, "date"],
            message: `Expected date ${expected[index]}.`,
          });
        }
      });
    });
}

function batchSchema(outlineSlice: PlanOutlineDay[]) {
  return z
    .object({
      tasks: z.array(plannedTaskInputSchema),
    })
    .superRefine((batch, ctx) => {
      if (batch.tasks.length !== outlineSlice.length) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks"],
          message: `Batch must contain exactly ${outlineSlice.length} tasks.`,
        });
      }
      batch.tasks.forEach((task, index) => {
        const expected = outlineSlice[index];
        if (!expected) return;
        if (task.date !== expected.date) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "date"],
            message: `Expected date ${expected.date}.`,
          });
        }
        if (task.kind !== expected.kind) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "kind"],
            message: `Expected kind ${expected.kind}.`,
          });
        }
        if (!specsMatchKind({ ...task, id: "candidate" })) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "spec"],
            message: "Task spec does not match task kind.",
          });
        }
      });
    });
}

function withIds(tasks: PlannedTaskInput[]): PlannedTask[] {
  return tasks.map((task) => ({ ...task, id: crypto.randomUUID() }));
}

export function generateAgentBrief(
  provider: AiProvider,
  profile: LearnerProfile,
): Promise<string> {
  return runStructured(provider, buildAgentBriefPrompt(profile), agentBriefSchema, "learner brief").then(
    (result) => result.brief,
  );
}

export function generatePlanOutline(
  provider: AiProvider,
  input: { profile: LearnerProfile; startDate: string; days: number },
): Promise<PlanOutline> {
  return runStructured(
    provider,
    buildPlanOutlinePrompt(input),
    outlineSchema(input.startDate, input.days),
    "plan outline",
  );
}

export function parsePlanOutline(text: string, startDate: string, days: number): PlanOutline {
  return outlineSchema(startDate, days).parse(extractJson(text));
}

export function generatePlanBatch(
  provider: AiProvider,
  input: { profile: LearnerProfile; outlineSlice: PlanOutlineDay[]; startDate: string },
): Promise<PlannedTask[]> {
  return runStructured(
    provider,
    buildPlanBatchPrompt(input),
    batchSchema(input.outlineSlice),
    "plan batch",
  ).then((batch) => withIds(batch.tasks));
}

export function parsePlanBatch(text: string, outlineSlice: PlanOutlineDay[]): PlannedTask[] {
  return withIds(batchSchema(outlineSlice).parse(extractJson(text)).tasks);
}

function fullPlanSchema(startDate: string, days: number) {
  return z
    .object({
      title: z.string().min(1),
      tasks: z.array(plannedTaskInputSchema),
    })
    .superRefine((value, ctx) => {
      const expected = planDates(startDate, days);
      if (value.tasks.length !== days) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks"],
          message: `Plan must contain exactly ${days} tasks.`,
        });
        return;
      }
      value.tasks.forEach((task, index) => {
        if (task.date !== expected[index]) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "date"],
            message: `Expected date ${expected[index]}.`,
          });
        }
        if (!specsMatchKind({ ...task, id: "candidate" })) {
          ctx.addIssue({
            code: "custom",
            path: ["tasks", index, "spec"],
            message: "Task spec does not match task kind.",
          });
        }
      });
    });
}

export function parseFullPlan(
  text: string,
  input: { profile: LearnerProfile; startDate: string; days: number },
): LearningPlan {
  const parsed = fullPlanSchema(input.startDate, input.days).parse(extractJson(text));
  return assembleLearningPlan({
    title: parsed.title,
    startDate: input.startDate,
    profileId: input.profile.id,
    sourceProfileUpdatedAt: input.profile.updatedAt ?? input.profile.createdAt,
    generatedBy: "manual",
    tasks: withIds(parsed.tasks),
  });
}

export async function generateLearningPlan(
  provider: AiProvider,
  input: {
    profile: LearnerProfile;
    startDate: string;
    days: number;
    generatedBy?: LearningPlan["generatedBy"];
  },
  onProgress?: (message: string) => void,
): Promise<LearningPlan> {
  onProgress?.("Building the plan outline.");
  const outline = await generatePlanOutline(provider, input);
  const tasks: PlannedTask[] = [];
  for (let index = 0; index < outline.days.length; index += 7) {
    const slice = outline.days.slice(index, index + 7);
    onProgress?.(`Writing days ${index + 1}-${index + slice.length}.`);
    const batch = await generatePlanBatch(provider, {
      profile: input.profile,
      outlineSlice: slice,
      startDate: input.startDate,
    });
    tasks.push(...batch);
  }
  const plan = assembleLearningPlan({
    title: outline.title,
    startDate: input.startDate,
    profileId: input.profile.id,
    sourceProfileUpdatedAt: input.profile.updatedAt ?? input.profile.createdAt,
    generatedBy: input.generatedBy ?? "api",
    tasks,
  });
  const issues = validateLearningPlan(plan);
  if (issues.length > 0) throw new AiGenerationError(issues[0]);
  return plan;
}
