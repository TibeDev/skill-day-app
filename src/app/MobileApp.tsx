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
  chosenTaskForDay,
  completeQuickTask,
  completeTaskFromProof,
  materializeTask,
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
import { Bolt, Book, Flame, Gear, Star } from "../features/shared/Icon";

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
  const [todayChoices, setTodayChoices] = useState<Record<string, string>>({});
  const [blocker, setBlocker] = useState<BlockerState>({ status: "disabled", native: false });
  const [linking, setLinking] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await migrateStorage(platform.storage);
      const [profileRaw, planRaw, progressRaw, configRaw, pairingRaw, nonceRaw, deviceRaw, choicesRaw] =
        await Promise.all([
          platform.storage.get(STORAGE_KEYS.profile),
          platform.storage.get(STORAGE_KEYS.plan),
          platform.storage.get(STORAGE_KEYS.progress),
          platform.storage.get(STORAGE_KEYS.config),
          platform.storage.get(STORAGE_KEYS.pairing),
          platform.storage.get(STORAGE_KEYS.nonces),
          platform.storage.get(STORAGE_KEYS.deviceId),
          platform.storage.get(STORAGE_KEYS.todayChoices),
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
      setTodayChoices(
        parseOrDefault<Record<string, string>>(
          choicesRaw,
          (value) => {
            if (!value || typeof value !== "object" || Array.isArray(value)) {
              throw new Error("Expected choice map");
            }
            return Object.fromEntries(
              Object.entries(value).filter(
                (entry): entry is [string, string] => typeof entry[1] === "string",
              ),
            );
          },
          {},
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
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.todayChoices, JSON.stringify(todayChoices));
  }, [todayChoices, ready]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = localDateISO(now);
  const todayDay = useMemo(
    () => (plan ? planDayForDate(plan, today) : null),
    [plan, today],
  );
  const chosenTaskId = todayChoices[today];
  const chosenTask = useMemo(
    () => (todayDay ? chosenTaskForDay(todayDay, chosenTaskId) : null),
    [todayDay, chosenTaskId],
  );
  const choiceOptions = todayDay && !chosenTask ? todayDay.tasks : [];
  const todayTask = useMemo(
    () => (chosenTask ? materializeTask(chosenTask, progress, config.deadlineTime) : null),
    [chosenTask, progress, config.deadlineTime],
  );
  const blockingTask = useMemo(
    () =>
      plan
        ? activeBlockingTask(plan, progress, config.deadlineTime, today, chosenTaskId)
        : null,
    [plan, progress, config.deadlineTime, today, chosenTaskId],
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
  }, [config, blockingTask, ready, now]);

  function chooseTask(taskId: string) {
    setTodayChoices((current) => ({ ...current, [today]: taskId }));
  }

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
    setTodayChoices({});
    setLinking(false);
    setTab("today");
  }

  async function disconnect() {
    await Promise.all([
      platform.storage.remove(STORAGE_KEYS.profile),
      platform.storage.remove(STORAGE_KEYS.plan),
      platform.storage.remove(STORAGE_KEYS.pairing),
      platform.storage.remove(STORAGE_KEYS.nonces),
      platform.storage.remove(STORAGE_KEYS.todayChoices),
    ]);
    setProfile(null);
    setPlan(null);
    setPairing(null);
    setUsedNonces([]);
    setTodayChoices({});
    setLinking(false);
    setTab("today");
  }

  if (!ready) {
    return <p className="py-10 text-center text-[15px] text-muted">Loading…</p>;
  }

  const needsLink = !profile || !plan || !pairing || linking;
  const tabs = [
    ["today", "Today", Star],
    ["plan", "Plan", Book],
    ["progress", "Progress", Bolt],
    ["settings", "Settings", Gear],
  ] as const;
  const activeIndex = tabs.findIndex(([key]) => key === tab);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col bg-transparent">
      <header className="app-header sticky top-0 z-10 flex items-center justify-between gap-3 bg-paper pb-3">
        <h1 className="font-display text-[28px] leading-none font-bold text-leaf">Skill Day</h1>
        <div className="flex items-center gap-2">
          {progress.xp > 0 && (
            <span className="chip chip-xp">
              <Bolt />
              {progress.xp}
            </span>
          )}
          {progress.streakDays > 0 && (
            <span className="chip chip-streak">
              <Flame />
              {progress.streakDays}
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-28">
        {needsLink ? (
          <MobileLinkScreen
            onCancel={profile && plan && pairing && linking ? () => setLinking(false) : undefined}
            onLinked={(pkg, qr) => linkPackage(pkg.profile, pkg.plan, qr.deviceId, qr.publicKey)}
          />
        ) : tab === "today" ? (
          <MobileTodayScreen
            plan={plan}
            task={todayTask}
            options={choiceOptions}
            progress={progress}
            config={config}
            blocker={blocker}
            now={now}
            pairingReady={Boolean(pairing)}
            onChoose={chooseTask}
            onQuickComplete={completeQuick}
            onCompletionRaw={acceptCompletion}
          />
        ) : tab === "plan" ? (
          <MobilePlanScreen plan={plan} progress={progress} />
        ) : tab === "progress" ? (
          <ProgressScreen progress={progress} />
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
        <nav className="app-tabbar fixed bottom-0 left-1/2 z-10 w-full max-w-2xl -translate-x-1/2 border-t-2 border-line bg-paper pt-2">
          <div className="relative flex w-full">
            <div
              aria-hidden
              className="tabbar-pill absolute inset-y-0 left-0 w-1/4 rounded-2xl bg-selected"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {tabs.map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={`relative z-10 flex min-h-14 flex-1 items-center justify-center rounded-xl bg-transparent ${
                    active ? "text-selected-ink" : "text-muted"
                  }`}
                >
                  <Icon size={27} />
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
