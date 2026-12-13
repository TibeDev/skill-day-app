import { useEffect, useState } from "react";
import type { LearnerProfile, SavedSkill } from "../../../domain/schemas";
import { SavedSkillsSection } from "./SavedSkillsSection";

export function MobileSettingsScreen({
  profile,
  skillLibrary,
  onSkillLibrary,
  onProfileName,
  onResetProgress,
}: {
  profile: LearnerProfile;
  skillLibrary: SavedSkill[];
  onSkillLibrary: (skills: SavedSkill[]) => void;
  onProfileName: (name: string) => void;
  onResetProgress?: () => void;
}) {
  const [name, setName] = useState(profile.displayName);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    setName(profile.displayName);
  }, [profile.displayName]);

  function saveName() {
    const next = name.trim();
    if (!next) {
      setName(profile.displayName);
      return;
    }
    if (next !== profile.displayName) onProfileName(next);
  }

  function resetStats() {
    if (!onResetProgress) return;
    setConfirmingReset(false);
    onResetProgress();
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Your name</h2>
        <label className="mt-3 block text-[16px] font-semibold text-heading">
          Name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="field mt-1"
          />
        </label>
      </section>

      <SavedSkillsSection skills={skillLibrary} onChange={onSkillLibrary} />

      {onResetProgress && (
        <section className="card">
          <h2 className="font-display text-[20px] font-bold text-heading">Progress</h2>
          <p className="mt-1 text-[15px] text-muted">Reset XP and completed lessons.</p>
          {confirmingReset ? (
            <div className="mt-3 rounded-xl bg-pink-tint p-3">
              <p className="text-[15px] font-semibold text-pink-deep">
                This deletes all your progress. It cannot be undone.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => setConfirmingReset(false)}
                  className="push-btn push-btn-white flex-1"
                >
                  Keep it
                </button>
                <button onClick={resetStats} className="push-btn flex-1 bg-pink-deep">
                  Reset everything
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmingReset(true)} className="push-btn push-btn-white mt-3 w-full">
              Reset progress
            </button>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">About</h2>
        <p className="mt-1 text-[15px] text-muted">Skill Day 0.1.0</p>
        <p className="mt-1 text-[14px] text-muted">
          Your plan and progress stay on this phone.
        </p>
      </section>
    </div>
  );
}
