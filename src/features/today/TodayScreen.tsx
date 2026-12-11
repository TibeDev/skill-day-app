import { useState } from "react";
import type {
  AiSettings,
  BlockConfig,
  DailyTask,
  Difficulty,
  Progress,
  UserProfile,
} from "../../domain/schemas";
import type { BlockerState } from "../../platform/types";
import { formatCountdown } from "../../domain/deadline";
import { badgeLabel } from "../../domain/xp";
import { DIFFICULTIES } from "../../sampleTasks";
import { AiTaskPanel } from "./AiTaskPanel";
import { Mascot } from "../shared/Mascot";
import type { MascotState } from "../shared/Mascot";

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

const DIFFICULTY_STYLE: Record<Difficulty, string> = {
  easy: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  hard: "bg-rose-100 text-rose-800",
};

type Props = {
  task: DailyTask | null;
  config: BlockConfig;
  progress: Progress;
  blocker: BlockerState;
  now: Date;
  onCreate: (difficulty: Difficulty) => void;
  onComplete: () => void;
  onClear: () => void;
  aiSettings: AiSettings;
  profile: UserProfile | null;
  onGeneratedTask: (task: DailyTask) => void;
  onOpenSettings: () => void;
};

export function TodayScreen({
  task,
  config,
  progress,
  blocker,
  now,
  onCreate,
  onComplete,
  onClear,
  aiSettings,
  profile,
  onGeneratedTask,
  onOpenSettings,
}: Props) {
  const [picking, setPicking] = useState(false);

  const mascotState: MascotState =
    blocker.status === "blocking"
      ? "blocked"
      : task?.status === "passed"
        ? progress.streakDays >= 7
          ? "celebrate"
          : "happy"
        : task
          ? "encourage"
          : "idle";

  const mascotMessage =
    mascotState === "blocked"
      ? "Deadline passed. Finish the task to unlock."
      : mascotState === "celebrate"
        ? "A week or more. Keep it going."
        : mascotState === "happy"
          ? "Today is done. XP and streak saved."
          : mascotState === "encourage"
            ? "One task today. Keep it small."
            : "Pick one skill for today.";

  return (
    <div className="flex flex-col gap-4">
      <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Mascot state={mascotState} />
        <p className="text-sm font-medium text-slate-700">{mascotMessage}</p>
      </section>

      {!profile && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
          <h2 className="text-lg font-semibold text-indigo-950">Start here</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-indigo-900">
            <li>Add goals and daily minutes to your profile.</li>
            <li>Pick a task and finish it to start XP and your streak.</li>
            <li>On Android, grant usage access so blocking can work.</li>
          </ol>
          <button
            onClick={onOpenSettings}
            className="mt-4 min-h-12 rounded-xl bg-indigo-700 px-4 font-semibold text-white"
          >
            Set up profile and permissions
          </button>
        </section>
      )}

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
            Android blocks natively. Desktop and browser show status only.
          </p>
        </div>
      )}

      {!task && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Pick today's skill</h2>
          <p className="mt-1 text-sm text-slate-600">
            Quick offline sample tasks. No key or setup needed.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {DIFFICULTIES.map((difficulty) => (
              <button
                key={difficulty}
                onClick={() => onCreate(difficulty)}
                className="flex min-h-12 items-center justify-between rounded-xl border border-slate-200 px-4 text-left transition hover:border-slate-400"
              >
                <span className="font-medium">{DIFFICULTY_LABEL[difficulty]}</span>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${DIFFICULTY_STYLE[difficulty]}`}>
                  {difficulty === "easy" ? "~45 min" : difficulty === "medium" ? "~2.5 h" : "~5 h"}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!task && (
        <AiTaskPanel
          profile={profile}
          aiSettings={aiSettings}
          config={config}
          onCreated={onGeneratedTask}
        />
      )}

      {task && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${DIFFICULTY_STYLE[task.difficulty]}`}>
                {DIFFICULTY_LABEL[task.difficulty]}
              </span>
              <h2 className="mt-2 text-xl font-semibold">{task.title}</h2>
            </div>
            <span className="shrink-0 text-sm text-slate-500">{task.estMinutes} min</span>
          </div>

          <p className="mt-3 text-sm font-medium text-slate-700">
            {task.status === "passed" ? "Completed today" : formatCountdown(task.deadlineISO, now)}
          </p>

          <TaskSection title="Objectives" items={task.objectives} />
          <TaskSection title="Steps" items={task.steps} ordered />

          {task.kind === "project" && "brief" in task.spec && (
            <TaskSection title="Project brief" items={[task.spec.brief]} />
          )}
          {task.kind === "project" && "requirements" in task.spec && (
            <TaskSection title="Requirements" items={task.spec.requirements} />
          )}
          {task.kind === "quick" && "checklist" in task.spec && (
            <TaskSection title="Checklist" items={task.spec.checklist} />
          )}

          {task.resources.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold text-slate-800">Resources</h3>
              <ul className="mt-1 space-y-1">
                {task.resources.map((resource) => (
                  <li key={resource.url}>
                    <a
                      className="text-sm text-indigo-600 underline underline-offset-2"
                      href={resource.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {resource.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {task.status === "passed" ? (
              <button
                onClick={() => setPicking(true)}
                className="min-h-12 rounded-xl bg-slate-900 px-4 font-semibold text-white"
              >
                Start another task
              </button>
            ) : (
              <button
                onClick={onComplete}
                className="min-h-12 rounded-xl bg-emerald-600 px-4 font-semibold text-white transition hover:bg-emerald-700"
              >
                Mark complete
              </button>
            )}
            <button
              onClick={onClear}
              className="min-h-10 rounded-xl px-4 text-sm font-medium text-slate-500 hover:bg-slate-100"
            >
              Clear today's task
            </button>
          </div>

          {picking && (
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4">
              {DIFFICULTIES.map((difficulty) => (
                <button
                  key={difficulty}
                  onClick={() => {
                    onCreate(difficulty);
                    setPicking(false);
                  }}
                  className="min-h-12 rounded-xl border border-slate-200 px-4 text-left font-medium hover:border-slate-400"
                >
                  {DIFFICULTY_LABEL[difficulty]}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {progress.badges.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-800">Badges</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {progress.badges.map((badge) => (
              <span key={badge} className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                {badgeLabel(badge)}
              </span>
            ))}
          </div>
        </section>
      )}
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

function TaskSection({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <div className="mt-4">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <List className={`mt-1 space-y-1 pl-5 text-sm text-slate-600 ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </List>
    </div>
  );
}
