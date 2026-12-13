import { useEffect, useRef, useState } from "react";
import type {
  LearnerProfile,
  LearningPlan,
  SavedSkill,
} from "../../../domain/schemas";
import { assembleLearningPlan, planSkills } from "../../../domain/plan";
import { parseManualPlan } from "../../../ai";
import { buildShortPlanPrompt, type PlanSkill } from "../../../ai/prompts";
import { platform } from "../../../platform";
import { ArrowLeft, X } from "../../shared/Icon";
import { AutoTextarea } from "../../shared/AutoTextarea";
import { MinMaxRange } from "../../shared/MinMaxRange";

function promptText(messages: { role: string; content: string }[]): string {
  return messages.map((message) => `[${message.role}]\n${message.content}`).join("\n\n");
}

function sameSkill(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function PlanScreen({
  profile,
  plan,
  fresh = false,
  backLabel = "Back",
  savedSkills,
  allowSavedSkills = true,
  onPlan,
  onProfile,
  onSavedSkillUpdate,
  onBack,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  fresh?: boolean;
  backLabel?: string;
  savedSkills: SavedSkill[];
  allowSavedSkills?: boolean;
  onPlan: (plan: LearningPlan) => void;
  onProfile?: (profile: LearnerProfile) => void;
  onSavedSkillUpdate?: (
    id: string,
    patch: Partial<Pick<SavedSkill, "name" | "level" | "focus">>,
  ) => void;
  onBack?: () => void;
}) {
  type SetupSkill = PlanSkill & { savedSkillId?: string };
  const withSaved = (skill: SetupSkill): SetupSkill => {
    const saved = savedSkills.find((item) => sameSkill(item.name, skill.name));
    return saved
      ? {
          name: skill.name,
          level: saved.level,
          focus: saved.focus,
          savedSkillId: saved.id,
        }
      : skill;
  };
  const profileSkills: SetupSkill[] = profile.skillLevels.length
    ? profile.skillLevels.map((skill) =>
        withSaved({ name: skill.name, level: skill.level, focus: skill.focus }),
      )
    : profile.targetSkills.map((name) => withSaved({ name, level: "", focus: "" }));
  const planSeedSkills: SetupSkill[] =
    plan && !fresh
      ? planSkills(plan).map((name) => {
          const match = profile.skillLevels.find((skill) => sameSkill(skill.name, name));
          return { name, level: match?.level ?? "", focus: match?.focus ?? "" };
        })
      : profileSkills;
  const initialSkills: SetupSkill[] = planSeedSkills;

  const [lessons, setLessons] = useState(fresh ? 7 : (plan?.lessons.length ?? 7));
  const [optionsPerLesson, setOptionsPerLesson] = useState(
    fresh ? 1 : (plan?.lessons[0]?.tasks.length ?? 1),
  );
  const [minutesMin, setMinutesMin] = useState(profile.lessonMinutesMin);
  const [minutesMax, setMinutesMax] = useState(profile.lessonMinutesMax);
  const [skillOrder, setSkillOrder] = useState<"focus" | "mix">("focus");
  const [skills, setSkills] = useState<SetupSkill[]>(initialSkills);
  const [newSkill, setNewSkill] = useState({ name: "", level: "", focus: "" });
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const promptRef = useRef<HTMLDivElement | null>(null);
  const copyRef = useRef<HTMLButtonElement | null>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!prompt) return;
    promptRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    copyRef.current?.focus();
  }, [prompt]);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  function activeProfile(): LearnerProfile {
    return {
      ...profile,
      lessonMinutesMin: Math.min(minutesMin, minutesMax),
      lessonMinutesMax: Math.max(minutesMin, minutesMax),
      updatedAt: new Date().toISOString(),
    };
  }

  function saveRange() {
    onProfile?.(activeProfile());
  }

  function validateSetup(): boolean {
    if (lessons < 1 || lessons > 31) {
      setError("Choose 1 to 31 lessons.");
      return false;
    }
    if (optionsPerLesson < 1 || optionsPerLesson > 5) {
      setError("Choose 1 to 5 options per lesson.");
      return false;
    }
    if (minutesMin < 5 || minutesMax > 720 || minutesMin > minutesMax) {
      setError("Choose a lesson range between 5 and 720 minutes.");
      return false;
    }
    if (!skills.some((skill) => skill.name.trim())) {
      setError("Add at least one skill to the plan.");
      return false;
    }
    return true;
  }

  function addSkill(skill: SetupSkill) {
    if (!skill.name.trim()) return;
    if (skills.some((item) => sameSkill(item.name, skill.name))) return;
    setSkills((current) => [...current, skill]);
  }

  function updateSkill(index: number, patch: Partial<SetupSkill>) {
    const row = skills[index];
    if (row?.savedSkillId && onSavedSkillUpdate) {
      const nextName = (patch.name ?? row.name).trim();
      onSavedSkillUpdate(row.savedSkillId, {
        ...(nextName ? { name: nextName } : {}),
        ...(patch.level !== undefined ? { level: patch.level } : {}),
        ...(patch.focus !== undefined ? { focus: patch.focus.trim() } : {}),
      });
    }
    setSkills((current) =>
      current.map((skill, rowIndex) => (rowIndex === index ? { ...skill, ...patch } : skill)),
    );
  }

  function moveSkill(index: number, delta: number) {
    setSkills((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function copyPrompt() {
    if (!prompt) return;
    try {
      await platform.clipboard.write(prompt);
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed. Select the prompt text manually.");
    }
  }

  async function readClipboard(readErrorMessage: string, emptyMessage: string): Promise<string | null> {
    try {
      const text = await platform.clipboard.read();
      if (!text.trim()) {
        setError(emptyMessage);
        return null;
      }
      return text;
    } catch {
      setError(readErrorMessage);
      return null;
    }
  }

  function startPlan() {
    if (!validateSetup()) return;
    saveRange();
    setError("");
    setPrompt(
      promptText(
        buildShortPlanPrompt({
          profile: activeProfile(),
          lessons,
          optionsPerLesson,
          skillOrder,
          skills,
        }),
      ),
    );
  }

  async function useReply() {
    setError("");
    setBusy(true);
    try {
      const reply = await readClipboard(
        "Could not read the clipboard. Copy the AI reply, then try again.",
        "The clipboard is empty. Copy the AI reply first.",
      );
      if (!reply) return;
      const active = activeProfile();
      const parsed = parseManualPlan(reply, {
        optionsPerLesson,
        expectedLessons: lessons,
        lessonMinutesMin: minutesMin,
        lessonMinutesMax: minutesMax,
        allowedSkills: skills.map((skill) => skill.name),
      });
      const nextPlan = assembleLearningPlan({
        title: parsed.title,
        profileId: profile.id,
        sourceProfileUpdatedAt: active.updatedAt ?? active.createdAt,
        generatedBy: "manual",
        lessons: parsed.lessons,
        expectedLessons: lessons,
      });
      onPlan(nextPlan);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const primaryLabel = prompt ? "Use the AI reply" : "Create my plan";

  function primaryAction() {
    if (prompt) {
      void useReply();
      return;
    }
    startPlan();
  }

  return (
    <div className="flex flex-col gap-4">
      {onBack && (
        <button onClick={onBack} className="text-btn self-start">
          <ArrowLeft size={18} />
          {backLabel}
        </button>
      )}

      {plan && !fresh && (
        <section>
          <p className="text-[13px] font-semibold text-muted">Current plan</p>
          <h2 className="mt-0.5 font-display text-[22px] leading-tight font-bold text-heading">
            {plan.title}
          </h2>
          <p className="mt-0.5 text-[15px] text-muted">
            {plan.lessons.length} lessons · {plan.lessons[0]?.tasks.length ?? 0} tasks per lesson
          </p>
        </section>
      )}

      <PlanSetup
        lessons={lessons}
        optionsPerLesson={optionsPerLesson}
        minutesMin={minutesMin}
        minutesMax={minutesMax}
        skillOrder={skillOrder}
        onLessons={setLessons}
        onOptionsPerLesson={setOptionsPerLesson}
        onRange={({ min, max }) => {
          setMinutesMin(min);
          setMinutesMax(max);
        }}
        onSkillOrder={setSkillOrder}
      />

      <SkillsSetup
        skills={skills}
        savedSkills={savedSkills}
        allowSavedSkills={allowSavedSkills}
        newSkill={newSkill}
        onNewSkill={setNewSkill}
        onAdd={addSkill}
        onUpdate={updateSkill}
        onRemove={(index) =>
          setSkills((current) => current.filter((_, rowIndex) => rowIndex !== index))
        }
        onMove={moveSkill}
      />

      {prompt && (
        <section className="card" ref={promptRef}>
          <h3 className="font-display text-[20px] font-bold text-heading">
            Make your plan
          </h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] text-muted">
            <li>Copy the prompt below.</li>
            <li>Paste it into your AI assistant and answer its questions.</li>
            <li>Copy the final JSON reply, then use it below.</li>
          </ol>
          <AutoTextarea
            readOnly
            value={prompt}
            rows={10}
            className="field code-pane mt-3 font-mono text-[13px]"
          />
          <button
            ref={copyRef}
            onClick={() => void copyPrompt()}
            className="push-btn mt-2 w-full"
          >
            {copied ? "Copied" : "Copy prompt"}
          </button>
        </section>
      )}

      {error && (
        <p className="banner banner-incorrect p-3 text-[15px] font-semibold" role="alert">
          {error}
        </p>
      )}

      <div
        className="fixed bottom-0 left-1/2 z-20 w-full max-w-2xl -translate-x-1/2 border-t border-hairline-strong bg-white px-4 pt-3"
        style={{ paddingBottom: "calc(0.75rem + var(--sab))" }}
      >
        <button onClick={primaryAction} disabled={busy} className="push-btn w-full">
          {busy ? "Working…" : primaryLabel}
        </button>
      </div>
    </div>
  );
}

function PlanSetup({
  lessons,
  optionsPerLesson,
  minutesMin,
  minutesMax,
  skillOrder,
  onLessons,
  onOptionsPerLesson,
  onRange,
  onSkillOrder,
}: {
  lessons: number;
  optionsPerLesson: number;
  minutesMin: number;
  minutesMax: number;
  skillOrder: "focus" | "mix";
  onLessons: (value: number) => void;
  onOptionsPerLesson: (value: number) => void;
  onRange: (range: { min: number; max: number }) => void;
  onSkillOrder: (value: "focus" | "mix") => void;
}) {
  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Set up your plan</h2>
      <p className="mt-1 text-[15px] text-muted">
        Lessons are a sequence. Skipping a day loses nothing.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-[16px] font-semibold text-heading">
          How many lessons?
          <input
            type="number"
            min={1}
            max={31}
            inputMode="numeric"
            value={lessons}
            onChange={(event) => onLessons(Number(event.target.value))}
            className="field mt-1"
          />
        </label>
        <div>
          <p className="text-[16px] font-semibold text-heading">Options per lesson</p>
          <p className="mt-1 text-[14px] text-muted">You only have to do one.</p>
          <div className="segmented mt-2" role="group" aria-label="Options per lesson">
            {[1, 2, 3, 4, 5].map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={optionsPerLesson === count}
                onClick={() => onOptionsPerLesson(count)}
                className={`segmented-item ${optionsPerLesson === count ? "is-active" : ""}`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <MinMaxRange
          min={minutesMin}
          max={minutesMax}
          onChange={onRange}
        />
      </div>

      <div className="mt-4">
        <p className="text-[16px] font-semibold text-heading">Skill order</p>
        <div className="segmented mt-2" role="group" aria-label="Skill order">
          {(["focus", "mix"] as const).map((order) => (
            <button
              key={order}
              type="button"
              aria-pressed={skillOrder === order}
              onClick={() => onSkillOrder(order)}
              className={`segmented-item ${skillOrder === order ? "is-active" : ""}`}
            >
              {order === "focus" ? "Focus" : "Mix"}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[14px] text-muted">
          Focus finishes one skill block before the next. Mix cycles skills without repeating one on back-to-back lessons.
        </p>
      </div>
    </section>
  );
}

type SetupSkillView = PlanSkill & { savedSkillId?: string };

function SkillsSetup({
  skills,
  savedSkills,
  allowSavedSkills,
  newSkill,
  onNewSkill,
  onAdd,
  onUpdate,
  onRemove,
  onMove,
}: {
  skills: SetupSkillView[];
  savedSkills: SavedSkill[];
  allowSavedSkills: boolean;
  newSkill: { name: string; level: string; focus: string };
  onNewSkill: (value: { name: string; level: string; focus: string }) => void;
  onAdd: (skill: SetupSkillView) => void;
  onUpdate: (index: number, patch: Partial<SetupSkillView>) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, delta: number) => void;
}) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const availableSaved = savedSkills.filter(
    (saved) => !skills.some((skill) => sameSkill(skill.name, saved.name)),
  );

  function remove(index: number) {
    if (editingIndex === index) setEditingIndex(null);
    onRemove(index);
  }

  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Skills in this plan</h2>
      <p className="mt-1 text-[15px] text-muted">
        One skill per lesson. Reorder them to set the focus order.
      </p>

      <div className="mt-3 flex flex-col border-t border-hairline">
        {skills.map((skill, index) => (
          <div key={index} className="border-b border-hairline py-2">
            {editingIndex === index ? (
              <div className="flex flex-col gap-2">
                <input
                  value={skill.name}
                  onChange={(event) => onUpdate(index, { name: event.target.value })}
                  placeholder="Skill name"
                  className="field"
                  aria-label={`Skill ${index + 1} name`}
                />
                <input
                  value={skill.level}
                  onChange={(event) => onUpdate(index, { level: event.target.value })}
                  placeholder="Level"
                  className="field"
                  aria-label={`${skill.name || `Skill ${index + 1}`} level`}
                />
                <input
                  value={skill.focus}
                  onChange={(event) => onUpdate(index, { focus: event.target.value })}
                  placeholder="Focus"
                  className="field"
                  aria-label={`${skill.name || `Skill ${index + 1}`} focus`}
                />
                <button
                  type="button"
                  onClick={() => setEditingIndex(null)}
                  className="push-btn push-btn-white push-btn-sm"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 text-[15px] font-semibold text-heading">
                  {skill.name}
                </p>
                <button
                  type="button"
                  onClick={() => onMove(index, -1)}
                  disabled={index === 0}
                  className="push-btn push-btn-white push-btn-sm"
                  aria-label={`Move ${skill.name} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => onMove(index, 1)}
                  disabled={index === skills.length - 1}
                  className="push-btn push-btn-white push-btn-sm"
                  aria-label={`Move ${skill.name} down`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => setEditingIndex(index)}
                  className="text-btn"
                  aria-expanded={editingIndex === index}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="text-btn text-pink-deep"
                  aria-label={`Remove ${skill.name}`}
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {allowSavedSkills && availableSaved.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[15px] font-semibold text-heading">Add from saved skills</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {availableSaved.map((saved) => (
              <button
                key={saved.id}
                type="button"
                onClick={() =>
                  onAdd({
                    name: saved.name,
                    level: saved.level,
                    focus: saved.focus,
                    savedSkillId: saved.id,
                  })
                }
                className="push-btn push-btn-white push-btn-sm"
              >
                + {saved.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {allowSavedSkills && savedSkills.length > 0 && availableSaved.length === 0 && (
        <p className="mt-4 text-[14px] text-muted">All saved skills are already in this plan.</p>
      )}

      <div className="mt-4">
        <h3 className="text-[15px] font-semibold text-heading">Add a new skill</h3>
        <div className="mt-2 grid gap-2">
          <input
            value={newSkill.name}
            onChange={(event) => onNewSkill({ ...newSkill, name: event.target.value })}
            placeholder="Skill name"
            className="field"
          />
          <input
            value={newSkill.level}
            onChange={(event) => onNewSkill({ ...newSkill, level: event.target.value })}
            placeholder="Level"
            className="field"
          />
          <input
            value={newSkill.focus}
            onChange={(event) => onNewSkill({ ...newSkill, focus: event.target.value })}
            placeholder="Focus"
            className="field"
          />
          <button
            type="button"
            onClick={() => {
              onAdd(newSkill);
              onNewSkill({ name: "", level: "", focus: "" });
            }}
            className="push-btn push-btn-white"
          >
            Add skill
          </button>
        </div>
      </div>
    </section>
  );
}
