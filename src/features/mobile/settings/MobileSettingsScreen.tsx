import { useEffect, useState } from "react";
import type { BlockConfig, LearnerProfile } from "../../../domain/schemas";
import { BlockerPermissionsPanel } from "../../settings/BlockerPermissionsPanel";
import { X } from "../../shared/Icon";

const COMMON_APPS = [
  { package: "com.instagram.android", label: "Instagram" },
  { package: "com.zhiliaoapp.musically", label: "TikTok" },
  { package: "com.facebook.katana", label: "Facebook" },
  { package: "com.snapchat.android", label: "Snapchat" },
  { package: "com.google.android.youtube", label: "YouTube" },
  { package: "com.reddit.frontpage", label: "Reddit" },
];

export function MobileSettingsScreen({
  profile,
  config,
  onChange,
  onProfileName,
  onResetProgress,
}: {
  profile: LearnerProfile;
  config: BlockConfig;
  onChange: (config: BlockConfig) => void;
  onProfileName: (name: string) => void;
  onResetProgress?: () => void;
}) {
  const [custom, setCustom] = useState("");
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

  function togglePackage(packageName: string) {
    const has = config.blockedPackages.includes(packageName);
    onChange({
      ...config,
      blockedPackages: has
        ? config.blockedPackages.filter((entry) => entry !== packageName)
        : [...config.blockedPackages, packageName],
    });
  }

  function addCustom() {
    const value = custom.trim();
    if (!value || config.blockedPackages.includes(value)) return;
    onChange({ ...config, blockedPackages: [...config.blockedPackages, value] });
    setCustom("");
  }

  function updateLimit(value: number) {
    if (!Number.isFinite(value)) return;
    onChange({
      ...config,
      screenTimeLimitMinutes: Math.min(1440, Math.max(5, value)),
    });
  }

  function resetStats() {
    if (!onResetProgress) return;
    setConfirmingReset(false);
    onResetProgress();
  }

  const customPackages = config.blockedPackages.filter(
    (entry) => !COMMON_APPS.some((app) => app.package === entry),
  );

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

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Screen time</h2>
        <p className="mt-1 text-[15px] text-muted">
          When your limit runs out, the apps you pick below pause until today's task is done.
        </p>

        <label className="mt-3 flex min-h-14 items-center justify-between gap-3 border-b border-hairline-strong py-3">
          <span>
            <span className="block text-[16px] font-semibold text-heading">Pause apps</span>
            <span className="block text-[14px] text-muted">Turn blocking on or off.</span>
          </span>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(event) => onChange({ ...config, enabled: event.target.checked })}
            className="h-8 w-8 shrink-0 accent-ink"
          />
        </label>

        <label className="flex min-h-14 items-center justify-between gap-3 border-b border-hairline-strong py-3">
          <span>
            <span className="block text-[16px] font-semibold text-heading">Daily limit</span>
            <span className="block text-[14px] text-muted">Minutes before apps pause.</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <input
              type="number"
              min={5}
              max={1440}
              step={5}
              inputMode="numeric"
              value={config.screenTimeLimitMinutes}
              onChange={(event) => updateLimit(Number(event.target.value))}
              className="field w-24 text-center font-display text-[22px] font-bold text-heading"
            />
            <span className="text-[15px] font-semibold text-muted">min</span>
          </span>
        </label>

        <label className="flex min-h-14 items-center justify-between gap-3 py-3">
          <span>
            <span className="block text-[16px] font-semibold text-heading">Finish task by</span>
            <span className="block text-[14px] text-muted">Your daily deadline.</span>
          </span>
          <input
            type="time"
            value={config.deadlineTime}
            onChange={(event) =>
              onChange({ ...config, deadlineTime: event.target.value || config.deadlineTime })
            }
            className="field w-auto shrink-0 font-semibold"
          />
        </label>
      </section>

      <BlockerPermissionsPanel />

      {onResetProgress && (
        <section className="card">
          <h2 className="font-display text-[20px] font-bold text-heading">Progress</h2>
          <p className="mt-1 text-[15px] text-muted">Reset XP, streak, and completed tasks.</p>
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
        <h2 className="font-display text-[20px] font-bold text-heading">Apps that pause</h2>
        <p className="mt-1 text-[15px] text-muted">
          Pick the apps that should pause. Nothing leaves your phone.
        </p>

        <div className="mt-2">
          {COMMON_APPS.map((app) => (
            <label
              key={app.package}
              className="flex min-h-14 cursor-pointer items-center justify-between gap-3 border-b border-hairline-strong py-2"
            >
              <span className="text-[16px] font-semibold text-heading">{app.label}</span>
              <input
                type="checkbox"
                checked={config.blockedPackages.includes(app.package)}
                onChange={() => togglePackage(app.package)}
                className="h-8 w-8 shrink-0 accent-ink"
              />
            </label>
          ))}
        </div>

        {customPackages.length > 0 && (
          <div className="mt-3">
            <h3 className="text-[15px] font-semibold text-muted">Added by package name</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {customPackages.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => togglePackage(entry)}
                  className="flex min-h-11 items-center gap-1 rounded-full border border-hairline-strong px-3 text-[14px] font-semibold text-muted hover:border-ink-faint"
                  aria-label={`Remove ${entry}`}
                >
                  {entry}
                  <X size={14} />
                </button>
              ))}
            </div>
          </div>
        )}

        <details className="mt-4 rounded-xl border border-hairline-strong p-3">
          <summary className="cursor-pointer text-[15px] font-semibold text-heading">
            Advanced: add an app by package name
          </summary>
          <p className="mt-1 text-[14px] text-muted">Only needed for an app that is not in the list.</p>
          <div className="mt-2 flex gap-2">
            <input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") addCustom();
              }}
              placeholder="com.example.app"
              className="field min-w-0 flex-1"
            />
            <button onClick={addCustom} className="push-btn push-btn-sm shrink-0">
              Add
            </button>
          </div>
        </details>
      </section>

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">About</h2>
        <p className="mt-1 text-[15px] text-muted">Skill Day 0.1.0</p>
        <p className="mt-1 text-[14px] text-muted">
          Your plan, progress, and app list stay on this phone.
        </p>
      </section>
    </div>
  );
}
