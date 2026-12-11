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
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Learner profile</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <Row label="Name" value={profile.displayName || "Not set"} />
          <Row label="Daily time" value={`${profile.dailyMinutes} min`} />
          <Row label="Goals" value={profile.goals.join(", ") || "Not set"} />
          <Row label="Skills" value={profile.targetSkills.join(", ") || "Not set"} />
          <Row label="Plan" value={plan ? `${plan.days.length} days from ${plan.startDate}` : "Not generated"} />
          <Row label="Plan length" value={plan ? `${plan.days.length}` : "Not set"} />
        </dl>
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <h3 className="text-sm font-semibold">Agent brief</h3>
          <p className="mt-1 text-sm text-slate-600">{profile.agentBrief || "No brief."}</p>
        </div>
      </section>

      <AiSettingsPanel aiSettings={aiSettings} onChange={onAiChange} />

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Reset setup</h2>
        <p className="mt-1 text-sm text-slate-600">
          Clears the desktop profile, plan, and evaluations. Phone progress is kept. Legacy local data is
          not deleted.
        </p>
        <button
          onClick={() => void reset()}
          disabled={busy}
          className="mt-4 min-h-11 rounded-xl border border-rose-300 px-4 font-semibold text-rose-700 disabled:opacity-50"
        >
          {busy ? "Resetting…" : "Reset setup"}
        </button>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 font-medium text-slate-800">{value}</dd>
    </div>
  );
}
