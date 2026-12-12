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
} from "../../../domain/plan";
import { XP_BY_DIFFICULTY } from "../../../domain/xp";
import { TaskDetails } from "../../shared/TaskDetails";
import { Check, Lock, Star } from "../../shared/Icon";

function rowDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function MobileTodayScreen({
  plan,
  task,
  options,
  progress,
  config,
  blocker,
  now,
  onChoose,
  onCompleteDirect,
}: {
  plan: LearningPlan | null;
  task: DailyTask | null;
  options: PlannedTask[];
  progress: Progress;
  config: BlockConfig;
  blocker: BlockerState;
  now: Date;
  onChoose: (taskId: string) => void;
  onCompleteDirect: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [nodeOpen, setNodeOpen] = useState(false);
  const [openPastDate, setOpenPastDate] = useState<string | null>(null);
  const [choiceDetailsOpen, setChoiceDetailsOpen] = useState(false);

  if (!plan) {
    return (
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-[34px] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
            No plan yet
          </h2>
          <p className="text-[14px] text-muted">Make one on the Plan tab.</p>
        </section>
      </div>
    );
  }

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

  function toggleToday() {
    setOpenPastDate(null);
    setNodeOpen((current) => !current);
  }

  function togglePast(date: string) {
    setNodeOpen(false);
    setOpenPastDate((current) => (current === date ? null : date));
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
      <section className="flex flex-col gap-2">
        <h2
          className={`font-display text-[34px] font-normal leading-[1.08] tracking-[-0.03em] ${
            blocking ? "text-pink-deep" : "text-ink"
          }`}
        >
          {bannerTitle}
        </h2>
        <p className="font-mono text-[12px] tracking-[1.2px] text-ink-soft">
          {rowDate(todayISO)} · {plan.title}
          {task ? ` · ${task.estMinutes} min · +${XP_BY_DIFFICULTY[task.difficulty]} XP` : ""}
        </p>
        <div
          className={`mt-1 flex items-center gap-3 ${
            blocking
              ? "banner banner-incorrect px-3 py-2"
              : complete
                ? "banner banner-correct px-3 py-2"
                : ""
          }`}
        >
          <div className={`fat-bar flex-1 ${blocking ? "fat-bar-red" : complete ? "fat-bar-done" : ""}`}>
            <span style={{ width: `${Math.min((usedMinutes / limitMinutes) * 100, 100)}%` }} />
          </div>
          <span
            className={`font-mono text-[12px] ${
              blocking ? "font-semibold" : complete ? "" : "text-ink-soft"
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
          <p className="text-[15px] text-muted">Plan period ended.</p>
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

      <section className="flex flex-col border-t border-hairline">
        {pastDays.map((day) => (
          <div key={day.date} className="border-b border-hairline">
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3 text-left"
              aria-label={`${day.date} complete`}
              aria-expanded={openPastDate === day.date}
              onClick={() => togglePast(day.date)}
            >
              <span aria-hidden className="node node-done shrink-0">
                <Check />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">{rowDate(day.date)}</span>
                <span className="block text-[12px] text-ink-soft">Done</span>
              </span>
              <span className="chip chip-done shrink-0">Done</span>
            </button>
            <div className={`expand-region ${openPastDate === day.date ? "is-open" : ""}`}>
              <div className="pb-3">
                {openPastDate === day.date && openPastTask && (
                  <TaskDetails task={materializeTask(openPastTask, progress, config.deadlineTime)} />
                )}
              </div>
            </div>
          </div>
        ))}

        {todayDay && (
          <div className="border-b border-hairline">
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3 text-left"
              aria-label="Today's task"
              aria-expanded={nodeOpen}
              onClick={() => (task ? toggleToday() : undefined)}
            >
              <span aria-hidden className={`node shrink-0 ${complete ? "node-done" : "node-today"} pop-in`}>
                {complete ? <Check /> : <Star />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">{rowDate(todayISO)}</span>
                {task && (
                  <span className="block text-[12px] text-ink-soft">
                    {task.title} · {task.estMinutes} min
                  </span>
                )}
              </span>
              <span className={`chip shrink-0 ${complete ? "chip-done" : ""}`}>
                {complete ? "Done" : "Today"}
              </span>
            </button>

            {nodeOpen && task && (
              <div className="pb-3">
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={showDetails}
                  onClick={() => setShowDetails((current) => !current)}
                  onKeyDown={(event) => tileKey(event, () => setShowDetails((current) => !current))}
                  className="popover pop-in cursor-pointer"
                >
                  <h3 className="font-display text-[20px] leading-tight font-bold text-ink">{task.title}</h3>
                  <p className="popover-sub mt-1">
                    {task.kind} · {task.estMinutes} min · +{XP_BY_DIFFICULTY[task.difficulty]} XP
                  </p>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onCompleteDirect();
                    }}
                    disabled={complete}
                    className="push-btn mt-4 w-full"
                  >
                    {complete ? "Completed" : "Mark complete"}
                  </button>
                </div>

                <div
                  className={`expand-region ${showDetails ? "is-open" : ""} w-full`}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="pt-3">
                    <div className="card">
                      <p className="mb-2 text-[14px] font-semibold text-muted">
                        {complete ? "Completed today" : formatCountdown(task.deadlineISO, now)}
                      </p>
                      <TaskDetails task={task} flat />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {futureDays.map((day) => (
          <div key={day.date} className="flex items-center gap-3 border-b border-hairline py-3">
            <span aria-hidden className="node node-locked shrink-0">
              <Lock />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium text-ink-soft">{rowDate(day.date)}</span>
              <span className="block text-[12px] text-ink-soft">Locked</span>
            </span>
            <span className="chip shrink-0">Locked</span>
          </div>
        ))}
      </section>

    </div>
  );
}
