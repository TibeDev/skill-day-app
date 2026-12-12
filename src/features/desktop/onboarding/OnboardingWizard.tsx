import { useMemo, useState } from "react";
import type {
  AiSettings,
  LearnerProfile,
  PreferredFormat,
  SurveyAnswer,
} from "../../../domain/schemas";
import { preferredFormatSchema } from "../../../domain/schemas";
import { generateAgentBrief, selectProvider } from "../../../ai";
import { AiSettingsPanel } from "../../settings/AiSettingsPanel";
import { ArrowLeft, X } from "../../shared/Icon";

const STEPS = [
  "Welcome",
  "Target",
  "Outcome",
  "Existing strengths",
  "Current level",
  "Past attempts",
  "Why now",
  "Time",
  "Formats and pace",
  "Constraints",
  "Review",
] as const;

const STEP_QUESTION: Record<number, string> = {
  0: "What should the coach call you?",
  1: "What do you want to learn or get better at?",
  2: "What would success look like?",
  3: "What are you already good at?",
  4: "Where are you with your target skill right now?",
  5: "Have you tried learning this before?",
  6: "What makes now the right moment?",
  7: "How much time each day?",
  8: "How do you like to learn?",
  9: "Anything the plan should respect?",
  10: "Review your profile.",
};

const LEVEL_OPTIONS = [
  "Complete beginner",
  "Basics covered",
  "Can practice the basics on my own",
  "Intermediate",
  "Advanced",
];

const SKILL_LEVELS = ["Beginner", "Some practice", "Confident", "Advanced"];

const SCHEDULE_OPTIONS = ["Morning", "Afternoon", "Evening", "Whenever it fits"];

const PACE_OPTIONS = ["Slow and thorough", "Steady pace", "Fast and challenging"];

const FORMAT_LABEL: Record<PreferredFormat, string> = {
  video: "Video",
  article: "Article",
  project: "Project",
  exam: "Exam",
  practice: "Practice",
};

function splitList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function surveyFor(profile: LearnerProfile, planLength: number): SurveyAnswer[] {
  return [
    { id: "displayName", question: "What should the coach call you?", answer: profile.displayName },
    {
      id: "targetSkill",
      question: "What skill do you want to learn or get better at?",
      answer: profile.targetSkills.join(", "),
    },
    { id: "desiredOutcome", question: "What would success look like?", answer: profile.desiredOutcome },
    {
      id: "existingSkills",
      question: "What are you already good at, and how experienced are you in each?",
      answer: profile.existingSkills
        .map((skill) => `${skill.name} (${skill.level || "unspecified level"})`)
        .join(", "),
    },
    {
      id: "currentLevel",
      question: "Where are you with the target skill right now?",
      answer: profile.currentLevel,
    },
    {
      id: "pastAttempts",
      question: "What have you tried before, and what got in the way?",
      answer: profile.pastAttempts,
    },
    { id: "motivation", question: "What makes now the right moment?", answer: profile.motivation },
    { id: "dailyMinutes", question: "How many minutes per day?", answer: String(profile.dailyMinutes) },
    { id: "planLength", question: "How many days should the plan run?", answer: String(planLength) },
    { id: "formats", question: "Which formats work best?", answer: profile.preferredFormats.join(", ") },
    { id: "pace", question: "What learning pace suits you?", answer: profile.pace },
    { id: "scheduleNote", question: "When do you prefer to learn?", answer: profile.scheduleNote },
    { id: "constraints", question: "What should the plan respect?", answer: profile.constraints },
  ];
}

