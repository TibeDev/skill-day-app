export const STORAGE_VERSION = "4";

export const STORAGE_KEYS = {
  schemaVersion: "schemaVersion",
  profile: "profile",
  plan: "plan",
  ai: "settings.ai",
  progress: "progress",
  lessonChoices: "lessonChoices",
  skillLibrary: "skillLibrary",
  planDraft: "planDraft",
} as const;

export const RETIRED_STORAGE_KEYS = {
  config: "settings.blockConfig",
  todayChoices: "todayChoices",
} as const;
