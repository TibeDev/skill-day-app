import type { ChatMessage } from "./types";
import type { LearnerProfile, LessonPlanEntry, PlanOutline } from "../domain/schemas";
import type { SkillOrder } from "../domain/draft";

export type PlanSkill = { name: string; level: string; focus: string };

function profileBlock(profile: LearnerProfile): string {
  return [
    `Display name: ${profile.displayName || "not specified"}`,
    `Lesson minutes: ${profile.lessonMinutesMin}-${profile.lessonMinutesMax} minutes`,
    `Target skills: ${profile.targetSkills.join(", ") || "not specified"}`,
    `Skills to improve (current level): ${profile.skillLevels.length ? profile.skillLevels.map((skill) => `${skill.name} (${skill.level || "unspecified level"})${skill.focus.trim() ? ` — focus: ${skill.focus.trim()}` : ""}`).join(", ") : "not specified"}`,
    `Target outcome: ${profile.desiredOutcome || "not specified"}`,
    `Preferred formats: ${profile.preferredFormats.join(", ") || "not specified"}`,
    `Constraints: ${profile.constraints || "not specified"}`,
    `Motivation: ${profile.motivation || "not specified"}`,
    `Anything else: ${profile.anythingElse || "not specified"}`,
    `Learner brief: ${profile.agentBrief || "not specified"}`,
  ].join("\n");
}

function skillsBlock(skills: PlanSkill[]): string {
  return skills
    .map(
      (skill) =>
        `- ${skill.name} (${skill.level || "unspecified level"})${skill.focus.trim() ? ` — focus: ${skill.focus.trim()}` : ""}`,
    )
    .join("\n");
}

function orderRule(skillOrder: SkillOrder): string {
  return skillOrder === "focus"
    ? "Skill order is Focus: finish one skill block before the next skill starts. Group lessons by skill in the listed order."
    : "Skill order is Mix: rotate the skills fairly and cycle through them without repeating a skill on consecutive lessons.";
}

const TASK_SCHEMA = `{
  "difficulty": "easy"|"medium"|"hard",
  "title": string,
  "objectives": string[],
  "steps": string[],
  "resources": [{"label": string, "url": string}],
  "estMinutes": number,
  "kind": "quick"|"project",
  "spec": object
}`;

const PLAN_SCHEMA = `{"title": string, "lessons": [{"skill": string, "topic": string, "kind": "lesson"|"milestone", "tasks": [task]}]}`;

function planRules(input: {
  profile: LearnerProfile;
  lessons: number;
  optionsPerLesson: number;
  skillOrder: SkillOrder;
  skills: PlanSkill[];
}): string {
  const milestones =
    input.lessons >= 7
      ? "Lesson numbers 7, 14, 21, and 28 are milestones. There is no other milestone."
      : "This plan is shorter than 7 lessons, so it has no milestone.";
  return `Rules:
- Do not use dates, start dates, weekdays, weekends, or a calendar. Lessons are an ordered sequence.
- The "lessons" array MUST contain exactly ${input.lessons} entries. The reply is rejected otherwise.
- Every lesson teaches exactly one skill and one topic. Both must come from this plan's skills:
${skillsBlock(input.skills)}
- All options in a lesson teach the same skill, topic, and goal. They differ by task activity, never by requiring a harder level.
- Exactly ${input.optionsPerLesson} task option(s) for a normal lesson.
- ${milestones}
- A milestone lesson has exactly one task, and that task must be kind "project", not an option set.
- New plans use only the "quick" and "project" task kinds. Never use "exam". For theory or self-evaluation, ask for a small proof-of-learning project with a concrete deliverable.
- Normal task estimates must be between ${input.profile.lessonMinutesMin} and ${input.profile.lessonMinutesMax} minutes. Milestones are exempt from the time range.
- ${orderRule(input.skillOrder)}
- Respect the learner's preferred formats, constraints, existing skills, target outcome, and past attempts.
- Each task needs 2-4 objectives, 3-6 steps, 0-3 real resource URLs, a realistic estMinutes, and a kind-specific spec.
- quick spec: {"summary": string, "checklist": string[]}
- project spec: {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}
- Requirements must be objectively verifiable. Projects need a rubric.`;
}

export function buildManualPlanPrompt(input: {
  profile: LearnerProfile;
  lessons: number;
  optionsPerLesson: number;
  skillOrder: SkillOrder;
  skills: PlanSkill[];
}): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You write complete self-paced learning plans as an ordered lesson sequence. " +
        "Reply with JSON only, no markdown outside the one code block. Each task must be specific and checkable.",
    },
    {
      role: "user",
      content:
        `Write a complete ${input.lessons}-lesson learning plan.

${profileBlock(input.profile)}

${planRules(input)}

Reply with ONLY one \`\`\`json code block containing ${PLAN_SCHEMA}. No text before or after the code block. Each task object must use this shape: ${TASK_SCHEMA}`,
    },
  ];
}

