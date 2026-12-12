import { useMemo, useState, type KeyboardEvent } from "react";
import type {
  AiSettings,
  LearnerProfile,
  LearningPlan,
  PlannedTask,
} from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { planMarkdown } from "../../../domain/planDocument";
import { createSyncPackage } from "../../../domain/plan";
import { assembleLearningPlan, planDates } from "../../../domain/plan";
import {
  buildManualPlanPrompt,
  generateLearningPlan,
  MANUAL_CHUNK_DAYS,
  parseManualPlanChunk,
  selectProvider,
} from "../../../ai";
import { saveTextFile } from "../../../platform/export";
import { TaskDetails } from "../../shared/TaskDetails";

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
  aiSettings,
  onPlan,
}: {
  profile: LearnerProfile;
  plan: LearningPlan | null;
  aiSettings: AiSettings;
  onPlan: (plan: LearningPlan) => void;
}) {
  const [startDate, setStartDate] = useState(plan?.startDate ?? localDateISO());
  const [days, setDays] = useState(plan?.days.length ?? planLengthFromProfile(profile));
  const [optionsPerDay, setOptionsPerDay] = useState(plan?.days[0]?.tasks.length ?? 1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState(false);
  const [manualTasks, setManualTasks] = useState<PlannedTask[]>([]);
  const [manualFromIndex, setManualFromIndex] = useState(0);
  const [manualTitle, setManualTitle] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualPaste, setManualPaste] = useState("");
  const [selectedDate, setSelectedDate] = useState(plan?.days[0]?.date ?? "");
  const [selectedTaskId, setSelectedTaskId] = useState(plan?.days[0]?.tasks[0]?.id ?? "");
  const [showDetails, setShowDetails] = useState(false);

  const provider = selectProvider(aiSettings);
  const selectedDay = plan?.days.find((day) => day.date === selectedDate) ?? plan?.days[0] ?? null;
  const selectedTask =
    selectedDay?.tasks.find((task) => task.id === selectedTaskId) ?? selectedDay?.tasks[0] ?? null;
  const manualRangeEnd = Math.min(manualFromIndex + MANUAL_CHUNK_DAYS, days);

  const startDateInvalid = useMemo(
    () => !/^\d{4}-\d{2}-\d{2}$/.test(startDate),
    [startDate],
  );

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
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
    return true;
  }

  async function generate() {
    if (!validateRange()) return;
    setError("");
    setNotice("");
    setManual(false);
    if (!provider) {
      startManual();
      setNotice("No AI route configured. Continue with manual paste or set up AI in Settings.");
      return;
    }
    setBusy(true);
    try {
      const result = await generateLearningPlan(
        provider,
        {
          profile,
          startDate,
          days,
          optionsPerDay,
          generatedBy: aiSettings.mode === "acp" ? "cli" : "api",
        },
        setProgress,
      );
      onPlan(result);
      setSelectedDate(result.days[0]?.date ?? "");
      setSelectedTaskId(result.days[0]?.tasks[0]?.id ?? "");
      setNotice(`Plan saved with ${result.days.length} days.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProgress("");
      setBusy(false);
    }
  }

  function startManual() {
    setManual(true);
    setManualTasks([]);
    setManualFromIndex(0);
    setManualTitle("");
    setManualPaste("");
    setManualPrompt(
      promptText(
        buildManualPlanPrompt({
          profile,
          startDate,
          days,
          optionsPerDay,
          fromDayIndex: 0,
          daysTotal: days,
        }),
      ),
    );
    setError("");
    setNotice("Copy the prompt. Paste its JSON reply here.");
  }

  function useManualReply() {
    setError("");
    try {
      const parsed = parseManualPlanChunk(manualPaste, {
        startDate,
        fromDayIndex: manualFromIndex,
        chunkDays: MANUAL_CHUNK_DAYS,
        daysTotal: days,
        optionsPerDay,
      });
      const allTasks = [...manualTasks, ...parsed.tasks];
      const title = manualTitle || parsed.title;
      const receivedDays = manualFromIndex + parsed.daysReceived;
      if (receivedDays >= days) {
        const completed = assembleLearningPlan({
          title,
          startDate,
          profileId: profile.id,
          sourceProfileUpdatedAt: profile.updatedAt ?? profile.createdAt,
          generatedBy: "manual",
          days: planDates(startDate, days).map((date) => ({
            date,
            tasks: allTasks.filter((task) => task.date === date),
          })),
        });
        onPlan(completed);
        setSelectedDate(completed.days[0]?.date ?? "");
        setSelectedTaskId(completed.days[0]?.tasks[0]?.id ?? "");
        setManual(false);
        setManualTasks([]);
        setManualFromIndex(0);
        setManualTitle("");
        setManualPaste("");
        setManualPrompt("");
        setNotice("Manual plan saved.");
      } else {
        setManualTasks(allTasks);
        setManualFromIndex(receivedDays);
        setManualTitle(title);
        setManualPaste("");
        setManualPrompt(
          promptText(
            buildManualPlanPrompt({
              profile,
              startDate,
              days,
              optionsPerDay,
              fromDayIndex: receivedDays,
              daysTotal: days,
            }),
          ),
        );
        setNotice(`Copied ${parsed.daysReceived} days. One more round for the rest.`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function exportMarkdown() {
    if (!plan) return;
    setError("");
    try {
      await saveTextFile(`${plan.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`, planMarkdown(profile, plan));
      setNotice("Plan document saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function exportJson() {
    if (!plan) return;
    setError("");
    try {
      const pkg = createSyncPackage(profile, plan);
      await saveTextFile(
        `${plan.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`,
        JSON.stringify(pkg, null, 2),
        "application/json",
      );
      setNotice("Sync package saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function toggleDay(date: string) {
    if (!plan) return;
    const nextDay = plan.days.find((day) => day.date === date) ?? null;
    if (selectedDate === date) {
      setShowDetails((current) => !current);
      return;
    }
    setSelectedDate(date);
    setSelectedTaskId(nextDay?.tasks[0]?.id ?? "");
    setShowDetails((nextDay?.tasks.length ?? 0) === 1);
  }

  function toggleOption(taskId: string) {
    if (selectedTaskId === taskId) {
      setShowDetails((current) => !current);
      return;
    }
    setSelectedTaskId(taskId);
    setShowDetails(true);
  }

  function tileKey(event: KeyboardEvent, action: () => void) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Learning plan</h2>
        <p className="mt-1 text-[14px] text-muted">One to five options per day. Plans run 1 to 31 days.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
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
        <div className="mt-4 flex flex-col gap-2">
          <button
            onClick={() => void generate()}
            disabled={busy}
            className="push-btn push-btn-green w-full"
          >
            {busy ? "Generating…" : plan ? "Regenerate plan" : "Generate plan"}
          </button>
          <button
            onClick={startManual}
            disabled={busy}
            className="push-btn push-btn-white w-full"
          >
            Manual paste instead
          </button>
        </div>
        {progress && <p className="mt-3 text-[14px] font-semibold text-selected-ink">{progress}</p>}
      </section>

      {manual && (
        <section className="card">
          <h3 className="font-display text-[20px] font-bold text-heading">Manual plan</h3>
          <p className="mt-1 text-[14px] text-muted">
            {manualFromIndex === 0 && days <= MANUAL_CHUNK_DAYS
              ? `All ${days} days`
              : `Days ${manualFromIndex + 1}-${manualRangeEnd} of ${days}`}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <h4 className="text-[15px] font-semibold text-heading">Task prompt</h4>
            <button onClick={() => void copy(manualPrompt)} className="push-btn push-btn-sm push-btn-white">
              Copy
            </button>
          </div>
          <textarea
            readOnly
            value={manualPrompt}
            rows={10}
            className="field mt-2 font-mono text-[13px]"
          />
          <textarea
            value={manualPaste}
            onChange={(event) => setManualPaste(event.target.value)}
            rows={8}
            placeholder='{"title":"…","complete":false,"days":[…]}'
            className="field mt-2 font-mono text-[13px]"
          />
          <button
            onClick={useManualReply}
            disabled={!manualPaste.trim()}
            className="push-btn push-btn-green mt-2 w-full"
          >
            Use reply
          </button>
          <p className="mt-2 text-[13px] text-muted">Wrong dates or counts are rejected with the exact error.</p>
        </section>
      )}

      {plan && (
        <>
          <section className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[22px] leading-tight font-bold text-heading">{plan.title}</h2>
                <p className="mt-1 text-[14px] text-muted">
                  {plan.days.length} days from {plan.startDate} · generated by {plan.generatedBy}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void exportMarkdown()}
                  className="push-btn push-btn-sm push-btn-white"
                >
                  Export Markdown
                </button>
                <button
                  onClick={() => void exportJson()}
                  className="push-btn push-btn-sm push-btn-white"
                >
                  Export JSON
                </button>
              </div>
            </div>
            <p className="mt-3 text-[14px] text-muted">Link the phone from the Link tab to send this plan.</p>
          </section>

          <div className="grid gap-2 sm:grid-cols-2">
            {plan.days.map((day) => {
              const selected = day.date === selectedDay?.date;
              const open = selected && showDetails;
              return (
                <div
                  key={day.date}
                  role="button"
                  tabIndex={0}
                  aria-expanded={open}
                  onClick={() => toggleDay(day.date)}
                  onKeyDown={(event) => tileKey(event, () => toggleDay(day.date))}
                  className={`tile ${selected ? "is-selected" : ""}`}
                >
                  <p className={`text-[15px] font-semibold ${selected ? "text-selected-ink" : "text-heading"}`}>
                    Day {day.index + 1} · {day.date}
                  </p>
                  <p className={`mt-1 text-[13px] ${selected ? "text-selected-ink" : "text-muted"}`}>
                    {day.tasks.length} option{day.tasks.length === 1 ? "" : "s"}
                  </p>
                  <div
                    className={`expand-region ${open ? "is-open" : ""}`}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <div className="pt-3">
                      {open && selectedDay && selectedTask && day.tasks.length === 1 && (
                        <TaskDetails
                          task={{
                            ...selectedTask,
                            deadlineISO: `${selectedDay.date}T23:59:00`,
                            status: "todo",
                          }}
                          flat
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedDay && selectedDay.tasks.length > 1 && (
            <div className="flex flex-col gap-2">
              {selectedDay.tasks.map((option) => {
                const selected = option.id === selectedTask?.id;
                const open = selected && showDetails;
                return (
                  <div
                    key={option.id}
                    role="button"
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={() => toggleOption(option.id)}
                    onKeyDown={(event) => tileKey(event, () => toggleOption(option.id))}
                    className={`tile ${selected ? "is-selected" : ""}`}
                  >
                    <p className={`text-[15px] font-semibold ${selected ? "text-selected-ink" : "text-heading"}`}>
                      {option.title}
                    </p>
                    <p className={`mt-1 text-[13px] ${selected ? "text-selected-ink" : "text-muted"}`}>
                      {option.difficulty} · {option.kind} · {option.estMinutes} min
                    </p>
                    <div
                      className={`expand-region ${open ? "is-open" : ""}`}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <div className="pt-3">
                        <TaskDetails
                          task={{
                            ...option,
                            deadlineISO: `${selectedDay.date}T23:59:00`,
                            status: "todo",
                          }}
                          flat
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {notice && <p className="banner banner-correct p-3 text-[15px] font-semibold">{notice}</p>}
      {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
    </div>
  );
}
