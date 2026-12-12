import { useMemo, useState } from "react";
import type { LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { assembleLearningPlan, planDates } from "../../../domain/plan";
import { buildManualPlanPrompt, parseManualPlan } from "../../../ai";
import { platform } from "../../../platform";
import { ArrowLeft } from "../../shared/Icon";
import { AutoTextarea } from "../../shared/AutoTextarea";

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
      setNotice("Prompt copied. Paste it into your AI assistant.");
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
    setNotice("Copy the prompt, paste it into your AI assistant, then use the reply.");
  }

  async function useClipboardReply() {
    setError("");
    let reply = "";
    try {
      reply = await platform.clipboard.read();
    } catch {
      setError("Could not read the clipboard. Copy the AI reply, then try again.");
      return;
    }
    if (!reply.trim()) {
      setError("The clipboard is empty. Copy the AI reply first.");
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

      {plan && !fresh && (
        <section>
          <p className="text-[13px] font-semibold text-muted">Current plan</p>
          <h2 className="mt-0.5 font-display text-[22px] leading-tight font-bold text-heading">
            {plan.title}
          </h2>
          <p className="mt-0.5 text-[15px] text-muted">
            {plan.days.length} days · {plan.days[0]?.tasks.length ?? 0} tasks per day
          </p>
        </section>
      )}

      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Set up your plan</h2>
        <p className="mt-1 text-[15px] text-muted">
          Pick the dates and how much time you have. You can change this later.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block text-[16px] font-semibold text-heading">
            Start date
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="field mt-1"
            />
          </label>
          <label className="block text-[16px] font-semibold text-heading">
            How many days?
            <input
              type="number"
              min={1}
              max={31}
              inputMode="numeric"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="field mt-1"
            />
          </label>
          <label className="block text-[16px] font-semibold text-heading">
            Minutes per day
            <input
              type="number"
              min={5}
              max={720}
              step={5}
              inputMode="numeric"
              value={dailyMinutes}
              onChange={(event) => setDailyMinutes(Number(event.target.value))}
              className="field mt-1"
            />
          </label>
        </div>
        <div className="mt-4">
          <p className="text-[16px] font-semibold text-heading">Tasks to choose from each day</p>
          <p className="mt-1 text-[14px] text-muted">You only have to do one per day.</p>
          <div className="segmented mt-2" role="group" aria-label="Tasks to choose from each day">
            {[1, 2, 3, 4, 5].map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={optionsPerDay === count}
                onClick={() => setOptionsPerDay(count)}
                className={`segmented-item ${optionsPerDay === count ? "is-active" : ""}`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      </section>

      {manual && (
        <section className="card">
          <h3 className="font-display text-[20px] font-bold text-heading">Make your plan</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px] text-muted">
            <li>Copy the prompt below.</li>
            <li>Paste it into your AI assistant and send it.</li>
            <li>Copy the whole reply, then tap "Use the AI reply".</li>
          </ol>
          <AutoTextarea
            readOnly
            value={manualPrompt}
            rows={10}
            className="field code-pane mt-3 font-mono text-[13px]"
          />
          <button onClick={() => void copy(manualPrompt)} className="push-btn mt-2 w-full">
            Copy prompt
          </button>
          <button onClick={() => void useClipboardReply()} className="push-btn mt-2 w-full">
            Use the AI reply
          </button>
          <p className="mt-2 text-[14px] text-muted">
            This asks for all {days} days at once. If the reply is wrong, you will see what to fix.
          </p>
        </section>
      )}

      {notice && <p className="banner banner-correct p-3 text-[15px] font-semibold">{notice}</p>}

      <div
        className="fixed bottom-0 left-1/2 z-20 w-full max-w-2xl -translate-x-1/2 border-t border-hairline-strong bg-white px-4 pt-3"
        style={{ paddingBottom: "calc(0.75rem + var(--sab))" }}
      >
        {error && (
          <p className="banner banner-incorrect mb-2 p-3 text-[14px] font-semibold" role="alert">
            {error}
          </p>
        )}
        <button onClick={startManual} className="push-btn w-full">
          Create my plan
        </button>
      </div>
    </div>
  );
}
