import { z } from "zod";
import { plannedTaskSchema } from "../domain/schemas";
import type { PlannedTask } from "../domain/schemas";
import { planDates, specsMatchKind } from "../domain/plan";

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

const plannedTaskInputSchema = plannedTaskSchema.omit({ id: true });

function withIds(tasks: z.infer<typeof plannedTaskInputSchema>[]): PlannedTask[] {
  return tasks.map((task) => ({
    ...task,
    id: crypto.randomUUID(),
  }));
}

function manualPlanSchema(expectedDates: string[], optionsPerDay: number) {
  return z
    .object({
      title: z.string().min(1),
      days: z.array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          tasks: z.array(plannedTaskInputSchema).length(optionsPerDay),
        }),
      ),
    })
    .superRefine((plan, ctx) => {
      if (plan.days.length !== expectedDates.length) {
        ctx.addIssue({
          code: "custom",
          path: ["days"],
          message: `Plan must contain exactly ${expectedDates.length} days.`,
        });
      }
      plan.days.forEach((day, index) => {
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
            tasks: z.array(plannedTaskInputSchema).min(1).max(5),
          }),
        )
        .min(1)
        .max(31),
    })
    .parse(extractJson(text));
  const sorted = [...parsed.days].sort((left, right) => left.date.localeCompare(right.date));
  const startDate = sorted[0].date;
  const expectedDates = planDates(startDate, sorted.length);
  sorted.forEach((day, index) => {
    if (day.date !== expectedDates[index]) {
      throw new Error(`Day ${index + 1} must be ${expectedDates[index]}, but the plan has ${day.date}.`);
    }
    day.tasks.forEach((task) => {
      if (task.date !== day.date) {
        throw new Error(`Day ${index + 1} has a task dated ${task.date}; it must be ${day.date}.`);
      }
    });
  });
  return {
    title: parsed.title,
    startDate,
    days: sorted.map((day) => ({ date: day.date, tasks: withIds(day.tasks) })),
  };
}

export function parseManualPlan(
  text: string,
  input: {
    startDate: string;
    days: number;
    optionsPerDay: number;
  },
): { title: string; tasks: PlannedTask[] } {
  const expectedDates = planDates(input.startDate, input.days);
  const parsed = manualPlanSchema(expectedDates, input.optionsPerDay).parse(
    extractJson(text),
  );
  return {
    title: parsed.title,
    tasks: withIds(parsed.days.flatMap((day) => day.tasks)),
  };
}
