import { useState, type KeyboardEvent } from "react";
import type { LearningPlan, Progress } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { materializeTask, planDayStatus } from "../../../domain/plan";
import { TaskDetails } from "../../shared/TaskDetails";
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
}: {
  plan: LearningPlan;
  progress: Progress;
}) {
  const today = localDateISO();
  const [expanded, setExpanded] = useState<string | null>(null);

  function toggle(date: string) {
    setExpanded((current) => (current === date ? null : date));
  }

  function rowKey(event: KeyboardEvent, date: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle(date);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-[20px] font-bold text-heading">Your plan</h2>
        <p className="mt-1 text-[14px] text-muted">
          {plan.days.length} days · {plan.title}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {plan.days.map((day) => {
          const status = planDayStatus(day, progress, today);
          const locked = status === "upcoming";
          const open = expanded === day.date && !locked;
          return (
            <div key={day.date} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={`node node-sm mt-2 shrink-0 ${
                  status === "done" ? "node-done" : status === "today" ? "node-today" : "node-locked"
                }`}
              >
                {status === "done" ? <Check /> : status === "today" ? <Star /> : <Lock />}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  role="button"
                  tabIndex={locked ? -1 : 0}
                  aria-expanded={locked ? undefined : open}
                  onClick={locked ? undefined : () => toggle(day.date)}
                  onKeyDown={locked ? undefined : (event) => rowKey(event, day.date)}
                  className={`card py-3 ${locked ? "cursor-default" : "cursor-pointer hover:border-[#c9c9c9]"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[16px] font-semibold text-heading">
                      Day {day.index + 1} · {day.date}
                    </p>
                    <span className="text-[14px] text-muted">{STATUS_LABEL[status]}</span>
                  </div>
                </div>

                <div className={`expand-region ${open ? "is-open" : ""}`}>
                  <div className="flex flex-col gap-2 pt-2">
                    {day.tasks.map((item) => (
                      <TaskDetails key={item.id} task={materializeTask(item, progress, "23:59")} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
