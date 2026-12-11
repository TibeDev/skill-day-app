import { useMemo, useState } from "react";
import type { AiSettings, LearnerProfile, LearningPlan } from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { planMarkdown } from "../../../domain/planDocument";
import { createSyncPackage } from "../../../domain/plan";
import { assembleLearningPlan } from "../../../domain/plan";
import {
  generateLearningPlan,
  parsePlanBatch,
  parsePlanOutline,
  selectProvider,
} from "../../../ai";
import {
  buildPlanBatchPrompt,
  buildPlanOutlinePrompt,
  type PlanOutline,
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
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState(false);
  const [outline, setOutline] = useState<PlanOutline | null>(null);
  const [manualTasks, setManualTasks] = useState<Awaited<ReturnType<typeof parsePlanBatch>>>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const [outlinePrompt, setOutlinePrompt] = useState("");
  const [batchPrompt, setBatchPrompt] = useState("");
  const [outlinePaste, setOutlinePaste] = useState("");
  const [batchPaste, setBatchPaste] = useState("");
  const [selectedDate, setSelectedDate] = useState(plan?.days[0]?.date ?? "");

  const provider = selectProvider(aiSettings);
  const selectedDay = plan?.days.find((day) => day.date === selectedDate) ?? plan?.days[0] ?? null;
  const manualBatchCount = outline ? Math.ceil(outline.days.length / 7) : 0;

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
          generatedBy: aiSettings.mode === "acp" ? "cli" : "api",
        },
        setProgress,
      );
      onPlan(result);
      setSelectedDate(result.days[0]?.date ?? "");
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
    setOutline(null);
    setManualTasks([]);
    setBatchIndex(0);
    setOutlinePrompt(promptText(buildPlanOutlinePrompt({ profile, startDate, days })));
    setBatchPrompt("");
    setOutlinePaste("");
    setBatchPaste("");
    setError("");
    setNotice("Copy the outline prompt. Paste its JSON reply here.");
  }

  function useOutlinePaste() {
    setError("");
    try {
      const parsed = parsePlanOutline(outlinePaste, startDate, days);
      setOutline(parsed);
      setBatchIndex(0);
      setManualTasks([]);
      setBatchPrompt(
        promptText(
          buildPlanBatchPrompt({
            profile,
            outlineSlice: parsed.days.slice(0, 7),
            startDate,
          }),
        ),
      );
      setNotice("Outline accepted. Generate the first batch.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function useBatchPaste() {
    if (!outline) return;
    setError("");
    try {
      const slice = outline.days.slice(batchIndex, batchIndex + 7);
      const batch = parsePlanBatch(batchPaste, slice);
      const allTasks = [...manualTasks, ...batch];
      if (batchIndex + 7 >= outline.days.length) {
        const completed = assembleLearningPlan({
          title: outline.title,
          startDate,
          profileId: profile.id,
          sourceProfileUpdatedAt: profile.updatedAt ?? profile.createdAt,
          generatedBy: "manual",
          tasks: allTasks,
        });
        onPlan(completed);
        setSelectedDate(completed.days[0]?.date ?? "");
        setManual(false);
        setNotice("Manual plan saved.");
      } else {
        setManualTasks(allTasks);
        const nextIndex = batchIndex + 7;
        setBatchIndex(nextIndex);
        setBatchPrompt(
          promptText(
            buildPlanBatchPrompt({
              profile,
              outlineSlice: outline.days.slice(nextIndex, nextIndex + 7),
              startDate,
            }),
          ),
        );
        setBatchPaste("");
        setNotice(`Batch saved. ${allTasks.length} of ${outline.days.length} days done.`);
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

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Learning plan</h2>
        <p className="mt-1 text-sm text-slate-600">
          One primary item per day. Plans run 1 to 31 days.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Start date
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Plan length
            <input
              type="number"
              min={1}
              max={31}
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <button
            onClick={() => void generate()}
            disabled={busy}
            className="min-h-12 rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Generating…" : plan ? "Regenerate plan" : "Generate plan"}
          </button>
          <button
            onClick={startManual}
            disabled={busy}
            className="min-h-11 rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
          >
            Manual paste instead
          </button>
        </div>
        {progress && <p className="mt-3 text-sm text-indigo-800">{progress}</p>}
      </section>

      {manual && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
          <h3 className="text-lg font-semibold">Manual plan</h3>
          {!outline ? (
            <>
              <div className="mt-3 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">1. Outline prompt</h4>
                <button onClick={() => void copy(outlinePrompt)} className="text-sm font-medium text-indigo-700">
                  Copy
                </button>
              </div>
              <textarea
                readOnly
                value={outlinePrompt}
                rows={7}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs"
              />
              <textarea
                value={outlinePaste}
                onChange={(event) => setOutlinePaste(event.target.value)}
                rows={6}
                placeholder='{"title":"…","days":[…]}'
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs"
              />
              <button
                onClick={useOutlinePaste}
                disabled={!outlinePaste.trim()}
                className="mt-2 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
              >
                Use outline
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-slate-600">
                Batch {batchIndex / 7 + 1} of {manualBatchCount}. Days {batchIndex + 1}–
                {Math.min(batchIndex + 7, outline.days.length)}.
              </p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Batch prompt</h4>
                <button onClick={() => void copy(batchPrompt)} className="text-sm font-medium text-indigo-700">
                  Copy
                </button>
              </div>
              <textarea
                readOnly
                value={batchPrompt}
                rows={8}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs"
              />
              <textarea
                value={batchPaste}
                onChange={(event) => setBatchPaste(event.target.value)}
                rows={7}
                placeholder='{"tasks":[…]}'
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs"
              />
              <button
                onClick={useBatchPaste}
                disabled={!batchPaste.trim()}
                className="mt-2 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
              >
                Use batch
              </button>
              <p className="mt-2 text-xs text-slate-500">
                Outline days are fixed. A batch with wrong dates or kinds is rejected with the exact error.
              </p>
            </>
          )}
        </section>
      )}

      {plan && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{plan.title}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {plan.days.length} days from {plan.startDate} · generated by {plan.generatedBy}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => void exportMarkdown()}
                  className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700"
                >
                  Export Markdown
                </button>
                <button
                  onClick={() => void exportJson()}
                  className="min-h-10 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700"
                >
                  Export JSON
                </button>
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              Link the phone from the Link tab to send this plan over local Wi-Fi.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {plan.days.map((day) => (
                <button
                  key={day.task.id}
                  onClick={() => setSelectedDate(day.date)}
                  className={`min-h-14 rounded-xl border px-3 text-left ${
                    day.date === selectedDay?.date
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-200"
                  }`}
                >
                  <span className="block text-xs font-semibold text-slate-500">
                    Day {day.index + 1} · {day.date}
                  </span>
                  <span className="mt-1 block text-sm font-medium">{day.task.title}</span>
                  <span className="text-xs text-slate-500">
                    {day.task.kind} · {day.task.difficulty}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {selectedDay && <TaskDetails task={{ ...selectedDay.task, deadlineISO: `${selectedDay.date}T23:59:00`, status: "todo" }} />}
        </>
      )}

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
