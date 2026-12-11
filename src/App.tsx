import { useEffect, useState } from "react";
import {
  aiSettingsSchema,
  blockConfigSchema,
  dailyTaskSchema,
  evaluationSchema,
  pairingSchema,
  progressSchema,
  userProfileSchema,
} from "./domain/schemas";
import type {
  AiSettings,
  BlockConfig,
  DailyTask,
  Difficulty,
  Evaluation,
  Pairing,
  Progress,
  UserProfile,
} from "./domain/schemas";
import { emptyProgress, completeTask } from "./domain/xp";
import { localDateISO } from "./domain/deadline";
import type { CompletePayload } from "./domain/qr";
import { platform } from "./platform";
import type { BlockerState } from "./platform/types";
import { createSampleTask } from "./sampleTasks";
import { TodayScreen } from "./features/today/TodayScreen";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { PairScreen } from "./features/pair/PairScreen";
import { LearnScreen } from "./features/learn/LearnScreen";
import { ProgressScreen } from "./features/progress/ProgressScreen";

const KEYS = {
  task: "today.task",
  config: "settings.blockConfig",
  progress: "progress",
  deviceId: "device.id",
  ai: "settings.ai",
  profile: "profile",
  evaluations: "evaluations",
  pairing: "pairing",
  nonces: "completion.nonces",
};

const DEFAULT_CONFIG: BlockConfig = {
  enabled: true,
  deadlineTime: "19:00",
  blockedPackages: ["com.instagram.android", "com.zhiliaoapp.musically"],
};

const DEFAULT_AI: AiSettings = {
  mode: "api",
  provider: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  acpCommand: "opencode",
  acpArgs: ["run"],
};

type Tab = "today" | "learn" | "progress" | "settings" | "pair";

