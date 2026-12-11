import { useState } from "react";
import type {
  BlockConfig,
  DailyTask,
  LearningPlan,
  Progress,
} from "../../../domain/schemas";
import type { BlockerState } from "../../../platform/types";
import { formatCountdown, localDateISO } from "../../../domain/deadline";
import { materializeDailyTask, requiresDesktopProof } from "../../../domain/plan";
import { platform } from "../../../platform";
import { scanQrCode } from "../../../platform/scan";
import { TaskDetails } from "../../shared/TaskDetails";
import { Mascot } from "../../shared/Mascot";

export function MobileTodayScreen({
  plan,
  task,
  progress,
  config,
  blocker,
  now,
  pairingReady,
  onQuickComplete,
  onCompletionRaw,
}: {
  plan: LearningPlan;
  task: DailyTask | null;
  progress: Progress;
  config: BlockConfig;
  blocker: BlockerState;
  now: Date;
  pairingReady: boolean;
  onQuickComplete: () => void;
  onCompletionRaw: (raw: string) => Promise<void>;
}) {
  const [completionPaste, setCompletionPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const firstDay = plan.days[0];
  const lastDay = plan.days[plan.days.length - 1];
  const todayISO = localDateISO(now);
  const beforeStart = todayISO < plan.startDate;
  const afterEnd = todayISO > (lastDay?.date ?? plan.startDate);
  const complete = task?.status === "passed";
  const mascotState = blocker.status === "blocking" ? "blocked" : complete ? "happy" : task ? "encourage" : "idle";

  async function scanCompletion() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onCompletionRaw(await scanQrCode());
      setNotice("Task complete. XP, streak, and blocking updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function useCompletionPaste() {
    if (!completionPaste.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onCompletionRaw(completionPaste);
      setCompletionPaste("");
      setNotice("Task complete. XP, streak, and blocking updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  const previewTask =
    beforeStart && firstDay ? materializeDailyTask(firstDay, progress, config.deadlineTime) : null;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Mascot state={mascotState} />
        <p className="text-sm font-medium text-slate-700">
          {blocker.status === "blocking"
            ? "Deadline passed. Finish the task to unlock."
            : complete
              ? "Done for today. XP and streak saved."
              : task
                ? "One task today. Keep it small."
                : "Nothing scheduled today."}
        </p>
      </section>

      <section className="grid grid-cols-3 gap-3">
        <Stat label="Level" value={String(progress.level)} />
        <Stat label="XP" value={String(progress.xp)} />
        <Stat label="Streak" value={`${progress.streakDays}d`} />
      </section>

      {blocker.status === "blocking" && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
          <p className="font-semibold">Deadline passed</p>
          <p className="text-sm">
            {config.blockedPackages.length} app(s) stay blocked until this task is complete.
          </p>
        </div>
      )}

      {beforeStart && previewTask && (
        <TaskDetails task={previewTask} />
      )}
      {beforeStart && (
        <p className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
          Plan starts {plan.startDate}. Blocking stays off until then.
        </p>
      )}

      {afterEnd && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <h2 className="text-lg font-semibold text-emerald-950">Plan complete</h2>
          <p className="mt-1 text-sm text-emerald-900">
            You reached the last scheduled day. Link a new plan from settings when ready.
          </p>
        </section>
      )}

      {!beforeStart && !afterEnd && !task && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">No task scheduled today</h2>
          <p className="mt-1 text-sm text-slate-600">Blocking stays off when there is no active task.</p>
        </section>
      )}

      {task && (
        <>
          <TaskDetails task={task} />

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm font-medium text-slate-700">
              {complete ? "Completed today" : requiresDesktopProof(task) ? "Proof required" : formatCountdown(task.deadlineISO, now)}
            </p>

            {task.kind === "quick" ? (
              <button
                onClick={onQuickComplete}
                disabled={complete}
                className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
              >
                {complete ? "Completed" : "Mark complete"}
              </button>
            ) : (
              <>
                <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  This {task.kind} task must be submitted and evaluated on desktop. Complete it on desktop,
                  then scan the signed completion QR here.
                </p>
                {platform.kind !== "web" && (
                  <button
                    onClick={() => void scanCompletion()}
                    disabled={busy || complete || !pairingReady}
                    className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? "Verifying…" : complete ? "Completed" : "Scan completion QR"}
                  </button>
                )}
                {!pairingReady && (
                  <p className="mt-2 text-sm text-amber-800">Link desktop again to verify completion.</p>
                )}
                <textarea
                  value={completionPaste}
                  onChange={(event) => setCompletionPaste(event.target.value)}
                  rows={4}
                  placeholder="Or paste the signed completion payload"
                  className="mt-3 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
                />
                <button
                  onClick={() => void useCompletionPaste()}
                  disabled={!completionPaste.trim() || busy || !pairingReady}
                  className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
                >
                  Use pasted completion
                </button>
              </>
            )}

            {platform.kind === "web" && task.kind !== "quick" && (
              <p className="mt-2 text-xs text-slate-500">Camera scanning runs in the Android build.</p>
            )}
          </section>
        </>
      )}

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}
