import type { ReactNode } from "react";
import type { Progress } from "../../domain/schemas";
import { XP_PER_LEVEL } from "../../domain/xp";
import { Bolt, Check, Flame, Star } from "../shared/Icon";

type Props = {
  progress: Progress;
};

export function ProgressScreen({ progress }: Props) {
  const levelXp = progress.xp % XP_PER_LEVEL;
  const nextLevelXp = XP_PER_LEVEL - levelXp;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-[20px] font-bold text-heading">Progress</h2>

      {progress.xp === 0 &&
      progress.streakDays === 0 &&
      progress.completedTaskIds.length === 0 ? (
        <p className="text-[15px] text-muted">Your first task starts your XP and streak.</p>
      ) : (
        <>
          <section className="card">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] font-semibold text-muted">
                {nextLevelXp} XP to level {progress.level + 1}
              </p>
              <span className="chip chip-xp">
                <Bolt />
                {progress.xp} XP
              </span>
            </div>
            <div className="fat-bar fat-bar-yellow mt-3">
              <span style={{ width: `${Math.min((levelXp / XP_PER_LEVEL) * 100, 100)}%` }} />
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <Stat icon={<Star className="text-leaf" />} label="Level" value={String(progress.level)} />
            <Stat icon={<Bolt className="text-sunny" />} label="XP" value={String(progress.xp)} valueClass="text-sunny-ink" />
            <Stat icon={<Flame className="text-streak" />} label="Streak" value={`${progress.streakDays}d`} />
            <Stat
              icon={<Check className="text-leaf-ink" />}
              label="Done"
              value={String(progress.completedTaskIds.length)}
              valueClass="text-leaf-ink"
            />
          </section>
        </>
      )}
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  valueClass = "text-heading",
}: {
  icon: ReactNode;
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <section className="card flex flex-col gap-2">
      {icon}
      <p className={`font-display text-[32px] leading-none font-bold ${valueClass}`}>{value}</p>
      <p className="text-[14px] text-muted">{label}</p>
    </section>
  );
}
