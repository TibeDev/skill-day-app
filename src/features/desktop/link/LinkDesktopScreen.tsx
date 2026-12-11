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
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Local Wi-Fi sync</h2>
        <p className="mt-1 text-sm text-slate-600">
          Sync starts a local server and signs the plan with the desktop key. Use the desktop build.
        </p>
      </section>
    );
  }

  if (!plan) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Link phone</h2>
        <p className="mt-1 text-sm text-slate-600">Generate a plan before linking a phone.</p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Link phone over local Wi-Fi</h2>
        <p className="mt-1 text-sm text-slate-600">
          One QR. The package is signed with the desktop key and the link works once for five minutes.
        </p>
        <button
          onClick={() => void start()}
          disabled={busy || !deviceId}
          className="mt-4 min-h-12 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
        >
          {session ? "Start a new sync" : "Start sync"}
        </button>
        {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}
      </section>

      {session && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {status.status === "served"
                ? "Phone linked"
                : status.status === "expired"
                  ? "Sync expired"
                  : "Scan on phone"}
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
              {status.status}
            </span>
          </div>
          <div className={`mt-4 ${status.status === "served" ? "opacity-40" : ""}`}>
            <QrImage value={session.payload} />
          </div>
          <p className="mt-2 break-all text-center text-xs text-slate-500">{session.url}</p>
          {status.status === "served" ? (
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
              The plan and profile were sent. Open the phone app to start Today.
            </p>
          ) : status.status === "expired" ? (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Start sync again to show a fresh QR.
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-600">
              Keep this QR visible. It stops serving after the first successful download.
            </p>
          )}
          <button
            onClick={() => void stop()}
            className="mt-3 min-h-10 w-full rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700"
          >
            Stop sync
          </button>
        </section>
      )}
    </div>
  );
}
