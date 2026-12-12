import type { ChatMessage } from "./types";
import type { DailyTask, Difficulty, LearnerProfile } from "../domain/schemas";
import { addDaysISO } from "../domain/plan";
import type { TaskKind } from "./types";

export const MANUAL_CHUNK_DAYS = 10;

export type GenerationInput = {
  profile: LearnerProfile;
  difficulty: Difficulty;
  kind: TaskKind;
};

function profileBlock(profile: LearnerProfile): string {
  return [
    `Display name: ${profile.displayName || "not specified"}`,
    `Goals: ${profile.goals.join(", ") || "not specified"}`,
    `Interests: ${profile.interests.join(", ") || "not specified"}`,
    `Current level: ${profile.currentLevel || "not specified"}`,
    `Daily minutes available: ${profile.dailyMinutes}`,
    `Target skill: ${profile.targetSkills.join(", ") || "not specified"}`,
    `Target outcome: ${profile.desiredOutcome || "not specified"}`,
    `Already good at: ${profile.existingSkills.length ? profile.existingSkills.map(s => `${s.name} (${s.level || "unspecified level"})`).join(", ") : "not specified"}`,
    `Past attempts and obstacles: ${profile.pastAttempts || "not specified"}`,
    `Preferred learning pace: ${profile.pace || "not specified"}`,
    `Preferred time of day: ${profile.scheduleNote || "not specified"}`,
    `Preferred formats: ${profile.preferredFormats.join(", ") || "not specified"}`,
    `Constraints: ${profile.constraints || "not specified"}`,
    `Motivation: ${profile.motivation || "not specified"}`,
    `Learner brief: ${profile.agentBrief || "not specified"}`,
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

export function buildEvaluationPrompt(task: DailyTask, submission: string): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You are a strict but fair evaluator for a learning app. Grade only against the task requirements and rubric. " +
        "Reply with JSON only, no markdown. Pass only when every requirement is met. " +
        "Cite concrete evidence, not encouragement.",
    },
    {
      role: "user",
      content:
        `Task JSON:
${JSON.stringify(task)}

Submission:
${submission}

` +
        "Return exactly: " +
        '{"verdict": "pass"|"fail", "score": number 0-100, "feedback": string, ' +
        '"metRequirements": string[], "gaps": string[]}.',
    },
  ];
}

export function buildCoachPrompt(
  task: DailyTask,
  transcript: ChatMessage[],
  question: string,
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You are a concise learning coach. Help the learner make progress on their current task. " +
        "Do not claim the task is complete. Do not invent their work. Prefer questions and small next steps.",
    },
    {
      role: "user",
      content: `Current task JSON:
${JSON.stringify(task)}`,
    },
    ...transcript,
    { role: "user", content: question },
  ];
}


export type PlanOutlineOption = {
  focus: string;
  kind: "quick" | "project" | "exam";
  difficulty: Difficulty;
};

export type PlanOutlineDay = {
  index: number;
  date: string;
  options: PlanOutlineOption[];
};

export type PlanOutline = {
  title: string;
  days: PlanOutlineDay[];
};

export function buildAgentBriefPrompt(profile: LearnerProfile): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You write a detailed learner brief for a learning-plan generator. " +
        "Keep the learner's own goals, constraints, and motivation concrete. " +
        "Reply with JSON only, no markdown.",
    },
    {
      role: "user",
      content:
        `Learner survey:
${JSON.stringify(profile.surveyResponses, null, 2)}

${profileBlock(profile)}

` +
        "Write a concise but detailed brief of 200-320 words. " +
        "Name the target skill and what success looks like. " +
        "List existing skills with their levels and build on them. " +
        "Avoid approaches the learner says failed before. " +
        "Respect their pace and preferred time of day. " +
        'Return exactly {"brief": string}.',
    },
  ];
}

export function buildPlanOutlinePrompt(input: {
  profile: LearnerProfile;
  startDate: string;
  days: number;
  optionsPerDay: number;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You design a multi-day learning plan for a self-improvement app. " +
        "Reply with JSON only, no markdown. Each calendar day offers several alternative tasks.",
    },
    {
      role: "user",
      content:
        `Build an outline for ${input.days} consecutive days starting ${input.startDate}.

${profileBlock(input.profile)}

Rules:
- The entire plan teaches ONE skill: the learner's target skill above. Every option on every day is a task for that same skill.
- Options on the same day differ by angle, format, difficulty, or length — never by subject. Never mix unrelated subjects (e.g. if the target skill is web development, no chess, no game development, no unrelated topics).
- Exactly ${input.days} days.
- Dates must be consecutive and start at ${input.startDate}.
- Exactly ${input.optionsPerDay} option(s) per day.
- Options on the same day must be distinct and vary kind, difficulty, or format.
- Progress difficulty from easy to hard across the plan.
- Mix quick practice, projects, and exams.
- No duplicate topics.
- Respect daily minutes and preferred formats.
- index starts at 0.

Return exactly:
{"title": string, "days": [{"index": number, "date": "YYYY-MM-DD", "options": [{"focus": string, "kind": "quick"|"project"|"exam", "difficulty": "easy"|"medium"|"hard"}]}]}`,
    },
  ];
}

