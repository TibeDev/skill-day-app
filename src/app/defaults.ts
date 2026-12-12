import type { AiSettings, BlockConfig } from "../domain/schemas";

export const DEFAULT_CONFIG: BlockConfig = {
  enabled: true,
  deadlineTime: "19:00",
  screenTimeLimitMinutes: 120,
  blockedPackages: ["com.instagram.android", "com.zhiliaoapp.musically"],
};

export const DEFAULT_AI: AiSettings = {
  mode: "api",
  provider: "openai",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
  acpCommand: "opencode",
  acpArgs: ["run"],
};
