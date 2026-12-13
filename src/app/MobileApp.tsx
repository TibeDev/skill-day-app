import { useState } from "react";
import type { LearnerProfile, LearningPlan, SavedSkill } from "../domain/schemas";
import { emptyProgress } from "../domain/xp";
import {
  chosenTaskForLesson,
  completeTaskDirect,
  currentLesson,
  isPlanComplete,
} from "../domain/plan";
import type { SavedSkillInput } from "../domain/skills";
import { upsertSavedSkills } from "../domain/skills";
import { usePersistedAppState } from "./persistence";
import { MobileTodayScreen } from "../features/mobile/today/MobileTodayScreen";
import { MobilePlanScreen } from "../features/mobile/plan/MobilePlanScreen";
import { MobileSettingsScreen } from "../features/mobile/settings/MobileSettingsScreen";
import { OnboardingWizard } from "../features/mobile/setup/OnboardingWizard";
import { PlanScreen } from "../features/mobile/setup/PlanScreen";
import { PastePlanScreen } from "../features/mobile/setup/PastePlanScreen";
import { ProgressScreen } from "../features/progress/ProgressScreen";
import { Bolt, Book, Gear, Star } from "../features/shared/Icon";

type Tab = "today" | "plan" | "progress" | "settings";

type View =
  | { kind: "today" }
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
    skillLibrary,
    lessonChoices,
    planDraft,
    setProfile,
    setPlan,
    setProgress,
    setSkillLibrary,
    setLessonChoices,
    setPlanDraft,
  } = usePersistedAppState();
  const [tab, setTab] = useState<Tab>("today");
  const [view, setView] = useState<View>({ kind: "today" });
  const [actionError, setActionError] = useState("");
  const [celebration, setCelebration] = useState<{
    title: string;
    xp: number;
    lessons: number;
  } | null>(null);

  const current = plan ? currentLesson(plan, progress) : null;
  const chosenTask = current
    ? chosenTaskForLesson(current, current ? lessonChoices[current.id] : undefined)
    : null;

  function chooseTask(taskId: string) {
    if (!current) return;
    setActionError("");
    setLessonChoices((choices) => {
      const next = { ...choices };
      if (!taskId) delete next[current.id];
      else next[current.id] = taskId;
      return next;
    });
  }

  function completeDirect() {
    if (!chosenTask) return;
    setActionError("");
    try {
      const wasComplete = plan ? isPlanComplete(plan, progress) : false;
      const nextProgress = completeTaskDirect(progress, chosenTask).progress;
      const isComplete = plan ? isPlanComplete(plan, nextProgress) : false;
      setProgress(nextProgress);
      if (plan && !wasComplete && isComplete) {
        setCelebration({
          title: plan.title,
          xp: nextProgress.xp,
          lessons: plan.lessons.length,
        });
      }
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  function applyPlan(nextPlan: LearningPlan) {
    setPlan(nextPlan);
    setPlanDraft(null);
    setLessonChoices({});
    setView({ kind: "today" });
    setTab("today");
  }

  function completeOnboarding(
    nextProfile: LearnerProfile,
    savedSkills: SavedSkillInput[],
  ) {
    setProfile(nextProfile);
    setSkillLibrary((current) => upsertSavedSkills(current, savedSkills));
    setView({ kind: "today" });
    setTab("today");
  }

  function createPlan() {
    setView({ kind: "builder", fresh: true });
  }

  function importPlan() {
    setView({ kind: "paste" });
  }

  function replacePlan() {
    setView({ kind: "builder", fresh: true });
  }

  function cancelBuilder() {
    setView({ kind: "today" });
  }

  function resetProgress() {
    setProgress(() => emptyProgress());
    setLessonChoices({});
  }

  function updateSkillLibrary(skills: SavedSkill[]) {
    setSkillLibrary(skills);
  }

  if (!ready) {
    return <p className="py-10 text-center text-[15px] text-muted">Loading…</p>;
  }

  if (!profile) {
    return (
      <OnboardingWizard
        initialProfile={null}
        onComplete={completeOnboarding}
      />
    );
  }

  const fullScreen = view.kind === "paste" || view.kind === "builder";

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
        </div>
      </header>

      <main className="app-main flex-1">
        {view.kind === "paste" ? (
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
            savedSkills={skillLibrary}
            draft={planDraft}
            onPlan={applyPlan}
            onProfile={setProfile}
            onDraft={setPlanDraft}
            onBack={cancelBuilder}
          />
        ) : tab === "today" ? (
          <MobileTodayScreen
            plan={plan}
            progress={progress}
            chosenTaskId={current ? lessonChoices[current.id] : undefined}
            error={actionError}
            onChoose={chooseTask}
            onComplete={completeDirect}
            onCreatePlan={createPlan}
            onImportPlan={importPlan}
          />
        ) : tab === "plan" ? (
          <div className="flex flex-col gap-4">
            {planDraft && (
              <button onClick={createPlan} className="push-btn w-full">
                Continue plan draft
              </button>
            )}
            {plan ? (
              <MobilePlanScreen
                plan={plan}
                progress={progress}
                onCreatePlan={createPlan}
                onImportPlan={importPlan}
                onReplacePlan={replacePlan}
              />
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <h2 className="font-display text-[20px] font-bold text-heading">Your plan</h2>
                  <p className="mt-1 text-[14px] text-muted">No plan yet.</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button onClick={createPlan} className="push-btn w-full">
                    Create a plan
                  </button>
                  <button onClick={importPlan} className="push-btn push-btn-white w-full">
                    Import a plan
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : tab === "progress" ? (
          <ProgressScreen progress={progress} />
        ) : (
          <MobileSettingsScreen
            profile={profile}
            skillLibrary={skillLibrary}
            onSkillLibrary={updateSkillLibrary}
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
              All lessons done
            </h2>
            <p className="mt-2 text-[15px] text-muted">
              {celebration.title} · {celebration.lessons} lessons · {celebration.xp} XP
            </p>
            <button
              onClick={() => {
                setCelebration(null);
                createPlan();
              }}
              className="push-btn mt-5 w-full"
            >
              Create a plan
            </button>
            <button
              onClick={() => {
                setCelebration(null);
                importPlan();
              }}
              className="push-btn push-btn-white mt-2 w-full"
            >
              Import a plan
            </button>
            <button
              onClick={() => setCelebration(null)}
              className="text-btn mt-3 self-center"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
