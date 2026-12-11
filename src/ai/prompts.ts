import type { ChatMessage } from "./types";
import type { Difficulty, UserProfile } from "../domain/schemas";
import type { TaskKind } from "./types";

export type GenerationInput = {
  profile: UserProfile;
  difficulty: Difficulty;
  kind: TaskKind;
};

function profileBlock(profile: UserProfile): string {
  return [
    `Goals: ${profile.goals.join(", ") || "not specified"}`,
    `Interests: ${profile.interests.join(", ") || "not specified"}`,
    `Current level: ${profile.currentLevel || "not specified"}`,
    `Daily minutes available: ${profile.dailyMinutes}`,
    `Target skills: ${profile.targetSkills.join(", ") || "not specified"}`,
  ].join("\n");
}

export function buildTaskPrompt(input: GenerationInput): ChatMessage[] {
  const kindRule =
    input.kind === "quick"
      ? 'Use kind "quick" and spec {"summary": string, "checklist": string[]}.'
      : input.kind === "exam"
        ? 'Use kind "exam" and spec {"topic": string, "passScore": number 0-100, "questions": [{"id": string, "kind": "mcq"|"short"|"scenario", "prompt": string, "choices"?: string[], "answerKey"?: string}]}.'
        : 'Use kind "project" and spec {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}.';

  const targetMinutes =
    input.difficulty === "easy" ? "30-60" : input.difficulty === "medium" ? "90-180" : "240-360";

  return [
    {
      role: "system",
      content:
        "You design one daily learning task for a self-improvement app. Reply with JSON only, no markdown. " +
        "The task must be specific, checkable, and fit the requested difficulty. " +
        "Requirements must be objectively verifiable, not vague.",
    },
    {
      role: "user",
      content:
        `Create a ${input.difficulty} daily task for this learner.\n\n${profileBlock(input.profile)}\n\n` +
        `Estimated minutes: ${targetMinutes}. ${kindRule}\n\n` +
        "Return exactly this JSON shape: " +
        '{"difficulty": "easy"|"medium"|"hard", "title": string, "objectives": string[], ' +
        '"steps": string[], "resources": [{"label": string, "url": string}], "estMinutes": number, ' +
        '"kind": "project"|"exam"|"quick", "spec": object}. ' +
        "Use 2-4 objectives, 3-6 steps, and 0-3 real resource URLs.",
    },
  ];
}

export function buildProfilePrompt(raw: string): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You turn free-form learner notes into a compact profile. Reply with JSON only, no markdown.",
    },
    {
      role: "user",
      content:
        `Learner notes:\n${raw}\n\n` +
        "Return exactly: " +
        '{"goals": string[], "interests": string[], "currentLevel": string, ' +
        '"dailyMinutes": number, "targetSkills": string[]}.',
    },
  ];
}
