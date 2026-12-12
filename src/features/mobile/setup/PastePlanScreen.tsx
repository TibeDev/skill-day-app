import { useState } from "react";
import type { LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { assembleLearningPlan } from "../../../domain/plan";
import { parseExistingPlan } from "../../../ai";
import { platform } from "../../../platform";
import { ArrowLeft } from "../../shared/Icon";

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

  async function useClipboardPlan() {
    setError("");
    let reply = "";
    try {
      reply = await platform.clipboard.read();
    } catch {
      setError("Could not read the clipboard. Copy the plan text, then try again.");
      return;
    }
    if (!reply.trim()) {
      setError("The clipboard is empty. Copy the plan text first.");
      return;
    }
    setBusy(true);
    try {
      const parsed = parseExistingPlan(reply);
      onPlan(
        assembleLearningPlan({
          title: parsed.title,
          startDate: parsed.startDate,
          profileId: profile.id,
          sourceProfileUpdatedAt: profile.updatedAt ?? profile.createdAt,
          generatedBy: "manual",
          days: parsed.days,
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button onClick={onCancel} className="text-btn self-start">
        <ArrowLeft size={18} />
        Cancel
      </button>

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Use an existing plan</h2>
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
          The days must be one after another. If something is wrong, the app tells you what to fix.
        </p>
      </section>

      {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
    </div>
  );
}
