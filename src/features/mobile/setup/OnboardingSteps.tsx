import type { LearnerProfile, PreferredFormat, SavedSkill } from "../../../domain/schemas";
import { preferredFormatSchema } from "../../../domain/schemas";
import { Check, X } from "../../shared/Icon";
import { AutoTextarea } from "../../shared/AutoTextarea";

const SKILL_LEVELS = ["Beginner", "Some practice", "Confident", "Advanced"];

export const FORMAT_LABEL: Record<PreferredFormat, string> = {
  video: "Video",
  article: "Article",
  project: "Project",
  exam: "Exam",
  practice: "Practice",
};

export type SkillRow = {
  name: string;
  level: string;
  focus: string;
  save?: boolean;
  savedSkillId?: string;
};

export function skillLabel(skill: { name: string; level: string; focus: string }): string {
  const base = `${skill.name} (${skill.level || "unspecified level"})`;
  return skill.focus.trim() ? `${base} — focus: ${skill.focus}` : base;
}

export function BasicsStep({
  displayName,
  showName = true,
  nameOptional = true,
  desiredOutcome,
  showGoal = true,
  onDisplayName,
  onDesiredOutcome,
}: {
  displayName: string;
  showName?: boolean;
  nameOptional?: boolean;
  desiredOutcome: string;
  showGoal?: boolean;
  onDisplayName: (value: string) => void;
  onDesiredOutcome: (value: string) => void;
}) {
  return (
    <>
      {showName && (
        <label className="block text-[16px] font-semibold text-heading">
          Your name{nameOptional ? " (optional)" : ""}
          <input
            value={displayName}
            onChange={(event) => onDisplayName(event.target.value)}
            autoComplete="given-name"
            enterKeyHint="next"
            placeholder="Alex"
            className="field mt-1"
          />
          {nameOptional && (
            <span className="mt-1 block text-[14px] font-normal text-muted">
              You can set this later in Settings.
            </span>
          )}
        </label>
      )}
      {showGoal && (
        <label className="block text-[16px] font-semibold text-heading">
          What do you want to learn?
          <AutoTextarea
            value={desiredOutcome}
            onChange={(event) => onDesiredOutcome(event.target.value)}
            rows={2}
            placeholder="Speak Spanish in everyday conversations."
            className="field mt-1 text-[16px]"
          />
        </label>
      )}
    </>
  );
}

export function SkillsStep({
  rows,
  savedSkills = [],
  onAddSaved,
  onUpdate,
  onRemove,
  inputRef,
}: {
  rows: SkillRow[];
  savedSkills?: SavedSkill[];
  onAddSaved?: (skill: SavedSkill) => void;
  onUpdate: (index: number, patch: Partial<SkillRow>) => void;
  onRemove: (index: number) => void;
  inputRef: (index: number, element: HTMLInputElement | null) => void;
}) {
  const available = savedSkills.filter(
    (saved) =>
      !rows.some(
        (row) => row.name.trim().toLowerCase() === saved.name.trim().toLowerCase(),
      ),
  );
  const added = savedSkills.filter((saved) => !available.some((item) => item.id === saved.id));
  return (
    <>
      {(available.length > 0 || added.length > 0) && (
        <div className="card">
          <h3 className="text-[16px] font-semibold text-heading">Saved skills</h3>
          <p className="mt-1 text-[14px] text-muted">
            Add one to this plan. Edits here also update your saved skill.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {available.map((saved) => (
              <button
                key={saved.id}
                type="button"
                onClick={() => onAddSaved?.(saved)}
                className="push-btn push-btn-white push-btn-sm"
              >
                + {saved.name}
              </button>
            ))}
            {added.map((saved) => (
              <span key={saved.id} className="chip">
                {saved.name} added
              </span>
            ))}
          </div>
        </div>
      )}
      {rows.map((row, index) => (
        <div key={index} className="card">
          <label className="block text-[16px] font-semibold text-heading">
            Skill
            <input
              ref={(element) => inputRef(index, element)}
              value={row.name}
              onChange={(event) => onUpdate(index, { name: event.target.value })}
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
                  onClick={() => onUpdate(index, { level: option })}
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
              onChange={(event) => onUpdate(index, { focus: event.target.value })}
              placeholder="Speaking with confidence"
              className="field mt-1"
            />
          </label>
          <label className="mt-3 flex min-h-11 items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-heading">Save to my skills</span>
            <input
              type="checkbox"
              checked={row.save !== false}
              onChange={(event) => onUpdate(index, { save: event.target.checked })}
              className="h-5 w-5 shrink-0 accent-sky-deep"
            />
          </label>
          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => onRemove(index)}
              className="text-btn mt-2 text-pink-deep"
            >
              <X size={16} />
              Remove this skill
            </button>
          )}
        </div>
      ))}
    </>
  );
}

export function LearningStep({
  formats,
  onToggle,
}: {
  formats: PreferredFormat[];
  onToggle: (format: PreferredFormat) => void;
}) {
  return (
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
              onClick={() => onToggle(format)}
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
  );
}

export function ExtrasStep({
  motivation,
  constraints,
  anythingElse,
  onMotivation,
  onConstraints,
  onAnythingElse,
}: {
  motivation: string;
  constraints: string;
  anythingElse: string;
  onMotivation: (value: string) => void;
  onConstraints: (value: string) => void;
  onAnythingElse: (value: string) => void;
}) {
  return (
    <>
      <label className="block text-[16px] font-semibold text-heading">
        Why now? <span className="font-normal text-muted">(optional)</span>
        <AutoTextarea
          value={motivation}
          onChange={(event) => onMotivation(event.target.value)}
          rows={2}
          placeholder="I start a new job in two months."
          className="field mt-1 text-[16px]"
        />
      </label>
      <label className="block text-[16px] font-semibold text-heading">
        Anything to avoid? <span className="font-normal text-muted">(optional)</span>
        <AutoTextarea
          value={constraints}
          onChange={(event) => onConstraints(event.target.value)}
          rows={2}
          placeholder="No paid tools. One hour after work."
          className="field mt-1 text-[16px]"
        />
      </label>
      <label className="block text-[16px] font-semibold text-heading">
        Anything else? <span className="font-normal text-muted">(optional)</span>
        <AutoTextarea
          value={anythingElse}
          onChange={(event) => onAnythingElse(event.target.value)}
          rows={2}
          placeholder="I learn best with small projects I can show someone."
          className="field mt-1 text-[16px]"
        />
      </label>
    </>
  );
}

export function ReviewStep({
  displayName,
  desiredOutcome,
  skillLevels,
  motivation,
  constraints,
  formats,
  anythingElse,
  brief,
  onBrief,
}: {
  displayName: string;
  desiredOutcome: string;
  skillLevels: LearnerProfile["skillLevels"];
  motivation: string;
  constraints: string;
  formats: PreferredFormat[];
  anythingElse: string;
  brief: string;
  onBrief: (value: string) => void;
}) {
  return (
    <>
      <dl className="grid gap-3 rounded-xl border border-hairline-strong p-4 text-[14px] sm:grid-cols-2">
        <Summary label="Name" value={displayName || "Not set"} />
        <Summary label="Goal" value={desiredOutcome || "Not set"} />
        <Summary
          label="Skills"
          value={skillLevels.map(skillLabel).join(", ") || "Not set"}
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
          onChange={(event) => onBrief(event.target.value)}
          rows={8}
          className="field mt-3 text-[15px]"
        />
      </details>
    </>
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
