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
        progress.completedTaskIds.length === 0 && (
          <p className="text-[15px] text-muted">Your first task starts your XP and streak.</p>
        )}

      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[11px] tracking-[1.2px] text-ink-soft uppercase">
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

      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-hairline-strong bg-hairline-strong">
        <Stat icon={<Star size={18} />} label="Level" value={String(progress.level)} />
        <Stat icon={<Bolt size={18} />} label="XP" value={String(progress.xp)} />
        <Stat icon={<Flame size={18} />} label="Streak" value={`${progress.streakDays}d`} />
        <Stat icon={<Check size={18} />} label="Done" value={String(progress.completedTaskIds.length)} />
      </section>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <section className="flex flex-col gap-2 bg-white p-4">
      <span className="text-ink">{icon}</span>
      <p className="font-display text-[40px] leading-none font-normal tracking-tight text-ink">{value}</p>
      <p className="font-mono text-[11px] tracking-[1.2px] text-ink-soft uppercase">{label}</p>
    </section>
  );
}
