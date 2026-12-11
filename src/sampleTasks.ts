import type { DailyTask, Difficulty } from "./domain/schemas";
import { deadlineFor, localDateISO } from "./domain/deadline";

type TaskTemplate = Omit<DailyTask, "id" | "date" | "deadlineISO" | "status">;

const TEMPLATES: Record<Difficulty, TaskTemplate> = {
  easy: {
    difficulty: "easy",
    title: "Learn the basics of compound interest",
    objectives: [
      "Explain compound interest in your own words",
      "Compute growth over 10 years for one example",
    ],
    steps: [
      "Read a short primer on compounding",
      "Work through one example by hand",
      "Write a three-sentence summary",
    ],
    resources: [
      { label: "Investopedia: Compound Interest", url: "https://www.investopedia.com/terms/c/compoundinterest.asp" },
    ],
    estMinutes: 45,
    kind: "quick",
    spec: {
      summary: "Quick lesson with a written explain-back.",
      checklist: ["Summarize the concept", "Show the math for one example"],
    },
  },
  medium: {
    difficulty: "medium",
    title: "Build a personal one-page website",
    objectives: [
      "Understand HTML structure and CSS layout basics",
      "Publish a single responsive page",
    ],
    steps: [
      "Read about semantic HTML",
      "Build the page structure",
      "Style it with flexbox or grid",
      "Check it at phone and desktop widths",
    ],
    resources: [
      { label: "MDN: HTML basics", url: "https://developer.mozilla.org/en-US/docs/Learn/Getting_started_with_the_web/HTML_basics" },
      { label: "MDN: CSS layout", url: "https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout" },
    ],
    estMinutes: 150,
    kind: "project",
    spec: {
      brief: "Create a one-page site about yourself or a topic you like.",
      deliverables: ["index.html", "styles.css", "One screenshot at mobile width"],
      requirements: [
        "Uses semantic elements (header, main, footer)",
        "Layout is responsive at 375px and 1280px",
        "Includes at least one image and one link",
      ],
      rubric: [
        "Structure is valid and readable",
        "Layout does not overflow on mobile",
        "Content is complete and coherent",
      ],
    },
  },
  hard: {
    difficulty: "hard",
    title: "Learn Python basics and build a small CLI app",
    objectives: [
      "Use variables, functions, loops and conditionals",
      "Ship a working command-line program",
    ],
    steps: [
      "Work through a Python beginner tutorial",
      "Design a small tool (for example a unit converter)",
      "Implement it with input validation",
      "Test at least three inputs and document usage",
    ],
    resources: [
      { label: "Python tutorial", url: "https://docs.python.org/3/tutorial/" },
      { label: "Automate the Boring Stuff", url: "https://automatetheboringstuff.com/" },
    ],
    estMinutes: 300,
    kind: "project",
    spec: {
      brief: "Build a small CLI tool that solves one practical problem.",
      deliverables: ["Source file", "README with usage", "Three sample runs"],
      requirements: [
        "Handles invalid input without crashing",
        "Uses at least two functions",
        "README explains how to run it",
      ],
      rubric: [
        "Program works for the stated inputs",
        "Code is organized and readable",
        "Error handling is present",
      ],
    },
  },
};

export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];

export function createSampleTask(difficulty: Difficulty, deadlineTime: string): DailyTask {
  const date = localDateISO();
  const template = TEMPLATES[difficulty];
  return {
    ...structuredClone(template),
    id: crypto.randomUUID(),
    date,
    deadlineISO: deadlineFor(date, deadlineTime),
    status: "todo",
  };
}
