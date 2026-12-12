import type { ChatMessage } from "./types";
import type { LearnerProfile } from "../domain/schemas";
import { planDates } from "../domain/plan";

function profileBlock(profile: LearnerProfile): string {
  return [
    `Display name: ${profile.displayName || "not specified"}`,
    `Goals: ${profile.goals.join(", ") || "not specified"}`,
    `Interests: ${profile.interests.join(", ") || "not specified"}`,
    `Current level: ${profile.currentLevel || "not specified"}`,
    `Daily minutes available: ${profile.dailyMinutes}`,
    `Target skill: ${profile.targetSkills.join(", ") || "not specified"}`,
    `Skills to improve (current level): ${profile.skillLevels.length ? profile.skillLevels.map((skill) => `${skill.name} (${skill.level || "unspecified level"})${skill.focus.trim() ? ` — focus: ${skill.focus.trim()}` : ""}`).join(", ") : "not specified"}`,
    `Target outcome: ${profile.desiredOutcome || "not specified"}`,
    `Already good at: ${profile.existingSkills.length ? profile.existingSkills.map((skill) => `${skill.name} (${skill.level || "unspecified level"})`).join(", ") : "not specified"}`,
    `Past attempts and obstacles: ${profile.pastAttempts || "not specified"}`,
    `Preferred time of day: ${profile.scheduleNote || "not specified"}`,
    `Preferred formats: ${profile.preferredFormats.join(", ") || "not specified"}`,
    `Constraints: ${profile.constraints || "not specified"}`,
    `Motivation: ${profile.motivation || "not specified"}`,
    `Anything else: ${profile.anythingElse || "not specified"}`,
    `Learner brief: ${profile.agentBrief || "not specified"}`,
  ].join("\n");
}

export function buildManualPlanPrompt(input: {
  profile: LearnerProfile;
  startDate: string;
  days: number;
  optionsPerDay: number;
}): ChatMessage[] {
  const dates = planDates(input.startDate, input.days);
  return [
    {
      role: "system",
      content:
        "You write complete multi-day learning plans in a single reply. " +
        "Reply with JSON only, no markdown outside the one code block. Each task must be specific and checkable.",
    },
    {
      role: "user",
      content:
        `Write the complete ${input.days}-day learning plan that starts ${input.startDate}.

${profileBlock(input.profile)}

Rules:
- The entire plan teaches ONE skill: the learner's target skill above. Every option on every day is a task for that same skill.
- Options on the same day differ by angle, format, difficulty, or length — never by subject. Never mix unrelated subjects (e.g. if the target skill is web development, no chess, no game development, no unrelated topics).
- The "days" array MUST contain exactly ${input.days} entries. Not ${input.days - 1}, not ${input.days + 1}. The reply is rejected otherwise.
- Use these exact dates, in this exact order, one entry per date: ${dates.join(", ")}.
- Each day's "date" MUST equal its listed date, and every task's "date" MUST equal its day's date.
- Exactly ${input.optionsPerDay} option(s) per day. Do not add or skip tasks.
- Progress difficulty from easy to hard across the whole plan.
- Mix quick practice, projects, and exams. No duplicate topics.
- When preferred formats are listed above, every task must include at least one activity in EACH preferred format, so the learner has fallbacks.
- Respect daily minutes, preferred formats, constraints, existing skills, target outcome, and past attempts above.
- Each task needs 2-4 objectives, 3-6 steps, 0-3 real resource URLs, a realistic estMinutes, and a kind-specific spec.
- quick spec: {"summary": string, "checklist": string[]}
- project spec: {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}
- exam spec: {"topic": string, "passScore": number 0-100, "questions": [{"id": string, "kind": "mcq"|"short"|"scenario", "prompt": string, "choices"?: string[], "answerKey"?: string}]}
- Requirements must be objectively verifiable. Projects need a rubric. Exams need answer keys.

Reply with ONLY one \`\`\`json code block containing the JSON below. No text before or after the code block. Keep task text concise so the full plan fits in one reply.

{"title": string, "days": [{"date": "YYYY-MM-DD", "tasks": [{"date": "YYYY-MM-DD", "difficulty": "easy"|"medium"|"hard", "title": string, "objectives": string[], "steps": string[], "resources": [{"label": string, "url": string}], "estMinutes": number, "kind": "quick"|"project"|"exam", "spec": object}]}]}`,
    },
  ];
}
