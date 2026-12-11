import { useState } from "react";
import type { AiSettings, BlockConfig, Difficulty, UserProfile } from "../../domain/schemas";
import type { TaskKind } from "../../ai";
import {
  createTauriProvider,
  generateTask,
  isApiConfigured,
  materializeTask,
  parseTaskResponse,
  buildTaskPrompt,
} from "../../ai";
import { platform } from "../../platform";

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

function promptText(profile: UserProfile, difficulty: Difficulty, kind: TaskKind): string {
  return buildTaskPrompt({ profile, difficulty, kind })
    .map((message) => `[${message.role}]\n${message.content}`)
    .join("\n\n");
}

type Props = {
  profile: UserProfile | null;
  aiSettings: AiSettings;
  config: BlockConfig;
  onCreated: (task: ReturnType<typeof materializeTask>) => void;
};

export function AiTaskPanel({ profile, aiSettings, config, onCreated }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [kind, setKind] = useState<TaskKind>("quick");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualPrompt, setManualPrompt] = useState("");
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const apiReady =
    platform.kind === "tauri" &&
    aiSettings.mode === "api" &&
    isApiConfigured(aiSettings);

  function pickDifficulty(next: Difficulty) {
    setDifficulty(next);
    setKind(next === "easy" ? "quick" : "project");
    setError("");
    setNotice("");
  }

  function pickKind(next: TaskKind) {
    setKind(next);
    setError("");
    setNotice("");
  }

  function showManualPrompt() {
    if (!profile) return;
    setManualPrompt(promptText(profile, difficulty, kind));
    setManualOpen(true);
    setError("");
    setNotice("Copy the prompt into any chat model, then paste its JSON reply below.");
  }

  async function generate() {
    if (!profile) {
      setError("Set up your profile in Settings first.");
      return;
    }
    setError("");
    setNotice("");
    if (!apiReady) {
      showManualPrompt();
      if (platform.kind !== "tauri") {
        setNotice("API mode needs the desktop app. Manual paste works everywhere.");
      } else if (aiSettings.mode === "api") {
        setNotice("Add a provider URL, model, and key in Settings, or use manual paste.");
      }
      return;
    }
    setBusy(true);
    try {
      const generated = await generateTask(createTauriProvider(aiSettings), {
        profile,
        difficulty,
        kind,
      });
      onCreated(materializeTask(generated, config.deadlineTime));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      showManualPrompt();
    } finally {
      setBusy(false);
    }
  }

  async function validatePaste() {
    setError("");
    try {
      const parsed = parseTaskResponse(paste);
      onCreated(materializeTask(parsed, config.deadlineTime));
      setPaste("");
      setManualOpen(false);
      setNotice("");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(`Paste was not a valid task: ${message}`);
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(manualPrompt);
      setNotice("Prompt copied.");
    } catch {
      setNotice("Copy failed. Select the text manually.");
    }
  }

  return (
    <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
      <h2 className="text-lg font-semibold">Generate with AI</h2>
      <p className="mt-1 text-sm text-slate-600">
        {apiReady
          ? "Uses your provider and key stored on this device."
          : "Desktop API or manual paste. No key needed for manual mode."}
      </p>

      {!profile && (
        <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900">
          Add a profile in Settings so tasks can be personalized.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="text-sm font-medium text-slate-700">
          Difficulty
          <select
            value={difficulty}
            onChange={(event) => pickDifficulty(event.target.value as Difficulty)}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
          >
            {(["easy", "medium", "hard"] as const).map((value) => (
              <option key={value} value={value}>
                {DIFFICULTY_LABEL[value]}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-medium text-slate-700">
          Format
          <select
            value={kind}
            disabled={difficulty === "easy"}
            onChange={(event) => pickKind(event.target.value as TaskKind)}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base disabled:bg-slate-100"
          >
            {difficulty === "easy" ? (
              <option value="quick">Quick</option>
            ) : (
              <>
                <option value="project">Project</option>
                <option value="exam">Exam</option>
              </>
            )}
          </select>
        </label>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <button
          onClick={generate}
          disabled={busy || !profile}
          className="min-h-12 rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Generating…" : apiReady ? "Generate with AI" : "Get manual prompt"}
        </button>
        <button
          onClick={showManualPrompt}
          disabled={!profile}
          className="min-h-10 rounded-xl px-4 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
        >
          Manual paste instead
        </button>
      </div>

      {notice && <p className="mt-3 text-sm text-indigo-800">{notice}</p>}
      {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}

      {manualOpen && (
        <div className="mt-4 flex flex-col gap-3 border-t border-indigo-200 pt-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">1. Prompt</h3>
              <button onClick={copyPrompt} className="text-sm font-medium text-indigo-700">
                Copy
              </button>
            </div>
            <textarea
              readOnly
              value={manualPrompt}
              rows={6}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-700"
            />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-800">2. Paste JSON reply</h3>
            <textarea
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              rows={6}
              placeholder='{"difficulty":"easy", ...}'
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs"
            />
            <button
              onClick={validatePaste}
              disabled={!paste.trim()}
              className="mt-2 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
            >
              Use pasted task
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
