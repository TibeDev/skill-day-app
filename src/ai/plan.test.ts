import { describe, expect, it } from "vitest";
import {
  parseExistingPlan,
  parseLessonChunk,
  parseManualPlan,
  parsePlanOutline,
} from "./generate";
import {
  buildChunkPrompt,
  buildManualPlanPrompt,
  buildOutlinePrompt,
  buildShortPlanPrompt,
} from "./prompts";
import { learnerProfileSchema } from "../domain/schemas";
import { assembleLearningPlan, milestoneForIndex } from "../domain/plan";

const profile = learnerProfileSchema.parse({
  id: "p1",
  createdAt: "2026-12-01T00:00:00.000Z",
  displayName: "Alex",
  desiredOutcome: "Build pages",
  targetSkills: ["HTML", "CSS"],
  skillLevels: [
    { name: "HTML", level: "Beginner", focus: "Structure" },
    { name: "CSS", level: "Some practice", focus: "Layout" },
  ],
  preferredFormats: ["video", "article"],
  lessonMinutesMin: 60,
  lessonMinutesMax: 120,
});

const skills = [
  { name: "HTML", level: "Beginner", focus: "Structure" },
  { name: "CSS", level: "Some practice", focus: "Layout" },
];

function quickTask(title: string, estMinutes = 60) {
  return {
    difficulty: "easy" as const,
    title,
    objectives: ["Learn one thing"],
    steps: ["Read", "Practice"],
    resources: [],
    estMinutes,
    kind: "quick" as const,
    spec: { summary: "Short", checklist: ["Do it"] },
  };
}

function projectTask(title: string, estMinutes = 60) {
  return {
    difficulty: "medium" as const,
    title,
    objectives: ["Build one thing"],
    steps: ["Plan", "Build", "Check"],
    resources: [],
    estMinutes,
    kind: "project" as const,
    spec: {
      brief: "Build it",
      deliverables: ["A file"],
      requirements: ["It works"],
      rubric: ["Works"],
    },
  };
}

type TaskJson = ReturnType<typeof quickTask> | ReturnType<typeof projectTask>;

function lessonJson(index: number, options = 1): { skill: string; topic: string; kind: string; tasks: TaskJson[] } {
  const kind = milestoneForIndex(index) ? "milestone" : "lesson";
  return {
    skill: index % 2 === 0 ? "HTML" : "CSS",
    topic: `Topic ${index + 1}`,
    kind,
    tasks:
      kind === "milestone"
        ? [projectTask(`Milestone ${index + 1}`, 240)]
        : Array.from({ length: options }, (_, option) =>
            quickTask(`Task ${index + 1}.${option + 1}`),
          ),
  };
}

function manualPlan(lessons: number, options = 1) {
  return {
    title: "Web plan",
    lessons: Array.from({ length: lessons }, (_, index) => lessonJson(index, options)),
  };
}

describe("manual plan prompt", () => {
  it("describes a date-free multi-skill lesson plan", () => {
    const content = buildManualPlanPrompt({
      profile,
      lessons: 10,
      optionsPerLesson: 2,
      skillOrder: "mix",
      skills,
    })
      .map((message) => message.content)
      .join("\n");

    expect(content).toContain("HTML (Beginner) — focus: Structure");
    expect(content).toContain("Lesson minutes: 60-120 minutes");
    expect(content).toContain('Never use "exam"');
    expect(content).toContain("Lesson numbers 7, 14, 21, and 28 are milestones");
    expect(content).toContain("rotate the skills fairly");
    expect(content).not.toContain("YYYY-MM-DD");
    expect(content).not.toContain('"days"');
  });

  it("offers the skip option in the short and outline prompts", () => {
    const short = buildShortPlanPrompt({
      profile,
      lessons: 5,
      optionsPerLesson: 1,
      skillOrder: "focus",
      skills,
    })
      .map((message) => message.content)
      .join("\n");
    const outline = buildOutlinePrompt({
      profile,
      lessons: 14,
      skillOrder: "focus",
      skills,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
    })
      .map((message) => message.content)
      .join("\n");
    expect(short).toContain("Skip questions and use what you know");
    expect(outline).toContain("Skip questions and use what you know");
    expect(outline).toContain('"totalLessons"');
  });

  it("passes the exact chunk lessons and options count", () => {
    const entries = [6, 7].map((index) => ({
      index,
      skill: index % 2 === 0 ? "HTML" : "CSS",
      kind: milestoneForIndex(index) ? ("milestone" as const) : ("lesson" as const),
    }));
    const content = buildChunkPrompt({
      profile,
      outline: {
        title: "Web plan",
        skills: [
          { name: "HTML", lessons: 4, goals: [], projectArc: "" },
          { name: "CSS", lessons: 4, goals: [], projectArc: "" },
        ],
        totalLessons: 8,
        warnings: [],
      },
      entries,
      optionsPerLesson: 2,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
      chunkIndex: 0,
      totalChunks: 2,
      previousLessons: [],
    })
      .map((message) => message.content)
      .join("\n");
    expect(content).toContain('Lesson 7: skill "HTML", kind "milestone"');
    expect(content).toContain('Lesson 8: skill "CSS", kind "lesson"');
    expect(content).toContain("exactly 2 task option(s)");
    expect(content).not.toContain("YYYY-MM-DD");
  });
});

