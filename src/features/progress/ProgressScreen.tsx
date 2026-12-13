import type { ReactNode } from "react";
import type { Progress } from "../../domain/schemas";
import { XP_PER_LEVEL } from "../../domain/xp";
import { Bolt, Check, Star } from "../shared/Icon";

type Props = {
  progress: Progress;
};

export function ProgressScreen({ progress }: Props) {
  const levelXp = progress.xp % XP_PER_LEVEL;
  const nextLevelXp = XP_PER_LEVEL - levelXp;
  const lessonsDone = progress.completedTaskIds.length;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-[22px] font-bold text-heading">Your progress</h2>

      {progress.xp === 0 && lessonsDone === 0 && (
        <p className="text-[16px] text-muted">Finish your first lesson to earn XP.</p>
      )}

      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-display text-[24px] font-bold text-heading">Level {progress.level}</p>
            <p className="text-[14px] text-muted">{nextLevelXp} XP to the next level</p>
          </div>
          <span className="chip chip-xp">
            <Bolt />
            {progress.xp} XP
          </span>
        </div>
        <div className="fat-bar mt-3">
          <span style={{ width: `${Math.min((levelXp / XP_PER_LEVEL) * 100, 100)}%` }} />
        </div>
      </section>

      <section className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-hairline-strong bg-hairline-strong">
        <Stat icon={<Star size={18} />} label="Level" value={String(progress.level)} />
        <Stat icon={<Bolt size={18} />} label="XP" value={String(progress.xp)} />
        <Stat icon={<Check size={18} />} label="Lessons done" value={String(lessonsDone)} />
      </section>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <section className="flex flex-col gap-2 bg-white p-4">
      <span className="text-ink">{icon}</span>
      <p className="font-display text-[40px] leading-none font-normal tracking-tight text-ink">{value}</p>
      <p className="text-[14px] font-semibold text-ink-soft">{label}</p>
    </section>
  );
}
