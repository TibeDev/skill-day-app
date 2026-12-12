import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.skillday.app",
  appName: "Skill Day",
  webDir: "dist",
  android: {
    allowMixedContent: true,
  },
};

export default config;
