import { useState } from "react";
import type { LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { parseExistingPlan } from "../../../ai";
import { ArrowLeft } from "../../shared/Icon";
import { importPlanFromClipboard } from "./planImport";

export function PastePlanScreen({
  profile,
  onPlan,
  onCancel,
}: {
  profile: LearnerProfile;
  onPlan: (plan: LearningPlan) => void;
  onCancel: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fallbackSkill = profile.targetSkills[0] ?? "";

  async function useClipboardPlan() {
    setError("");
    setBusy(true);
    const result = await importPlanFromClipboard({
      profile,
      parse: (text) => parseExistingPlan(text, { skill: fallbackSkill }),
      readErrorMessage: "Could not read the clipboard. Copy the plan text, then try again.",
      emptyMessage: "The clipboard is empty. Copy the plan text first.",
    });
    if ("error" in result) {
      setError(result.error);
      setBusy(false);
      return;
    }
    onPlan(result.plan);
  }

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onCancel} className="text-btn self-start">
        <ArrowLeft size={18} />
        Cancel
      </button>

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Import a plan</h2>
        <p className="mt-1 text-[15px] text-muted">
          Copy a plan made somewhere else. Then tap the button below.
        </p>
        <button
          onClick={() => void useClipboardPlan()}
          disabled={busy}
          className="push-btn mt-4 w-full"
        >
          {busy ? "Adding your plan…" : "Use copied plan"}
        </button>
        <p className="mt-2 text-[14px] text-muted">
          Lessons stay in their given order. Any dates in the plan are ignored. If something is wrong, the app tells you what to fix.
        </p>
      </section>

      {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
    </div>
  );
}
