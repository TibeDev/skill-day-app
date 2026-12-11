import { useState } from "react";
import type { LearningPlan, Progress } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import {
  materializeDailyTask,
  planDayStatus,
  requiresDesktopProof,
} from "../../../domain/plan";
import { TaskDetails } from "../../shared/TaskDetails";

const STATUS_STYLE: Record<string, string> = {
  done: "bg-emerald-100 text-emerald-800",
  today: "bg-indigo-100 text-indigo-800",
  missed: "bg-rose-100 text-rose-800",
  upcoming: "bg-slate-100 text-slate-600",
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
  const [selectedId, setSelectedId] = useState(
    () => plan.days.find((day) => day.date === localDateISO())?.task.id ?? plan.days[0]?.task.id ?? "",
  );
  const selected = plan.days.find((day) => day.task.id === selectedId) ?? plan.days[0] ?? null;
  const today = localDateISO();

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">{plan.title}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {plan.days.length} days from {plan.startDate}. One primary item per day.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-col gap-2">
          {plan.days.map((day) => {
            const status = planDayStatus(day, progress, today);
            return (
              <button
                key={day.task.id}
                onClick={() => setSelectedId(day.task.id)}
                className={`min-h-16 rounded-xl border px-3 py-2 text-left ${
                  day.task.id === selectedId ? "border-indigo-500 bg-indigo-50" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Day {day.index + 1} · {day.date}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>
                    {status}
                  </span>
                </div>
                <span className="mt-1 block text-sm font-medium">{day.task.title}</span>
                <span className="text-xs text-slate-500">
                  {day.task.kind} · {day.task.difficulty} · {day.task.estMinutes} min
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {selected && (
        <>
          <TaskDetails task={materializeDailyTask(selected, progress, deadlineTime)} />
          {requiresDesktopProof(selected.task) && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Complete this {selected.task.kind} on desktop, then scan the completion QR on Today.
            </p>
          )}
        </>
      )}
    </div>
  );
}
