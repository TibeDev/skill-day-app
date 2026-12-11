import { useEffect, useState } from "react";
import { platform } from "../../platform";
import type { BlockerPermissions, BlockerSettingsTarget } from "../../platform/types";

function PermissionRow({
  label,
  granted,
  detail,
  onOpen,
}: {
  label: string;
  granted: boolean;
  detail: string;
  onOpen?: () => void;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-slate-50 px-4">
      <div>
        <p className="font-medium">
          <span className={granted ? "text-emerald-600" : "text-rose-600"}>●</span> {label}
        </p>
        <p className="text-xs text-slate-500">{detail}</p>
      </div>
      {!granted && onOpen && (
        <button
          onClick={onOpen}
          className="min-h-10 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white"
        >
          Grant
        </button>
      )}
    </div>
  );
}

function NativePermissions() {
  const [status, setStatus] = useState<BlockerPermissions | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    setError("");
    try {
      setStatus((await platform.blocker.permissions?.()) ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function open(target: BlockerSettingsTarget) {
    try {
      await platform.blocker.openSettings?.(target);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Android blocking</h2>
        <button
          onClick={() => void refresh()}
          disabled={refreshing}
          className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          {refreshing ? "…" : "Refresh"}
        </button>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Needs usage access. Display over other apps improves reliability. Blocking starts after
        your deadline while the task is unfinished.
      </p>

      <div className="mt-3 flex flex-col gap-2">
        <PermissionRow
          label="Usage access"
          granted={status?.usageAccess ?? false}
          detail="Detects the foreground app. Required."
          onOpen={() => void open("usage")}
        />
        <PermissionRow
          label="Display over other apps"
          granted={status?.overlay ?? false}
          detail="Reliable full-screen block screen."
          onOpen={() => void open("overlay")}
        />
        <PermissionRow
          label="Notifications"
          granted={status?.notifications ?? false}
          detail="Shows the ongoing blocking service."
          onOpen={() => void open("notifications")}
        />
        <PermissionRow
          label="Monitoring service"
          granted={status?.monitoring ?? false}
          detail="Running while blocking is enabled."
        />
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Android may show the blocked app briefly before the block screen. Browser versions of
        social sites are not blocked. Exempt Skill Day from battery optimization on aggressive
        OEMs. You can stop the service from Android settings; this is a self-control tool, not
        parental control.
      </p>
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
    </section>
  );
}

export function BlockerPermissionsPanel() {
  if (platform.kind === "capacitor") return <NativePermissions />;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Native blocking</h2>
      <p className="mt-1 text-sm text-slate-600">
        Native app blocking runs in the Android build. Desktop and browser builds show simulated
        block status only.
      </p>
    </section>
  );
}
