import { useState } from "react";
import type { LearningPlan, Progress } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { materializeTask, planDayStatus } from "../../../domain/plan";
import { TaskDetails } from "../../shared/TaskDetails";
import { formatDay } from "../../shared/formatDate";
import { Check, Lock, Star } from "../../shared/Icon";

const STATUS_LABEL: Record<string, string> = {
  done: "Done",
  today: "Today",
  missed: "Missed",
  upcoming: "Locked",
};

export function MobilePlanScreen({
  plan,
  progress,
  deadlineTime,
}: {
  plan: LearningPlan;
  progress: Progress;
  deadlineTime: string;
}) {
  const today = localDateISO();
  const [expanded, setExpanded] = useState<string | null>(null);

  function toggle(date: string) {
    setExpanded((current) => (current === date ? null : date));
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-[20px] font-bold text-heading">Your plan</h2>
        <p className="mt-1 text-[15px] text-muted">
          {plan.days.length} days · {plan.title}
        </p>
      </div>

      <div className="flex flex-col border-t border-hairline">
        {plan.days.map((day) => {
          const status = planDayStatus(day, progress, today);
          const locked = status === "upcoming";
          const open = expanded === day.date && !locked;
          return (
            <div key={day.date} className="border-b border-hairline">
              <button
                type="button"
                disabled={locked}
                aria-expanded={locked ? undefined : open}
                onClick={() => toggle(day.date)}
                className={`flex min-h-14 w-full items-center gap-3 py-2 text-left ${
                  locked ? "cursor-default" : "cursor-pointer"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`node node-sm shrink-0 ${
                    status === "done" ? "node-done" : status === "today" ? "node-today" : "node-locked"
                  }`}
                >
                  {status === "done" ? <Check /> : status === "today" ? <Star /> : <Lock />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-[15px] font-semibold ${locked ? "text-ink-soft" : "text-ink"}`}>
                    Day {day.index + 1} · {formatDay(day.date)}
                  </p>
                  {!locked && (
                    <p className="text-[13px] text-ink-soft">
                      {status === "done" ? "Done" : status === "today" ? "Today" : "Missed"}
                    </p>
                  )}
                </div>
                <span className="chip shrink-0">{STATUS_LABEL[status]}</span>
              </button>

              {open && (
                <div className="flex flex-col gap-2 pb-3">
                  {day.tasks.map((item) => (
                    <TaskDetails key={item.id} task={materializeTask(item, progress, deadlineTime)} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
