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
import { Mascot } from "../../shared/Mascot";

const STEPS = [
  "Welcome",
  "Goals",
  "Interests",
  "Skills",
  "Time",
  "Formats",
  "Constraints",
  "Review",
] as const;

const GOAL_CHIPS = [
  "Change career",
  "Build a portfolio",
  "Learn a language",
  "Get healthier",
  "Start a side project",
  "Improve at work",
];

const INTEREST_CHIPS = [
  "Web development",
  "Design",
  "AI and data",
  "Business",
  "Photography",
  "Music",
  "Writing",
  "Fitness",
];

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
    { id: "goals", question: "What goals matter most?", answer: profile.goals.join(", ") },
    { id: "interests", question: "What interests you?", answer: profile.interests.join(", ") },
    { id: "targetSkills", question: "Which skills do you want to build?", answer: profile.targetSkills.join(", ") },
    { id: "currentLevel", question: "What is your current level?", answer: profile.currentLevel },
    { id: "dailyMinutes", question: "How many minutes per day?", answer: String(profile.dailyMinutes) },
    { id: "planLength", question: "How many days should the plan run?", answer: String(planLength) },
    { id: "formats", question: "Which formats work best?", answer: profile.preferredFormats.join(", ") },
    { id: "constraints", question: "What constraints should the plan respect?", answer: profile.constraints },
    { id: "motivation", question: "Why now, and what has failed before?", answer: profile.motivation },
  ];
}

