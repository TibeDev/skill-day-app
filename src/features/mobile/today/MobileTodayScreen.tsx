import { useState, type KeyboardEvent } from "react";
import type {
  BlockConfig,
  DailyTask,
  LearningPlan,
  PlannedTask,
  Progress,
} from "../../../domain/schemas";
import type { BlockerState } from "../../../platform/types";
import { formatCountdown, localDateISO } from "../../../domain/deadline";
import {
  isTaskComplete,
  materializeTask,
  planDayStatus,
  requiresDesktopProof,
} from "../../../domain/plan";
import { XP_BY_DIFFICULTY } from "../../../domain/xp";
import { platform } from "../../../platform";
import { scanQrCode } from "../../../platform/scan";
import { TaskDetails } from "../../shared/TaskDetails";
import { Check, Lock, Star } from "../../shared/Icon";

export function MobileTodayScreen({
  plan,
  task,
  options,
  progress,
  config,
  blocker,
  now,
  pairingReady,
  onChoose,
  onQuickComplete,
  onCompletionRaw,
}: {
  plan: LearningPlan;
  task: DailyTask | null;
  options: PlannedTask[];
  progress: Progress;
  config: BlockConfig;
  blocker: BlockerState;
  now: Date;
  pairingReady: boolean;
  onChoose: (taskId: string) => void;
  onQuickComplete: () => void;
  onCompletionRaw: (raw: string) => Promise<void>;
}) {
  const [completionPaste, setCompletionPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [nodeOpen, setNodeOpen] = useState(false);
  const [openPastDate, setOpenPastDate] = useState<string | null>(null);
  const [lockedDate, setLockedDate] = useState<string | null>(null);
  const [choiceDetailsOpen, setChoiceDetailsOpen] = useState(false);

  const lastDay = plan.days[plan.days.length - 1];
  const todayISO = localDateISO(now);
  const beforeStart = todayISO < plan.startDate;
  const afterEnd = todayISO > (lastDay?.date ?? plan.startDate);
  const todayDay = plan.days.find((day) => day.date === todayISO) ?? null;
  const complete = task?.status === "passed";
  const choosing = options.length > 0 && !task;
  const blocking = blocker.status === "blocking";
  const usedMinutes = blocker.screenTimeMinutes ?? 0;
  const limitMinutes = blocker.screenTimeLimitMinutes ?? config.screenTimeLimitMinutes;
  const pastDays = plan.days
    .filter((day) => day.date < todayISO && planDayStatus(day, progress, todayISO) === "done")
    .slice(-3);
  const futureDays = plan.days.filter((day) => day.date > todayISO).slice(0, 4);
  const choiceTasks = todayDay && todayDay.tasks.length > 1 ? todayDay.tasks : [];
  const doneDays = plan.days.filter(
    (day) => planDayStatus(day, progress, todayISO) === "done",
  ).length;
  const ringLength = 2 * Math.PI * 30;
  const ringProgress = plan.days.length > 0 ? doneDays / plan.days.length : 0;
  const openPastDay = openPastDate
    ? (plan.days.find((day) => day.date === openPastDate) ?? null)
    : null;
  const openPastTask = openPastDay
    ? (openPastDay.tasks.find((item) => isTaskComplete(progress, item.id)) ?? null)
    : null;

  const bannerTitle = blocking
    ? "Screen time locked"
    : complete
      ? "Done for today"
      : choosing
        ? "Pick today's task"
        : todayDay
          ? plan.title
          : "Nothing today";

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

  function toggleToday() {
    setOpenPastDate(null);
    setLockedDate(null);
    setNodeOpen((current) => !current);
  }

  function togglePast(date: string) {
    setNodeOpen(false);
    setLockedDate(null);
    setOpenPastDate((current) => (current === date ? null : date));
  }

  function toggleLocked(date: string) {
    setNodeOpen(false);
    setOpenPastDate(null);
    setLockedDate((current) => (current === date ? null : date));
  }

  function choose(taskId: string) {
    if (task?.id === taskId) {
      setChoiceDetailsOpen((current) => !current);
      return;
    }
    onChoose(taskId);
    setChoiceDetailsOpen(true);
  }

  function tileKey(event: KeyboardEvent, action: () => void) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className={`banner ${blocking ? "banner-incorrect" : complete ? "banner-correct" : "banner-green"}`}>
        <p
          className={`text-[13px] font-semibold tracking-[1px] uppercase ${
            blocking ? "text-coral-ink" : complete ? "text-correct-ink" : "text-paper"
          }`}
        >
          {now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
        </p>
        <h2
          className={`mt-1 font-display text-[22px] leading-tight font-bold ${
            blocking ? "text-coral-ink" : complete ? "text-correct-ink" : "text-paper"
          }`}
        >
          {bannerTitle}
        </h2>
        <div className="mt-4 flex items-center gap-3">
          <div
            className={`w-2/5 ${
              blocking ? "fat-bar fat-bar-white fat-bar-red" : complete ? "fat-bar" : "fat-bar fat-bar-white"
            }`}
          >
            <span style={{ width: `${Math.min((usedMinutes / limitMinutes) * 100, 100)}%` }} />
          </div>
          <span
            className={`text-[14px] font-semibold ${
              blocking ? "text-coral-ink" : complete ? "text-correct-ink" : "text-paper"
            }`}
          >
            {usedMinutes} / {limitMinutes} min
          </span>
        </div>
      </section>

      {beforeStart && (
        <section className="card py-3">
          <p className="text-[15px] text-muted">Plan starts {plan.startDate}. Blocking stays off until then.</p>
        </section>
      )}

      {afterEnd && (
        <section className="card py-3">
          <p className="text-[15px] text-muted">Plan complete. Link a new plan in Settings.</p>
        </section>
      )}

      {!beforeStart && !afterEnd && !task && !choosing && (
        <section className="card py-3">
          <p className="text-[15px] text-muted">No task today. Blocking stays off.</p>
        </section>
      )}

      {choiceTasks.length > 1 && !complete && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-[22px] font-bold text-heading">Pick 1</h2>
          {choiceTasks.map((option) => {
            const selected = task?.id === option.id;
            const expanded = selected && choiceDetailsOpen;
            return (
              <div
                key={option.id}
                role="button"
                tabIndex={0}
                aria-expanded={selected ? expanded : undefined}
                onClick={() => choose(option.id)}
                onKeyDown={(event) => tileKey(event, () => choose(option.id))}
                className={`tile ${selected ? "is-selected" : ""}`}
              >
                <p className="text-[17px] font-semibold text-heading">{option.title}</p>
                <p className="mt-1 text-[14px] text-muted">
                  {option.difficulty} · {option.kind} · {option.estMinutes} min
                </p>
                <div
                  className={`expand-region ${expanded ? "is-open" : ""}`}
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <div className="pt-3">
                    <TaskDetails task={materializeTask(option, progress, config.deadlineTime)} flat />
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="path flex flex-col items-center gap-7 py-2">
        {pastDays.map((day) => (
          <div key={day.date} className="node-row">
            <button
              type="button"
              className="node node-done pop-in"
              aria-label={`${day.date} complete`}
              aria-expanded={openPastDate === day.date}
              onClick={() => togglePast(day.date)}
            >
              <Check />
            </button>
          </div>
        ))}

        {todayDay && (
          <div className="node-row">
            {task && !complete && <span className="node-start">Start</span>}
            <button
              type="button"
              className={`node pop-in ${complete ? "node-done" : "node-today"}`}
              aria-label="Today's task"
              aria-expanded={nodeOpen}
              onClick={() => (task ? toggleToday() : undefined)}
            >
              {complete ? (
                <Check />
              ) : (
                <>
                  <svg className="node-ring" viewBox="0 0 64 64" aria-hidden="true">
                    <circle cx="32" cy="32" r="30" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="5" />
                    <circle
                      cx="32"
                      cy="32"
                      r="30"
                      fill="none"
                      stroke="#ffc800"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={`${ringLength * ringProgress} ${ringLength}`}
                    />
                  </svg>
                  <Star />
                </>
              )}
            </button>

            {nodeOpen && task && (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={showDetails}
                  onClick={() => setShowDetails((current) => !current)}
                  onKeyDown={(event) => tileKey(event, () => setShowDetails((current) => !current))}
                  className="popover pop-in cursor-pointer"
                >
                  <h3 className="font-display text-[20px] leading-tight font-bold text-paper">{task.title}</h3>
                  <p className="popover-sub mt-1">
                    {task.kind} · {task.estMinutes} min · +{XP_BY_DIFFICULTY[task.difficulty]} XP
                  </p>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (task.kind === "quick") onQuickComplete();
                      else if (platform.kind !== "web") void scanCompletion();
                    }}
                    disabled={
                      complete ||
                      busy ||
                      (requiresDesktopProof(task) && (platform.kind === "web" || !pairingReady))
                    }
                    className="push-btn push-btn-white mt-4 w-full"
                  >
                    {busy
                      ? "Verifying…"
                      : complete
                        ? "Completed"
                        : task.kind === "quick"
                          ? "Mark complete"
                          : "Scan completion QR"}
                  </button>
                </div>

                <div
                  className={`expand-region ${showDetails ? "is-open" : ""} w-full`}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="pt-3">
                    <div className="card">
                      <p className="mb-2 text-[14px] font-semibold text-muted">
                        {complete
                          ? "Completed today"
                          : requiresDesktopProof(task)
                            ? "Proof required"
                            : formatCountdown(task.deadlineISO, now)}
                      </p>
                      <TaskDetails task={task} flat />
                      {task.kind !== "quick" && (
                        <>
                          {!pairingReady && (
                            <p className="mt-3 text-[14px] font-semibold text-coral-ink">
                              Link desktop again to verify.
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowPaste((current) => !current)}
                            className="text-btn mt-3"
                          >
                            {showPaste ? "Hide code entry" : "Paste code instead"}
                          </button>
                          {showPaste && (
                            <div className="pop-in mt-2">
                              <textarea
                                value={completionPaste}
                                onChange={(event) => setCompletionPaste(event.target.value)}
                                rows={3}
                                placeholder="Paste the signed completion payload"
                                className="field font-mono text-[13px]"
                              />
                              <button
                                type="button"
                                onClick={() => void useCompletionPaste()}
                                disabled={!completionPaste.trim() || busy || !pairingReady}
                                className="push-btn push-btn-white push-btn-sm mt-2 w-full"
                              >
                                Use pasted completion
                              </button>
                            </div>
                          )}
                          {platform.kind === "web" && (
                            <p className="mt-2 text-[13px] text-muted">Scanning runs in the Android build.</p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {futureDays.map((day) => (
          <div key={day.date} className="node-row">
            <button
              type="button"
              className="node node-locked pop-in"
              aria-label={`${day.date} locked`}
              aria-expanded={lockedDate === day.date}
              onClick={() => toggleLocked(day.date)}
            >
              <Lock />
            </button>
            {lockedDate === day.date && (
              <div className="popover popover-neutral pop-in">
                <p className="font-display text-[18px] font-bold text-muted">Locked</p>
                <p className="popover-sub mt-1">
                  {new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
            )}
          </div>
        ))}
      </section>

      <div className={`expand-region ${openPastTask ? "is-open" : ""}`}>
        <div>
          {openPastTask && (
            <TaskDetails task={materializeTask(openPastTask, progress, config.deadlineTime)} />
          )}
        </div>
      </div>

      {notice && <p className="banner banner-correct p-3 text-[15px] font-semibold">{notice}</p>}
      {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
    </div>
  );
}
