import { useEffect, useMemo, useState } from "react";
import {
  blockConfigSchema,
  learnerProfileSchema,
  progressSchema,
} from "../domain/schemas";
import type {
  BlockConfig,
  LearnerProfile,
  LearningPlan,
  Pairing,
  Progress,
} from "../domain/schemas";
import { emptyProgress } from "../domain/xp";
import { localDateISO } from "../domain/deadline";
import {
  activeBlockingTask,
  completeQuickTask,
  completeTaskFromProof,
  materializeDailyTask,
  parseLearningPlan,
  planDayForDate,
  requiresDesktopProof,
} from "../domain/plan";
import { verifyCompletion } from "../domain/qr";
import type { CompletePayload } from "../domain/qr";
import { platform } from "../platform";
import type { BlockerState } from "../platform/types";
import { DEFAULT_CONFIG } from "./defaults";
import { migrateStorage, parseStoredPairing } from "./migrations";
import { STORAGE_KEYS } from "./storageKeys";
import { parseOrDefault } from "./parse";
import { MobileLinkScreen } from "../features/mobile/link/MobileLinkScreen";
import { MobileTodayScreen } from "../features/mobile/today/MobileTodayScreen";
import { MobilePlanScreen } from "../features/mobile/plan/MobilePlanScreen";
import { MobileSettingsScreen } from "../features/mobile/settings/MobileSettingsScreen";
import { ProgressScreen } from "../features/progress/ProgressScreen";

type Tab = "today" | "plan" | "progress" | "settings";

