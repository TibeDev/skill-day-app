import { z } from "zod";
import { evaluationSchema } from "../domain/schemas";
import type { DailyTask, Evaluation } from "../domain/schemas";
import { extractJson, runStructured } from "./generate";
import { buildCoachPrompt, buildEvaluationPrompt } from "./prompts";
import type { AiProvider, ChatMessage } from "./types";

export const aiEvaluationSchema = evaluationSchema.omit({
  id: true,
  submissionId: true,
  rawResponse: true,
  provider: true,
});

export type AiEvaluation = z.infer<typeof aiEvaluationSchema>;

export function materializeEvaluation(
  result: AiEvaluation,
  provider: string,
  taskId?: string,
): Evaluation {
  return {
    ...result,
    id: crypto.randomUUID(),
    taskId,
    submissionId: crypto.randomUUID(),
    rawResponse: JSON.stringify(result),
    provider,
  };
}

export async function evaluateTask(
  provider: AiProvider,
  task: DailyTask,
  submission: string,
  providerName = "ai",
): Promise<Evaluation> {
  const result = await runStructured(
    provider,
    buildEvaluationPrompt(task, submission),
    aiEvaluationSchema,
    "evaluation",
  );
  return materializeEvaluation(result, providerName, task.id);
}

export function parseEvaluationResponse(text: string): AiEvaluation {
  return aiEvaluationSchema.parse(extractJson(text));
}

export async function askCoach(
  provider: AiProvider,
  task: DailyTask,
  transcript: ChatMessage[],
  question: string,
): Promise<string> {
  return provider.complete(buildCoachPrompt(task, transcript, question));
}
