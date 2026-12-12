import { useEffect, useMemo, useRef, useState } from "react";
import {
  blockConfigSchema,
  learnerProfileSchema,
  progressSchema,
} from "../domain/schemas";
import type {
  BlockConfig,
  LearnerProfile,
  LearningPlan,
  Progress,
} from "../domain/schemas";
import { emptyProgress } from "../domain/xp";
import { localDateISO } from "../domain/deadline";
import {
  activeBlockingTask,
  chosenTaskForDay,
  completeTaskDirect,
  isPlanComplete,
  materializeTask,
  parseLearningPlan,
  planDayForDate,
} from "../domain/plan";
import { platform } from "../platform";
import type { BlockerState } from "../platform/types";
import { DEFAULT_CONFIG } from "./defaults";
import { migrateStorage } from "./migrations";
import { STORAGE_KEYS } from "./storageKeys";
import { parseOrDefault } from "./parse";
import { MobileTodayScreen } from "../features/mobile/today/MobileTodayScreen";
import { MobilePlanScreen } from "../features/mobile/plan/MobilePlanScreen";
import { MobileSettingsScreen } from "../features/mobile/settings/MobileSettingsScreen";
import { OnboardingWizard } from "../features/mobile/setup/OnboardingWizard";
import { PlanScreen } from "../features/mobile/setup/PlanScreen";
import { PastePlanScreen } from "../features/mobile/setup/PastePlanScreen";
import { ProgressScreen } from "../features/progress/ProgressScreen";
import { Bolt, Book, Flame, Gear, Star } from "../features/shared/Icon";

type Tab = "today" | "plan" | "progress" | "settings";

