import { useMemo, useRef, useState } from "react";
import type { LearnerProfile, PreferredFormat, SavedSkill } from "../../../domain/schemas";
import type { SavedSkillInput } from "../../../domain/skills";
import { ArrowLeft, X } from "../../shared/Icon";
import {
  BasicsStep,
  ExtrasStep,
  LearningStep,
  ReviewStep,
  SkillsStep,
  skillLabel,
  type SkillRow,
} from "./OnboardingSteps";

const STEPS = [
  {
    key: "basics",
    question: "Let's set up your coach",
    helper: "Next you will set up the plan prompt.",
    optional: false,
  },
  {
    key: "skills",
    question: "What do you want to get better at?",
    helper: "Add one skill. Add more if you like.",
    optional: false,
  },
  {
    key: "learning",
    question: "How do you like to learn?",
    helper: "Pick any that sound good.",
    optional: true,
  },
  {
    key: "extras",
    question: "Anything else your coach should know?",
    helper: "Skip anything you do not want to answer.",
    optional: true,
  },
  {
    key: "review",
    question: "Ready to save your profile?",
    helper: "Check your answers. Next you will set up the plan prompt.",
    optional: false,
  },
] as const;

const FIRST_RUN_STEPS = [
  {
    key: "basics",
    question: "What's your name?",
    helper: "Your coach uses it to greet you. You can change it later.",
    optional: false,
  },
  {
    key: "choice",
    question: "Import or create a plan?",
    helper: "Import one you already have, or answer a few questions to build a new one.",
    optional: false,
  },
  {
    key: "goal",
    question: "What do you want to get better at?",
    helper: "This shapes the plan and the project you build.",
    optional: false,
  },
  {
    key: "skills",
    question: "What skills do you want to improve?",
    helper: "Add one skill. Add more if you like.",
    optional: false,
  },
  {
    key: "learning",
    question: "How do you like to learn?",
    helper: "Pick any that sound good.",
    optional: true,
  },
  {
    key: "extras",
    question: "Anything else your coach should know?",
    helper: "Skip anything you do not want to answer.",
    optional: true,
  },
  {
    key: "review",
    question: "Ready to save your profile?",
    helper: "Check your answers. Next you will set up the plan prompt.",
    optional: false,
  },
] as const;

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function surveyFor(profile: LearnerProfile) {
  return [
    { id: "name", question: "What should the coach call you?", answer: profile.displayName },
    {
      id: "goal",
      question: "What do you want to learn or get better at?",
      answer: profile.desiredOutcome,
    },
    {
      id: "skills",
      question: "Which skills do you want to improve, and where are you now?",
      answer: profile.skillLevels.map(skillLabel).join(", "),
    },
    {
      id: "whyNow",
      question: "What makes now the right moment?",
      answer: profile.motivation,
    },
    {
      id: "constraints",
      question: "Anything the plan should respect?",
      answer: profile.constraints,
    },
    {
      id: "formats",
      question: "How do you like to learn?",
      answer: profile.preferredFormats.join(", "),
    },
    {
      id: "anythingElse",
      question: "Anything else the coach should know?",
      answer: profile.anythingElse,
    },
  ];
}

