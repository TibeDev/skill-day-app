import { useEffect, useRef, useState } from "react";
import type {
  LearnerProfile,
  LearningPlan,
  PlanDraft,
  SavedSkill,
} from "../../../domain/schemas";
import { assembleLearningPlan } from "../../../domain/plan";
import {
  appendLessonChunk,
  applyOutlineToDraft,
  chunkCount,
  chunkEntries,
  createPlanDraft,
  isDraftComplete,
  planFromDraft,
} from "../../../domain/draft";
import { parseLessonChunk, parseManualPlan, parsePlanOutline } from "../../../ai";
import {
  buildChunkPrompt,
  buildOutlinePrompt,
  buildShortPlanPrompt,
  type PlanSkill,
} from "../../../ai/prompts";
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
  draft,
  onPlan,
  onProfile,
  onDraft,
  onBack,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  fresh?: boolean;
  backLabel?: string;
  savedSkills: SavedSkill[];
  draft: PlanDraft | null;
  onPlan: (plan: LearningPlan) => void;
  onProfile?: (profile: LearnerProfile) => void;
  onDraft: (draft: PlanDraft | null) => void;
  onBack?: () => void;
}) {
  const initialSkills: PlanSkill[] = profile.skillLevels.length
    ? profile.skillLevels.map((skill) => ({
        name: skill.name,
        level: skill.level,
        focus: skill.focus,
      }))
    : profile.targetSkills.map((name) => ({ name, level: "", focus: "" }));

  const [lessons, setLessons] = useState(
    draft?.requestedLessons ?? (fresh ? 7 : (plan?.lessons.length ?? 7)),
  );
  const [optionsPerLesson, setOptionsPerLesson] = useState(
    draft?.optionsPerLesson ?? (fresh ? 1 : (plan?.lessons[0]?.tasks.length ?? 1)),
  );
  const [minutesMin, setMinutesMin] = useState(
    draft?.lessonMinutesMin ?? profile.lessonMinutesMin,
  );
  const [minutesMax, setMinutesMax] = useState(
    draft?.lessonMinutesMax ?? profile.lessonMinutesMax,
  );
  const [skillOrder, setSkillOrder] = useState<"focus" | "mix">(
    draft?.skillOrder ?? "focus",
  );
  const [skills, setSkills] = useState<PlanSkill[]>(initialSkills);
  const [newSkill, setNewSkill] = useState({ name: "", level: "", focus: "" });
  const [prompt, setPrompt] = useState("");
  const [promptKind, setPromptKind] = useState<"plan" | "outline" | "chunk" | null>(null);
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

  function addSkill(skill: PlanSkill) {
    if (!skill.name.trim()) return;
    if (skills.some((item) => sameSkill(item.name, skill.name))) return;
    setSkills((current) => [...current, skill]);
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

  function startOutline() {
    if (!validateSetup()) return;
    saveRange();
    setError("");
    setPrompt(
      promptText(
        buildOutlinePrompt({
          profile: activeProfile(),
          lessons,
          skillOrder,
          skills,
          lessonMinutesMin: minutesMin,
          lessonMinutesMax: minutesMax,
        }),
      ),
    );
    setPromptKind("outline");
  }

  function startShortPlan() {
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
    setPromptKind("plan");
  }

  function startChunk(currentDraft: PlanDraft) {
    const entries = chunkEntries(currentDraft.lessonPlan, currentDraft.nextChunk);
    setError("");
    setPrompt(
      promptText(
        buildChunkPrompt({
          profile: activeProfile(),
          outline: currentDraft.outline ?? {
            title: currentDraft.title,
            skills: [],
            totalLessons: currentDraft.lessonPlan.length,
            warnings: [],
          },
          entries,
          optionsPerLesson: currentDraft.optionsPerLesson,
          lessonMinutesMin: currentDraft.lessonMinutesMin,
          lessonMinutesMax: currentDraft.lessonMinutesMax,
          chunkIndex: currentDraft.nextChunk,
          totalChunks: chunkCount(currentDraft),
          previousLessons: currentDraft.chunks
            .flat()
            .map((lesson) => ({
              index: lesson.index,
              skill: lesson.skill,
              topic: lesson.topic,
            })),
        }),
      ),
    );
    setPromptKind("chunk");
  }

  async function useReply() {
    setError("");
    setBusy(true);
    try {
      if (promptKind === "outline") {
        const reply = await readClipboard(
          "Could not read the clipboard. Copy the AI outline reply, then try again.",
          "The clipboard is empty. Copy the AI outline reply first.",
        );
        if (!reply) return;
        const outline = parsePlanOutline(reply);
        const allowed = new Set(skills.map((skill) => skill.name.trim().toLowerCase()));
        const unknown = outline.skills.find(
          (skill) => !allowed.has(skill.name.trim().toLowerCase()),
        );
        if (unknown) {
          throw new Error(`The outline uses a skill outside the plan: ${unknown.name}.`);
        }
        const orderedOutline = {
          ...outline,
          skills: [...outline.skills].sort(
            (left, right) =>
              skills.findIndex((skill) => sameSkill(skill.name, left.name)) -
              skills.findIndex((skill) => sameSkill(skill.name, right.name)),
          ),
        };
        onDraft(
          createPlanDraft({
            profileId: profile.id,
            sourceProfileUpdatedAt: profile.updatedAt ?? profile.createdAt,
            requestedLessons: lessons,
            optionsPerLesson,
            lessonMinutesMin: minutesMin,
            lessonMinutesMax: minutesMax,
            skillOrder,
            outline: orderedOutline,
          }),
        );
        setPrompt("");
        setPromptKind(null);
        return;
      }

      if (promptKind === "plan") {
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
        onDraft(null);
        onPlan(nextPlan);
        return;
      }

      if (promptKind === "chunk" && draft) {
        const reply = await readClipboard(
          "Could not read the clipboard. Copy the lesson reply, then try again.",
          "The clipboard is empty. Copy the lesson reply first.",
        );
        if (!reply) return;
        const parsed = parseLessonChunk(reply, {
          expected: chunkEntries(draft.lessonPlan, draft.nextChunk),
          optionsPerLesson: draft.optionsPerLesson,
          lessonMinutesMin: draft.lessonMinutesMin,
          lessonMinutesMax: draft.lessonMinutesMax,
          title: draft.title,
        });
        const next = appendLessonChunk(draft, parsed.lessons);
        onDraft(next);
        setPrompt("");
        setPromptKind(null);
        if (isDraftComplete(next)) {
          onDraft(null);
          onPlan(planFromDraft(next));
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function updateOutlineCount(name: string, value: number) {
    if (!draft?.outline || draft.nextChunk > 0) return;
    const nextValue = Math.min(31, Math.max(1, Math.round(value)));
    const skills = draft.outline.skills.map((skill) =>
      skill.name === name ? { ...skill, lessons: nextValue } : skill,
    );
    const totalLessons = skills.reduce((total, skill) => total + skill.lessons, 0);
    if (totalLessons > 31) {
      setError("The outline cannot exceed 31 lessons.");
      return;
    }
    setError("");
    onDraft(
      applyOutlineToDraft(draft, {
        ...draft.outline,
        skills,
        totalLessons,
      }),
    );
  }

  function removeOutlineSkill(name: string) {
    if (!draft?.outline || draft.outline.skills.length <= 1 || draft.nextChunk > 0) return;
    const skills = draft.outline.skills.filter((skill) => skill.name !== name);
    const totalLessons = skills.reduce((total, skill) => total + skill.lessons, 0);
    onDraft(
      applyOutlineToDraft(draft, {
        ...draft.outline,
        skills,
        totalLessons,
      }),
    );
  }

  function startOver() {
    setError("");
    setPrompt("");
    setPromptKind(null);
    onDraft(null);
  }

  const setup = !draft;
  const currentChunk = draft ? chunkEntries(draft.lessonPlan, draft.nextChunk) : [];
  const totalChunks = draft ? chunkCount(draft) : 0;
  const chunkTooShort =
    draft?.outline ? draft.outline.totalLessons < draft.requestedLessons : false;

  const primaryLabel = prompt
    ? promptKind === "outline"
      ? "Use the outline reply"
      : promptKind === "chunk"
        ? "Use the lesson reply"
        : "Use the AI reply"
    : draft
      ? isDraftComplete(draft)
        ? "Finish plan"
        : `Generate lessons ${(currentChunk[0]?.index ?? 0) + 1}-${(currentChunk[currentChunk.length - 1]?.index ?? 0) + 1} prompt`
      : lessons <= 7
        ? "Create my plan"
        : "Create outline prompt";

  function primaryAction() {
    if (prompt) {
      void useReply();
      return;
    }
    if (draft) {
      if (isDraftComplete(draft)) {
        const complete = planFromDraft(draft);
        onDraft(null);
        onPlan(complete);
        return;
      }
      startChunk(draft);
      return;
    }
    if (lessons <= 7) startShortPlan();
    else startOutline();
  }

  return (
    <div className="flex flex-col gap-4">
      {onBack && (
        <button onClick={onBack} className="text-btn self-start">
          <ArrowLeft size={18} />
          {backLabel}
        </button>
      )}

      {plan && !fresh && !draft && (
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

      {setup ? (
        <>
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
            newSkill={newSkill}
            onNewSkill={setNewSkill}
            onAdd={addSkill}
            onRemove={(index) =>
              setSkills((current) => current.filter((_, rowIndex) => rowIndex !== index))
            }
            onMove={moveSkill}
          />
        </>
      ) : (
        <>
          <section className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-muted">Plan draft</p>
              <h2 className="mt-0.5 font-display text-[22px] leading-tight font-bold text-heading">
                {draft.title}
              </h2>
              <p className="mt-0.5 text-[15px] text-muted">
                {draft.lessonPlan.length} lessons · {totalChunks} chunks · next chunk{" "}
                {Math.min(draft.nextChunk + 1, totalChunks)}
              </p>
            </div>
            <button onClick={startOver} className="text-btn text-pink-deep">
              <X size={16} />
              Start over
            </button>
          </section>

          {draft.outline && draft.nextChunk === 0 && (
            <OutlineReview
              draft={draft}
              tooShort={chunkTooShort}
              onCount={updateOutlineCount}
              onRemoveSkill={removeOutlineSkill}
              onRegenerate={startOutline}
            />
          )}

          {draft.nextChunk > 0 && (
            <section className="card">
              <h2 className="font-display text-[20px] font-bold text-heading">Chunk progress</h2>
              <p className="mt-1 text-[15px] text-muted">
                {draft.nextChunk} of {totalChunks} chunks saved. The draft resumes here if you close the app.
              </p>
            </section>
          )}
        </>
      )}

      {prompt && (
        <section className="card" ref={promptRef}>
          <h3 className="font-display text-[20px] font-bold text-heading">
            {promptKind === "outline"
              ? "Make the outline"
              : promptKind === "chunk"
                ? `Write lessons ${(currentChunk[0]?.index ?? 0) + 1}-${(currentChunk[currentChunk.length - 1]?.index ?? 0) + 1}`
                : "Make your plan"}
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

function SkillsSetup({
  skills,
  savedSkills,
  newSkill,
  onNewSkill,
  onAdd,
  onRemove,
  onMove,
}: {
  skills: PlanSkill[];
  savedSkills: SavedSkill[];
  newSkill: { name: string; level: string; focus: string };
  onNewSkill: (value: { name: string; level: string; focus: string }) => void;
  onAdd: (skill: PlanSkill) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, delta: number) => void;
}) {
  const availableSaved = savedSkills.filter(
    (saved) => !skills.some((skill) => sameSkill(skill.name, saved.name)),
  );

  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Skills in this plan</h2>
      <p className="mt-1 text-[15px] text-muted">
        One skill per lesson. Reorder them to set the focus order.
      </p>

      <div className="mt-3 flex flex-col border-t border-hairline">
        {skills.map((skill, index) => (
          <div
            key={`${skill.name}-${index}`}
            className="flex items-center gap-2 border-b border-hairline py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-heading">{skill.name}</p>
              <p className="text-[13px] text-ink-soft">
                {skill.level || "No level"} · {skill.focus || "No focus"}
              </p>
            </div>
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
              onClick={() => onRemove(index)}
              className="text-btn text-pink-deep"
              aria-label={`Remove ${skill.name}`}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>

      {availableSaved.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[15px] font-semibold text-heading">Add from saved skills</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {availableSaved.map((saved) => (
              <button
                key={saved.id}
                type="button"
                onClick={() =>
                  onAdd({ name: saved.name, level: saved.level, focus: saved.focus })
                }
                className="push-btn push-btn-white push-btn-sm"
              >
                + {saved.name}
              </button>
            ))}
          </div>
        </div>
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

function OutlineReview({
  draft,
  tooShort,
  onCount,
  onRemoveSkill,
  onRegenerate,
}: {
  draft: PlanDraft;
  tooShort: boolean;
  onCount: (name: string, value: number) => void;
  onRemoveSkill: (name: string) => void;
  onRegenerate: () => void;
}) {
  const outline = draft.outline;
  if (!outline) return null;
  const milestones = draft.lessonPlan.filter((entry) => entry.kind === "milestone").length;

  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Interview and outline</h2>
      <p className="mt-1 text-[15px] text-muted">
        {outline.totalLessons} lessons · {outline.skills.length} skills · {milestones} milestone projects
      </p>

      <div className="mt-3 flex flex-col border-t border-hairline">
        {outline.skills.map((skill) => (
          <div key={skill.name} className="border-b border-hairline py-2">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-heading">{skill.name}</p>
                <p className="text-[13px] text-ink-soft">{skill.projectArc || "Project arc"}</p>
              </div>
              <label className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-muted">
                Lessons
                <input
                  type="number"
                  min={1}
                  max={31}
                  inputMode="numeric"
                  value={skill.lessons}
                  onChange={(event) => onCount(skill.name, Number(event.target.value))}
                  className="field w-20 text-center"
                />
              </label>
              {outline.skills.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveSkill(skill.name)}
                  className="text-btn text-pink-deep"
                  aria-label={`Drop ${skill.name}`}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {skill.goals.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-[14px] text-muted">
                {skill.goals.map((goal) => (
                  <li key={goal}>{goal}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {outline.warnings.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-pink-deep">
          {outline.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      {tooShort && (
        <div className="mt-3 rounded-xl bg-pink-tint p-3">
          <p className="text-[15px] font-semibold text-pink-deep">
            The outline is shorter than the {draft.requestedLessons} lessons you asked for.
          </p>
          <p className="mt-1 text-[14px] text-pink-deep">
            Raise the lesson counts above, keep the shorter plan, or regenerate the outline.
          </p>
          <button onClick={onRegenerate} className="push-btn push-btn-white mt-2 w-full">
            Regenerate outline
          </button>
        </div>
      )}
    </section>
  );
}