function briefDraft(profile: LearnerProfile, planLength: number): string {
  const skills = profile.targetSkills.length > 0 ? profile.targetSkills.join(", ") : "foundational skills";
  const formats = profile.preferredFormats.length > 0 ? profile.preferredFormats.join(", ") : "mixed formats";
  const strengths = profile.existingSkills
    .map((skill) => `${skill.name} (${skill.level || "unspecified level"})`)
    .join(", ");
  const pace = profile.pace ? `, with a learning pace described as ${profile.pace.toLowerCase()}` : "";
  const schedule = profile.scheduleNote
    ? `, and their preferred time of day is ${profile.scheduleNote.toLowerCase()}`
    : "";
  return [
    `${profile.displayName || "This learner"} wants to build ${skills}.`,
    profile.desiredOutcome ? `Success means ${profile.desiredOutcome}.` : "",
    strengths ? `They are already good at ${strengths}, and the plan can build on those strengths.` : "",
    `They currently describe themselves as ${profile.currentLevel || "a beginner"}.`,
    profile.pastAttempts
      ? `They have tried learning before and hit obstacles: ${profile.pastAttempts}. Avoid repeating approaches that failed.`
      : "",
    `They can invest about ${profile.dailyMinutes} minutes per day over ${planLength} days${schedule}.`,
    `They prefer ${formats}${pace}. Every task should end in a concrete, checkable outcome.`,
    profile.constraints ? `Constraints: ${profile.constraints}` : "",
    profile.motivation ? `Motivation: ${profile.motivation}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function OnboardingWizard({
  initialProfile,
  initialSettings,
  onComplete,
}: {
  initialProfile: LearnerProfile | null;
  initialSettings: AiSettings;
  onComplete: (profile: LearnerProfile, settings: AiSettings) => void;
}) {
  const matchedLevel =
    LEVEL_OPTIONS.find(
      (option) =>
        initialProfile?.currentLevel === option ||
        initialProfile?.currentLevel?.startsWith(`${option} — `),
    ) ?? "";
  const [step, setStep] = useState(initialProfile ? STEPS.length - 1 : 0);
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "");
  const [targetSkills, setTargetSkills] = useState(initialProfile?.targetSkills.join(", ") ?? "");
  const [desiredOutcome, setDesiredOutcome] = useState(initialProfile?.desiredOutcome ?? "");
  const [existingSkills, setExistingSkills] = useState<Array<{ name: string; level: string }>>(
    initialProfile?.existingSkills.length
      ? initialProfile.existingSkills
      : [{ name: "", level: "" }],
  );
  const [level, setLevel] = useState(matchedLevel);
  const [levelDetail, setLevelDetail] = useState(
    matchedLevel
      ? (initialProfile?.currentLevel ?? "").slice(matchedLevel.length).replace(/^\s*—\s*/, "")
      : (initialProfile?.currentLevel ?? ""),
  );
  const [pastAttempts, setPastAttempts] = useState(initialProfile?.pastAttempts ?? "");
  const [motivation, setMotivation] = useState(initialProfile?.motivation ?? "");
  const [scheduleNote, setScheduleNote] = useState(initialProfile?.scheduleNote ?? "");
  const [dailyMinutes, setDailyMinutes] = useState(String(initialProfile?.dailyMinutes ?? 60));
  const [planLength, setPlanLength] = useState(() => {
    const stored = initialProfile?.surveyResponses.find((answer) => answer.id === "planLength");
    return Number(stored?.answer) || 7;
  });
  const [formats, setFormats] = useState<PreferredFormat[]>(initialProfile?.preferredFormats ?? []);
  const [pace, setPace] = useState(initialProfile?.pace ?? "");
  const [constraints, setConstraints] = useState(initialProfile?.constraints ?? "");
  const [brief, setBrief] = useState(
    initialProfile?.agentBrief || (initialProfile ? briefDraft(initialProfile, planLength) : ""),
  );
  const [aiSettings, setAiSettings] = useState<AiSettings>(initialSettings);
  const [savedProfile, setSavedProfile] = useState<LearnerProfile | null>(null);
  const [route, setRoute] = useState<AiSettings["mode"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const composedLevel = level
    ? levelDetail.trim()
      ? `${level} — ${levelDetail.trim()}`
      : level
    : "";

  const profile = useMemo<LearnerProfile>(() => {
    const now = new Date().toISOString();
    return {
      id: initialProfile?.id ?? crypto.randomUUID(),
      displayName,
      goals: initialProfile?.goals ?? [],
      interests: initialProfile?.interests ?? [],
      currentLevel: composedLevel || initialProfile?.currentLevel || "",
      dailyMinutes: Number(dailyMinutes) || 60,
      targetSkills: splitList(targetSkills),
      existingSkills: existingSkills
        .filter((skill) => skill.name.trim())
        .map((skill) => ({ name: skill.name.trim(), level: skill.level })),
      desiredOutcome,
      pastAttempts,
      pace,
      scheduleNote,
      preferredFormats: formats,
      constraints,
      motivation,
      surveyResponses: [],
      agentBrief: brief,
      onboardingCompletedAt: now,
      createdAt: initialProfile?.createdAt ?? now,
      updatedAt: now,
    };
  }, [
    initialProfile,
    displayName,
    composedLevel,
    dailyMinutes,
    targetSkills,
    existingSkills,
    desiredOutcome,
    pastAttempts,
    pace,
    scheduleNote,
    formats,
    constraints,
    motivation,
    brief,
  ]);

  function addSkillRow() {
    setExistingSkills((current) => [...current, { name: "", level: "" }]);
  }

  function updateSkillRow(index: number, patch: Partial<{ name: string; level: string }>) {
    setExistingSkills((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)),
    );
  }

  function removeSkillRow(index: number) {
    setExistingSkills((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  function next() {
    setError("");
    if (step === 0 && !displayName.trim()) {
      setError("Add a display name so the coach can address you.");
      return;
    }
    if (step === 1 && !targetSkills.trim()) {
      setError("Add the skill you want to learn.");
      return;
    }
    if (step === 4 && !level) {
      setError("Choose where you are with your target skill.");
      return;
    }
    if (step === 7 && (!Number(dailyMinutes) || planLength < 1 || planLength > 31)) {
      setError("Use 1 to 31 plan days and a positive daily time.");
      return;
    }
    if (step === STEPS.length - 2 && !brief.trim()) {
      setBrief(briefDraft(profile, planLength));
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  async function improveBrief() {
    const provider = selectProvider(aiSettings);
    if (!provider) {
      setError("Choose an API key or local CLI route first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const filled = { ...profile, surveyResponses: surveyFor(profile, planLength) };
      setBrief(await generateAgentBrief(provider, filled));
      setNotice("Brief improved. Edit it however you like.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function saveReview() {
    setError("");
    if (!brief.trim()) {
      setError("The agent brief cannot be empty.");
      return;
    }
    if (!displayName.trim()) {
      setError("A display name is required.");
      return;
    }
    const completed: LearnerProfile = {
      ...profile,
      surveyResponses: surveyFor(profile, planLength),
      agentBrief: brief.trim(),
      onboardingCompletedAt: new Date().toISOString(),
    };
    setSavedProfile(completed);
    setNotice("Profile saved. Choose how you want to use AI.");
  }

  function finish() {
    if (!savedProfile) return;
    onComplete(savedProfile, aiSettings);
  }

  function canContinue(): boolean {
    if (step === 0) return Boolean(displayName.trim());
    if (step === 1) return Boolean(targetSkills.trim());
    if (step === 4) return Boolean(level);
    if (step === 7) return Boolean(Number(dailyMinutes)) && planLength >= 1 && planLength <= 31;
    if (step === STEPS.length - 1) return Boolean(brief.trim()) && Boolean(displayName.trim());
    return true;
  }

  const skippable = [2, 3, 5, 6, 8, 9].includes(step);
  const progress = (step / (STEPS.length - 1)) * 100;

  if (savedProfile) {
    return (
      <div className="flex min-h-dvh flex-col bg-transparent">
        <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-8">
          <div className="bubble">
            <h2 className="font-display text-[20px] leading-tight font-bold text-heading">
              How should the desktop use AI?
            </h2>
            <p className="mt-1 text-[15px] text-muted">AI runs here. Manual paste needs no key.</p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["api", "API key", "Your key in the OS keychain."],
                ["acp", "Local CLI agent", "An installed agent like opencode."],
                ["manual", "Free AI chat", "Copy a prompt, paste the reply."],
              ] as const
            ).map(([value, label, description]) => (
              <button
                key={value}
                onClick={() => {
                  setRoute(value);
                  setAiSettings({ ...aiSettings, mode: value });
                }}
                className={`tile ${route === value ? "is-selected" : ""}`}
              >
                <span className="block text-[16px] font-semibold">{label}</span>
                <span className="mt-1 block text-[13px] text-muted">{description}</span>
              </button>
            ))}
          </div>

          {route && (
            <div className="mt-4">
              <AiSettingsPanel aiSettings={aiSettings} onChange={setAiSettings} />
            </div>
          )}

          {notice && <p className="banner banner-correct mt-4 p-3 text-[15px] font-semibold">{notice}</p>}
          {error && <p className="banner banner-incorrect mt-4 p-3 text-[15px] font-semibold">{error}</p>}
        </main>

        <footer className="sticky bottom-0 border-t-2 border-line bg-paper">
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-6 py-4">
            {!route ? (
              <button onClick={finish} className="text-btn">
                Skip for now
              </button>
            ) : (
              <span />
            )}
            <button onClick={finish} className="push-btn push-btn-green">
              {route ? "Save AI route" : "Continue"}
            </button>
          </div>
        </footer>
      </div>
    );
  }

  const question =
    step === 4
      ? `Where are you with ${splitList(targetSkills).join(", ") || "your target skill"} right now?`
      : STEP_QUESTION[step];

  return (
    <div className="flex min-h-dvh flex-col bg-transparent">
      <header className="mx-auto w-full max-w-5xl px-6 pt-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setStep((current) => Math.max(0, current - 1))}
            disabled={step === 0}
            className="text-btn"
          >
            <ArrowLeft size={20} />
            Back
          </button>
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-leaf" style={{ width: `${progress}%` }} />
          </div>
          <span className="text-[13px] text-muted">
            {step + 1}/{STEPS.length}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-8">
        <div className="bubble">
          <h2 className="font-display text-[20px] leading-tight font-bold text-heading">
            {question}
          </h2>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          {step === 0 && (
            <label className="block text-[14px] font-semibold text-heading">
              Display name
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Alex"
                className="field mt-1"
              />
            </label>
          )}

          {step === 1 && (
            <label className="block text-[14px] font-semibold text-heading">
              Target skill
              <input
                value={targetSkills}
                onChange={(event) => setTargetSkills(event.target.value)}
                placeholder="Conversational Spanish, clean TypeScript, piano from zero…"
                className="field mt-1"
              />
            </label>
          )}

          {step === 2 && (
            <label className="block text-[14px] font-semibold text-heading">
              What success looks like
              <textarea
                value={desiredOutcome}
                onChange={(event) => setDesiredOutcome(event.target.value)}
                rows={3}
                placeholder="Hold a ten-minute conversation without switching languages. Ship one small site you are proud of…"
                className="field mt-1 text-[15px]"
              />
            </label>
          )}

          {step === 3 && (
            <>
              {existingSkills.map((row, index) => (
                <div key={index} className="card">
                  <label className="block text-[14px] font-semibold text-heading">
                    Skill
                    <input
                      value={row.name}
                      onChange={(event) => updateSkillRow(index, { name: event.target.value })}
                      placeholder="Spanish"
                      className="field mt-1"
                    />
                  </label>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {SKILL_LEVELS.map((option) => (
                      <button
                        key={option}
                        onClick={() => updateSkillRow(index, { level: option })}
                        className={`tile ${row.level === option ? "is-selected" : ""}`}
                      >
                        <span className="text-[14px] font-semibold">{option}</span>
                      </button>
                    ))}
                  </div>
                  {existingSkills.length > 1 && (
                    <button onClick={() => removeSkillRow(index)} className="text-btn mt-3">
                      <X size={16} />
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <button onClick={addSkillRow} className="push-btn push-btn-white push-btn-sm">
                + Add another
              </button>
            </>
          )}

          {step === 4 && (
            <>
              <div className="grid gap-2">
                {LEVEL_OPTIONS.map((option) => (
                  <button
                    key={option}
                    onClick={() => setLevel(option)}
                    className={`tile ${level === option ? "is-selected" : ""}`}
                  >
                    <span className="text-[15px] font-semibold">{option}</span>
                  </button>
                ))}
              </div>
              <label className="block text-[14px] font-semibold text-heading">
                Any parts that already feel familiar? (optional)
                <input
                  value={levelDetail}
                  onChange={(event) => setLevelDetail(event.target.value)}
                  placeholder="I can order food and read menus."
                  className="field mt-1"
                />
              </label>
            </>
          )}

          {step === 5 && (
            <label className="block text-[14px] font-semibold text-heading">
              Past attempts and obstacles
              <textarea
                value={pastAttempts}
                onChange={(event) => setPastAttempts(event.target.value)}
                rows={3}
                placeholder="Two apps and a course. Always quit around week two when drills felt pointless…"
                className="field mt-1 text-[15px]"
              />
            </label>
          )}

          {step === 6 && (
            <>
              <label className="block text-[14px] font-semibold text-heading">
                Why now
                <textarea
                  value={motivation}
                  onChange={(event) => setMotivation(event.target.value)}
                  rows={3}
                  placeholder="I start a new job in two months."
                  className="field mt-1 text-[15px]"
                />
              </label>
              <div>
                <p className="text-[14px] font-semibold text-heading">When do you like to learn?</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {SCHEDULE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      onClick={() =>
                        setScheduleNote((current) => (current === option ? "" : option))
                      }
                      className={`tile ${scheduleNote === option ? "is-selected" : ""}`}
                    >
                      <span className="text-[15px] font-semibold">{option}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 7 && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[14px] font-semibold text-heading">
                Minutes per day
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={dailyMinutes}
                  onChange={(event) => setDailyMinutes(event.target.value)}
                  className="field mt-1"
                />
              </label>
              <label className="block text-[14px] font-semibold text-heading">
                Plan days
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={planLength}
                  onChange={(event) => setPlanLength(Number(event.target.value))}
                  className="field mt-1"
                />
              </label>
            </div>
          )}

          {step === 8 && (
            <>
              <div>
                <p className="text-[14px] font-semibold text-heading">How do you like to learn?</p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {preferredFormatSchema.options.map((format) => (
                    <button
                      key={format}
                      onClick={() => setFormats(toggle(formats, format) as PreferredFormat[])}
                      className={`tile ${formats.includes(format) ? "is-selected" : ""}`}
                    >
                      <span className="text-[15px] font-semibold">{FORMAT_LABEL[format]}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[14px] font-semibold text-heading">What pace suits you?</p>
                <div className="mt-2 grid gap-2">
                  {PACE_OPTIONS.map((option) => (
                    <button
                      key={option}
                      onClick={() => setPace((current) => (current === option ? "" : option))}
                      className={`tile ${pace === option ? "is-selected" : ""}`}
                    >
                      <span className="text-[15px] font-semibold">{option}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 9 && (
            <label className="block text-[14px] font-semibold text-heading">
              Budget, devices, schedule, topics to avoid
              <textarea
                value={constraints}
                onChange={(event) => setConstraints(event.target.value)}
                rows={3}
                placeholder="No paid tools. No theory-only days. One hour after work."
                className="field mt-1 text-[15px]"
              />
            </label>
          )}

          {step === 10 && (
            <>
              <textarea
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
                rows={10}
                className="field text-[15px]"
              />
              <button
                onClick={() => void improveBrief()}
                disabled={busy}
                className="push-btn push-btn-white w-full"
              >
                {busy ? "Improving…" : "Improve with AI"}
              </button>
              <dl className="grid gap-2 text-[13px] sm:grid-cols-2">
                <Summary label="Name" value={displayName || "Not set"} />
                <Summary label="Target skill" value={profile.targetSkills.join(", ") || "Not set"} />
                <Summary label="Success looks like" value={desiredOutcome || "Not set"} />
                <Summary
                  label="Already good at"
                  value={
                    profile.existingSkills
                      .map((skill) => `${skill.name} (${skill.level || "unspecified level"})`)
                      .join(", ") || "Not set"
                  }
                />
                <Summary label="Level in target" value={profile.currentLevel || "Not set"} />
                <Summary label="Tried before" value={pastAttempts || "Not set"} />
                <Summary label="Why now" value={motivation || "Not set"} />
                <Summary label="Daily time" value={`${dailyMinutes} min`} />
                <Summary label="Plan length" value={`${planLength} days`} />
                <Summary
                  label="Formats"
                  value={formats.map((format) => FORMAT_LABEL[format]).join(", ") || "Not set"}
                />
                <Summary label="Pace" value={pace || "Not set"} />
                <Summary label="Time of day" value={scheduleNote || "Not set"} />
              </dl>
            </>
          )}
        </div>

        {notice && <p className="banner banner-correct mt-4 p-3 text-[15px] font-semibold">{notice}</p>}
        {error && <p className="banner banner-incorrect mt-4 p-3 text-[15px] font-semibold">{error}</p>}
      </main>

      <footer className="sticky bottom-0 border-t-2 border-line bg-paper">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-6 py-4">
          <button onClick={next} disabled={!skippable} className="text-btn">
            Skip
          </button>
          <button
            onClick={step < STEPS.length - 1 ? next : saveReview}
            disabled={!canContinue()}
            className="push-btn push-btn-green"
          >
            {step < STEPS.length - 1 ? "Continue" : "Save profile"}
          </button>
        </div>
      </footer>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold text-muted">{label}</dt>
      <dd className="mt-1 text-[14px] font-semibold text-heading">{value}</dd>
    </div>
  );
}
