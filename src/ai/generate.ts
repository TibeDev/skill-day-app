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
  MANUAL_CHUNK_DAYS,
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

function outlineSchema(startDate: string, days: number, optionsPerDay: number) {
  return z
    .object({
      title: z.string().min(1),
      days: z.array(
        z.object({
          index: z.number().int().min(0),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          options: z
            .array(
              z.object({
                focus: z.string().min(1),
                kind: z.enum(["quick", "project", "exam"]),
                difficulty: z.enum(["easy", "medium", "hard"]),
              }),
            )
            .length(optionsPerDay),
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

function batchSlots(outlineSlice: PlanOutlineDay[]): { date: string; kind: string }[] {
  return outlineSlice.flatMap((day) =>
    day.options.map((option) => ({ date: day.date, kind: option.kind })),
  );
}

function batchSchema(outlineSlice: PlanOutlineDay[]) {
  const slots = batchSlots(outlineSlice);
  return z
    .object({
      tasks: z.array(plannedTaskInputSchema),
    })
    .superRefine((batch, ctx) => {
      if (batch.tasks.length !== slots.length) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks"],
          message: `Batch must contain exactly ${slots.length} tasks.`,
        });
      }
      batch.tasks.forEach((task, index) => {
        const expected = slots[index];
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
  input: { profile: LearnerProfile; startDate: string; days: number; optionsPerDay?: number },
): Promise<PlanOutline> {
  const optionsPerDay = input.optionsPerDay ?? 1;
  return runStructured(
    provider,
    buildPlanOutlinePrompt({ ...input, optionsPerDay }),
    outlineSchema(input.startDate, input.days, optionsPerDay),
    "plan outline",
  );
}

export function parsePlanOutline(
  text: string,
  startDate: string,
  days: number,
  optionsPerDay = 1,
): PlanOutline {
  return outlineSchema(startDate, days, optionsPerDay).parse(extractJson(text));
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

function manualChunkSchema(expectedDates: string[], optionsPerDay: number) {
  return z
    .object({
      title: z.string().min(1),
      complete: z.boolean(),
      days: z.array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          tasks: z.array(plannedTaskInputSchema).length(optionsPerDay),
        }),
      ),
    })
    .superRefine((chunk, ctx) => {
      if (chunk.days.length !== expectedDates.length) {
        ctx.addIssue({
          code: "custom",
          path: ["days"],
          message: `Chunk must contain exactly ${expectedDates.length} days.`,
        });
      }
      chunk.days.forEach((day, index) => {
        const expected = expectedDates[index];
        if (!expected) return;
        if (day.date !== expected) {
          ctx.addIssue({
            code: "custom",
            path: ["days", index, "date"],
            message: `Expected date ${expected}.`,
          });
        }
        day.tasks.forEach((task, taskIndex) => {
          if (task.date !== day.date) {
            ctx.addIssue({
              code: "custom",
              path: ["days", index, "tasks", taskIndex, "date"],
              message: `Expected date ${day.date}.`,
            });
          }
          if (!specsMatchKind({ ...task, id: "candidate" })) {
            ctx.addIssue({
              code: "custom",
              path: ["days", index, "tasks", taskIndex, "spec"],
              message: "Task spec does not match task kind.",
            });
          }
        });
      });
    });
}

export function parseManualPlanChunk(
  text: string,
  input: {
    startDate: string;
    fromDayIndex: number;
    chunkDays?: number;
    daysTotal: number;
    optionsPerDay: number;
  },
): { title: string; complete: boolean; tasks: PlannedTask[]; daysReceived: number } {
  const chunkDays = input.chunkDays ?? MANUAL_CHUNK_DAYS;
  const expectedDates = planDates(input.startDate, input.daysTotal).slice(
    input.fromDayIndex,
    input.fromDayIndex + chunkDays,
  );
  const parsed = manualChunkSchema(expectedDates, input.optionsPerDay).parse(
    extractJson(text),
  );
  const tasks = withIds(parsed.days.flatMap((day) => day.tasks));
  return {
    title: parsed.title,
    complete: input.fromDayIndex + parsed.days.length >= input.daysTotal,
    tasks,
    daysReceived: parsed.days.length,
  };
}

function fullPlanSchema(startDate: string, days: number, optionsPerDay: number) {
  return z
    .object({
      title: z.string().min(1),
      tasks: z.array(plannedTaskInputSchema),
    })
    .superRefine((value, ctx) => {
      const expected = planDates(startDate, days).flatMap((date) =>
        Array.from({ length: optionsPerDay }, () => date),
      );
      if (value.tasks.length !== expected.length) {
        ctx.addIssue({
          code: "custom",
          path: ["tasks"],
          message: `Plan must contain exactly ${expected.length} tasks.`,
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
  input: {
    profile: LearnerProfile;
    startDate: string;
    days: number;
    optionsPerDay?: number;
  },
): LearningPlan {
  const optionsPerDay = input.optionsPerDay ?? 1;
  const parsed = fullPlanSchema(input.startDate, input.days, optionsPerDay).parse(
    extractJson(text),
  );
  const tasks = withIds(parsed.tasks);
  const dates = planDates(input.startDate, input.days);
  return assembleLearningPlan({
    title: parsed.title,
    startDate: input.startDate,
    profileId: input.profile.id,
    sourceProfileUpdatedAt: input.profile.updatedAt ?? input.profile.createdAt,
    generatedBy: "manual",
    days: dates.map((date) => ({ date, tasks: tasks.filter((task) => task.date === date) })),
  });
}

export async function generateLearningPlan(
  provider: AiProvider,
  input: {
    profile: LearnerProfile;
    startDate: string;
    days: number;
    optionsPerDay?: number;
    generatedBy?: LearningPlan["generatedBy"];
  },
  onProgress?: (message: string) => void,
): Promise<LearningPlan> {
  const optionsPerDay = input.optionsPerDay ?? 1;
  onProgress?.("Building the plan outline.");
  const outline = await generatePlanOutline(provider, { ...input, optionsPerDay });
  const tasks: PlannedTask[] = [];
  const daysPerBatch = Math.max(1, Math.floor(21 / optionsPerDay));
  for (let index = 0; index < outline.days.length; index += daysPerBatch) {
    const slice = outline.days.slice(index, index + daysPerBatch);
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
    days: outline.days.map((day) => ({
      date: day.date,
      tasks: tasks.filter((task) => task.date === day.date),
    })),
  });
  const issues = validateLearningPlan(plan);
  if (issues.length > 0) throw new AiGenerationError(issues[0]);
  return plan;
}
