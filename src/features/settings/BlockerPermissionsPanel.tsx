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
        <p className="flex items-center gap-2 text-[16px] font-semibold text-heading">
          {label}
          <span className={`chip ${granted ? "" : "text-pink-deep"}`}>{granted ? "On" : "Off"}</span>
        </p>
        <p className="text-[14px] text-muted">{detail}</p>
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
      <p className="mt-1 text-[15px] text-muted">
        These permissions let Skill Day see app use and show the block screen.
      </p>

      <div className="mt-2">
        <PermissionRow
          label="App use access"
          granted={status?.usageAccess ?? false}
          detail="Lets Skill Day measure screen time."
          onOpen={() => void open("usage")}
        />
        <PermissionRow
          label="Show block screen"
          granted={status?.overlay ?? false}
          detail="Lets Skill Day show the block screen over apps."
          onOpen={() => void open("overlay")}
        />
        <PermissionRow
          label="Notifications"
          granted={status?.notifications ?? false}
          detail="Shows the ongoing blocking service."
          onOpen={() => void open("notifications")}
        />
        <PermissionRow
          label="Blocking service"
          granted={status?.monitoring ?? false}
          detail="Runs while blocking is on."
        />
      </div>

      <p className="mt-3 text-[14px] text-muted">
        A blocked app may show for a moment. Browsers are not blocked.
      </p>
      {error && <p className="mt-2 text-[14px] font-semibold text-coral-ink">{error}</p>}
    </section>
  );
}

export function BlockerPermissionsPanel() {
  if (platform.kind === "capacitor") return <NativePermissions />;
  return (
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">App blocking</h2>
      <p className="mt-1 text-[15px] text-muted">
        App blocking works in the Android app. This preview shows a sample status.
      </p>
    </section>
  );
}
