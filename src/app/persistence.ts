import { useEffect, useState } from "react";
import {
  learnerProfileSchema,
  planDraftSchema,
  progressSchema,
  savedSkillSchema,
} from "../domain/schemas";
import type {
  LearnerProfile,
  LearningPlan,
  PlanDraft,
  Progress,
  SavedSkill,
} from "../domain/schemas";
import { z } from "zod";
import { emptyProgress } from "../domain/xp";
import { parseLearningPlan } from "../domain/plan";
import { platform } from "../platform";
import { migrateStorage } from "./migrations";
import { parseOrDefault } from "./parse";
import { STORAGE_KEYS } from "./storageKeys";

export type AppState = {
  profile: LearnerProfile | null;
  plan: LearningPlan | null;
  progress: Progress;
  skillLibrary: SavedSkill[];
  lessonChoices: Record<string, string>;
  planDraft: PlanDraft | null;
};

type Setter<T> = (value: T | ((current: T) => T)) => void;
type AppSetters = {
  [K in keyof AppState as `set${Capitalize<K>}`]: Setter<AppState[K]>;
};

const DEFAULT_STATE: AppState = {
  profile: null,
  plan: null,
  progress: emptyProgress(),
  skillLibrary: [],
  lessonChoices: {},
  planDraft: null,
};

const skillLibrarySchema = z.array(savedSkillSchema);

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
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<AppState>(DEFAULT_STATE);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await migrateStorage(platform.storage);
      const [profileRaw, planRaw, progressRaw, skillsRaw, choicesRaw, draftRaw] =
        await Promise.all([
          platform.storage.get(STORAGE_KEYS.profile),
          platform.storage.get(STORAGE_KEYS.plan),
          platform.storage.get(STORAGE_KEYS.progress),
          platform.storage.get(STORAGE_KEYS.skillLibrary),
          platform.storage.get(STORAGE_KEYS.lessonChoices),
          platform.storage.get(STORAGE_KEYS.planDraft),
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
        skillLibrary: parseOrDefault<SavedSkill[]>(
          skillsRaw,
          skillLibrarySchema.parse,
          [],
        ),
        lessonChoices: parseOrDefault<Record<string, string>>(
          choicesRaw,
          parseChoices,
          {},
        ),
        planDraft: parseOrDefault<PlanDraft | null>(
          draftRaw,
          planDraftSchema.parse,
          null,
        ),
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !dirty) return;
    void Promise.all([
      platform.storage.set(STORAGE_KEYS.profile, JSON.stringify(state.profile)),
      platform.storage.set(STORAGE_KEYS.plan, JSON.stringify(state.plan)),
      platform.storage.set(STORAGE_KEYS.progress, JSON.stringify(state.progress)),
      platform.storage.set(
        STORAGE_KEYS.skillLibrary,
        JSON.stringify(state.skillLibrary),
      ),
      platform.storage.set(
        STORAGE_KEYS.lessonChoices,
        JSON.stringify(state.lessonChoices),
      ),
      platform.storage.set(STORAGE_KEYS.planDraft, JSON.stringify(state.planDraft)),
    ]);
  }, [state, ready, dirty]);

  function setKey<K extends keyof AppState>(key: K): Setter<AppState[K]> {
    return (value) => {
      setDirty(true);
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
    setSkillLibrary: setKey("skillLibrary"),
    setLessonChoices: setKey("lessonChoices"),
    setPlanDraft: setKey("planDraft"),
  };
}
