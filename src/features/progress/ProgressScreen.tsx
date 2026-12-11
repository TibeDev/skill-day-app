import type { DailyTask, Progress } from "../../domain/schemas";
import { BADGES, XP_PER_LEVEL } from "../../domain/xp";
import { Mascot } from "../shared/Mascot";
import type { MascotState } from "../shared/Mascot";

type Props = {
  progress: Progress;
  task: DailyTask | null;
};

const KIND_LABEL: Record<string, string> = {
  project: "Project",
  exam: "Exam",
  quick: "Quick",
};

export function ProgressScreen({ progress, task }: Props) {
  const portfolio = progress.history
    .filter((entry) => entry.kind === "project")
    .slice()
    .reverse();
  const recent = progress.history.slice().reverse().slice(0, 20);
  const levelXp = progress.xp % XP_PER_LEVEL;
  const nextLevelXp = XP_PER_LEVEL - levelXp;
  const mascotState: MascotState =
    task?.status === "passed"
      ? progress.streakDays >= 7
        ? "celebrate"
        : "happy"
      : task
        ? "encourage"
        : "idle";

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Mascot state={mascotState} className="h-14 w-14 shrink-0" />
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Today</p>
            <h2 className="mt-1 text-lg font-semibold">
              {task?.status === "passed"
                ? "Done for today. Good work."
                : task
                  ? "Finish today's task to keep the streak."
                  : "Pick a task to start your streak."}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {progress.streakDays > 0
                ? `${progress.streakDays} day streak. ${nextLevelXp} XP to level ${progress.level + 1}.`
                : "Complete one task to begin."}
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${Math.min((levelXp / XP_PER_LEVEL) * 100, 100)}%` }}
          />
        </div>
      </section>

      <section className="grid grid-cols-3 gap-3">
        <Stat label="Level" value={String(progress.level)} />
        <Stat label="XP" value={String(progress.xp)} />
        <Stat label="Streak" value={`${progress.streakDays}d`} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Badges</h2>
          <span className="text-sm text-slate-500">
            {progress.badges.length}/{BADGES.length}
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {BADGES.map((badge) => {
            const earned = progress.badges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-3 ${
                  earned
                    ? "border-indigo-200 bg-indigo-50"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <p className="text-sm font-semibold">
                  {earned ? badge.label : "Locked"}
                </p>
                <p className="mt-1 text-xs">{badge.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Portfolio</h2>
        <p className="mt-1 text-sm text-slate-600">Passed project tasks.</p>
        {portfolio.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            No projects yet. Finish a medium or hard project task to start your portfolio.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {portfolio.map((entry) => (
              <li
                key={entry.taskId}
                className="rounded-xl border border-slate-200 px-4 py-3"
              >
                <p className="font-medium">{entry.title ?? "Project task"}</p>
                <p className="text-xs text-slate-500">
                  {entry.date} · {entry.xpEarned} XP
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">History</h2>
        {recent.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            No completed tasks yet. Your XP and streak start with the first pass.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {recent.map((entry) => (
              <li key={entry.taskId} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-sm font-medium">{entry.title ?? "Task"}</p>
                  <p className="text-xs text-slate-500">
                    {entry.date} · {KIND_LABEL[entry.kind ?? ""] ?? "Task"}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-emerald-700">
                  +{entry.xpEarned} XP
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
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
