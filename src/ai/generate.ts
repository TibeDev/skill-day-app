import { z } from "zod";
import { dailyTaskSchema, userProfileSchema } from "../domain/schemas";
import type { DailyTask, UserProfile } from "../domain/schemas";
import { deadlineFor, localDateISO } from "../domain/deadline";
import type { AiProvider, ChatMessage, Difficulty, TaskKind } from "./types";
import { buildProfilePrompt, buildTaskPrompt } from "./prompts";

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
  input: { profile: UserProfile; difficulty: Difficulty; kind: TaskKind },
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

export function materializeProfile(summary: ProfileSummary): UserProfile {
  return {
    ...summary,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
}
