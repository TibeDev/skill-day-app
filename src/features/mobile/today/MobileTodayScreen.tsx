import { useState } from "react";
import type { LearningPlan, PlannedTask, Progress } from "../../../domain/schemas";
import {
  chosenTaskForLesson,
  currentLesson,
  isPlanComplete,
  lessonsDone,
} from "../../../domain/plan";
import { XP_BY_DIFFICULTY } from "../../../domain/xp";
import { TaskDetails } from "../../shared/TaskDetails";
import { Check, Star } from "../../shared/Icon";

function kindLabel(task: PlannedTask): string {
  return task.kind === "exam" ? "Self-check" : task.kind;
}

export function MobileTodayScreen({
  plan,
  progress,
  chosenTaskId,
  error,
  onChoose,
  onComplete,
  onCreatePlan,
  onImportPlan,
}: {
  plan: LearningPlan | null;
  progress: Progress;
  chosenTaskId?: string;
  error: string;
  onChoose: (taskId: string) => void;
  onComplete: () => void;
  onCreatePlan: () => void;
  onImportPlan: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [openLessonId, setOpenLessonId] = useState<string | null>(null);

  if (!plan) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-ink">
          No plan yet
        </h2>
        <p className="text-[16px] text-muted">
          Create a plan or import one. Then lesson 1 starts here.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button onClick={onCreatePlan} className="push-btn w-full">
            Create a plan
          </button>
          <button onClick={onImportPlan} className="push-btn push-btn-white w-full">
            Import a plan
          </button>
        </div>
      </div>
    );
  }

  if (isPlanComplete(plan, progress)) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-ink">
          All lessons done
        </h2>
        <p className="text-[16px] text-muted">
          {plan.title} · {lessonsDone(plan, progress)} lessons. Nothing resets when you take a day off.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button onClick={onCreatePlan} className="push-btn w-full">
            Create a plan
          </button>
          <button onClick={onImportPlan} className="push-btn push-btn-white w-full">
            Import a plan
          </button>
        </div>
      </div>
    );
  }

  const lesson = currentLesson(plan, progress);
  if (!lesson) return null;

  const chosenTask = chosenTaskForLesson(lesson, chosenTaskId);
  const choosing = lesson.tasks.length > 1 && !chosenTask;
  const milestone = lesson.kind === "milestone";
  const completedLessons = plan.lessons.filter((item) =>
    item.tasks.some((task) => progress.completedTaskIds.includes(task.id)),
  );
  const recentDone = completedLessons.slice(-5).reverse();

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-ink">
          Lesson {lesson.index + 1} of {plan.lessons.length}
        </h2>
        <p className="text-[15px] text-muted">{plan.title}</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{lesson.skill}</span>
          <span className="chip">{lesson.topic}</span>
          {milestone && <span className="chip chip-xp">Milestone project</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-muted">
          <span>Lessons done {lessonsDone(plan, progress)}</span>
          <span>·</span>
          <span>{progress.xp} XP</span>
        </div>
      </section>

      {error && (
        <p className="banner banner-incorrect p-3 text-[15px] font-semibold" role="alert">
          {error}
        </p>
      )}

      {choosing && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-[22px] font-bold text-heading">
              Choose one task for this lesson
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              Every option teaches {lesson.skill} and {lesson.topic}. Pick the one that fits right now.
            </p>
          </div>
          {lesson.tasks.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => onChoose(option.id)}
              className="tile"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold text-heading">{option.title}</span>
                  <span className="mt-1 block text-[15px] text-muted">
                    {kindLabel(option)} · {option.difficulty} · {option.estMinutes} min · +
                    {XP_BY_DIFFICULTY[option.difficulty]} XP
                  </span>
                </span>
                <span
                  aria-hidden
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-hairline-strong text-transparent"
                >
                  <Check size={16} />
                </span>
              </span>
            </button>
          ))}
        </section>
      )}

      {chosenTask && (
        <section className="card flex flex-col gap-3" aria-labelledby="today-task-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="chip">
              {milestone ? "Milestone project" : "This lesson"}
            </span>
            {milestone ? (
              <span className="chip">Finish at your pace</span>
            ) : (
              <span className="chip">{chosenTask.estMinutes} min</span>
            )}
          </div>
          <div>
            <h2
              id="today-task-title"
              className="font-display text-[24px] leading-tight font-bold text-heading"
            >
              {chosenTask.title}
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              {lesson.skill} · {lesson.topic} · {kindLabel(chosenTask)} · +
              {XP_BY_DIFFICULTY[chosenTask.difficulty]} XP
            </p>
          </div>

          <button onClick={onComplete} className="push-btn w-full">
            Mark complete
          </button>

          {lesson.tasks.length > 1 && (
            <button
              type="button"
              onClick={() => onChoose("")}
              className="text-btn self-start"
            >
              Choose another task
            </button>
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
              <TaskDetails
                task={chosenTask}
                showTitle={false}
                showEstimate={!milestone}
                flat
              />
            </div>
          )}
        </section>
      )}

      {recentDone.length > 0 && (
        <section className="flex flex-col">
          <h2 className="font-display text-[20px] font-bold text-heading">Lessons done</h2>
          <div className="mt-2 flex flex-col border-t border-hairline">
            {recentDone.map((done) => {
              const open = openLessonId === done.id;
              const doneTask =
                done.tasks.find((task) => progress.completedTaskIds.includes(task.id)) ??
                done.tasks[0];
              return (
                <div key={done.id} className="border-b border-hairline">
                  <button
                    type="button"
                    className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
                    aria-expanded={open}
                    onClick={() =>
                      setOpenLessonId((current) => (current === done.id ? null : done.id))
                    }
                  >
                    <span aria-hidden className="node node-sm node-done shrink-0">
                      <Check />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-ink">
                        Lesson {done.index + 1} · {done.skill}
                      </span>
                      <span className="block text-[13px] text-ink-soft">{done.topic}</span>
                    </span>
                    <span className="chip chip-done shrink-0">Done</span>
                  </button>
                  {open && doneTask && (
                    <div className="pb-3">
                      <TaskDetails
                        task={doneTask}
                        complete
                        showEstimate={done.kind !== "milestone"}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {completedLessons.length === 0 && (
        <section className="flex items-center gap-3 rounded-xl bg-canvas-soft p-3">
          <span aria-hidden className="node node-today shrink-0">
            <Star size={16} />
          </span>
          <p className="text-[14px] text-muted">
            Finish this lesson to unlock the next one right away. You can do several in one day.
          </p>
        </section>
      )}
    </div>
  );
}
