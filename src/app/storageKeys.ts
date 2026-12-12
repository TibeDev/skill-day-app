export const STORAGE_VERSION = "3";

export const STORAGE_KEYS = {
  schemaVersion: "schemaVersion",
  profile: "profile",
  plan: "plan",
  ai: "settings.ai",
  config: "settings.blockConfig",
  progress: "progress",
  evaluations: "evaluations",
  deviceId: "device.id",
  pairing: "pairing",
  nonces: "completion.nonces",
  todayChoices: "todayChoices",
} as const;
