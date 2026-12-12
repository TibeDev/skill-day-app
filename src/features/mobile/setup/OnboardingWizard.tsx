import { useMemo, useState } from "react";
import type { LearnerProfile, PreferredFormat } from "../../../domain/schemas";
import { preferredFormatSchema } from "../../../domain/schemas";
import { ArrowLeft, Check, X } from "../../shared/Icon";
import { AutoTextarea } from "../../shared/AutoTextarea";

const STEPS = [
  {
    key: "basics",
    question: "Let's set up your coach",
    helper: "This is how your coach will talk to you.",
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
    question: "Ready to build your plan?",
    helper: "Check it over. You can change it later.",
    optional: false,
  },
] as const;

const SKILL_LEVELS = ["Beginner", "Some practice", "Confident", "Advanced"];

const FORMAT_LABEL: Record<PreferredFormat, string> = {
  video: "Video",
  article: "Article",
  project: "Project",
  exam: "Exam",
  practice: "Practice",
};

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function skillLabel(skill: { name: string; level: string; focus: string }): string {
  const base = `${skill.name} (${skill.level || "unspecified level"})`;
  return skill.focus.trim() ? `${base} — focus: ${skill.focus}` : base;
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
    `They can invest about ${profile.dailyMinutes} minutes per day.`,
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
  onComplete,
  onCancel,
}: {
  initialProfile: LearnerProfile | null;
  skipName?: boolean;
  blank?: boolean;
  onComplete: (profile: LearnerProfile) => void;
  onCancel?: () => void;
}) {
  const seed = blank ? null : initialProfile;
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "");
  const [desiredOutcome, setDesiredOutcome] = useState(seed?.desiredOutcome ?? "");
  const [skillRows, setSkillRows] = useState<Array<{ name: string; level: string; focus: string }>>(() => {
    if (seed?.skillLevels.length) return seed.skillLevels;
    if (seed?.targetSkills.length) {
      return seed.targetSkills.map((name) => ({ name, level: "", focus: "" }));
    }
    return [{ name: "", level: "", focus: "" }];
  });
  const [motivation, setMotivation] = useState(seed?.motivation ?? "");
  const [constraints, setConstraints] = useState(seed?.constraints ?? "");
  const [formats, setFormats] = useState<PreferredFormat[]>(
    seed?.preferredFormats.filter((format) => format !== "exam") ?? [],
  );
  const [anythingElse, setAnythingElse] = useState(seed?.anythingElse ?? "");
  const [brief, setBrief] = useState(seed ? briefDraft(seed) : "");
  const [error, setError] = useState("");
  const currentStep = STEPS[step]?.key ?? "review";

  const profile = useMemo<LearnerProfile>(() => {
    const now = new Date().toISOString();
    const skillLevels = skillRows
      .filter((skill) => skill.name.trim())
      .map((skill) => ({ name: skill.name.trim(), level: skill.level, focus: skill.focus.trim() }));
    return {
      id: initialProfile?.id ?? crypto.randomUUID(),
      displayName,
      goals: initialProfile?.goals ?? [],
      interests: initialProfile?.interests ?? [],
      currentLevel: initialProfile?.currentLevel ?? "",
      dailyMinutes: initialProfile?.dailyMinutes ?? 30,
      targetSkills: skillLevels.map((skill) => skill.name),
      existingSkills: initialProfile?.existingSkills ?? [],
      skillLevels,
      desiredOutcome,
      specificFocus: initialProfile?.specificFocus ?? "",
      pastAttempts: initialProfile?.pastAttempts ?? "",
      pace: initialProfile?.pace ?? "",
      scheduleNote: initialProfile?.scheduleNote ?? "",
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
    setSkillRows((current) => [...current, { name: "", level: "", focus: "" }]);
  }

  function updateSkillRow(index: number, patch: Partial<{ name: string; level: string; focus: string }>) {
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
      if (!desiredOutcome.trim()) {
        setError("Add what you want to learn to continue.");
        return;
      }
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
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function saveReview() {
    setError("");
    if (!brief.trim()) {
      setError("The plan brief cannot be empty.");
      return;
    }
    if (!displayName.trim()) {
      setError("A display name is required.");
      return;
    }
    onComplete({
      ...profile,
      surveyResponses: surveyFor(profile),
      agentBrief: brief.trim(),
      onboardingCompletedAt: new Date().toISOString(),
    });
  }

  const skippable = STEPS[step]?.optional ?? false;
  const progress = ((step + 1) / STEPS.length) * 100;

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
            aria-valuemax={STEPS.length}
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
          Step {step + 1} of {STEPS.length}
        </p>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-[24px] leading-tight font-bold text-heading">
            {STEPS[step].question}
          </h2>
          {skippable && <span className="chip">Optional</span>}
        </div>
        <p className="mt-1 text-[15px] text-muted">{STEPS[step].helper}</p>

        <div className="mt-5 flex flex-col gap-4">
          {currentStep === "basics" && (
            <>
              {!skipName && (
                <label className="block text-[16px] font-semibold text-heading">
                  Your name
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    autoComplete="given-name"
                    enterKeyHint="next"
                    placeholder="Alex"
                    className="field mt-1"
                  />
                </label>
              )}
              <label className="block text-[16px] font-semibold text-heading">
                What do you want to learn?
                <AutoTextarea
                  value={desiredOutcome}
                  onChange={(event) => setDesiredOutcome(event.target.value)}
                  rows={2}
                  placeholder="Speak Spanish in everyday conversations."
                  className="field mt-1 text-[16px]"
                />
              </label>
            </>
          )}

          {currentStep === "skills" && (
            <>
              {skillRows.map((row, index) => (
                <div key={index} className="card">
                  <label className="block text-[16px] font-semibold text-heading">
                    Skill
                    <input
                      value={row.name}
                      onChange={(event) => updateSkillRow(index, { name: event.target.value })}
                      placeholder="Spanish"
                      className="field mt-1"
                    />
                  </label>
                  <p className="mt-3 text-[15px] font-semibold text-heading">Where are you now?</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {SKILL_LEVELS.map((option) => {
                      const selected = row.level === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => updateSkillRow(index, { level: option })}
                          className={`tile ${selected ? "is-selected" : ""}`}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[15px] font-semibold">{option}</span>
                            {selected && <Check size={16} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="mt-3 block text-[16px] font-semibold text-heading">
                    Anything specific about {row.name.trim() || "this skill"}?
                    <input
                      value={row.focus}
                      onChange={(event) => updateSkillRow(index, { focus: event.target.value })}
                      placeholder="Speaking with confidence"
                      className="field mt-1"
                    />
                  </label>
                  {skillRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSkillRow(index)}
                      className="text-btn mt-2 text-pink-deep"
                    >
                      <X size={16} />
                      Remove this skill
                    </button>
                  )}
                </div>
              ))}
              <button onClick={addSkillRow} className="push-btn push-btn-white w-full">
                + Add another skill
              </button>
            </>
          )}

          {currentStep === "learning" && (
            <div className="grid grid-cols-2 gap-3">
              {preferredFormatSchema.options
                .filter((format) => format !== "exam")
                .map((format) => {
                  const selected = formats.includes(format);
                  return (
                    <button
                      key={format}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFormats(toggle(formats, format) as PreferredFormat[])}
                      className={`tile ${selected ? "is-selected" : ""}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[16px] font-semibold">{FORMAT_LABEL[format]}</span>
                        {selected && <Check size={18} />}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}

          {currentStep === "extras" && (
            <>
              <label className="block text-[16px] font-semibold text-heading">
                Why now? <span className="font-normal text-muted">(optional)</span>
                <AutoTextarea
                  value={motivation}
                  onChange={(event) => setMotivation(event.target.value)}
                  rows={2}
                  placeholder="I start a new job in two months."
                  className="field mt-1 text-[16px]"
                />
              </label>
              <label className="block text-[16px] font-semibold text-heading">
                Anything to avoid? <span className="font-normal text-muted">(optional)</span>
                <AutoTextarea
                  value={constraints}
                  onChange={(event) => setConstraints(event.target.value)}
                  rows={2}
                  placeholder="No paid tools. One hour after work."
                  className="field mt-1 text-[16px]"
                />
              </label>
              <label className="block text-[16px] font-semibold text-heading">
                Anything else? <span className="font-normal text-muted">(optional)</span>
                <AutoTextarea
                  value={anythingElse}
                  onChange={(event) => setAnythingElse(event.target.value)}
                  rows={2}
                  placeholder="I learn best with small projects I can show someone."
                  className="field mt-1 text-[16px]"
                />
              </label>
            </>
          )}

          {currentStep === "review" && (
            <>
              <dl className="grid gap-3 rounded-xl border border-hairline-strong p-4 text-[14px] sm:grid-cols-2">
                <Summary label="Name" value={displayName || "Not set"} />
                <Summary label="Goal" value={desiredOutcome || "Not set"} />
                <Summary
                  label="Skills"
                  value={profile.skillLevels.map(skillLabel).join(", ") || "Not set"}
                />
                <Summary label="Why now" value={motivation || "Not set"} />
                <Summary label="Avoid" value={constraints || "Not set"} />
                <Summary
                  label="Learning style"
                  value={formats.map((format) => FORMAT_LABEL[format]).join(", ") || "Not set"}
                />
                <Summary label="Anything else" value={anythingElse || "Not set"} />
              </dl>
              <details className="rounded-xl border border-hairline-strong p-4">
                <summary className="cursor-pointer text-[15px] font-semibold text-heading">
                  Advanced: edit the plan brief
                </summary>
                <AutoTextarea
                  value={brief}
                  onChange={(event) => setBrief(event.target.value)}
                  rows={8}
                  className="field mt-3 text-[15px]"
                />
              </details>
            </>
          )}
        </div>

        {error && (
          <p className="banner banner-incorrect mt-4 p-3 text-[15px] font-semibold" role="alert">
            {error}
          </p>
        )}
      </main>

      <footer className="app-footer sticky bottom-0 border-t border-hairline-strong bg-paper">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
          {skippable && (
            <button onClick={next} className="text-btn shrink-0">
              Skip
            </button>
          )}
          <button onClick={next} className="push-btn flex-1">
            {currentStep === "review" ? "Build my plan" : "Continue"}
          </button>
        </div>
      </footer>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold text-heading">{value}</dd>
    </div>
  );
}