export function MobileApp() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("today");
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [plan, setPlan] = useState<LearningPlan | null>(null);
  const [progress, setProgress] = useState<Progress>(emptyProgress());
  const [config, setConfig] = useState<BlockConfig>(DEFAULT_CONFIG);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [usedNonces, setUsedNonces] = useState<string[]>([]);
  const [blocker, setBlocker] = useState<BlockerState>({ status: "disabled", native: false });
  const [linking, setLinking] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await migrateStorage(platform.storage);
      const [profileRaw, planRaw, progressRaw, configRaw, pairingRaw, nonceRaw, deviceRaw] =
        await Promise.all([
          platform.storage.get(STORAGE_KEYS.profile),
          platform.storage.get(STORAGE_KEYS.plan),
          platform.storage.get(STORAGE_KEYS.progress),
          platform.storage.get(STORAGE_KEYS.config),
          platform.storage.get(STORAGE_KEYS.pairing),
          platform.storage.get(STORAGE_KEYS.nonces),
          platform.storage.get(STORAGE_KEYS.deviceId),
        ]);
      if (cancelled) return;
      setProfile(parseOrDefault<LearnerProfile | null>(profileRaw, learnerProfileSchema.parse, null));
      setPlan(parseOrDefault<LearningPlan | null>(planRaw, parseLearningPlan, null));
      setProgress(parseOrDefault<Progress>(progressRaw, progressSchema.parse, emptyProgress()));
      setConfig(parseOrDefault<BlockConfig>(configRaw, blockConfigSchema.parse, DEFAULT_CONFIG));
      setPairing(parseStoredPairing(pairingRaw));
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
      if (!deviceRaw) await platform.storage.set(STORAGE_KEYS.deviceId, id);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.profile, JSON.stringify(profile));
  }, [profile, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.plan, JSON.stringify(plan));
  }, [plan, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.progress, JSON.stringify(progress));
  }, [progress, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.config, JSON.stringify(config));
  }, [config, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.pairing, JSON.stringify(pairing));
  }, [pairing, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.nonces, JSON.stringify(usedNonces));
  }, [usedNonces, ready]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = localDateISO(now);
  const todayTask = useMemo(() => {
    if (!plan) return null;
    const day = planDayForDate(plan, today);
    return day ? materializeDailyTask(day, progress, config.deadlineTime) : null;
  }, [plan, progress, config.deadlineTime, today]);
  const blockingTask = useMemo(
    () => (plan ? activeBlockingTask(plan, progress, config.deadlineTime, today) : null),
    [plan, progress, config.deadlineTime, today],
  );

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void platform.blocker
      .apply(
        config,
        blockingTask?.status === "passed",
        blockingTask?.deadlineISO,
        blockingTask?.title,
        blockingTask?.date,
      )
      .then((state) => {
        if (!cancelled) setBlocker(state);
      });
    return () => {
      cancelled = true;
    };
  }, [config, blockingTask, ready]);

  function completeQuick() {
    if (!todayTask) return;
    try {
      setProgress(completeQuickTask(progress, todayTask).progress);
    } catch {
      return;
    }
  }

  async function acceptCompletion(raw: string) {
    if (!todayTask) throw new Error("No task for today.");
    if (!requiresDesktopProof(todayTask)) {
      throw new Error("Quick tasks are completed on the phone without a QR.");
    }
    const payload: CompletePayload = await verifyCompletion(raw, pairing, usedNonces);
    if (payload.taskId !== todayTask.id || payload.date !== todayTask.date) {
      throw new Error("Completion QR does not match today's task.");
    }
    setProgress(completeTaskFromProof(progress, todayTask, payload).progress);
    setUsedNonces((current) => [...current, payload.nonce].slice(-200));
  }

  function linkPackage(
    nextProfile: LearnerProfile,
    nextPlan: LearningPlan,
    device: string,
    publicKey: string,
  ) {
    setProfile(nextProfile);
    setPlan(nextPlan);
    setPairing({ deviceId: device, publicKey, pairedAt: new Date().toISOString() });
    setUsedNonces([]);
    setLinking(false);
    setTab("today");
  }

  async function disconnect() {
    await Promise.all([
      platform.storage.remove(STORAGE_KEYS.profile),
      platform.storage.remove(STORAGE_KEYS.plan),
      platform.storage.remove(STORAGE_KEYS.pairing),
      platform.storage.remove(STORAGE_KEYS.nonces),
    ]);
    setProfile(null);
    setPlan(null);
    setPairing(null);
    setUsedNonces([]);
    setLinking(false);
    setTab("today");
  }

  if (!ready) {
    return <p className="py-10 text-center text-sm text-slate-500">Loading…</p>;
  }

  const needsLink = !profile || !plan || !pairing || linking;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <header className="app-header sticky top-0 z-10 border-b border-slate-200 bg-slate-50/90 pb-3 backdrop-blur">
        <h1 className="text-lg font-bold">Skill Day</h1>
      </header>

      <main className="flex-1 px-4 py-4 pb-24">
        {needsLink ? (
          <MobileLinkScreen
            onCancel={profile && plan && pairing && linking ? () => setLinking(false) : undefined}
            onLinked={(pkg, qr) => linkPackage(pkg.profile, pkg.plan, qr.deviceId, qr.publicKey)}
          />
        ) : tab === "today" ? (
          <MobileTodayScreen
            plan={plan}
            task={todayTask}
            progress={progress}
            config={config}
            blocker={blocker}
            now={now}
            pairingReady={Boolean(pairing)}
            onQuickComplete={completeQuick}
            onCompletionRaw={acceptCompletion}
          />
        ) : tab === "plan" ? (
          <MobilePlanScreen plan={plan} progress={progress} deadlineTime={config.deadlineTime} />
        ) : tab === "progress" ? (
          <ProgressScreen progress={progress} task={todayTask} />
        ) : (
          <MobileSettingsScreen
            config={config}
            onChange={setConfig}
            pairing={pairing}
            onRelink={() => setLinking(true)}
            onDisconnect={disconnect}
          />
        )}
      </main>

      {!needsLink && (
        <nav className="app-tabbar fixed bottom-0 left-1/2 z-10 flex w-full max-w-2xl -translate-x-1/2 gap-1 border-t border-slate-200 bg-white/95 pt-2 backdrop-blur">
          {(
            [
              ["today", "Today"],
              ["plan", "Plan"],
              ["progress", "Progress"],
              ["settings", "Settings"],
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
      )}
    </div>
  );
}
