import { useState } from "react";
import { userProfileSchema } from "../../domain/schemas";
import type { AiSettings, UserProfile } from "../../domain/schemas";
import {
  createTauriProvider,
  isApiConfigured,
  summarizeProfile,
} from "../../ai";
import { platform } from "../../platform";

function splitList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

type Props = {
  profile: UserProfile | null;
  aiSettings: AiSettings;
  onProfileChange: (profile: UserProfile) => void;
};

export function ProfilePanel({ profile, aiSettings, onProfileChange }: Props) {
  const [goals, setGoals] = useState(profile?.goals.join(", ") ?? "");
  const [interests, setInterests] = useState(profile?.interests.join(", ") ?? "");
  const [targetSkills, setTargetSkills] = useState(profile?.targetSkills.join(", ") ?? "");
  const [currentLevel, setCurrentLevel] = useState(profile?.currentLevel ?? "");
  const [dailyMinutes, setDailyMinutes] = useState(String(profile?.dailyMinutes ?? 60));
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const apiReady =
    platform.kind === "tauri" &&
    aiSettings.mode === "api" &&
    isApiConfigured(aiSettings);

  function save() {
    setError("");
    setNotice("");
    const parsed = userProfileSchema.safeParse({
      id: profile?.id ?? crypto.randomUUID(),
      goals: splitList(goals),
      interests: splitList(interests),
      currentLevel,
      dailyMinutes: Number(dailyMinutes),
      targetSkills: splitList(targetSkills),
      createdAt: profile?.createdAt ?? new Date().toISOString(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Profile is invalid.");
      return;
    }
    onProfileChange(parsed.data);
    setNotice("Profile saved.");
  }

  async function summarize() {
    setError("");
    setNotice("");
    if (!notes.trim()) {
      setError("Write a few notes before summarizing.");
      return;
    }
    if (!apiReady) {
      setError("AI summary needs desktop API mode with a provider configured.");
      return;
    }
    setBusy(true);
    try {
      const summary = await summarizeProfile(createTauriProvider(aiSettings), notes);
      setGoals(summary.goals.join(", "));
      setInterests(summary.interests.join(", "));
      setTargetSkills(summary.targetSkills.join(", "));
      setCurrentLevel(summary.currentLevel);
      setDailyMinutes(String(summary.dailyMinutes));
      setNotice("Summary filled in. Review it, then save.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Learner profile</h2>
      <p className="mt-1 text-sm text-slate-600">
        Used to personalize generated tasks. Stored locally.
      </p>

      <label className="mt-4 block text-sm font-medium text-slate-700">
        Goals
        <input
          value={goals}
          onChange={(event) => setGoals(event.target.value)}
          placeholder="ship a personal site, change career"
          className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
        />
      </label>

      <label className="mt-3 block text-sm font-medium text-slate-700">
        Interests
        <input
          value={interests}
          onChange={(event) => setInterests(event.target.value)}
          placeholder="web development, design"
          className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
        />
      </label>

      <label className="mt-3 block text-sm font-medium text-slate-700">
        Target skills
        <input
          value={targetSkills}
          onChange={(event) => setTargetSkills(event.target.value)}
          placeholder="TypeScript, CSS"
          className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
        />
      </label>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block text-sm font-medium text-slate-700">
          Current level
          <input
            value={currentLevel}
            onChange={(event) => setCurrentLevel(event.target.value)}
            placeholder="beginner"
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Minutes per day
          <input
            type="number"
            min={5}
            max={720}
            value={dailyMinutes}
            onChange={(event) => setDailyMinutes(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </label>
      </div>

      <button
        onClick={save}
        className="mt-4 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white"
      >
        Save profile
      </button>

      <div className="mt-4 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold text-slate-800">Summarize notes with AI</h3>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          placeholder="I know some HTML and want to build a portfolio site in a month."
          className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-sm"
        />
        <button
          onClick={summarize}
          disabled={busy}
          className="mt-2 min-h-11 w-full rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Summarizing…" : "Fill profile from notes"}
        </button>
        {!apiReady && (
          <p className="mt-2 text-xs text-slate-500">
            Needs desktop API mode. Fill the fields by hand otherwise.
          </p>
        )}
      </div>

      {notice && <p className="mt-3 text-sm text-emerald-700">{notice}</p>}
      {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}
    </section>
  );
}
