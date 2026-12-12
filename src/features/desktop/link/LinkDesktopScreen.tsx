import { useEffect, useState } from "react";
import type { LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { createSyncPackage } from "../../../domain/plan";
import type { SyncQr, SyncStatus } from "../../../platform/sync-tauri";
import { startSync, stopSync, syncStatus } from "../../../platform/sync-tauri";
import { platform } from "../../../platform";
import { QrImage } from "../../shared/QrImage";

export function LinkDesktopScreen({
  profile,
  plan,
  deviceId,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  deviceId: string;
}) {
  const [session, setSession] = useState<SyncQr | null>(null);
  const [status, setStatus] = useState<SyncStatus>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    let active = true;
    const timer = window.setInterval(() => {
      void syncStatus()
        .then((next) => {
          if (active) setStatus(next);
        })
        .catch(() => undefined);
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [session]);

  useEffect(() => {
    return () => {
      void stopSync().catch(() => undefined);
    };
  }, []);

  async function start() {
    if (!plan || !deviceId) return;
    setBusy(true);
    setError("");
    try {
      const packageJson = JSON.stringify(createSyncPackage(profile, plan));
      const next = await startSync(packageJson, deviceId);
      setSession(next);
      setStatus({ status: "listening", url: next.url, expiresAt: next.expiresAt, publicKey: next.publicKey });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    await stopSync().catch(() => undefined);
    setSession(null);
    setStatus({ status: "idle" });
  }

  if (platform.kind !== "tauri") {
    return (
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Local Wi-Fi sync</h2>
        <p className="mt-1 text-[15px] text-muted">
          Sync starts a local server and signs the plan with the desktop key. Use the desktop build.
        </p>
      </section>
    );
  }

  if (!plan) {
    return (
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Link phone</h2>
        <p className="mt-1 text-[15px] text-muted">Generate a plan before linking a phone.</p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Link phone over local Wi-Fi</h2>
        <p className="mt-1 text-[15px] text-muted">
          One QR. Signed with the desktop key. Works once for five minutes.
        </p>
        <button
          onClick={() => void start()}
          disabled={busy || !deviceId}
          className="push-btn push-btn-green mt-4 w-full"
        >
          {session ? "Start a new sync" : "Start sync"}
        </button>
        {error && <p className="mt-3 text-[14px] font-semibold text-coral-ink">{error}</p>}
      </section>

      {session && (
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[20px] font-bold text-heading">
              {status.status === "served"
                ? "Phone linked"
                : status.status === "expired"
                  ? "Sync expired"
                  : "Scan on phone"}
            </h2>
            <span className="chip text-muted">{status.status}</span>
          </div>
          <div className={`mt-4 ${status.status === "served" ? "opacity-40" : ""}`}>
            <QrImage value={session.payload} />
          </div>
          <p className="mt-2 break-all text-center text-[13px] text-muted">{session.url}</p>
          {status.status === "served" ? (
            <p className="banner banner-correct mt-3 p-3 text-[15px]">
              The plan and profile were sent. Open the phone app to start Today.
            </p>
          ) : status.status === "expired" ? (
            <p className="banner banner-incorrect mt-3 p-3 text-[15px]">Start sync again for a fresh QR.</p>
          ) : (
            <p className="mt-3 text-[14px] text-muted">
              Keep this QR visible. It stops serving after the first download.
            </p>
          )}
          <button
            onClick={() => void stop()}
            className="push-btn push-btn-white push-btn-sm mt-3 w-full"
          >
            Stop sync
          </button>
        </section>
      )}
    </div>
  );
}
