import { useState, type KeyboardEvent } from "react";
import type {
  AiSettings,
  Evaluation,
  LearningPlan,
  PlannedTask,
  Progress,
} from "../../../domain/schemas";
import { localDateISO } from "../../../domain/deadline";
import { materializeTask } from "../../../domain/plan";
import type { ChatMessage } from "../../../ai";
import {
  askCoach,
  buildCoachPrompt,
  buildEvaluationPrompt,
  evaluateTask,
  materializeEvaluation,
  parseEvaluationResponse,
  selectProvider,
} from "../../../ai";
import { signCompletion } from "../../../platform/qr-tauri";
import type { SignedComplete } from "../../../domain/qr";
import { platform } from "../../../platform";
import { QrImage } from "../../shared/QrImage";

function messagesText(messages: ChatMessage[]): string {
  return messages.map((message) => `[${message.role}]\n${message.content}`).join("\n\n");
}

function dateLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function ReviewScreen({
  plan,
  progress,
  aiSettings,
  evaluations,
  onEvaluation,
}: {
  plan: LearningPlan;
  progress: Progress;
  aiSettings: AiSettings;
  evaluations: Evaluation[];
  onEvaluation: (evaluation: Evaluation) => void;
}) {
  const today = localDateISO();
  const reviewable = plan.days
    .filter((day) => day.date <= today)
    .flatMap((day) =>
      day.tasks.filter((task) => task.kind === "project" || task.kind === "exam"),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const [selectedTaskId, setSelectedTaskId] = useState(() => reviewable[0]?.id ?? "");
  const [transcript, setTranscript] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [coachManualPrompt, setCoachManualPrompt] = useState("");
  const [coachPaste, setCoachPaste] = useState("");
  const [submission, setSubmission] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evalPrompt, setEvalPrompt] = useState("");
  const [evalPaste, setEvalPaste] = useState("");
  const [busy, setBusy] = useState<"" | "coach" | "evaluate">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [signed, setSigned] = useState<SignedComplete | null>(null);

  const selectedTask: PlannedTask | null =
    reviewable.find((task) => task.id === selectedTaskId) ?? reviewable[0] ?? null;
  const task = selectedTask ? materializeTask(selectedTask, progress, "23:59") : null;
  const evaluation =
    evaluations.find((item) => item.taskId === task?.id) ??
    (task?.evaluationId ? evaluations.find((item) => item.id === task.evaluationId) : null) ??
    null;
  const provider = selectProvider(aiSettings);

  function resetWork() {
    setTranscript([]);
    setQuestion("");
    setCoachManualPrompt("");
    setCoachPaste("");
    setSubmission("");
    setAnswers({});
    setEvalPrompt("");
    setEvalPaste("");
    setSigned(null);
    setError("");
    setNotice("");
  }

  function selectTask(id: string) {
    if (selectedTask?.id === id) return;
    setSelectedTaskId(id);
    resetWork();
  }

  function tileKey(event: KeyboardEvent, action: () => void) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  }

  async function sendCoach() {
    if (!task || !question.trim() || busy) return;
    setError("");
    setNotice("");
    if (!provider) {
      setCoachManualPrompt(messagesText(buildCoachPrompt(task, transcript, question)));
      setCoachPaste("");
      setNotice("Copy the prompt, then paste the coach reply below.");
      return;
    }
    setBusy("coach");
    try {
      const answer = await askCoach(provider, task, transcript, question);
      setTranscript([
        ...transcript,
        { role: "user", content: question },
        { role: "assistant", content: answer },
      ]);
      setQuestion("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy("");
    }
  }

  function addManualCoachReply() {
    if (!coachPaste.trim()) return;
    setTranscript([
      ...transcript,
      { role: "user", content: question },
      { role: "assistant", content: coachPaste },
    ]);
    setQuestion("");
    setCoachPaste("");
    setCoachManualPrompt("");
    setNotice("");
  }

  function submissionText(): string {
    if (!task) return "";
    if (task.kind === "exam" && "questions" in task.spec) {
      return task.spec.questions
        .map(
          (item, index) =>
            `Q${index + 1} (${item.kind}): ${item.prompt}\nAnswer: ${answers[item.id]?.trim() ?? ""}`,
        )
        .join("\n\n");
    }
    return submission.trim();
  }

  function validateSubmission(): string | null {
    if (!task) return "No task.";
    if (task.kind === "exam" && "questions" in task.spec) {
      const missing = task.spec.questions.filter((item) => !answers[item.id]?.trim());
      if (missing.length > 0) return "Answer every exam question first.";
      return null;
    }
    if (submission.trim().length < 20) {
      return "Write at least a short submission (20+ characters).";
    }
    return null;
  }

  async function createQr(result: Evaluation) {
    if (!task || result.verdict !== "pass") return;
    if (platform.kind !== "tauri") {
      setNotice("Verified on desktop. Completion QR needs the desktop app.");
      return;
    }
    try {
      const next = await signCompletion(
        task.id,
        task.date,
        crypto.randomUUID(),
        result.score,
        result.score !== undefined ? 100 : undefined,
      );
      setSigned(next);
      setNotice("Completion QR valid for 10 minutes, single use.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function startEvaluation() {
    if (!task || busy) return;
    const problem = validateSubmission();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setNotice("");
    const text = submissionText();
    if (!provider) {
      setEvalPrompt(messagesText(buildEvaluationPrompt(task, text)));
      setEvalPaste("");
      setNotice("Copy the evaluation prompt, then paste the JSON verdict below.");
      return;
    }
    setBusy("evaluate");
    try {
      const result = await evaluateTask(
        provider,
        task,
        text,
        aiSettings.mode === "acp" ? "local-cli" : (aiSettings.provider ?? "api"),
      );
      onEvaluation(result);
      await createQr(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setEvalPrompt(messagesText(buildEvaluationPrompt(task, text)));
    } finally {
      setBusy("");
    }
  }

  function submitEvaluationPaste() {
    if (!task) return;
    try {
      const parsed = parseEvaluationResponse(evalPaste);
      const result = materializeEvaluation(
        parsed,
        aiSettings.mode === "acp" ? "local-cli-manual" : "manual",
        task.id,
      );
      onEvaluation(result);
      void createQr(result);
      setEvalPaste("");
      setEvalPrompt("");
      setError("");
      setNotice("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  if (!task) {
    return (
      <section className="card">
        <h2 className="font-display text-[20px] font-bold text-heading">Nothing to review yet</h2>
        <p className="mt-1 text-[15px] text-muted">
          Project and exam tasks appear here after their day arrives.
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        {reviewable.map((item) => {
          const selected = item.id === task.id;
          const itemEvaluation = evaluations.find((entry) => entry.taskId === item.id) ?? null;
          const passed =
            itemEvaluation?.verdict === "pass" ||
            materializeTask(item, progress, "23:59").status === "passed";
          const status = passed ? "Passed" : itemEvaluation ? "Not yet" : "To review";
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => selectTask(item.id)}
              onKeyDown={(event) => tileKey(event, () => selectTask(item.id))}
              className={`tile ${selected ? "is-selected" : ""}`}
            >
              <p className={`text-[13px] font-semibold ${selected ? "text-selected-ink" : "text-muted"}`}>
                {dateLabel(item.date)}
              </p>
              <p className={`mt-1 text-[16px] font-semibold ${selected ? "text-selected-ink" : "text-heading"}`}>
                {item.title}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className={`text-[13px] ${selected ? "text-selected-ink" : "text-muted"}`}>
                  {item.kind} · {item.estMinutes} min
                </span>
                <span className={passed ? "chip chip-done" : "chip"}>{status}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-4">
        {task.status === "passed" && (
          <p className="banner banner-correct p-3 text-[15px] font-semibold">Verified on desktop.</p>
        )}

        {evaluation && <Verdict evaluation={evaluation} />}

        {evaluation?.verdict === "pass" && (
          <section className="card">
            <h2 className="font-display text-[20px] font-bold text-heading">Completion QR</h2>
            <p className="mt-1 text-[15px] text-muted">Scan on the phone. Expires in 10 minutes, once.</p>
            {signed ? (
              <div className="mt-3">
                <QrImage value={JSON.stringify(signed)} />
              </div>
            ) : (
              <button
                onClick={() => void createQr(evaluation)}
                className="push-btn push-btn-green mt-3 w-full"
              >
                Create completion QR
              </button>
            )}
          </section>
        )}

        <section className="card">
          <h2 className="font-display text-[20px] font-bold text-heading">Coach</h2>
          <p className="mt-1 text-[15px] text-muted">Ask for a hint, a check, or the next step.</p>

          {transcript.length > 0 && (
            <div className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
              {transcript.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`rounded-xl border-2 px-3 py-2 text-[15px] ${
                    message.role === "user"
                      ? "ml-8 border-line bg-[#f7f7f7] text-body"
                      : "mr-8 border-selected-border bg-selected text-body"
                  }`}
                >
                  {message.content}
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void sendCoach();
              }}
              placeholder="What should I do next?"
              className="field flex-1"
            />
            <button
              onClick={() => void sendCoach()}
              disabled={!question.trim() || busy === "coach"}
              className="push-btn push-btn-green shrink-0"
            >
              {busy === "coach" ? "…" : "Ask"}
            </button>
          </div>

          {coachManualPrompt && (
            <div className="mt-3 flex flex-col gap-2 border-t-2 border-line pt-3">
              <textarea readOnly value={coachManualPrompt} rows={5} className="field text-[13px]" />
              <textarea
                value={coachPaste}
                onChange={(event) => setCoachPaste(event.target.value)}
                rows={4}
                placeholder="Paste the coach reply"
                className="field text-[15px]"
              />
              <button
                onClick={addManualCoachReply}
                disabled={!coachPaste.trim()}
                className="push-btn push-btn-green w-full"
              >
                Add reply
              </button>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="font-display text-[20px] font-bold text-heading">
            {task.kind === "exam" ? "Exam" : "Project submission"}
          </h2>

          {task.kind === "exam" && "questions" in task.spec ? (
            <div className="mt-3 flex flex-col gap-4">
              {task.spec.questions.map((item, index) => (
                <div key={item.id}>
                  <p className="text-[15px] font-semibold text-heading">
                    {index + 1}. {item.prompt}
                  </p>
                  {item.choices && item.choices.length > 0 ? (
                    <div className="mt-2 flex flex-col gap-1">
                      {item.choices.map((choice) => (
                        <label
                          key={choice}
                          className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-line px-3 text-[15px] text-body"
                        >
                          <input
                            type="radio"
                            name={item.id}
                            checked={answers[item.id] === choice}
                            onChange={() => setAnswers({ ...answers, [item.id]: choice })}
                            className="h-5 w-5 accent-leaf"
                          />
                          {choice}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      value={answers[item.id] ?? ""}
                      onChange={(event) => setAnswers({ ...answers, [item.id]: event.target.value })}
                      rows={3}
                      className="field mt-2 text-[15px]"
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              {task.kind === "project" && "requirements" in task.spec && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] text-muted">
                  {task.spec.requirements.map((requirement) => (
                    <li key={requirement}>{requirement}</li>
                  ))}
                </ul>
              )}
              <textarea
                value={submission}
                onChange={(event) => setSubmission(event.target.value)}
                rows={8}
                placeholder="Paste your work, a link, or describe what you built."
                className="field mt-3 text-[15px]"
              />
            </>
          )}

          <button
            onClick={() => void startEvaluation()}
            disabled={busy === "evaluate"}
            className="push-btn push-btn-green mt-4 w-full"
          >
            {busy === "evaluate" ? "Evaluating…" : "Evaluate submission"}
          </button>

          {evalPrompt && (
            <div className="mt-4 flex flex-col gap-2 border-t-2 border-line pt-4">
              <textarea readOnly value={evalPrompt} rows={6} className="field text-[13px]" />
              <textarea
                value={evalPaste}
                onChange={(event) => setEvalPaste(event.target.value)}
                rows={5}
                placeholder='{"verdict":"pass", ...}'
                className="field font-mono text-[13px]"
              />
              <button
                onClick={submitEvaluationPaste}
                disabled={!evalPaste.trim()}
                className="push-btn push-btn-white w-full"
              >
                Use pasted verdict
              </button>
            </div>
          )}
        </section>

        {notice && <p className="banner banner-correct p-3 text-[15px] font-semibold">{notice}</p>}
        {error && <p className="banner banner-incorrect p-3 text-[15px] font-semibold">{error}</p>}
      </div>
    </div>
  );
}

function Verdict({ evaluation }: { evaluation: Evaluation }) {
  const passed = evaluation.verdict === "pass";
  return (
    <section className={`banner relative ${passed ? "banner-correct" : "banner-incorrect"} p-4`}>
      <span
        aria-hidden="true"
        className={`stamp absolute right-4 top-4 ${passed ? "stamp-pass" : ""}`}
      >
        {passed ? "Passed" : "Not yet"}
      </span>
      <h2 className="font-display text-[20px] leading-tight font-bold">
        {passed ? "Passed" : "Not yet"}
        {evaluation.score !== undefined ? ` · ${evaluation.score}/100` : ""}
      </h2>
      <p className="mt-2 text-[15px]">{evaluation.feedback}</p>
      {evaluation.metRequirements.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[15px] font-semibold">Met</h3>
          <ul className="mt-1 list-disc pl-5 text-[15px]">
            {evaluation.metRequirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {evaluation.gaps.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[15px] font-semibold">Gaps</h3>
          <ul className="mt-1 list-disc pl-5 text-[15px]">
            {evaluation.gaps.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {!passed && <p className="mt-3 text-[15px] font-semibold">Revise the gaps above, then submit again.</p>}
    </section>
  );
}
