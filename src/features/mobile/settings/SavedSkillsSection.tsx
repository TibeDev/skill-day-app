import { useState } from "react";
import type { SavedSkill } from "../../../domain/schemas";
import { removeSavedSkill, updateSavedSkill } from "../../../domain/skills";
import { X } from "../../shared/Icon";

export function SavedSkillsSection({
  skills,
  onChange,
}: {
  skills: SavedSkill[];
  onChange: (skills: SavedSkill[]) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Saved skills</h2>
      <p className="mt-1 text-[15px] text-muted">
        Snapshots you can reuse in a new plan. Editing one does not change an existing plan.
      </p>

      {skills.length === 0 ? (
        <p className="mt-3 text-[15px] text-muted">
          No saved skills yet. Save one during setup, then reuse it in another plan.
        </p>
      ) : (
        <div className="mt-3 flex flex-col border-t border-hairline">
          {skills.map((skill) => (
            <div key={skill.id} className="border-b border-hairline py-3">
              {editingId === skill.id ? (
                <SavedSkillEditor
                  skill={skill}
                  onCancel={() => setEditingId(null)}
                  onSave={(patch) => {
                    onChange(updateSavedSkill(skills, skill.id, patch));
                    setEditingId(null);
                  }}
                />
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-heading">{skill.name}</p>
                    <p className="text-[14px] text-muted">
                      {skill.level || "No level"} · {skill.focus || "No focus"} ·{" "}
                      {skill.lessonMinutesMin}–{skill.lessonMinutesMax} min
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(skill.id)}
                      className="text-btn"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange(removeSavedSkill(skills, skill.id))}
                      className="text-btn text-pink-deep"
                      aria-label={`Delete ${skill.name}`}
                    >
                      <X size={16} />
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SavedSkillEditor({
  skill,
  onSave,
  onCancel,
}: {
  skill: SavedSkill;
  onSave: (patch: Partial<SavedSkill>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(skill.name);
  const [level, setLevel] = useState(skill.level);
  const [focus, setFocus] = useState(skill.focus);
  const [min, setMin] = useState(skill.lessonMinutesMin);
  const [max, setMax] = useState(skill.lessonMinutesMax);

  function save() {
    if (!name.trim()) return;
    const lower = Math.min(720, Math.max(5, Math.round(min)));
    const upper = Math.min(720, Math.max(5, Math.round(max)));
    onSave({
      name: name.trim(),
      level,
      focus: focus.trim(),
      lessonMinutesMin: Math.min(lower, upper),
      lessonMinutesMax: Math.max(lower, upper),
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="block text-[16px] font-semibold text-heading">
        Skill
        <input value={name} onChange={(event) => setName(event.target.value)} className="field mt-1" />
      </label>
      <label className="block text-[16px] font-semibold text-heading">
        Level
        <input value={level} onChange={(event) => setLevel(event.target.value)} className="field mt-1" />
      </label>
      <label className="block text-[16px] font-semibold text-heading">
        Focus
        <input value={focus} onChange={(event) => setFocus(event.target.value)} className="field mt-1" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-[16px] font-semibold text-heading">
          Min minutes
          <input
            type="number"
            min={5}
            max={720}
            step={5}
            inputMode="numeric"
            value={min}
            onChange={(event) => setMin(Number(event.target.value))}
            className="field mt-1"
          />
        </label>
        <label className="block text-[16px] font-semibold text-heading">
          Max minutes
          <input
            type="number"
            min={5}
            max={720}
            step={5}
            inputMode="numeric"
            value={max}
            onChange={(event) => setMax(Number(event.target.value))}
            className="field mt-1"
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button onClick={onCancel} className="push-btn push-btn-white flex-1">
          Cancel
        </button>
        <button onClick={save} className="push-btn flex-1">
          Save
        </button>
      </div>
    </div>
  );
}
