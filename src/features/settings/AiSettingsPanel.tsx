import { useEffect, useState } from "react";
import type { AiSettings } from "../../domain/schemas";
import { PROVIDER_PRESETS, presetFor, deleteApiKey, hasApiKey, saveApiKey } from "../../ai";
import { platform } from "../../platform";

type Props = {
  aiSettings: AiSettings;
  onChange: (settings: AiSettings) => void;
};

export function AiSettingsPanel({ aiSettings, onChange }: Props) {
  const [keyInput, setKeyInput] = useState("");
  const [keyStatus, setKeyStatus] = useState<"unknown" | "saved" | "missing">("unknown");
  const [keyError, setKeyError] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);

  const providerId = aiSettings.provider ?? "openai";
  const preset = presetFor(providerId);
  const needsKey = preset?.needsKey ?? true;

  useEffect(() => {
    if (platform.kind !== "tauri") return;
    let active = true;
    setKeyStatus("unknown");
    void hasApiKey(providerId)
      .then((saved) => {
        if (active) setKeyStatus(saved ? "saved" : "missing");
      })
      .catch(() => {
        if (active) setKeyStatus("missing");
      });
    return () => {
      active = false;
    };
  }, [providerId]);

  function pickProvider(id: string) {
    const next = presetFor(id);
    onChange({
      ...aiSettings,
      provider: id,
      baseUrl: next?.baseUrl ?? aiSettings.baseUrl,
      model: next?.model ?? aiSettings.model,
    });
    setKeyInput("");
    setKeyError("");
  }

  async function saveKey() {
    const key = keyInput.trim();
    if (!key) return;
    setKeyBusy(true);
    setKeyError("");
    try {
      await saveApiKey(providerId, key);
      setKeyInput("");
      setKeyStatus("saved");
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setKeyBusy(false);
    }
  }

  async function removeKey() {
    setKeyBusy(true);
    setKeyError("");
    try {
      await deleteApiKey(providerId);
      setKeyStatus("missing");
    } catch (cause) {
      setKeyError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setKeyBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">AI provider</h2>
      <p className="mt-1 text-sm text-slate-600">
        Bring your own key. The key goes to the OS keychain, never app storage.
      </p>

      <label className="mt-4 block text-sm font-medium text-slate-700">
        Mode
        <select
          value={aiSettings.mode}
          onChange={(event) =>
            onChange({ ...aiSettings, mode: event.target.value as AiSettings["mode"] })
          }
          className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
        >
          <option value="api">API key (desktop)</option>
          <option value="acp">Local CLI agent (desktop)</option>
          <option value="manual">Manual paste (anywhere)</option>
        </select>
      </label>

      {aiSettings.mode === "api" && (
        <>
          <label className="mt-3 block text-sm font-medium text-slate-700">
            Provider
            <select
              value={providerId}
              onChange={(event) => pickProvider(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              {PROVIDER_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 block text-sm font-medium text-slate-700">
            Base URL
            <input
              value={aiSettings.baseUrl ?? ""}
              onChange={(event) => onChange({ ...aiSettings, baseUrl: event.target.value })}
              placeholder="https://api.openai.com/v1"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>

          <label className="mt-3 block text-sm font-medium text-slate-700">
            Model
            <input
              value={aiSettings.model ?? ""}
              onChange={(event) => onChange({ ...aiSettings, model: event.target.value })}
              placeholder="gpt-4o-mini"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>

          {platform.kind === "tauri" && needsKey && (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">API key</h3>
                <span className="text-xs font-medium text-slate-500">
                  {keyStatus === "saved"
                    ? "Saved in keychain"
                    : keyStatus === "missing"
                      ? "No key saved"
                      : "Checking…"}
                </span>
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="password"
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value)}
                  placeholder="Paste API key"
                  className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-base"
                />
                <button
                  onClick={saveKey}
                  disabled={keyBusy || !keyInput.trim()}
                  className="min-h-11 rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
                >
                  Save
                </button>
              </div>
              {keyStatus === "saved" && (
                <button
                  onClick={removeKey}
                  disabled={keyBusy}
                  className="mt-2 text-sm font-medium text-rose-700"
                >
                  Remove saved key
                </button>
              )}
              {keyError && <p className="mt-2 text-sm text-rose-700">{keyError}</p>}
            </div>
          )}
        </>
      )}

      {aiSettings.mode === "acp" && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          <label className="block text-sm font-medium text-slate-700">
            Command
            <input
              value={aiSettings.acpCommand ?? ""}
              onChange={(event) => onChange({ ...aiSettings, acpCommand: event.target.value })}
              placeholder="opencode"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <label className="mt-3 block text-sm font-medium text-slate-700">
            Arguments
            <input
              value={(aiSettings.acpArgs ?? []).join(" ")}
              onChange={(event) =>
                onChange({
                  ...aiSettings,
                  acpArgs: event.target.value.split(/\s+/).filter(Boolean),
                })
              }
              placeholder="run"
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <p className="mt-2 text-xs text-slate-500">
            The prompt is appended as the last argument. Runs in a temp folder with a 180s timeout.
            Examples: opencode / run; claude / -p; codex / exec.
          </p>
        </div>
      )}

      {aiSettings.mode === "manual" && (
        <p className="mt-4 text-sm text-slate-600">
          Copy a generated prompt into any chat model, then paste its JSON reply back.
        </p>
      )}

      {platform.kind !== "tauri" && aiSettings.mode !== "manual" && (
        <p className="mt-4 text-sm text-slate-600">
          API and CLI calls run in the desktop app only. Use manual paste here.
        </p>
      )}

    </section>
  );
}
