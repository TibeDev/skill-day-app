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
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-hairline-strong py-2 last:border-b-0">
      <div>
        <p className="flex items-center gap-2 font-semibold text-heading">
          <span
            aria-hidden="true"
            className={`inline-block h-3 w-3 rounded-full ${granted ? "bg-sky-deep" : "bg-pink-deep"}`}
          />
          {label}
        </p>
        <p className="text-[13px] text-muted">{detail}</p>
      </div>
      {!granted && onOpen && (
        <button onClick={onOpen} className="push-btn push-btn-white push-btn-sm shrink-0">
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
    <section className="card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[20px] font-bold text-heading">Android blocking</h2>
        <button
          onClick={() => void refresh()}
          disabled={refreshing}
          className="push-btn push-btn-white push-btn-sm shrink-0"
        >
          {refreshing ? "…" : "Refresh"}
        </button>
      </div>
      <p className="mt-1 text-[14px] text-muted">Usage access is required. Overlay makes blocking reliable.</p>

      <div className="mt-2">
        <PermissionRow
          label="Usage access"
          granted={status?.usageAccess ?? false}
          detail="Measures foreground app and screen time."
          onOpen={() => void open("usage")}
        />
        <PermissionRow
          label="Display over other apps"
          granted={status?.overlay ?? false}
          detail="Shows the full-screen block screen."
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
          detail="Runs while blocking is enabled."
        />
      </div>

      <p className="mt-3 text-[13px] text-muted">
        The blocked app may flash briefly. Browser versions are not blocked.
      </p>
      {error && <p className="mt-2 text-[14px] font-semibold text-coral-ink">{error}</p>}
    </section>
  );
}

export function BlockerPermissionsPanel() {
  if (platform.kind === "capacitor") return <NativePermissions />;
  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">Native blocking</h2>
      <p className="mt-1 text-[14px] text-muted">
        Native app blocking runs in the Android build. This preview shows simulated status.
      </p>
    </section>
  );
}
