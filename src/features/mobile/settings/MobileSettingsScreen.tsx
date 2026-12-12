import { useState } from "react";
import type { BlockConfig, Pairing } from "../../../domain/schemas";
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
  config,
  onChange,
  pairing,
  onRelink,
  onDisconnect,
}: {
  config: BlockConfig;
  onChange: (config: BlockConfig) => void;
  pairing: Pairing | null;
  onRelink: () => void;
  onDisconnect: () => Promise<void>;
}) {
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);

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

  async function disconnect() {
    if (!window.confirm("Disconnect the desktop? The plan and profile are removed, progress is kept.")) {
      return;
    }
    setBusy(true);
    try {
      await onDisconnect();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Screen time</h2>
        <p className="mt-1 text-[14px] text-muted">Blocks when the limit is hit and today's task is unfinished.</p>

        <label className="mt-3 flex min-h-14 items-center justify-between gap-3 border-b-2 border-line py-3">
          <span className="font-semibold text-heading">Enable blocking</span>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(event) => onChange({ ...config, enabled: event.target.checked })}
            className="h-7 w-7 accent-leaf"
          />
        </label>

        <label className="flex min-h-14 items-center justify-between gap-3 border-b-2 border-line py-3">
          <span className="font-semibold text-heading">Daily limit</span>
          <span className="flex items-baseline gap-2">
            <input
              type="number"
              min={5}
              max={1440}
              step={5}
              value={config.screenTimeLimitMinutes}
              onChange={(event) => updateLimit(Number(event.target.value))}
              className="field w-24 text-center font-display text-[22px] font-bold text-heading"
            />
            <span className="text-[14px] font-semibold text-muted">min</span>
          </span>
        </label>

        <label className="flex min-h-14 items-center justify-between gap-3 py-3">
          <span className="font-semibold text-heading">Task deadline</span>
          <input
            type="time"
            value={config.deadlineTime}
            onChange={(event) =>
              onChange({ ...config, deadlineTime: event.target.value || config.deadlineTime })
            }
            className="field w-auto font-semibold"
          />
        </label>
      </section>

      <BlockerPermissionsPanel />

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Blocked apps</h2>
        <p className="mt-1 text-[14px] text-muted">Package names only. Nothing leaves this device.</p>

        <div className="mt-2">
          {COMMON_APPS.map((app) => (
            <label
              key={app.package}
              className="flex min-h-14 cursor-pointer items-center justify-between gap-3 border-b-2 border-line py-2"
            >
              <span>
                <span className="block font-semibold text-heading">{app.label}</span>
                <span className="block text-[13px] text-muted">{app.package}</span>
              </span>
              <input
                type="checkbox"
                checked={config.blockedPackages.includes(app.package)}
                onChange={() => togglePackage(app.package)}
                className="h-7 w-7 accent-leaf"
              />
            </label>
          ))}
        </div>

        {config.blockedPackages.filter(
          (entry) => !COMMON_APPS.some((app) => app.package === entry),
        ).length > 0 && (
          <div className="mt-3">
            <h3 className="text-[14px] font-semibold text-muted">Custom packages</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {config.blockedPackages
                .filter((entry) => !COMMON_APPS.some((app) => app.package === entry))
                .map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    onClick={() => togglePackage(entry)}
                    className="flex items-center gap-1 rounded-full border-2 border-line px-3 py-1 text-[13px] font-semibold text-muted hover:border-[#c9c9c9]"
                    aria-label={`Remove ${entry}`}
                    title="Remove"
                  >
                    {entry}
                    <X size={14} />
                  </button>
                ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <input
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") addCustom();
            }}
            placeholder="com.example.app"
            className="field flex-1"
          />
          <button onClick={addCustom} className="push-btn push-btn-green push-btn-sm shrink-0">
            Add
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Linked desktop</h2>
        {pairing ? (
          <p className="mt-2 break-all text-[13px] text-muted">
            Device: {pairing.deviceId}
            <br />
            Key: {pairing.publicKey.slice(0, 24)}…
            <br />
            Linked: {new Date(pairing.pairedAt).toLocaleString()}
          </p>
        ) : (
          <p className="mt-2 text-[14px] text-muted">No desktop linked.</p>
        )}
        <button onClick={onRelink} className="push-btn push-btn-green mt-3 w-full">
          Link a new plan
        </button>
        <button
          onClick={() => void disconnect()}
          disabled={busy || !pairing}
          className="push-btn push-btn-coral mt-2 w-full"
        >
          {busy ? "Disconnecting…" : "Disconnect desktop"}
        </button>
      </section>

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">About</h2>
        <p className="mt-1 text-[14px] text-muted">Skill Day 0.1.0</p>
        <p className="mt-1 text-[13px] text-muted">
          Plan, progress, and blocklist data stay on this device. Completion QRs are signed on desktop
          and verified here.
        </p>
      </section>
    </div>
  );
}
