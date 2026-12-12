import { useMemo, useState } from "react";
import type { LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { assembleLearningPlan, planDates } from "../../../domain/plan";
import { buildManualPlanPrompt, parseManualPlan } from "../../../ai";
import { platform } from "../../../platform";
import { ArrowLeft } from "../../shared/Icon";
import { AutoTextarea } from "../../shared/AutoTextarea";

const GENERATED_BY_LABEL: Record<LearningPlan["generatedBy"], string> = {
  manual: "manual",
  api: "API",
  cli: "CLI",
};

function planLengthFromProfile(profile: LearnerProfile): number {
  const answer = profile.surveyResponses.find((item) => item.id === "planLength");
  const days = Number(answer?.answer);
  return days >= 1 && days <= 31 ? days : 7;
}

function promptText(messages: { role: string; content: string }[]): string {
  return messages.map((message) => `[${message.role}]\n${message.content}`).join("\n\n");
}

export function PlanScreen({
  profile,
  plan,
  fresh = false,
  backLabel = "Back",
  onPlan,
  onProfile,
  onBack,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  fresh?: boolean;
  backLabel?: string;
  onPlan: (plan: LearningPlan) => void;
  onProfile?: (profile: LearnerProfile) => void;
  onBack?: () => void;
}) {
  const [startDate, setStartDate] = useState(fresh ? localDateISO() : (plan?.startDate ?? localDateISO()));
  const [days, setDays] = useState(fresh ? planLengthFromProfile(profile) : (plan?.days.length ?? planLengthFromProfile(profile)));
  const [optionsPerDay, setOptionsPerDay] = useState(fresh ? 1 : (plan?.days[0]?.tasks.length ?? 1));
  const [dailyMinutes, setDailyMinutes] = useState(profile.dailyMinutes);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState(false);
  const [manualPrompt, setManualPrompt] = useState("");

  const startDateInvalid = useMemo(
    () => !/^\d{4}-\d{2}-\d{2}$/.test(startDate),
    [startDate],
  );

  async function copy(value: string) {
    try {
      await platform.clipboard.write(value);
      setNotice("Prompt copied.");
    } catch {
      setNotice("Copy failed. Select the prompt text manually.");
    }
  }

  function validateRange(): boolean {
    if (startDateInvalid || days < 1 || days > 31) {
      setError("Choose a valid start date and 1 to 31 days.");
      return false;
    }
    if (optionsPerDay < 1 || optionsPerDay > 5) {
      setError("Choose 1 to 5 options per day.");
      return false;
    }
    if (dailyMinutes < 5 || dailyMinutes > 720) {
      setError("Choose 5 to 720 minutes per day.");
      return false;
    }
    return true;
  }

  function currentProfile(): LearnerProfile {
    const next = { ...profile, dailyMinutes, updatedAt: new Date().toISOString() };
    onProfile?.(next);
    return next;
  }

  function startManual() {
    if (!validateRange()) return;
    const activeProfile = currentProfile();
    setManual(true);
    setManualPrompt(
      promptText(
        buildManualPlanPrompt({
          profile: activeProfile,
          startDate,
          days,
          optionsPerDay,
        }),
      ),
    );
    setError("");
    setNotice("Copy the prompt. Then copy the reply and tap Use clipboard reply.");
  }

  async function useClipboardReply() {
    setError("");
    let reply = "";
    try {
      reply = await platform.clipboard.read();
    } catch {
      setError("Clipboard read failed. Copy the agent reply, then try again.");
      return;
    }
    if (!reply.trim()) {
      setError("Clipboard empty. Copy the agent reply first.");
      return;
    }
    try {
      const activeProfile = currentProfile();
      const parsed = parseManualPlan(reply, {
        startDate,
        days,
        optionsPerDay,
      });
      const completed = assembleLearningPlan({
        title: parsed.title,
        startDate,
        profileId: activeProfile.id,
        sourceProfileUpdatedAt: activeProfile.updatedAt ?? activeProfile.createdAt,
        generatedBy: "manual",
        days: planDates(startDate, days).map((date) => ({
          date,
          tasks: parsed.tasks.filter((task) => task.date === date),
        })),
      });
      onPlan(completed);
      setManual(false);
      setManualPrompt("");
      setNotice("Manual plan saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {onBack && (
        <button onClick={onBack} className="text-btn self-start">
          <ArrowLeft size={18} />
          {backLabel}
        </button>
      )}

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Learning plan</h2>
        <p className="mt-1 text-[14px] text-muted">One to five options per day. Plans run 1 to 31 days.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <label className="block text-[14px] font-semibold text-heading">
            Start date
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="field mt-1"
            />
          </label>
          <label className="block text-[14px] font-semibold text-heading">
            Plan length
            <input
              type="number"
              min={1}
              max={31}
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="field mt-1"
            />
          </label>
          <label className="block text-[14px] font-semibold text-heading">
            Minutes per day
            <input
              type="number"
              min={5}
              max={720}
              value={dailyMinutes}
              onChange={(event) => setDailyMinutes(Number(event.target.value))}
              className="field mt-1"
            />
          </label>
          <div className="text-[14px] font-semibold text-heading">
            Options per day
            <div className="segmented mt-1">
              {[1, 2, 3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setOptionsPerDay(count)}
                  className={`segmented-item ${optionsPerDay === count ? "is-active" : ""}`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button onClick={startManual} className="push-btn push-btn-green mt-4 w-full">
          Create plan prompt
        </button>
      </section>

      {manual && (
        <section className="card">
          <h3 className="font-display text-[20px] font-bold text-heading">Manual plan</h3>
          <p className="mt-1 text-[14px] text-muted">All {days} days in one reply.</p>
          <h4 className="mt-3 text-[15px] font-semibold text-heading">Task prompt</h4>
          <AutoTextarea
            readOnly
            value={manualPrompt}
            rows={10}
            className="field code-pane mt-2 font-mono text-[13px]"
          />
          <button onClick={() => void copy(manualPrompt)} className="push-btn push-btn-green mt-2 w-full">
            Copy prompt
          </button>
          <button
            onClick={() => void useClipboardReply()}
            className="push-btn push-btn-green mt-2 w-full"
          >
            Use clipboard reply
          </button>
          <p className="mt-2 text-[13px] text-muted">
            Copy the agent reply first. Wrong dates or counts are rejected with the exact error.
          </p>
        </section>
      )}

      {plan && !fresh && (
        <section className="card">
          <h2 className="font-display text-[22px] leading-tight font-bold text-heading">{plan.title}</h2>
          <p className="mt-1 font-mono text-[12px] text-muted">
            {plan.days.length} days · {plan.days[0]?.tasks.length ?? 0} options/day · via{" "}
            {GENERATED_BY_LABEL[plan.generatedBy]}
          </p>
        </section>
      )}

      {notice && <p className="banner banner-correct p-3 text-[15px] font-semibold">{notice}</p>}
      {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
    </div>
  );
}