export function buildPlanBatchPrompt(input: {
  profile: LearnerProfile;
  outlineSlice: PlanOutlineDay[];
  startDate: string;
}): ChatMessage[] {
  const optionCount = input.outlineSlice.reduce((total, day) => total + day.options.length, 0);
  return [
    {
      role: "system",
      content:
        "You write full daily learning tasks from a plan outline. " +
        "Reply with JSON only, no markdown. Each task must be specific and checkable.",
    },
    {
      role: "user",
      content:
        `Plan start date: ${input.startDate}

${profileBlock(input.profile)}

Outline slice:
${JSON.stringify(input.outlineSlice, null, 2)}

Write one task for every option in the outline slice, for a total of ${optionCount} tasks. Do not add or skip options. Each task date and kind must match its outline option.
- All tasks stay within the learner's target skill above. Options differ by angle, format, difficulty, or length, never by subject.
- quick spec: {"summary": string, "checklist": string[]}
- project spec: {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}
- exam spec: {"topic": string, "passScore": number 0-100, "questions": [{"id": string, "kind": "mcq"|"short"|"scenario", "prompt": string, "choices"?: string[], "answerKey"?: string}]}
Requirements must be objectively verifiable. Projects need a rubric. Exams need answer keys.

Return exactly:
{"tasks": [{"date": "YYYY-MM-DD", "difficulty": "easy"|"medium"|"hard", "title": string, "objectives": string[], "steps": string[], "resources": [{"label": string, "url": string}], "estMinutes": number, "kind": "quick"|"project"|"exam", "spec": object}]}`,
    },
  ];
}

export function buildManualPlanPrompt(input: {
  profile: LearnerProfile;
  startDate: string;
  days: number;
  optionsPerDay: number;
  fromDayIndex?: number;
  daysTotal?: number;
}): ChatMessage[] {
  const total = input.daysTotal ?? input.days;
  const from = input.fromDayIndex ?? 0;
  const chunkDays = Math.min(total - from, MANUAL_CHUNK_DAYS);
  const firstDate = addDaysISO(input.startDate, from);
  const lastDate = addDaysISO(input.startDate, from + chunkDays - 1);
  const firstDay = from + 1;
  const lastDay = from + chunkDays;
  const dates = Array.from({ length: chunkDays }, (_, index) =>
    addDaysISO(input.startDate, from + index),
  );
  const complete = lastDay >= total;

  return [
    {
      role: "system",
      content:
        "You write complete multi-day learning plan chunks. " +
        "Reply with JSON only, no markdown. Each task must be specific and checkable.",
    },
    {
      role: "user",
      content:
        `Write complete daily tasks for days ${firstDay}-${lastDay} of a ${total}-day learning plan that starts ${input.startDate}.

${profileBlock(input.profile)}

This chunk covers ${firstDate} through ${lastDate}: exactly ${chunkDays} consecutive days.

Rules:
- The entire plan teaches ONE skill: the learner's target skill above. Every option on every day is a task for that same skill.
- Options on the same day differ by angle, format, difficulty, or length — never by subject. Never mix unrelated subjects (e.g. if the target skill is web development, no chess, no game development, no unrelated topics).
- Return exactly ${chunkDays} days: ${dates.join(", ")}.
- Exactly ${input.optionsPerDay} option(s) per day. Do not add or skip tasks.
- Progress difficulty from easy to hard across the whole ${total}-day plan; this chunk is days ${firstDay}-${lastDay}.
- Mix quick practice, projects, and exams. No duplicate topics. Respect daily minutes and preferred formats.
- Each task needs 2-4 objectives, 3-6 steps, 0-3 real resource URLs, and a realistic estMinutes.
- quick spec: {"summary": string, "checklist": string[]}
- project spec: {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}
- exam spec: {"topic": string, "passScore": number 0-100, "questions": [{"id": string, "kind": "mcq"|"short"|"scenario", "prompt": string, "choices"?: string[], "answerKey"?: string}]}
- Requirements must be objectively verifiable. Projects need a rubric. Exams need answer keys.

Set "complete" to ${complete ? "true" : "false"} because ${complete ? "this chunk reaches the last day" : `${total - lastDay} days remain`}.

Return exactly:
{"title": string, "complete": boolean, "days": [{"date": "YYYY-MM-DD", "tasks": [{"date": "YYYY-MM-DD", "difficulty": "easy"|"medium"|"hard", "title": string, "objectives": string[], "steps": string[], "resources": [{"label": string, "url": string}], "estMinutes": number, "kind": "quick"|"project"|"exam", "spec": object}]}]}`,
    },
  ];
}
