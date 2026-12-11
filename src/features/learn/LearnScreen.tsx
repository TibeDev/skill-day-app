import { useState } from "react";
import type { AiSettings, DailyTask, Evaluation } from "../../domain/schemas";
import type { ChatMessage } from "../../ai";
import {
  askCoach,
  buildCoachPrompt,
  buildEvaluationPrompt,
  evaluateTask,
  materializeEvaluation,
  parseEvaluationResponse,
  selectProvider,
} from "../../ai";

type Props = {
  task: DailyTask | null;
  aiSettings: AiSettings;
  evaluation: Evaluation | null;
  onEvaluation: (evaluation: Evaluation) => void;
  onCompleteManually: () => void;
};

function messagesText(messages: ChatMessage[]): string {
  return messages.map((message) => `[${message.role}]\n${message.content}`).join("\n\n");
}

export function LearnScreen({
  task,
  aiSettings,
  evaluation,
  onEvaluation,
  onCompleteManually,
}: Props) {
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

  const provider = selectProvider(aiSettings);

  if (!task) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">No task yet</h2>
        <p className="mt-1 text-sm text-slate-600">
          Create or generate a task on Today, then come back to learn and submit.
        </p>
      </section>
    );
  }

  async function sendCoach() {
    if (!task || !question.trim() || busy) return;
    setError("");
    setNotice("");
    if (!provider) {
      setCoachManualPrompt(
        messagesText(buildCoachPrompt(task, transcript, question)),
      );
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
      setNotice("");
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
      onEvaluation(
        materializeEvaluation(
          parsed,
          aiSettings.mode === "acp" ? "local-cli-manual" : "manual",
        ),
      );
      setEvalPaste("");
      setEvalPrompt("");
      setError("");
      setNotice("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const canEvaluate = task.kind === "project" || task.kind === "exam";

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
              {task.kind}
            </span>
            <h2 className="mt-2 text-xl font-semibold">{task.title}</h2>
          </div>
          <span className="text-sm text-slate-500">{task.estMinutes} min</span>
        </div>
        {task.status === "passed" && (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Passed. XP and streak are recorded.
          </p>
        )}
      </section>

      {evaluation && <Verdict evaluation={evaluation} />}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Coach</h2>
        <p className="mt-1 text-sm text-slate-600">
          Anchored to this task. Ask for a hint, a check, or a next step.
        </p>

        {transcript.length > 0 && (
          <div className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
            {transcript.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`rounded-xl px-3 py-2 text-sm ${
                  message.role === "user"
                    ? "ml-8 bg-slate-100 text-slate-800"
                    : "mr-8 bg-indigo-50 text-indigo-950"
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
            className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-base"
          />
          <button
            onClick={() => void sendCoach()}
            disabled={!question.trim() || busy === "coach"}
            className="min-h-11 rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
          >
            {busy === "coach" ? "…" : "Ask"}
          </button>
        </div>

        {coachManualPrompt && (
          <div className="mt-3 flex flex-col gap-2 border-t border-slate-200 pt-3">
            <textarea
              readOnly
              value={coachManualPrompt}
              rows={5}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs"
            />
            <textarea
              value={coachPaste}
              onChange={(event) => setCoachPaste(event.target.value)}
              rows={4}
              placeholder="Paste the coach reply"
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <button
              onClick={addManualCoachReply}
              disabled={!coachPaste.trim()}
              className="min-h-11 rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
            >
              Add reply
            </button>
          </div>
        )}
      </section>

      {task.kind === "quick" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Finish</h2>
          <p className="mt-1 text-sm text-slate-600">
            Quick tasks use the checklist on Today. Complete it when every item is done.
          </p>
          <button
            onClick={onCompleteManually}
            disabled={task.status === "passed"}
            className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
          >
            {task.status === "passed" ? "Completed" : "Mark quick task complete"}
          </button>
        </section>
      )}

      {canEvaluate && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">
            {task.kind === "exam" ? "Exam" : "Project submission"}
          </h2>

          {task.kind === "exam" && "questions" in task.spec ? (
            <div className="mt-3 flex flex-col gap-4">
              {task.spec.questions.map((item, index) => (
                <div key={item.id}>
                  <p className="text-sm font-semibold text-slate-800">
                    {index + 1}. {item.prompt}
                  </p>
                  {item.choices && item.choices.length > 0 ? (
                    <div className="mt-2 flex flex-col gap-1">
                      {item.choices.map((choice) => (
                        <label
                          key={choice}
                          className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm"
                        >
                          <input
                            type="radio"
                            name={item.id}
                            checked={answers[item.id] === choice}
                            onChange={() =>
                              setAnswers({ ...answers, [item.id]: choice })
                            }
                            className="h-4 w-4"
                          />
                          {choice}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      value={answers[item.id] ?? ""}
                      onChange={(event) =>
                        setAnswers({ ...answers, [item.id]: event.target.value })
                      }
                      rows={3}
                      className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm"
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              {task.kind === "project" && "requirements" in task.spec && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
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
                className="mt-3 w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </>
          )}

          <button
            onClick={() => void startEvaluation()}
            disabled={busy === "evaluate"}
            className="mt-4 min-h-12 w-full rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
          >
            {busy === "evaluate" ? "Evaluating…" : "Evaluate submission"}
          </button>

          {evalPrompt && (
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4">
              <textarea
                readOnly
                value={evalPrompt}
                rows={6}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs"
              />
              <textarea
                value={evalPaste}
                onChange={(event) => setEvalPaste(event.target.value)}
                rows={5}
                placeholder='{"verdict":"pass", ...}'
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
              />
              <button
                onClick={submitEvaluationPaste}
                disabled={!evalPaste.trim()}
                className="min-h-11 rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
              >
                Use pasted verdict
              </button>
            </div>
          )}
        </section>
      )}

      {notice && <p className="text-sm text-indigo-800">{notice}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

function Verdict({ evaluation }: { evaluation: Evaluation }) {
  const passed = evaluation.verdict === "pass";
  return (
    <section
      className={`rounded-2xl border p-5 ${
        passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
      }`}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          {passed ? "Passed" : "Not yet"}
          {evaluation.score !== undefined ? ` · ${evaluation.score}/100` : ""}
        </h2>
      </div>
      <p className="mt-2 text-sm text-slate-800">{evaluation.feedback}</p>
      {evaluation.metRequirements.length > 0 && (
        <div className="mt-3">
          <h3 className="text-sm font-semibold">Met</h3>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
            {evaluation.metRequirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {evaluation.gaps.length > 0 && (
        <div className="mt-3">
          <h3 className="text-sm font-semibold">Gaps</h3>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
            {evaluation.gaps.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {!passed && (
        <p className="mt-3 text-sm font-medium text-slate-800">
          Revise the gaps above, then submit again.
        </p>
      )}
    </section>
  );
}