export function buildShortPlanPrompt(input: {
  profile: LearnerProfile;
  lessons: number;
  optionsPerLesson: number;
  skillOrder: SkillOrder;
  skills: PlanSkill[];
}): ChatMessage[] {
  const base = buildManualPlanPrompt(input);
  return [
    base[0],
    {
      role: "user",
      content:
        `Before writing the plan, ask up to 3 short questions if you need them. Do not ask for facts already in the learner profile. Always offer this skip option: "Skip questions and use what you know." If the learner skips or answers, continue. When you have enough, write the complete plan.

${base[1].content}`,
    },
  ];
}

export function buildOutlinePrompt(input: {
  profile: LearnerProfile;
  lessons: number;
  skillOrder: SkillOrder;
  skills: PlanSkill[];
  lessonMinutesMin: number;
  lessonMinutesMax: number;
}): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You plan a self-paced learning sequence. Reply with an outline JSON only when ready. Do not use dates, weekdays, or weekends.",
    },
    {
      role: "user",
      content:
        `Build an outline for a plan of about ${input.lessons} lessons, one skill per lesson.

${profileBlock({ ...input.profile, lessonMinutesMin: input.lessonMinutesMin, lessonMinutesMax: input.lessonMinutesMax })}

Plan skills:
${skillsBlock(input.skills)}

First ask up to 4 short questions if you need them. Do not ask for facts already in the profile. Always offer this skip option: "Skip questions and use what you know." Once you have enough, or if the learner skips, reply with ONLY one \`\`\`json code block.

Outline rules:
- Use only the plan skills listed above, with these exact names.
- Give each skill a realistic number of lessons. "totalLessons" MUST equal the sum of the skills' lessons and be 1 to 31.
- Aim for ${input.lessons} lessons. If that is unrealistic, recommend a shorter plan and add a clear warning.
- ${orderRule(input.skillOrder)}
- Every 7th lesson in the final plan is a milestone project. Use "projectArc" to describe the larger project that skill builds toward.
- No task details yet.

Outline shape:
{"title": string, "skills": [{"name": string, "lessons": number, "goals": string[], "projectArc": string}], "totalLessons": number, "warnings": string[]}`,
    },
  ];
}

export function buildChunkPrompt(input: {
  profile: LearnerProfile;
  outline: PlanOutline;
  entries: LessonPlanEntry[];
  optionsPerLesson: number;
  lessonMinutesMin: number;
  lessonMinutesMax: number;
  chunkIndex: number;
  totalChunks: number;
  previousLessons: { index: number; skill: string; topic: string }[];
}): ChatMessage[] {
  const lessonLines = input.entries
    .map(
      (entry) =>
        `- Lesson ${entry.index + 1}: skill "${entry.skill}", kind "${entry.kind}"`,
    )
    .join("\n");
  const previous =
    input.previousLessons.length > 0
      ? input.previousLessons
          .map(
            (lesson) =>
              `- Lesson ${lesson.index + 1}: ${lesson.skill} — ${lesson.topic}`,
          )
          .join("\n")
      : "None. This is the first chunk.";

  return [
    {
      role: "system",
      content:
        "You write one chunk of a self-paced learning plan. Reply with JSON only. Do not use dates, weekdays, or weekends.",
    },
    {
      role: "user",
      content:
        `Write lessons ${input.entries[0].index + 1}-${input.entries[input.entries.length - 1].index + 1} of an ordered plan (chunk ${input.chunkIndex + 1} of ${input.totalChunks}).

${profileBlock({ ...input.profile, lessonMinutesMin: input.lessonMinutesMin, lessonMinutesMax: input.lessonMinutesMax })}

Outline:
${JSON.stringify(input.outline)}

Previous lessons:
${previous}

This chunk has exactly ${input.entries.length} lessons, in this exact order:
${lessonLines}

Rules:
- The "lessons" array MUST contain exactly ${input.entries.length} entries, in the same order and with the exact skill and kind above.
- A normal lesson ("kind": "lesson") has exactly ${input.optionsPerLesson} task option(s). All options share the lesson's skill, topic, and goal, and differ by activity.
- A milestone lesson ("kind": "milestone") has exactly one task, and it must be kind "project".
- New tasks use only "quick" and "project". Never use "exam".
- Normal task estimates must be between ${input.lessonMinutesMin} and ${input.lessonMinutesMax} minutes. Milestones are exempt.
- Each task needs 2-4 objectives, 3-6 steps, 0-3 real resource URLs, and a kind-specific spec.
- quick spec: {"summary": string, "checklist": string[]}
- project spec: {"brief": string, "deliverables": string[], "requirements": string[], "rubric": string[]}

Reply with ONLY one \`\`\`json code block containing ${PLAN_SCHEMA}.`,
    },
  ];
}
