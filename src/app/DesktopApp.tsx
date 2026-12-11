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
import { DesktopLearnScreen } from "../features/desktop/learn/DesktopLearnScreen";
import { LinkDesktopScreen } from "../features/desktop/link/LinkDesktopScreen";
import { DesktopSettingsScreen } from "../features/desktop/settings/DesktopSettingsScreen";

type Tab = "plan" | "learn" | "link" | "settings";

const EMPTY_PROGRESS: Progress = emptyProgress();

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

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="app-header sticky top-0 z-10 border-b border-slate-200 bg-slate-50/90 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold">Skill Day Desktop</h1>
          {profile?.displayName ? (
            <span className="text-sm text-slate-500">{profile.displayName}</span>
          ) : null}
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-24">
        {!ready ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
        ) : onboarding ? (
          <OnboardingWizard
            initialProfile={profile}
            initialSettings={aiSettings}
            onComplete={(nextProfile, nextSettings) => {
              setProfile(nextProfile);
              setAiSettings(nextSettings);
            }}
          />
        ) : tab === "plan" ? (
          <PlanScreen profile={profile} plan={plan} aiSettings={aiSettings} onPlan={setPlan} />
        ) : tab === "learn" ? (
          plan ? (
            <DesktopLearnScreen
              plan={plan}
              progress={EMPTY_PROGRESS}
              aiSettings={aiSettings}
              evaluations={evaluations}
              onEvaluation={(evaluation) =>
                setEvaluations((current) => [evaluation, ...current].slice(0, 100))
              }
            />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold">No plan yet</h2>
              <p className="mt-1 text-sm text-slate-600">Generate a plan in the Plan tab first.</p>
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

      {!onboarding && (
        <nav className="app-tabbar fixed bottom-0 left-1/2 z-10 flex w-full max-w-3xl -translate-x-1/2 gap-1 border-t border-slate-200 bg-white/95 pt-2 backdrop-blur">
          {(
            [
              ["plan", "Plan"],
              ["learn", "Learn"],
              ["link", "Link"],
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