describe("manual plan parsing", () => {
  it("parses ordered lessons with no dates", () => {
    const parsed = parseManualPlan(JSON.stringify(manualPlan(7, 2)), {
      optionsPerLesson: 2,
      expectedLessons: 7,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
      allowedSkills: ["HTML", "CSS"],
    });
    expect(parsed.lessons).toHaveLength(7);
    expect(parsed.lessons.map((lesson) => lesson.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(parsed.lessons[6].kind).toBe("milestone");
    expect(parsed.lessons[6].tasks).toHaveLength(1);
    expect(parsed.lessons[0].tasks[0].id).toEqual(expect.any(String));
    expect(JSON.stringify(parsed.lessons)).not.toContain('"date"');
  });

  it("rejects the wrong number of lessons", () => {
    expect(() =>
      parseManualPlan(JSON.stringify(manualPlan(2)), {
        optionsPerLesson: 1,
        expectedLessons: 3,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/exactly 3 lessons/i);
  });

  it("rejects the wrong number of options", () => {
    const plan = manualPlan(2);
    plan.lessons[0].tasks = [quickTask("Only one")];
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        optionsPerLesson: 2,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/exactly 2 task option/i);
  });

  it("rejects an exam task in new plan input", () => {
    const plan = manualPlan(1);
    plan.lessons[0].tasks = [
      {
        ...quickTask("Check"),
        kind: "exam",
        spec: {
          topic: "Basics",
          passScore: 70,
          questions: [{ id: "q1", kind: "short", prompt: "Explain" }],
        },
      },
    ] as unknown as ReturnType<typeof quickTask>[];
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow();
  });

  it("requires a milestone on every seventh lesson", () => {
    const plan = manualPlan(7);
    plan.lessons[6] = { ...lessonJson(6, 1), kind: "lesson" };
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/must be kind "milestone"/i);
  });

  it("requires a milestone to be exactly one project", () => {
    const plan = manualPlan(7);
    plan.lessons[6] = {
      ...plan.lessons[6],
      tasks: [projectTask("Milestone"), quickTask("Extra")],
    };
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/one project task/i);
  });

  it("rejects a normal task outside the lesson range but exempts a milestone", () => {
    const shortTask = manualPlan(1);
    shortTask.lessons[0].tasks = [quickTask("Too short", 30)];
    expect(() =>
      parseManualPlan(JSON.stringify(shortTask), {
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/between 60 and 120/i);

    const milestone = parseManualPlan(JSON.stringify(manualPlan(7)), {
      optionsPerLesson: 1,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
    });
    expect(milestone.lessons[6].tasks[0].estMinutes).toBe(240);
  });

  it("rejects a skill outside the plan", () => {
    const plan = manualPlan(1);
    plan.lessons[0].skill = "Chess";
    expect(() =>
      parseManualPlan(JSON.stringify(plan), {
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
        allowedSkills: ["HTML", "CSS"],
      }),
    ).toThrow(/outside the plan/i);
  });

  it("assembles a parsed plan with the expected count", () => {
    const parsed = parseManualPlan(JSON.stringify(manualPlan(2)), {
      optionsPerLesson: 1,
      expectedLessons: 2,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
    });
    const plan = assembleLearningPlan({
      title: parsed.title,
      profileId: "p1",
      sourceProfileUpdatedAt: "2026-12-01T00:00:00.000Z",
      generatedBy: "manual",
      lessons: parsed.lessons,
      expectedLessons: 2,
    });
    expect(plan.version).toBe(2);
    expect(plan.lessons).toHaveLength(2);
  });
});

describe("importing existing plans", () => {
  it("accepts the new lesson shape and strips dates", () => {
    const task = { ...quickTask("Imported task"), id: "keep-me", date: "2026-12-11" };
    const parsed = parseExistingPlan(
      JSON.stringify({
        title: "Imported",
        lessons: [
          {
            skill: "HTML",
            topic: "Layout",
            kind: "lesson",
            tasks: [task, quickTask("Generated id")],
          },
        ],
      }),
      { skill: "Fallback" },
    );
    expect(parsed.lessons[0].tasks[0].id).toBe("keep-me");
    expect(parsed.lessons[0].tasks[1].id).toEqual(expect.any(String));
    expect(JSON.stringify(parsed.lessons)).not.toContain('"date"');
  });

  it("sorts legacy days by date, keeps task ids, and keeps exams", () => {
    const parsed = parseExistingPlan(
      JSON.stringify({
        title: "Legacy",
        days: [
          {
            date: "2026-12-12",
            tasks: [
              {
                ...quickTask("Second"),
                id: "second",
                date: "2026-12-12",
              },
            ],
          },
          {
            date: "2026-12-11",
            tasks: [
              {
                id: "exam-1",
                date: "2026-12-11",
                difficulty: "medium",
                title: "Self-check",
                objectives: ["Recall"],
                steps: ["Answer"],
                resources: [],
                estMinutes: 30,
                kind: "exam",
                spec: {
                  topic: "Basics",
                  passScore: 70,
                  questions: [{ id: "q1", kind: "short", prompt: "Explain" }],
                },
              },
            ],
          },
        ],
      }),
      { skill: "Fallback" },
    );
    expect(parsed.lessons).toHaveLength(2);
    expect(parsed.lessons[0].skill).toBe("Fallback");
    expect(parsed.lessons[0].topic).toBe("Self-check");
    expect(parsed.lessons[0].tasks[0]).toMatchObject({ id: "exam-1", kind: "exam" });
    expect(parsed.lessons[1].tasks[0].id).toBe("second");
    expect(JSON.stringify(parsed.lessons)).not.toContain('"date"');
  });
});

describe("outline and chunk parsing", () => {
  it("parses an outline and checks the lesson total", () => {
    const outline = parsePlanOutline(
      JSON.stringify({
        title: "Web plan",
        skills: [
          { name: "HTML", lessons: 4, goals: ["Structure"], projectArc: "A page" },
          { name: "CSS", lessons: 3, goals: ["Layout"], projectArc: "A layout" },
        ],
        totalLessons: 7,
        warnings: [],
      }),
    );
    expect(outline.skills).toHaveLength(2);
    expect(() =>
      parsePlanOutline(
        JSON.stringify({
          ...outline,
          totalLessons: 8,
        }),
      ),
    ).toThrow(/sum of skill lessons/i);
  });

  it("parses a chunk with exact skills, kinds, and indexes", () => {
    const chunk = {
      title: "Web plan",
      lessons: [
        {
          skill: "HTML",
          topic: "Milestone one",
          kind: "milestone",
          tasks: [projectTask("Big project")],
        },
        {
          skill: "CSS",
          topic: "Next lesson",
          kind: "lesson",
          tasks: [quickTask("Next task"), quickTask("Other task")],
        },
      ],
    };
    const parsed = parseLessonChunk(JSON.stringify(chunk), {
      expected: [
        { index: 6, skill: "HTML", kind: "milestone" },
        { index: 7, skill: "CSS", kind: "lesson" },
      ],
      optionsPerLesson: 2,
      lessonMinutesMin: 60,
      lessonMinutesMax: 120,
      title: "Web plan",
    });
    expect(parsed.lessons.map((lesson) => lesson.index)).toEqual([6, 7]);
    expect(parsed.lessons[0].kind).toBe("milestone");
  });

  it("rejects a chunk with the wrong skill or a task outside the range", () => {
    const chunk = {
      title: "Web plan",
      lessons: [
        {
          skill: "CSS",
          topic: "Wrong skill",
          kind: "lesson",
          tasks: [quickTask("Too short", 10)],
        },
      ],
    };
    expect(() =>
      parseLessonChunk(JSON.stringify(chunk), {
        expected: [{ index: 0, skill: "HTML", kind: "lesson" }],
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/must use skill/i);

    const rightSkill = {
      ...chunk,
      lessons: [{ ...chunk.lessons[0], skill: "HTML" }],
    };
    expect(() =>
      parseLessonChunk(JSON.stringify(rightSkill), {
        expected: [{ index: 0, skill: "HTML", kind: "lesson" }],
        optionsPerLesson: 1,
        lessonMinutesMin: 60,
        lessonMinutesMax: 120,
      }),
    ).toThrow(/between 60 and 120/i);
  });
});
