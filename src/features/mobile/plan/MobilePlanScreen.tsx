import { useState } from "react";
import type { LearningPlan, Progress } from "../../../domain/schemas";
import {
  currentLesson,
  isTaskComplete,
  lessonStatus,
  planSkills,
} from "../../../domain/plan";
import { TaskDetails } from "../../shared/TaskDetails";
import { Check, Star } from "../../shared/Icon";

const STATUS_LABEL = {
  done: "Done",
  current: "Current",
  upcoming: "Upcoming",
} as const;

export function MobilePlanScreen({
  plan,
  progress,
  onCreatePlan,
  onImportPlan,
  onReplacePlan,
}: {
  plan: LearningPlan;
  progress: Progress;
  onCreatePlan: () => void;
  onImportPlan: () => void;
  onReplacePlan: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const current = currentLesson(plan, progress);
  const currentId = current?.id ?? null;
  const skills = planSkills(plan);

  function toggle(lessonId: string) {
    setExpanded((value) => (value === lessonId ? null : lessonId));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-3">
        <button onClick={onCreatePlan} className="push-btn w-full">
          Create a plan
        </button>
        <button onClick={onImportPlan} className="push-btn push-btn-white w-full">
          Import a plan
        </button>
        <button onClick={onReplacePlan} className="push-btn push-btn-white w-full">
          Replace current plan
        </button>
      </div>

      <div>
        <h2 className="font-display text-[22px] font-bold text-heading">{plan.title}</h2>
        <p className="mt-1 text-[15px] text-muted">
          {plan.lessons.length} lessons · {skills.length} skills
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <span key={skill} className="chip">
              {skill}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col border-t border-hairline">
        {plan.lessons.map((lesson) => {
          const status = lessonStatus(lesson, progress, currentId);
          const open = expanded === lesson.id;
          return (
            <div key={lesson.id} className="border-b border-hairline">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(lesson.id)}
                className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
              >
                <span
                  aria-hidden="true"
                  className={`node node-sm shrink-0 ${
                    status === "done"
                      ? "node-done"
                      : status === "current"
                        ? "node-today"
                        : "node-locked"
                  }`}
                >
                  {status === "done" ? <Check /> : status === "current" ? <Star /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-ink">
                    Lesson {lesson.index + 1}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span className="chip">{lesson.skill}</span>
                    <span className="chip">{lesson.topic}</span>
                    {lesson.kind === "milestone" && (
                      <span className="chip chip-xp">Milestone project</span>
                    )}
                  </div>
                </div>
                <span className="chip shrink-0">{STATUS_LABEL[status]}</span>
              </button>

              {open && (
                <div className="flex flex-col gap-2 pb-3">
                  {lesson.tasks.map((task) => (
                    <TaskDetails
                      key={task.id}
                      task={task}
                      complete={isTaskComplete(progress, task.id)}
                      showEstimate={lesson.kind !== "milestone"}
                    />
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