function parseOrDefault<T>(raw: string | null, parse: (value: unknown) => T, fallback: T): T {
  if (!raw) return fallback;
  try {
    return parse(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("today");
  const [task, setTask] = useState<DailyTask | null>(null);
  const [config, setConfig] = useState<BlockConfig>(DEFAULT_CONFIG);
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [deviceId, setDeviceId] = useState("");
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [usedNonces, setUsedNonces] = useState<string[]>([]);
  const [blocker, setBlocker] = useState<BlockerState>({ status: "disabled", native: false });
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [taskRaw, configRaw, progressRaw, deviceRaw, aiRaw, profileRaw, evalRaw, pairingRaw, nonceRaw] =
        await Promise.all([
          platform.storage.get(KEYS.task),
          platform.storage.get(KEYS.config),
          platform.storage.get(KEYS.progress),
          platform.storage.get(KEYS.deviceId),
          platform.storage.get(KEYS.ai),
          platform.storage.get(KEYS.profile),
          platform.storage.get(KEYS.evaluations),
          platform.storage.get(KEYS.pairing),
          platform.storage.get(KEYS.nonces),
        ]);
      if (cancelled) return;
      const loadedTask = parseOrDefault<DailyTask | null>(taskRaw, dailyTaskSchema.parse, null);
      setTask(loadedTask?.date === localDateISO() ? loadedTask : null);
      setConfig(parseOrDefault<BlockConfig>(configRaw, blockConfigSchema.parse, DEFAULT_CONFIG));
      setProgress(parseOrDefault<Progress>(progressRaw, progressSchema.parse, emptyProgress()));
      setAiSettings(parseOrDefault<AiSettings>(aiRaw, aiSettingsSchema.parse, DEFAULT_AI));
      setProfile(parseOrDefault<UserProfile | null>(profileRaw, userProfileSchema.parse, null));
      setEvaluations(
        parseOrDefault<Evaluation[]>(evalRaw, evaluationSchema.array().parse, []),
      );
      setPairing(
        parseOrDefault<Pairing | null>(pairingRaw, pairingSchema.parse, null),
      );
      setUsedNonces(
        parseOrDefault<string[]>(
          nonceRaw,
          (value) => {
            if (!Array.isArray(value)) throw new Error("Expected nonce list");
            return value.filter((item): item is string => typeof item === "string");
          },
          [],
        ),
      );
      const id = deviceRaw ?? crypto.randomUUID();
      setDeviceId(id);
      if (!deviceRaw) await platform.storage.set(KEYS.deviceId, id);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.task, JSON.stringify(task));
  }, [task, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.config, JSON.stringify(config));
  }, [config, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.ai, JSON.stringify(aiSettings));
  }, [aiSettings, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.profile, JSON.stringify(profile));
  }, [profile, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.progress, JSON.stringify(progress));
  }, [progress, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.evaluations, JSON.stringify(evaluations));
  }, [evaluations, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.pairing, JSON.stringify(pairing));
  }, [pairing, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(KEYS.nonces, JSON.stringify(usedNonces));
  }, [usedNonces, ready]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void platform.blocker
      .apply(config, task?.status === "passed", task?.deadlineISO, task?.title, task?.date)
      .then((state) => {
        if (!cancelled) setBlocker(state);
      });
    return () => {
      cancelled = true;
    };
  }, [config, task, ready]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function createTask(difficulty: Difficulty) {
    setTask(createSampleTask(difficulty, config.deadlineTime));
  }

  function completeTodayTask() {
    if (!task || task.status === "passed") return;
    const result = completeTask(progress, {
      taskId: task.id,
      date: task.date,
      difficulty: task.difficulty,
      kind: task.kind,
      title: task.title,
    });
    setProgress(result.progress);
    setTask({ ...task, status: "passed" });
  }

  function recordEvaluation(evaluation: Evaluation) {
    setEvaluations((current) => [evaluation, ...current].slice(0, 100));
    if (!task) return;
    if (evaluation.verdict === "pass") {
      if (task.status !== "passed") {
        const result = completeTask(progress, {
          taskId: task.id,
          date: task.date,
          difficulty: task.difficulty,
          kind: task.kind,
          title: task.title,
          score: evaluation.score,
        });
        setProgress(result.progress);
      }
      setTask({ ...task, status: "passed", evaluationId: evaluation.id });
      return;
    }
    if (task.status !== "passed") {
      setTask({ ...task, status: "failed", evaluationId: evaluation.id });
    }
  }

  function recordCompletion(payload: CompletePayload) {
    setUsedNonces((current) =>
      current.includes(payload.nonce) ? current : [...current, payload.nonce].slice(-200),
    );
    if (!task) return;
    if (payload.taskId === task.id && task.status !== "passed") {
      completeTodayTask();
    }
  }

  const currentEvaluation =
    evaluations.find((evaluation) => evaluation.id === task?.evaluationId) ?? null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold">Skill Day</h1>
          <span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-medium text-slate-600">
            {platform.kind}
          </span>
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-24">
        {!ready ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
        ) : tab === "today" ? (
          <TodayScreen
            task={task}
            config={config}
            progress={progress}
            blocker={blocker}
            now={now}
            onCreate={createTask}
            onComplete={completeTodayTask}
            onClear={() => setTask(null)}
            aiSettings={aiSettings}
            profile={profile}
            onGeneratedTask={setTask}
            onOpenSettings={() => setTab("settings")}
          />
        ) : tab === "learn" ? (
          <LearnScreen
            key={task?.id ?? "no-task"}
            task={task}
            aiSettings={aiSettings}
            evaluation={currentEvaluation}
            onEvaluation={recordEvaluation}
            onCompleteManually={completeTodayTask}
          />
        ) : tab === "progress" ? (
          <ProgressScreen progress={progress} task={task} />
        ) : tab === "settings" ? (
          <SettingsScreen
            config={config}
            onChange={setConfig}
            aiSettings={aiSettings}
            onAiChange={setAiSettings}
            profile={profile}
            onProfileChange={setProfile}
          />
        ) : (
          <PairScreen
            deviceId={deviceId}
            pairing={pairing}
            onPairing={setPairing}
            task={task}
            usedNonces={usedNonces}
            onCompletion={recordCompletion}
            onTask={setTask}
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-1/2 z-10 flex w-full max-w-2xl -translate-x-1/2 gap-1 border-t border-slate-200 bg-white/95 px-2 py-2 backdrop-blur">
        {(
          [
            ["today", "Today"],
            ["learn", "Learn"],
            ["progress", "Progress"],
            ["settings", "Settings"],
            ["pair", "Pair"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`min-h-12 flex-1 rounded-xl text-sm font-semibold transition ${
              tab === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