function briefDraft(profile: LearnerProfile, planLength: number): string {
  const goals = profile.goals.length > 0 ? profile.goals.join(", ") : "clear, practical goals";
  const skills = profile.targetSkills.length > 0 ? profile.targetSkills.join(", ") : "foundational skills";
  const formats = profile.preferredFormats.length > 0 ? profile.preferredFormats.join(", ") : "mixed formats";
  return [
    `${profile.displayName || "This learner"} wants to build ${skills}.`,
    `Their goals are ${goals}. They currently describe themselves as ${profile.currentLevel || "a beginner"}.`,
    `They can invest about ${profile.dailyMinutes} minutes per day over ${planLength} days.`,
    `They prefer ${formats} and work best with concrete, checkable outcomes.`,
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
  const [step, setStep] = useState(initialProfile ? 7 : 0);
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "");
  const [goals, setGoals] = useState(initialProfile?.goals ?? []);
  const [goalText, setGoalText] = useState("");
  const [interests, setInterests] = useState(initialProfile?.interests ?? []);
  const [interestText, setInterestText] = useState("");
  const [targetSkills, setTargetSkills] = useState(initialProfile?.targetSkills.join(", ") ?? "");
  const [currentLevel, setCurrentLevel] = useState(initialProfile?.currentLevel ?? "");
  const [dailyMinutes, setDailyMinutes] = useState(String(initialProfile?.dailyMinutes ?? 60));
  const [planLength, setPlanLength] = useState(() => {
    const stored = initialProfile?.surveyResponses.find((answer) => answer.id === "planLength");
    return Number(stored?.answer) || 7;
  });
  const [formats, setFormats] = useState<PreferredFormat[]>(initialProfile?.preferredFormats ?? []);
  const [constraints, setConstraints] = useState(initialProfile?.constraints ?? "");
  const [motivation, setMotivation] = useState(initialProfile?.motivation ?? "");
  const [brief, setBrief] = useState(
    initialProfile?.agentBrief || (initialProfile ? briefDraft(initialProfile, planLength) : ""),
  );
  const [aiSettings, setAiSettings] = useState<AiSettings>(initialSettings);
  const [savedProfile, setSavedProfile] = useState<LearnerProfile | null>(null);
  const [route, setRoute] = useState<AiSettings["mode"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const profile = useMemo<LearnerProfile>(() => {
    const now = new Date().toISOString();
    return {
      id: initialProfile?.id ?? crypto.randomUUID(),
      displayName,
      goals,
      interests,
      currentLevel,
      dailyMinutes: Number(dailyMinutes) || 60,
      targetSkills: splitList(targetSkills),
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
    goals,
    interests,
    currentLevel,
    dailyMinutes,
    targetSkills,
    formats,
    constraints,
    motivation,
    brief,
  ]);

  function next() {
    setError("");
    if (step === 0 && !displayName.trim()) {
      setError("Add a display name so the coach can address you.");
      return;
    }
    if (step === 4 && (!Number(dailyMinutes) || planLength < 1 || planLength > 31)) {
      setError("Use 1 to 31 plan days and a positive daily time.");
      return;
    }
    if (step === 6) {
      const filled = { ...profile, surveyResponses: surveyFor(profile, planLength) };
      if (!brief.trim()) setBrief(briefDraft(filled, planLength));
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

  if (savedProfile) {
    return (
      <div className="flex flex-col gap-4">
        <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <Mascot state="happy" />
          <div>
            <h2 className="text-lg font-semibold">Profile saved</h2>
            <p className="text-sm text-slate-600">Choose how the desktop app should use AI.</p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Choose how to use AI</h2>
          <p className="mt-1 text-sm text-slate-600">
            API key and local CLI run on this desktop. Manual paste needs no account or key.
          </p>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["api", "API key", "Bring your own key in the OS keychain."],
                ["acp", "Local CLI agent", "Use an installed agent like opencode."],
                ["manual", "Free AI chat", "Copy a prompt and paste the JSON reply."],
              ] as const
            ).map(([value, label, description]) => (
              <button
                key={value}
                onClick={() => {
                  setRoute(value);
                  setAiSettings({ ...aiSettings, mode: value });
                }}
                className={`min-h-20 rounded-xl border p-3 text-left ${
                  route === value ? "border-indigo-500 bg-indigo-50" : "border-slate-200"
                }`}
              >
                <span className="block font-semibold">{label}</span>
                <span className="mt-1 block text-xs text-slate-600">{description}</span>
              </button>
            ))}
          </div>

          <button
            onClick={finish}
            className="mt-4 min-h-12 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white"
          >
            {route ? "Save AI route and continue" : "Skip for now"}
          </button>
          <p className="mt-2 text-xs text-slate-500">
            You can change the AI route later in desktop settings.
          </p>
        </section>

        {route && <AiSettingsPanel aiSettings={aiSettings} onChange={setAiSettings} />}
        {notice && <p className="text-sm text-emerald-700">{notice}</p>}
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Mascot state={step === 7 ? "happy" : "encourage"} />
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Step {step + 1} of {STEPS.length} · {STEPS[step]}
          </p>
          <div className="mt-2 flex gap-1">
            {STEPS.map((label, index) => (
              <span
                key={label}
                className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-indigo-600" : "bg-slate-200"}`}
              />
            ))}
          </div>
        </div>
      </section>

      {step === 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-xl font-semibold">Build your learner profile</h2>
          <p className="mt-1 text-sm text-slate-600">
            Eight short steps. No AI account is needed to finish.
          </p>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Display name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Alex"
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
        </section>
      )}

      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">What are your goals?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {GOAL_CHIPS.map((goal) => (
              <button
                key={goal}
                onClick={() => setGoals(toggle(goals, goal))}
                className={`min-h-10 rounded-full border px-3 text-sm font-medium ${
                  goals.includes(goal)
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-300 text-slate-700"
                }`}
              >
                {goal}
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Add your own goals
            <textarea
              value={goalText}
              onChange={(event) => setGoalText(event.target.value)}
              onBlur={() => setGoals((current) => [...new Set([...current, ...splitList(goalText)])])}
              rows={3}
              placeholder="Ship a personal site, change careers…"
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </label>
        </section>
      )}

      {step === 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">What interests you?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {INTEREST_CHIPS.map((interest) => (
              <button
                key={interest}
                onClick={() => setInterests(toggle(interests, interest))}
                className={`min-h-10 rounded-full border px-3 text-sm font-medium ${
                  interests.includes(interest)
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-300 text-slate-700"
                }`}
              >
                {interest}
              </button>
            ))}
          </div>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Add your own interests
            <textarea
              value={interestText}
              onChange={(event) => setInterestText(event.target.value)}
              onBlur={() =>
                setInterests((current) => [...new Set([...current, ...splitList(interestText)])])
              }
              rows={3}
              placeholder="Illustration, public speaking…"
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </label>
        </section>
      )}

      {step === 3 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Target skills and level</h2>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Skills to build
            <input
              value={targetSkills}
              onChange={(event) => setTargetSkills(event.target.value)}
              placeholder="TypeScript, CSS, photography"
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <label className="mt-3 block text-sm font-medium text-slate-700">
            Current level
            <input
              value={currentLevel}
              onChange={(event) => setCurrentLevel(event.target.value)}
              placeholder="Beginner. I know some HTML."
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
        </section>
      )}

      {step === 4 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Time and plan length</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium text-slate-700">
              Minutes per day
              <input
                type="number"
                min={5}
                max={720}
                value={dailyMinutes}
                onChange={(event) => setDailyMinutes(event.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Plan days
              <input
                type="number"
                min={1}
                max={31}
                value={planLength}
                onChange={(event) => setPlanLength(Number(event.target.value))}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">Plans can run from 1 to 31 days.</p>
        </section>
      )}

      {step === 5 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Preferred formats</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {preferredFormatSchema.options.map((format) => (
              <button
                key={format}
                onClick={() => setFormats(toggle(formats, format) as PreferredFormat[])}
                className={`min-h-12 rounded-xl border px-3 font-medium ${
                  formats.includes(format)
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 text-slate-700"
                }`}
              >
                {FORMAT_LABEL[format]}
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 6 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Constraints and motivation</h2>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Budget, devices, schedule
            <textarea
              value={constraints}
              onChange={(event) => setConstraints(event.target.value)}
              rows={3}
              placeholder="No paid tools. One hour after work. Phone only on weekdays."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </label>
          <label className="mt-3 block text-sm font-medium text-slate-700">
            Why now, and what failed before?
            <textarea
              value={motivation}
              onChange={(event) => setMotivation(event.target.value)}
              rows={3}
              placeholder="I keep starting courses and quitting. I want a small daily win."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </label>
        </section>
      )}

      {step === 7 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Review your profile</h2>
          <p className="mt-1 text-sm text-slate-600">
            This brief is what the plan generator will follow. Edit it directly.
          </p>
          <textarea
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
            rows={10}
            className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm"
          />
          <button
            onClick={() => void improveBrief()}
            disabled={busy}
            className="mt-2 min-h-11 w-full rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Improving…" : "Improve with AI"}
          </button>
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <Summary label="Goals" value={goals.join(", ") || "Not set"} />
            <Summary label="Interests" value={interests.join(", ") || "Not set"} />
            <Summary label="Skills" value={splitList(targetSkills).join(", ") || "Not set"} />
            <Summary label="Daily time" value={`${dailyMinutes} min`} />
            <Summary label="Plan length" value={`${planLength} days`} />
            <Summary label="Formats" value={formats.map((format) => FORMAT_LABEL[format]).join(", ") || "Not set"} />
          </dl>
          <button
            onClick={saveReview}
            className="mt-4 min-h-12 w-full rounded-xl bg-emerald-600 px-4 font-semibold text-white"
          >
            Save profile
          </button>
        </section>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => setStep((current) => Math.max(0, current - 1))}
          disabled={step === 0}
          className="min-h-12 flex-1 rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-40"
        >
          Back
        </button>
        {step < STEPS.length - 1 && (
          <button
            onClick={next}
            className="min-h-12 flex-[2] rounded-xl bg-slate-900 px-4 font-semibold text-white"
          >
            Next
          </button>
        )}
      </div>

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 font-medium text-slate-800">{value}</dd>
    </div>
  );
}