function briefDraft(profile: LearnerProfile): string {
  const skills = profile.targetSkills.length > 0 ? profile.targetSkills.join(", ") : "foundational skills";
  const skillLevels = profile.skillLevels.map(skillLabel).join(", ");
  const formats = profile.preferredFormats.length > 0 ? profile.preferredFormats.join(", ") : "mixed formats";
  return [
    `${profile.displayName || "This learner"} wants to build ${skills}.`,
    profile.desiredOutcome ? `Their goal: ${profile.desiredOutcome}.` : "",
    skillLevels ? `Current levels: ${skillLevels}.` : "",
    profile.motivation ? `Why now: ${profile.motivation}.` : "",
    profile.constraints ? `Constraints: ${profile.constraints}.` : "",
    `They can invest about ${profile.lessonMinutesMin}-${profile.lessonMinutesMax} minutes per lesson.`,
    `They prefer ${formats}. Every task should end in a concrete, checkable outcome.`,
    profile.anythingElse ? `Also: ${profile.anythingElse}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function OnboardingWizard({
  initialProfile,
  skipName = false,
  blank = false,
  finishLabel = "Finish setup",
  savedSkills = [],
  onSavedSkillUpdate,
  onComplete,
  onCancel,
  onImport,
}: {
  initialProfile: LearnerProfile | null;
  skipName?: boolean;
  blank?: boolean;
  finishLabel?: string;
  savedSkills?: SavedSkill[];
  onSavedSkillUpdate?: (
    id: string,
    patch: Partial<Pick<SavedSkill, "name" | "level" | "focus">>,
  ) => void;
  onComplete: (profile: LearnerProfile, savedSkills: SavedSkillInput[]) => void;
  onCancel?: () => void;
  onImport?: (displayName: string) => void;
}) {
  const seed = blank ? null : initialProfile;
  const seededName = seed?.displayName ?? (skipName ? (initialProfile?.displayName ?? "") : "");
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(seededName);
  const [desiredOutcome, setDesiredOutcome] = useState(seed?.desiredOutcome ?? "");
  const skillInputs = useRef<(HTMLInputElement | null)[]>([]);
  const [skillRows, setSkillRows] = useState<SkillRow[]>(() => {
    const attach = (skill: { name: string; level: string; focus: string }): SkillRow => {
      const saved = savedSkills.find(
        (item) => item.name.trim().toLowerCase() === skill.name.trim().toLowerCase(),
      );
      return {
        name: skill.name,
        level: saved?.level ?? skill.level,
        focus: saved?.focus ?? skill.focus,
        save: true,
        savedSkillId: saved?.id,
      };
    };
    if (seed?.skillLevels.length) {
      return seed.skillLevels.map(attach);
    }
    if (seed?.targetSkills.length) {
      return seed.targetSkills.map((name) => attach({ name, level: "", focus: "" }));
    }
    return [{ name: "", level: "", focus: "", save: true }];
  });
  const [motivation, setMotivation] = useState(seed?.motivation ?? "");
  const [constraints, setConstraints] = useState(seed?.constraints ?? "");
  const [formats, setFormats] = useState<PreferredFormat[]>(
    seed?.preferredFormats.filter((format) => format !== "exam") ?? [],
  );
  const [anythingElse, setAnythingElse] = useState(seed?.anythingElse ?? "");
  const [brief, setBrief] = useState(seed ? briefDraft(seed) : "");
  const [error, setError] = useState("");
  const steps = onImport ? FIRST_RUN_STEPS : STEPS;
  const currentStep = steps[step]?.key ?? "review";

  const profile = useMemo<LearnerProfile>(() => {
    const now = new Date().toISOString();
    const skillLevels = skillRows
      .filter((skill) => skill.name.trim())
      .map((skill) => ({ name: skill.name.trim(), level: skill.level, focus: skill.focus.trim() }));
    return {
      id: initialProfile?.id ?? crypto.randomUUID(),
      displayName,
      lessonMinutesMin: initialProfile?.lessonMinutesMin ?? 60,
      lessonMinutesMax: initialProfile?.lessonMinutesMax ?? 120,
      targetSkills: skillLevels.map((skill) => skill.name),
      skillLevels,
      desiredOutcome,
      preferredFormats: formats,
      constraints,
      motivation,
      anythingElse,
      surveyResponses: [],
      agentBrief: brief,
      onboardingCompletedAt: now,
      createdAt: initialProfile?.createdAt ?? now,
      updatedAt: now,
    };
  }, [
    initialProfile,
    displayName,
    skillRows,
    desiredOutcome,
    motivation,
    constraints,
    formats,
    anythingElse,
    brief,
  ]);

  function addSkillRow() {
    const nextIndex = skillRows.length;
    setSkillRows((current) => [...current, { name: "", level: "", focus: "", save: true }]);
    requestAnimationFrame(() => {
      const input = skillInputs.current[nextIndex];
      input?.scrollIntoView({ block: "center" });
      input?.focus();
    });
  }

  function addSavedSkill(saved: SavedSkill) {
    const exists = skillRows.some(
      (row) => row.name.trim().toLowerCase() === saved.name.trim().toLowerCase(),
    );
    if (exists) return;
    const nextIndex = skillRows.length;
    setSkillRows((current) => [
      ...current,
      {
        name: saved.name,
        level: saved.level,
        focus: saved.focus,
        save: true,
        savedSkillId: saved.id,
      },
    ]);
    requestAnimationFrame(() => {
      const input = skillInputs.current[nextIndex];
      input?.scrollIntoView({ block: "center" });
      input?.focus();
    });
  }

  function updateSkillRow(index: number, patch: Partial<SkillRow>) {
    const row = skillRows[index];
    if (row?.savedSkillId && onSavedSkillUpdate) {
      const nextName = (patch.name ?? row.name).trim();
      onSavedSkillUpdate(row.savedSkillId, {
        ...(nextName ? { name: nextName } : {}),
        ...(patch.level !== undefined ? { level: patch.level } : {}),
        ...(patch.focus !== undefined ? { focus: patch.focus.trim() } : {}),
      });
    }
    setSkillRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)),
    );
  }

  function removeSkillRow(index: number) {
    setSkillRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  function next() {
    setError("");
    if (currentStep === "basics") {
      if (!skipName && !displayName.trim()) {
        setError("Add your name to continue.");
        return;
      }
      if (!onImport && !desiredOutcome.trim()) {
        setError("Add what you want to learn to continue.");
        return;
      }
    }
    if (currentStep === "goal" && !desiredOutcome.trim()) {
      setError("Add what you want to get better at to continue.");
      return;
    }
    if (currentStep === "skills" && !skillRows.some((row) => row.name.trim())) {
      setError("Name at least one skill to continue.");
      return;
    }
    if (currentStep === "review") {
      saveReview();
      return;
    }
    if (currentStep === "extras") {
      setBrief(briefDraft(profile));
    }
    setStep((current) => Math.min(current + 1, steps.length - 1));
  }

  function saveReview() {
    setError("");
    if (!skipName && !displayName.trim()) {
      setError("Add your name to continue.");
      return;
    }
    if (!desiredOutcome.trim()) {
      setError("Add what you want to learn to continue.");
      return;
    }
    if (!brief.trim()) {
      setError("The plan brief cannot be empty.");
      return;
    }
    const savedSkills: SavedSkillInput[] = skillRows
      .filter((row) => row.name.trim() && row.save !== false)
      .map((row) => ({
        name: row.name.trim(),
        level: row.level,
        focus: row.focus.trim(),
        preferredFormats: formats,
        lessonMinutesMin: profile.lessonMinutesMin,
        lessonMinutesMax: profile.lessonMinutesMax,
      }));
    onComplete(
      {
        ...profile,
        surveyResponses: surveyFor(profile),
        agentBrief: brief.trim(),
        onboardingCompletedAt: new Date().toISOString(),
      },
      savedSkills,
    );
  }

  const skippable = steps[step]?.optional ?? false;
  const progress = ((step + 1) / steps.length) * 100;

  return (
    <div className="flex min-h-dvh flex-col bg-transparent">
      <header
        className="sticky top-0 z-20 mx-auto w-full max-w-2xl bg-paper px-4"
        style={{ paddingTop: "max(calc(0.25rem + var(--sat)), 0.5rem)" }}
      >
        <div className="flex items-center gap-3">
          {step > 0 ? (
            <button onClick={() => setStep((current) => Math.max(0, current - 1))} className="text-btn">
              <ArrowLeft size={20} />
              Back
            </button>
          ) : (
            <span className="min-h-11 min-w-16" aria-hidden />
          )}
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ededee]"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={step + 1}
            aria-label="Setup progress"
          >
            <div className="h-full rounded-full bg-ink transition-[width] duration-200" style={{ width: `${progress}%` }} />
          </div>
          {onCancel ? (
            <button onClick={onCancel} className="text-btn" aria-label="Close setup">
              <X size={20} />
            </button>
          ) : (
            <span className="min-h-11 min-w-8" aria-hidden />
          )}
        </div>
        <p className="pb-2 pt-1 text-center text-[13px] font-semibold text-muted">
          Step {step + 1} of {steps.length}
        </p>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[24px] leading-tight font-bold text-heading">
                {steps[step].question}
              </h2>
              {skippable && <span className="chip">Optional</span>}
            </div>
            <p className="mt-1 text-[15px] text-muted">{steps[step].helper}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          {currentStep === "basics" && (
            <BasicsStep
              displayName={displayName}
              showName={!skipName}
              nameOptional={!onImport}
              desiredOutcome={desiredOutcome}
              showGoal={!onImport}
              onDisplayName={setDisplayName}
              onDesiredOutcome={setDesiredOutcome}
            />
          )}

          {currentStep === "goal" && (
            <BasicsStep
              displayName={displayName}
              showName={false}
              desiredOutcome={desiredOutcome}
              onDisplayName={setDisplayName}
              onDesiredOutcome={setDesiredOutcome}
            />
          )}

          {currentStep === "skills" && (
            <SkillsStep
              rows={skillRows}
              savedSkills={savedSkills}
              onAddSaved={addSavedSkill}
              onUpdate={updateSkillRow}
              onRemove={removeSkillRow}
              inputRef={(index, element) => {
                skillInputs.current[index] = element;
              }}
            />
          )}

          {currentStep === "learning" && (
            <LearningStep
              formats={formats}
              onToggle={(format) => setFormats(toggle(formats, format) as PreferredFormat[])}
            />
          )}

          {currentStep === "extras" && (
            <ExtrasStep
              motivation={motivation}
              constraints={constraints}
              anythingElse={anythingElse}
              onMotivation={setMotivation}
              onConstraints={setConstraints}
              onAnythingElse={setAnythingElse}
            />
          )}

          {currentStep === "review" && (
            <ReviewStep
              displayName={displayName}
              desiredOutcome={desiredOutcome}
              skillLevels={profile.skillLevels}
              motivation={motivation}
              constraints={constraints}
              formats={formats}
              anythingElse={anythingElse}
              brief={brief}
              onBrief={setBrief}
            />
          )}
        </div>
      </main>

      <footer className="app-footer sticky bottom-0 bg-paper">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {error && (
            <p className="banner banner-incorrect p-3 text-[14px] font-semibold" role="alert">
              {error}
            </p>
          )}
          {currentStep === "skills" && (
            <button onClick={addSkillRow} className="push-btn push-btn-white w-full">
              + Add skill
            </button>
          )}
          <button onClick={next} className="push-btn w-full">
            {currentStep === "review"
              ? finishLabel
              : currentStep === "choice"
                ? "Create a plan"
                : "Continue"}
          </button>
          {currentStep === "choice" && onImport && (
            <button
              onClick={() => onImport(displayName.trim())}
              className="push-btn push-btn-white w-full"
            >
              Import an existing plan
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
