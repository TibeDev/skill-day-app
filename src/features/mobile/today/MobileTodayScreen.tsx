import { useState } from "react";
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
} from "../../../domain/plan";
import { XP_BY_DIFFICULTY } from "../../../domain/xp";
import { TaskDetails } from "../../shared/TaskDetails";
import { formatDay } from "../../shared/formatDate";
import { Check, Lock } from "../../shared/Icon";

export function MobileTodayScreen({
  plan,
  task,
  options,
  progress,
  config,
  blocker,
  error,
  now,
  onChoose,
  onCompleteDirect,
  onGoPlan,
}: {
  plan: LearningPlan | null;
  task: DailyTask | null;
  options: PlannedTask[];
  progress: Progress;
  config: BlockConfig;
  blocker: BlockerState;
  error: string;
  now: Date;
  onChoose: (taskId: string) => void;
  onCompleteDirect: () => void;
  onGoPlan?: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [openPastDate, setOpenPastDate] = useState<string | null>(null);

  if (!plan) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-ink">
          No plan yet
        </h2>
        <p className="text-[16px] text-muted">Make a plan first. Then your daily task shows up here.</p>
        {onGoPlan && (
          <button onClick={onGoPlan} className="push-btn w-full">
            Make my plan
          </button>
        )}
      </div>
    );
  }

  const lastDay = plan.days[plan.days.length - 1];
  const todayISO = localDateISO(now);
  const beforeStart = todayISO < plan.startDate;
  const afterEnd = todayISO > (lastDay?.date ?? plan.startDate);
  const complete = task?.status === "passed";
  const choosing = options.length > 1 && !task;
  const blocking = blocker.status === "blocking";
  const usedMinutes = blocker.screenTimeMinutes ?? 0;
  const limitMinutes = blocker.screenTimeLimitMinutes ?? config.screenTimeLimitMinutes;
  const pastDays = plan.days
    .filter((day) => day.date < todayISO && planDayStatus(day, progress, todayISO) === "done")
    .slice(-3);
  const futureDays = plan.days.filter((day) => day.date > todayISO).slice(0, 4);
  const openPastDay = openPastDate
    ? (plan.days.find((day) => day.date === openPastDate) ?? null)
    : null;
  const openPastTask = openPastDay
    ? (openPastDay.tasks.find((item) => isTaskComplete(progress, item.id)) ?? null)
    : null;

  const title = blocking
    ? "Screen time locked"
    : complete
      ? "Done for today"
      : choosing
        ? "Choose today's task"
        : task
          ? "Today's task"
          : "Today";

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h2
          className={`font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] ${
            blocking ? "text-pink-deep" : "text-ink"
          }`}
        >
          {title}
        </h2>
        <p className="text-[15px] text-muted">
          {formatDay(todayISO)} · {plan.title}
        </p>

        <div className="mt-1 flex flex-col gap-2 rounded-xl bg-canvas-soft p-3">
          <div className="flex items-center justify-between gap-3 text-[14px] font-semibold">
            <span className="text-heading">Screen time</span>
            <span className={blocking ? "text-pink-deep" : "text-muted"}>
              {usedMinutes} of {limitMinutes} min
            </span>
          </div>
          <div className={`fat-bar ${blocking ? "fat-bar-red" : complete ? "fat-bar-done" : ""}`}>
            <span style={{ width: `${Math.min((usedMinutes / limitMinutes) * 100, 100)}%` }} />
          </div>
        </div>
      </section>

      {error && (
        <p className="banner banner-incorrect p-3 text-[15px] font-semibold" role="alert">
          {error}
        </p>
      )}

      {blocker.status === "error" && (
        <p className="banner banner-incorrect p-3 text-[15px] font-semibold" role="alert">
          App blocking is unavailable right now. Your task is still saved.
        </p>
      )}

      {beforeStart && (
        <section className="card">
          <h3 className="text-[17px] font-semibold text-heading">Not started yet</h3>
          <p className="mt-1 text-[15px] text-muted">
            Your plan starts on {formatDay(plan.startDate)}. Blocking stays off until then.
          </p>
        </section>
      )}

      {afterEnd && (
        <section className="card">
          <h3 className="text-[17px] font-semibold text-heading">Plan finished</h3>
          <p className="mt-1 text-[15px] text-muted">Nice work. Start a new plan when you are ready.</p>
          {onGoPlan && (
            <button onClick={onGoPlan} className="push-btn mt-3 w-full">
              Start a new plan
            </button>
          )}
        </section>
      )}

      {!beforeStart && !afterEnd && !task && !choosing && (
        <section className="card">
          <h3 className="text-[17px] font-semibold text-heading">No task today</h3>
          <p className="mt-1 text-[15px] text-muted">Enjoy the break. Blocking is off today.</p>
        </section>
      )}

      {options.length > 1 && !complete && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-[22px] font-bold text-heading">Choose today's task</h2>
            <p className="mt-1 text-[15px] text-muted">Pick one. You only need to do one today.</p>
          </div>
          {options.map((option) => {
            const selected = task?.id === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChoose(option.id)}
                className={`tile ${selected ? "is-selected" : ""}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block text-[17px] font-semibold text-heading">{option.title}</span>
                    <span className="mt-1 block text-[15px] text-muted">
                      {option.difficulty} · {option.estMinutes} min · +{XP_BY_DIFFICULTY[option.difficulty]} XP
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected
                        ? "border-sky-deep bg-sky-deep text-white"
                        : "border-hairline-strong text-transparent"
                    }`}
                  >
                    <Check size={16} />
                  </span>
                </span>
              </button>
            );
          })}
        </section>
      )}

      {task && (
        <section className="card flex flex-col gap-3" aria-labelledby="today-task-title">
          <div className="flex items-center justify-between gap-3">
            <span className="chip">Today's task</span>
            <span className="chip">{task.estMinutes} min</span>
          </div>
          <div>
            <h2
              id="today-task-title"
              className="font-display text-[24px] leading-tight font-bold text-heading"
            >
              {task.title}
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              {task.difficulty} · {task.kind} · +{XP_BY_DIFFICULTY[task.difficulty]} XP
            </p>
          </div>

          {complete ? (
            <div className="banner banner-correct flex items-center gap-3 p-3" role="status">
              <span aria-hidden className="node node-done node-sm shrink-0">
                <Check />
              </span>
              <p className="text-[15px] font-semibold text-sky-deep">
                Done for today. Your apps are unlocked.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[14px] font-semibold text-muted">
                {blocking ? "Complete this task to unlock your apps. " : ""}
                {formatCountdown(task.deadlineISO, now)}
              </p>
              <button onClick={onCompleteDirect} className="push-btn w-full">
                Mark complete
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowDetails((current) => !current)}
            aria-expanded={showDetails}
            className="text-btn self-start"
          >
            {showDetails ? "Hide details" : "See what to do"}
          </button>

          {showDetails && (
            <div className="border-t border-hairline pt-3">
              <TaskDetails task={task} showTitle={false} flat />
            </div>
          )}
        </section>
      )}

      {(pastDays.length > 0 || futureDays.length > 0) && (
        <section className="flex flex-col">
          <h2 className="font-display text-[20px] font-bold text-heading">Your days</h2>
          <div className="mt-2 flex flex-col border-t border-hairline">
            {pastDays.map((day) => (
              <div key={day.date} className="border-b border-hairline">
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
                  aria-label={`${formatDay(day.date)} complete`}
                  aria-expanded={openPastDate === day.date}
                  onClick={() =>
                    setOpenPastDate((current) => (current === day.date ? null : day.date))
                  }
                >
                  <span aria-hidden className="node node-done shrink-0">
                    <Check />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-ink">{formatDay(day.date)}</span>
                    <span className="block text-[13px] text-ink-soft">Done</span>
                  </span>
                  <span className="chip chip-done shrink-0">Done</span>
                </button>
                {openPastDate === day.date && openPastTask && (
                  <div className="pb-3">
                    <TaskDetails task={materializeTask(openPastTask, progress, config.deadlineTime)} />
                  </div>
                )}
              </div>
            ))}

            {futureDays.map((day) => (
              <div key={day.date} className="flex min-h-14 items-center gap-3 border-b border-hairline py-2">
                <span aria-hidden className="node node-locked shrink-0">
                  <Lock />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink-soft">{formatDay(day.date)}</span>
                  <span className="block text-[13px] text-ink-soft">Opens on this day</span>
                </span>
                <span className="chip shrink-0">Locked</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
