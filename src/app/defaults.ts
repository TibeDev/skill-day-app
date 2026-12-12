import type { BlockConfig } from "../domain/schemas";

export const DEFAULT_CONFIG: BlockConfig = {
  enabled: true,
  deadlineTime: "19:00",
  screenTimeLimitMinutes: 120,
  blockedPackages: ["com.instagram.android", "com.zhiliaoapp.musically"],
};
