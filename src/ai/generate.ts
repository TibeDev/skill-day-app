import { z } from "zod";
import { plannedTaskInputSchema } from "../domain/schemas";
import type { PlannedTask, PlannedTaskInput } from "../domain/schemas";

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

function manualPlanSchema(optionsPerDay: number) {
  return z.object({
    title: z.string().min(1),
    days: z.array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        tasks: z.array(plannedTaskInputSchema).length(optionsPerDay),
      }),
    ),
  });
}

export function parseExistingPlan(text: string): {
  title: string;
  startDate: string;
  days: { date: string; tasks: PlannedTask[] }[];
} {
  const parsed = z
    .object({
      title: z.string().min(1),
      days: z
        .array(
          z.object({
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            tasks: z.array(plannedTaskInputSchema),
          }),
        )
        .min(1),
    })
    .parse(extractJson(text));
  const sorted = [...parsed.days].sort((left, right) => left.date.localeCompare(right.date));
  return {
    title: parsed.title,
    startDate: sorted[0].date,
    days: sorted.map((day) => ({ date: day.date, tasks: withIds(day.tasks) })),
  };
}

export function parseManualPlan(
  text: string,
  input: { optionsPerDay: number },
): { title: string; days: { date: string; tasks: PlannedTask[] }[] } {
  const parsed = manualPlanSchema(input.optionsPerDay).parse(extractJson(text));
  return {
    title: parsed.title,
    days: parsed.days.map((day) => ({ date: day.date, tasks: withIds(day.tasks) })),
  };
}
