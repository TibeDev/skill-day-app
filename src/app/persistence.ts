import { useEffect, useState } from "react";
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
import { parseLearningPlan } from "../domain/plan";
import { platform } from "../platform";
import { DEFAULT_CONFIG } from "./defaults";
import { migrateStorage } from "./migrations";
import { parseOrDefault } from "./parse";
import { STORAGE_KEYS } from "./storageKeys";

export type AppState = {
  profile: LearnerProfile | null;
  plan: LearningPlan | null;
  progress: Progress;
  config: BlockConfig;
  todayChoices: Record<string, string>;
};

type Setter<T> = (value: T | ((current: T) => T)) => void;
type AppSetters = {
  [K in keyof AppState as `set${Capitalize<K>}`]: Setter<AppState[K]>;
};

const DEFAULT_STATE: AppState = {
  profile: null,
  plan: null,
  progress: emptyProgress(),
  config: DEFAULT_CONFIG,
  todayChoices: {},
};

function parseChoices(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected choice map");
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

export function usePersistedAppState(): { ready: boolean } & AppState & AppSetters {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<AppState>(DEFAULT_STATE);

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
      setState({
        profile: parseOrDefault<LearnerProfile | null>(
          profileRaw,
          learnerProfileSchema.parse,
          null,
        ),
        plan: parseOrDefault<LearningPlan | null>(planRaw, parseLearningPlan, null),
        progress: parseOrDefault<Progress>(
          progressRaw,
          progressSchema.parse,
          emptyProgress(),
        ),
        config: parseOrDefault<BlockConfig>(
          configRaw,
          blockConfigSchema.parse,
          DEFAULT_CONFIG,
        ),
        todayChoices: parseOrDefault<Record<string, string>>(
          choicesRaw,
          parseChoices,
          {},
        ),
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void Promise.all([
      platform.storage.set(STORAGE_KEYS.profile, JSON.stringify(state.profile)),
      platform.storage.set(STORAGE_KEYS.plan, JSON.stringify(state.plan)),
      platform.storage.set(STORAGE_KEYS.progress, JSON.stringify(state.progress)),
      platform.storage.set(STORAGE_KEYS.config, JSON.stringify(state.config)),
      platform.storage.set(
        STORAGE_KEYS.todayChoices,
        JSON.stringify(state.todayChoices),
      ),
    ]);
  }, [state, ready]);

  function setKey<K extends keyof AppState>(key: K): Setter<AppState[K]> {
    return (value) => {
      setState((current) => ({
        ...current,
        [key]:
          typeof value === "function"
            ? (value as (current: AppState[K]) => AppState[K])(current[key])
            : value,
      }));
    };
  }

  return {
    ready,
    ...state,
    setProfile: setKey("profile"),
    setPlan: setKey("plan"),
    setProgress: setKey("progress"),
    setConfig: setKey("config"),
    setTodayChoices: setKey("todayChoices"),
  };
}
