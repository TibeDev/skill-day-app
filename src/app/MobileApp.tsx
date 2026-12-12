import { useEffect, useMemo, useRef, useState } from "react";
import type { LearnerProfile, LearningPlan } from "../domain/schemas";
import { localDateISO } from "../domain/deadline";
import { emptyProgress } from "../domain/xp";
import {
  activeBlockingTask,
  chosenTaskForDay,
  completeTaskDirect,
  isPlanComplete,
  materializeTask,
  planDayForDate,
} from "../domain/plan";
import { platform } from "../platform";
import type { BlockerState } from "../platform/types";
import { usePersistedAppState } from "./persistence";
import { MobileTodayScreen } from "../features/mobile/today/MobileTodayScreen";
import { MobilePlanScreen } from "../features/mobile/plan/MobilePlanScreen";
import { MobileSettingsScreen } from "../features/mobile/settings/MobileSettingsScreen";
import { OnboardingWizard } from "../features/mobile/setup/OnboardingWizard";
import { PlanScreen } from "../features/mobile/setup/PlanScreen";
import { PastePlanScreen } from "../features/mobile/setup/PastePlanScreen";
import { ProgressScreen } from "../features/progress/ProgressScreen";
import { Bolt, Book, Flame, Gear, Star } from "../features/shared/Icon";

type Tab = "today" | "plan" | "progress" | "settings";

type View =
  | { kind: "today" }
  | { kind: "survey" }
  | { kind: "chooser" }
  | { kind: "paste" }
  | { kind: "builder"; fresh: boolean };

const CONFETTI = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 6.25 + (index % 4) * 3) % 100}%`,
  delay: `${(index % 8) * 0.12}s`,
  duration: `${1.8 + (index % 5) * 0.22}s`,
  color: ["#00a6f4", "#f6339a", "#e12afb", "#030712", "#74d4ff"][index % 5],
}));

export function MobileApp() {
  const {
    ready,
    profile,
    plan,
    progress,
    config,
    todayChoices,
    setProfile,
    setPlan,
    setProgress,
    setConfig,
    setTodayChoices,
  } = usePersistedAppState();
  const [tab, setTab] = useState<Tab>("today");
  const [view, setView] = useState<View>({ kind: "today" });
  const [blocker, setBlocker] = useState<BlockerState>({
    status: "disabled",
    native: false,
    mechanism: "deadline",
  });
  const [actionError, setActionError] = useState("");
  const forcedPlanRef = useRef<string | null>(null);
  const [celebration, setCelebration] = useState<{
    title: string;
    xp: number;
    days: number;
  } | null>(null);
  const [now, setNow] = useState(() => new Date());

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

  useEffect(() => {
    if (!ready || !profile || !plan || celebration || view.kind !== "today") return;
    if (!planComplete || forcedPlanRef.current === plan.id) return;
    forcedPlanRef.current = plan.id;
    setView({ kind: "survey" });
  }, [ready, profile, plan, planComplete, celebration, view]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void platform.blocker
      .apply({
        config,
        taskComplete: blockingTask?.status === "passed",
        deadlineISO: blockingTask?.deadlineISO,
        taskTitle: blockingTask?.title,
        taskDate: blockingTask?.date,
      })
      .then((state) => {
        if (!cancelled) setBlocker(state);
      });
    return () => {
      cancelled = true;
    };
  }, [config, blockingTask, ready, now]);

  function chooseTask(taskId: string) {
    setActionError("");
    setTodayChoices((current) => ({ ...current, [today]: taskId }));
  }

  function completeDirect() {
    if (!todayTask) return;
    setActionError("");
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
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function applyPlan(nextPlan: LearningPlan) {
    setPlan(nextPlan);
    setView({ kind: "today" });
    setTab("today");
  }

  function completeSurvey(nextProfile: LearnerProfile) {
    setProfile(nextProfile);
    setView({ kind: "builder", fresh: true });
  }

  function startNewPlan() {
    setView({ kind: "chooser" });
  }

  function chooseScratch() {
    setView({ kind: "survey" });
  }

  function choosePaste() {
    setView({ kind: "paste" });
  }

  function editPlan() {
    setView({ kind: "builder", fresh: false });
  }

  function cancelSurvey() {
    setView({ kind: "today" });
    setTab("today");
  }

  function cancelBuilder() {
    setView({ kind: "today" });
  }

  function resetProgress() {
    setProgress(() => emptyProgress());
    setTodayChoices({});
  }

  if (!ready) {
    return <p className="py-10 text-center text-[15px] text-muted">Loading…</p>;
  }

  const fullScreen =
    view.kind === "chooser" || view.kind === "paste" || view.kind === "builder";

  if (!profile) {
    return (
      <OnboardingWizard
        initialProfile={null}
        onComplete={completeSurvey}
      />
    );
  }

  if (view.kind === "survey") {
    return (
      <OnboardingWizard
        initialProfile={profile}
        skipName
        blank
        onComplete={completeSurvey}
        onCancel={cancelSurvey}
      />
    );
  }

  const tabs = [
    ["today", "Today", Star],
    ["plan", "Plan", Book],
    ["progress", "Progress", Bolt],
    ["settings", "Settings", Gear],
  ] as const;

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

      <main className="app-main flex-1">
        {view.kind === "chooser" ? (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-[22px] font-bold text-heading">Start a new plan</h2>
            <button onClick={chooseScratch} className="push-btn w-full">
              Create from scratch
            </button>
            <button onClick={choosePaste} className="push-btn push-btn-white w-full">
              Paste an existing plan
            </button>
            <button onClick={() => setView({ kind: "today" })} className="text-btn self-start">
              Cancel
            </button>
          </div>
        ) : view.kind === "paste" ? (
          <PastePlanScreen
            profile={profile}
            onPlan={applyPlan}
            onCancel={() => setView({ kind: "today" })}
          />
        ) : view.kind === "builder" ? (
          <PlanScreen
            profile={profile}
            plan={plan}
            fresh={view.fresh}
            backLabel={view.fresh ? "Cancel" : "Back"}
            onPlan={applyPlan}
            onProfile={setProfile}
            onBack={cancelBuilder}
          />
        ) : tab === "today" ? (
          <MobileTodayScreen
            plan={plan}
            task={todayTask}
            options={todayDay?.tasks ?? []}
            progress={progress}
            config={config}
            blocker={blocker}
            error={actionError}
            now={now}
            onChoose={chooseTask}
            onCompleteDirect={completeDirect}
            onGoPlan={() => setTab("plan")}
          />
        ) : tab === "plan" ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {plan && (
                <button onClick={editPlan} className="push-btn push-btn-white w-full">
                  Edit current plan
                </button>
              )}
              <button onClick={startNewPlan} className="push-btn w-full">
                Start a new plan
              </button>
            </div>
            {plan ? (
              <MobilePlanScreen
                plan={plan}
                progress={progress}
                deadlineTime={config.deadlineTime}
              />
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

      {!fullScreen && (
        <nav
          aria-label="Main"
          className="app-tabbar fixed bottom-0 left-1/2 z-10 w-full max-w-2xl -translate-x-1/2 border-t border-hairline-strong bg-white pt-1"
        >
          <div className="flex w-full gap-1">
            {tabs.map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={`tabbar-item ${active ? "is-active" : ""}`}
                >
                  <Icon size={24} />
                  <span>{label}</span>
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
              className="push-btn mt-5 w-full"
            >
              Create a new plan
            </button>
            <button
              onClick={() => setCelebration(null)}
              className="text-btn mt-3 self-center"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
