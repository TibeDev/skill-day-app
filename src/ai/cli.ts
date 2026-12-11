import { invoke } from "@tauri-apps/api/core";
import type { AiSettings } from "../domain/schemas";
import type { AiProvider } from "./types";

export function isCliConfigured(settings: AiSettings): boolean {
  return Boolean(settings.acpCommand?.trim());
}

export function createCliProvider(settings: AiSettings): AiProvider {
  const command = settings.acpCommand?.trim();
  if (!command) {
    throw new Error("No local CLI command configured");
  }
  const args = settings.acpArgs ?? [];

  return {
    async complete(messages) {
      const prompt = messages
        .map((message) => `[${message.role}]\n${message.content}`)
        .join("\n\n");
      const response = await invoke<{ content: string }>("ai_cli", {
        request: { command, args, prompt },
      });
      return response.content;
    },
  };
}
