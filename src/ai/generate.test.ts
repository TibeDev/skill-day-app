import { describe, expect, it } from "vitest";
import type { AiProvider, ChatMessage } from "./types";
import {
  AiGenerationError,
  extractJson,
  generateTask,
  parseTaskResponse,
  summarizeProfile,
} from "./generate";
import type { UserProfile } from "../domain/schemas";

const profile: UserProfile = {
  id: "p1",
  displayName: "Alex",
  goals: ["learn web development"],
  interests: ["coding"],
  currentLevel: "beginner",
  dailyMinutes: 60,
  targetSkills: ["HTML"],
  existingSkills: [],
  desiredOutcome: "",
  pastAttempts: "",
  pace: "",
  scheduleNote: "",
  preferredFormats: ["article"],
  constraints: "",
  motivation: "",
  surveyResponses: [],
  agentBrief: "Build a small website.",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const validTask = {
  difficulty: "easy",
  title: "Learn compound interest",
  objectives: ["Explain compounding", "Compute one example"],
  steps: ["Read a primer", "Work an example"],
  resources: [],
  estMinutes: 45,
  kind: "quick",
  spec: { summary: "Short lesson", checklist: ["Explain it back"] },
};

function scriptedProvider(responses: string[]): AiProvider {
  let index = 0;
  return {
    async complete(_messages: ChatMessage[]) {
      return responses[Math.min(index++, responses.length - 1)];
    },
  };
}

describe("ai generation", () => {
  it("parses a valid task", async () => {
    const task = await generateTask(scriptedProvider([JSON.stringify(validTask)]), {
      profile,
      difficulty: "easy",
      kind: "quick",
    });
    expect(task.title).toBe("Learn compound interest");
    expect(task.spec).toMatchObject({ summary: "Short lesson" });
  });

  it("retries once with a repair message", async () => {
    const task = await generateTask(
      scriptedProvider(["not json", JSON.stringify(validTask)]),
      { profile, difficulty: "easy", kind: "quick" },
    );
    expect(task.title).toBe("Learn compound interest");
  });

  it("fails after one failed repair", async () => {
    await expect(
      generateTask(scriptedProvider(["nope", "still nope"]), {
        profile,
        difficulty: "easy",
        kind: "quick",
      }),
    ).rejects.toBeInstanceOf(AiGenerationError);
  });

  it("repairs a schema mismatch", async () => {
    const wrongKind = { ...validTask, kind: "project", spec: validTask.spec };
    const task = await generateTask(
      scriptedProvider([JSON.stringify(wrongKind), JSON.stringify(validTask)]),
      { profile, difficulty: "easy", kind: "quick" },
    );
    expect(task.kind).toBe("quick");
  });

  it("extracts JSON from markdown fences", () => {
    expect(extractJson("```json\n{\"ok\":true}\n```")).toEqual({ ok: true });
    expect(parseTaskResponse(JSON.stringify(validTask)).title).toBe(
      "Learn compound interest",
    );
  });

  it("summarizes a profile", async () => {
    const summary = await summarizeProfile(
      scriptedProvider([
        JSON.stringify({
          goals: ["ship a website"],
          interests: ["web"],
          currentLevel: "beginner",
          dailyMinutes: 45,
          targetSkills: ["CSS"],
        }),
      ]),
      "I want to build websites.",
    );
    expect(summary.targetSkills).toEqual(["CSS"]);
  });
});
