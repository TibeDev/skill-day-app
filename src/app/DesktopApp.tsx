import { useEffect, useState } from "react";
import {
  aiSettingsSchema,
  evaluationSchema,
  learnerProfileSchema,
} from "../domain/schemas";
import type {
  AiSettings,
  Evaluation,
  LearnerProfile,
  LearningPlan,
} from "../domain/schemas";
import { emptyProgress } from "../domain/xp";
import type { Progress } from "../domain/schemas";
import { parseLearningPlan } from "../domain/plan";
import { platform } from "../platform";
import { DEFAULT_AI } from "./defaults";
import { migrateStorage } from "./migrations";
import { STORAGE_KEYS } from "./storageKeys";
import { parseOrDefault } from "./parse";
import { OnboardingWizard } from "../features/desktop/onboarding/OnboardingWizard";
import { PlanScreen } from "../features/desktop/plan/PlanScreen";
import { ReviewScreen } from "../features/desktop/review/ReviewScreen";
import { LinkDesktopScreen } from "../features/desktop/link/LinkDesktopScreen";
import { DesktopSettingsScreen } from "../features/desktop/settings/DesktopSettingsScreen";
import { Book, Check, Gear, Gem } from "../features/shared/Icon";

type Tab = "plan" | "review" | "link" | "settings";

const EMPTY_PROGRESS: Progress = emptyProgress();

const TABS = [
  ["plan", "Plan", Book],
  ["review", "Review", Check],
  ["link", "Link", Gem],
  ["settings", "Settings", Gear],
] as const;

export function DesktopApp() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("plan");
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [plan, setPlan] = useState<LearningPlan | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [deviceId, setDeviceId] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await migrateStorage(platform.storage);
      const [profileRaw, planRaw, aiRaw, evalRaw, deviceRaw] = await Promise.all([
        platform.storage.get(STORAGE_KEYS.profile),
        platform.storage.get(STORAGE_KEYS.plan),
        platform.storage.get(STORAGE_KEYS.ai),
        platform.storage.get(STORAGE_KEYS.evaluations),
        platform.storage.get(STORAGE_KEYS.deviceId),
      ]);
      if (cancelled) return;
      setProfile(parseOrDefault<LearnerProfile | null>(profileRaw, learnerProfileSchema.parse, null));
      setPlan(parseOrDefault<LearningPlan | null>(planRaw, parseLearningPlan, null));
      setAiSettings(parseOrDefault<AiSettings>(aiRaw, aiSettingsSchema.parse, DEFAULT_AI));
      setEvaluations(
        parseOrDefault<Evaluation[]>(evalRaw, evaluationSchema.array().parse, []),
      );
      const id = deviceRaw ?? crypto.randomUUID();
      setDeviceId(id);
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
    void platform.storage.set(STORAGE_KEYS.ai, JSON.stringify(aiSettings));
  }, [aiSettings, ready]);

  useEffect(() => {
    if (!ready) return;
    void platform.storage.set(STORAGE_KEYS.evaluations, JSON.stringify(evaluations));
  }, [evaluations, ready]);

  async function resetSetup() {
    await Promise.all([
      platform.storage.remove(STORAGE_KEYS.profile),
      platform.storage.remove(STORAGE_KEYS.plan),
      platform.storage.remove(STORAGE_KEYS.evaluations),
    ]);
    setProfile(null);
    setPlan(null);
    setEvaluations([]);
    setTab("plan");
  }

  const onboarding = !profile || !profile.onboardingCompletedAt;

  if (!ready) {
    return <p className="py-10 text-center text-[15px] text-muted">Loading…</p>;
  }

  if (onboarding) {
    return (
      <OnboardingWizard
        initialProfile={profile}
        initialSettings={aiSettings}
        onComplete={(nextProfile, nextSettings) => {
          setProfile(nextProfile);
          setAiSettings(nextSettings);
        }}
      />
    );
  }

  const activeIndex = TABS.findIndex(([key]) => key === tab);

  return (
    <div className="flex min-h-dvh bg-transparent">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r-2 border-line bg-paper py-5 md:flex">
        <h1 className="px-5 pb-5 font-display text-[28px] leading-none font-bold text-leaf">Skill Day</h1>
        <nav className="flex flex-col">
          {TABS.map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                aria-current={active ? "page" : undefined}
                className={`nav-item ${active ? "nav-item-active" : ""}`}
              >
                <Icon size={22} />
                {label}
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header sticky top-0 z-10 flex items-center border-b-2 border-line bg-paper pb-3 md:hidden">
          <h1 className="font-display text-[24px] leading-none font-bold text-leaf">Skill Day</h1>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-28 md:px-6 md:py-8">
          {tab === "plan" ? (
            <PlanScreen profile={profile} plan={plan} aiSettings={aiSettings} onPlan={setPlan} />
          ) : tab === "review" ? (
            plan ? (
              <ReviewScreen
                plan={plan}
                progress={EMPTY_PROGRESS}
                aiSettings={aiSettings}
                evaluations={evaluations}
                onEvaluation={(evaluation) =>
                  setEvaluations((current) => [evaluation, ...current].slice(0, 100))
                }
              />
            ) : (
              <section className="card">
                <h2 className="font-display text-[20px] font-bold text-heading">No plan yet</h2>
                <p className="mt-1 text-[15px] text-muted">Generate a plan in the Plan tab first.</p>
              </section>
            )
          ) : tab === "link" ? (
            <LinkDesktopScreen profile={profile} plan={plan} deviceId={deviceId} />
          ) : (
            <DesktopSettingsScreen
              profile={profile}
              plan={plan}
              aiSettings={aiSettings}
              onAiChange={setAiSettings}
              onReset={resetSetup}
            />
          )}
        </main>
      </div>

      <nav className="app-tabbar fixed bottom-0 left-1/2 z-10 w-full max-w-3xl -translate-x-1/2 border-t-2 border-line bg-paper pt-2 md:hidden">
        <div className="relative flex w-full">
          <div
            aria-hidden
            className="tabbar-pill absolute inset-y-0 left-0 w-1/4 rounded-2xl bg-selected"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          />
          {TABS.map(([key, label, Icon]) => {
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
    </div>
  );
}
