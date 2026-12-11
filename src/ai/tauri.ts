import { invoke } from "@tauri-apps/api/core";
import type { AiSettings } from "../domain/schemas";
import type { AiProvider } from "./types";

export function isApiConfigured(settings: AiSettings): boolean {
  return Boolean(settings.baseUrl?.trim() && settings.model?.trim());
}

export function createTauriProvider(settings: AiSettings): AiProvider {
  return {
    async complete(messages) {
      const response = await invoke<{ content: string }>("ai_chat", {
        request: {
          provider: settings.provider ?? "custom",
          baseUrl: settings.baseUrl,
          model: settings.model,
          messages,
        },
      });
      return response.content;
    },
  };
}

export async function saveApiKey(provider: string, key: string): Promise<void> {
  await invoke("ai_set_key", { provider, key });
}

export async function hasApiKey(provider: string): Promise<boolean> {
  return invoke<boolean>("ai_has_key", { provider });
}

export async function deleteApiKey(provider: string): Promise<void> {
  await invoke("ai_delete_key", { provider });
}
