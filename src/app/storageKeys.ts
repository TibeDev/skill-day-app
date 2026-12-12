export const STORAGE_VERSION = "3";

export const STORAGE_KEYS = {
  schemaVersion: "schemaVersion",
  profile: "profile",
  plan: "plan",
  ai: "settings.ai",
  config: "settings.blockConfig",
  progress: "progress",
  todayChoices: "todayChoices",
} as const;
