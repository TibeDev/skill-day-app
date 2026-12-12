import { useState } from "react";
import type { AiSettings, LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { AiSettingsPanel } from "../../settings/AiSettingsPanel";

export function DesktopSettingsScreen({
  profile,
  plan,
  aiSettings,
  onAiChange,
  onReset,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  aiSettings: AiSettings;
  onAiChange: (settings: AiSettings) => void;
  onReset: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  async function reset() {
    if (!window.confirm("Reset onboarding and plan? Progress on the phone is not touched.")) return;
    setBusy(true);
    try {
      await onReset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Learner profile</h2>
        <dl className="mt-3 grid gap-3 text-[14px] sm:grid-cols-2">
          <Row label="Name" value={profile.displayName || "Not set"} />
          <Row label="Daily time" value={`${profile.dailyMinutes} min`} />
          <Row label="Goals" value={profile.goals.join(", ") || "Not set"} />
          <Row label="Skills" value={profile.targetSkills.join(", ") || "Not set"} />
          <Row label="Plan" value={plan ? `${plan.days.length} days from ${plan.startDate}` : "Not generated"} />
          <Row label="Plan length" value={plan ? `${plan.days.length}` : "Not set"} />
        </dl>
        <div className="mt-4 border-t-2 border-line pt-3">
          <h3 className="text-[15px] font-semibold text-heading">Agent brief</h3>
          <p className="mt-1 text-[14px] text-muted">{profile.agentBrief || "No brief."}</p>
        </div>
      </section>

      <AiSettingsPanel aiSettings={aiSettings} onChange={onAiChange} />

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Reset setup</h2>
        <p className="mt-1 text-[14px] text-muted">
          Clears the desktop profile, plan, and evaluations. Phone progress is kept.
        </p>
        <button
          onClick={() => void reset()}
          disabled={busy}
          className="push-btn push-btn-coral mt-4 w-full"
        >
          {busy ? "Resetting…" : "Reset setup"}
        </button>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold text-muted">{label}</dt>
      <dd className="mt-1 text-[14px] font-semibold text-heading">{value}</dd>
    </div>
  );
}
