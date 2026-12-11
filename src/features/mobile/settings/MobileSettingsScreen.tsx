import { useState } from "react";
import type { BlockConfig, Pairing } from "../../../domain/schemas";
import { BlockerPermissionsPanel } from "../../settings/BlockerPermissionsPanel";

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

  async function disconnect() {
    if (!window.confirm("Disconnect the desktop? The plan and profile are removed, progress history is kept.")) {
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
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Deadline and blocking</h2>
        <p className="mt-1 text-sm text-slate-600">
          Blocking runs only on a scheduled day whose task is not complete.
        </p>

        <label className="mt-4 flex min-h-12 items-center justify-between gap-3 rounded-xl bg-slate-50 px-4">
          <span className="font-medium">Enable blocking</span>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(event) => onChange({ ...config, enabled: event.target.checked })}
            className="h-6 w-6 accent-emerald-600"
          />
        </label>

        <label className="mt-3 flex min-h-12 items-center justify-between gap-3 rounded-xl bg-slate-50 px-4">
          <span className="font-medium">Daily deadline</span>
          <input
            type="time"
            value={config.deadlineTime}
            onChange={(event) =>
              onChange({ ...config, deadlineTime: event.target.value || config.deadlineTime })
            }
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-base"
          />
        </label>
      </section>

      <BlockerPermissionsPanel />

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Blocked apps</h2>
        <p className="mt-1 text-sm text-slate-600">Package names only. Nothing leaves this device.</p>
        <div className="mt-3 flex flex-col gap-2">
          {COMMON_APPS.map((app) => (
            <label
              key={app.package}
              className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-4"
            >
              <span>
                <span className="block font-medium">{app.label}</span>
                <span className="block text-xs text-slate-500">{app.package}</span>
              </span>
              <input
                type="checkbox"
                checked={config.blockedPackages.includes(app.package)}
                onChange={() => togglePackage(app.package)}
                className="h-6 w-6 accent-emerald-600"
              />
            </label>
          ))}
        </div>

        {config.blockedPackages.filter(
          (entry) => !COMMON_APPS.some((app) => app.package === entry),
        ).length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-slate-800">Custom packages</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {config.blockedPackages
                .filter((entry) => !COMMON_APPS.some((app) => app.package === entry))
                .map((entry) => (
                  <button
                    key={entry}
                    onClick={() => togglePackage(entry)}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                    title="Remove"
                  >
                    {entry} ×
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
            className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-base"
          />
          <button
            onClick={addCustom}
            className="min-h-11 rounded-xl bg-slate-900 px-4 font-semibold text-white"
          >
            Add
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Linked desktop</h2>
        {pairing ? (
          <p className="mt-2 break-all rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
            Device: {pairing.deviceId}
            <br />
            Key: {pairing.publicKey.slice(0, 24)}…
            <br />
            Linked: {new Date(pairing.pairedAt).toLocaleString()}
          </p>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No desktop linked.</p>
        )}
        <button
          onClick={onRelink}
          className="mt-3 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white"
        >
          Link a new plan
        </button>
        <button
          onClick={() => void disconnect()}
          disabled={busy || !pairing}
          className="mt-2 min-h-11 w-full rounded-xl border border-rose-300 px-4 font-semibold text-rose-700 disabled:opacity-50"
        >
          {busy ? "Disconnecting…" : "Disconnect desktop"}
        </button>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">About</h2>
        <p className="mt-1 text-sm text-slate-600">Skill Day 0.1.0</p>
        <p className="mt-2 text-xs text-slate-500">
          All plan, progress, and blocklist data stays on this device. Completion QRs are signed on
          desktop and verified here.
        </p>
      </section>
    </div>
  );
}