const CONFETTI = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 6.25 + (index % 4) * 3) % 100}%`,
  delay: `${(index % 8) * 0.12}s`,
  duration: `${1.8 + (index % 5) * 0.22}s`,
  color: ["#00a6f4", "#f6339a", "#e12afb", "#030712", "#74d4ff"][index % 5],
}));

export function MobileApp() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("today");
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [plan, setPlan] = useState<LearningPlan | null>(null);
  const [progress, setProgress] = useState<Progress>(emptyProgress());
  const [config, setConfig] = useState<BlockConfig>(DEFAULT_CONFIG);
  const [todayChoices, setTodayChoices] = useState<Record<string, string>>({});
  const [blocker, setBlocker] = useState<BlockerState>({ status: "disabled", native: false });
  const [showSurvey, setShowSurvey] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [showPlanChooser, setShowPlanChooser] = useState(false);
  const [showPastePlan, setShowPastePlan] = useState(false);
  const [skipName, setSkipName] = useState(false);
  const [newPlan, setNewPlan] = useState(false);
  const forcedPlanRef = useRef<string | null>(null);
  const [celebration, setCelebration] = useState<{
    title: string;
    xp: number;
    days: number;
  } | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await migrateStorage(platform.storage);
      const [profileRaw, planRaw, progressRaw, configRaw, choicesRaw] =
        await Promise.all([
          platform.storage.get(STORAGE_KEYS.profile),
          platform.storage.get(STORAGE_KEYS.plan),
          platform.storage.get(STORAGE_KEYS.progress),
          platform.storage.get(STORAGE_KEYS.config),
          platform.storage.get(STORAGE_KEYS.todayChoices),
        ]);
      if (cancelled) return;
      setProfile(parseOrDefault<LearnerProfile | null>(profileRaw, learnerProfileSchema.parse, null));
      setPlan(parseOrDefault<LearningPlan | null>(planRaw, parseLearningPlan, null));
      setProgress(parseOrDefault<Progress>(progressRaw, progressSchema.parse, emptyProgress()));
      setConfig(parseOrDefault<BlockConfig>(configRaw, blockConfigSchema.parse, DEFAULT_CONFIG));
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
  const planComplete = plan ? isPlanComplete(plan, progress, todayChoices) : false;
  const canCancelNewPlan = Boolean(profile);

  useEffect(() => {
    if (!ready || !profile || !plan || celebration || showSurvey || showBuilder) return;
    if (showPlanChooser || showPastePlan) return;
    if (!planComplete || forcedPlanRef.current === plan.id) return;
    forcedPlanRef.current = plan.id;
    setNewPlan(true);
    setSkipName(true);
    setShowSurvey(true);
  }, [ready, profile, plan, planComplete, celebration, showSurvey, showBuilder, showPlanChooser, showPastePlan]);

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

  function completeDirect() {
    if (!todayTask) return;
    try {
      const nextProgress = completeTaskDirect(progress, todayTask).progress;
      const wasComplete = plan ? isPlanComplete(plan, progress, todayChoices) : false;
      const isComplete = plan ? isPlanComplete(plan, nextProgress, todayChoices) : false;
      setProgress(nextProgress);
      if (plan && !wasComplete && isComplete) {
        setCelebration({
          title: plan.title,
          xp: nextProgress.xp,
          days: plan.days.length,
        });
      }
    } catch {
      return;
    }
  }

  function applyPlan(nextPlan: LearningPlan) {
    setPlan(nextPlan);
    setShowBuilder(false);
    setShowPastePlan(false);
    setNewPlan(false);
    setTab("today");
  }

  function completeSurvey(nextProfile: LearnerProfile) {
    setProfile(nextProfile);
    setShowSurvey(false);
    setSkipName(false);
    setNewPlan(true);
    setShowBuilder(true);
  }

  function startNewPlan() {
    setShowPlanChooser(true);
  }

  function chooseScratch() {
    setShowPlanChooser(false);
    setNewPlan(true);
    setSkipName(true);
    setShowSurvey(true);
  }

  function choosePaste() {
    setShowPlanChooser(false);
    setNewPlan(false);
    setShowPastePlan(true);
  }

  function editPlan() {
    setShowPlanChooser(false);
    setNewPlan(false);
    setShowBuilder(true);
  }

  function cancelSurvey() {
    setShowSurvey(false);
    setSkipName(false);
    setNewPlan(false);
    setTab("today");
  }

  function cancelBuilder() {
    setShowBuilder(false);
    setNewPlan(false);
  }

  function resetProgress() {
    setProgress(emptyProgress());
    setTodayChoices({});
  }

  if (!ready) {
    return <p className="py-10 text-center text-[15px] text-muted">Loading…</p>;
  }

  if (showSurvey || !profile) {
    return (
      <OnboardingWizard
        initialProfile={profile}
        skipName={skipName}
        blank={newPlan}
        onComplete={completeSurvey}
        onCancel={canCancelNewPlan ? cancelSurvey : undefined}
      />
    );
  }

  const tabs = [
    ["today", "Today", Star],
    ["plan", "Plan", Book],
    ["progress", "Progress", Bolt],
    ["settings", "Settings", Gear],
  ] as const;
  const activeIndex = tabs.findIndex(([key]) => key === tab);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col bg-white">
      <header className="app-header sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-hairline-strong bg-white pb-2">
        <h1 className="font-display text-[19px] leading-none font-semibold tracking-tight text-ink">Skill Day</h1>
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

      <main className="flex-1 px-4 py-4 pb-20">
        {showPlanChooser ? (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-[20px] font-bold text-heading">New plan</h2>
            <button onClick={chooseScratch} className="push-btn push-btn-green w-full">
              Create from scratch
            </button>
            <button onClick={choosePaste} className="push-btn push-btn-white w-full">
              Paste existing plan
            </button>
            <button onClick={() => setShowPlanChooser(false)} className="text-link self-start">
              Cancel
            </button>
          </div>
        ) : showPastePlan ? (
          <PastePlanScreen
            profile={profile}
            onPlan={applyPlan}
            onCancel={() => setShowPastePlan(false)}
          />
        ) : showBuilder ? (
          <PlanScreen
            profile={profile}
            plan={plan}
            fresh={newPlan}
            backLabel={newPlan ? "Cancel" : "Back"}
            onPlan={applyPlan}
            onProfile={setProfile}
            onBack={canCancelNewPlan ? cancelBuilder : undefined}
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
            onChoose={chooseTask}
            onCompleteDirect={completeDirect}
          />
        ) : tab === "plan" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {plan && (
                <button onClick={editPlan} className="push-btn push-btn-white w-full">
                  Edit plan
                </button>
              )}
              <button onClick={startNewPlan} className="push-btn push-btn-green w-full">
                New plan
              </button>
            </div>
            {plan ? (
              <MobilePlanScreen plan={plan} progress={progress} />
            ) : (
              <div>
                <h2 className="font-display text-[20px] font-bold text-heading">Your plan</h2>
                <p className="mt-1 text-[14px] text-muted">No plan yet.</p>
              </div>
            )}
          </div>
        ) : tab === "progress" ? (
          <ProgressScreen progress={progress} />
        ) : (
          <MobileSettingsScreen
            profile={profile}
            config={config}
            onChange={setConfig}
            onProfileName={(name) =>
              setProfile({ ...profile, displayName: name, updatedAt: new Date().toISOString() })
            }
            onResetProgress={resetProgress}
          />
        )}
      </main>

      {!showBuilder && !showPlanChooser && !showPastePlan && (
        <nav className="app-tabbar fixed bottom-0 left-1/2 z-10 w-full max-w-2xl -translate-x-1/2 border-t border-hairline-strong bg-white pt-1">
          <div className="relative flex w-full">
            <div
              aria-hidden
              className="tabbar-pill absolute bottom-0 left-0 h-[3px] w-1/4 rounded-full bg-sky"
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
                  className={`relative z-10 flex min-h-9 flex-1 items-center justify-center rounded-xl bg-transparent ${
                    active ? "text-ink" : "text-ink-soft"
                  }`}
                >
                  <Icon size={24} />
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {celebration && (
        <div
          className="celebrate-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-complete-title"
        >
          <div aria-hidden className="celebrate-confetti">
            {CONFETTI.map((piece, index) => (
              <span
                key={index}
                className="celebrate-piece"
                style={{
                  left: piece.left,
                  animationDelay: piece.delay,
                  animationDuration: piece.duration,
                  backgroundColor: piece.color,
                }}
              />
            ))}
          </div>
          <div className="celebrate-card">
            <h2
              id="plan-complete-title"
              className="font-display text-[34px] leading-[1.08] font-bold tracking-tight text-heading"
            >
              Plan complete!
            </h2>
            <p className="mt-2 text-[15px] text-muted">
              {celebration.title} · {celebration.days} days · {celebration.xp} XP
            </p>
            <button
              onClick={() => {
                setCelebration(null);
                startNewPlan();
              }}
              className="push-btn push-btn-green mt-5 w-full"
            >
              Create new plan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
