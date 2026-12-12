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
    <section className="card">
      <h2 className="font-display text-[20px] font-bold text-heading">AI provider</h2>
      <p className="mt-1 text-[14px] text-muted">The key goes to the OS keychain, never app storage.</p>

      <label className="mt-4 block text-[14px] font-semibold text-heading">
        Mode
        <select
          value={aiSettings.mode}
          onChange={(event) =>
            onChange({ ...aiSettings, mode: event.target.value as AiSettings["mode"] })
          }
          className="field mt-1"
        >
          <option value="api">API key (desktop)</option>
          <option value="acp">Local CLI agent (desktop)</option>
          <option value="manual">Manual paste (anywhere)</option>
        </select>
      </label>

      {aiSettings.mode === "api" && (
        <>
          <label className="mt-3 block text-[14px] font-semibold text-heading">
            Provider
            <select
              value={providerId}
              onChange={(event) => pickProvider(event.target.value)}
              className="field mt-1"
            >
              {PROVIDER_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-3 block text-[14px] font-semibold text-heading">
            Base URL
            <input
              value={aiSettings.baseUrl ?? ""}
              onChange={(event) => onChange({ ...aiSettings, baseUrl: event.target.value })}
              placeholder="https://api.openai.com/v1"
              className="field mt-1"
            />
          </label>

          <label className="mt-3 block text-[14px] font-semibold text-heading">
            Model
            <input
              value={aiSettings.model ?? ""}
              onChange={(event) => onChange({ ...aiSettings, model: event.target.value })}
              placeholder="gpt-4o-mini"
              className="field mt-1"
            />
          </label>

          {platform.kind === "tauri" && needsKey && (
            <div className="mt-4 border-t-2 border-line pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-heading">API key</h3>
                <span className="text-[13px] text-muted">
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
                  className="field flex-1"
                />
                <button
                  onClick={saveKey}
                  disabled={keyBusy || !keyInput.trim()}
                  className="push-btn push-btn-sm push-btn-green shrink-0"
                >
                  Save
                </button>
              </div>
              {keyStatus === "saved" && (
                <button
                  onClick={removeKey}
                  disabled={keyBusy}
                  className="text-btn mt-2 text-coral-ink"
                >
                  Remove saved key
                </button>
              )}
              {keyError && <p className="mt-2 text-[14px] font-semibold text-coral-ink">{keyError}</p>}
            </div>
          )}
        </>
      )}

      {aiSettings.mode === "acp" && (
        <div className="mt-4 border-t-2 border-line pt-4">
          <label className="block text-[14px] font-semibold text-heading">
            Command
            <input
              value={aiSettings.acpCommand ?? ""}
              onChange={(event) => onChange({ ...aiSettings, acpCommand: event.target.value })}
              placeholder="opencode"
              className="field mt-1"
            />
          </label>
          <label className="mt-3 block text-[14px] font-semibold text-heading">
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
              className="field mt-1"
            />
          </label>
          <p className="mt-2 text-[13px] text-muted">
            The prompt is appended last. 180s timeout. Examples: opencode / run; claude / -p.
          </p>
        </div>
      )}

      {aiSettings.mode === "manual" && (
        <p className="mt-4 text-[14px] text-muted">
          Copy a generated prompt into any chat model, then paste its JSON reply back.
        </p>
      )}

      {platform.kind !== "tauri" && aiSettings.mode !== "manual" && (
        <p className="mt-4 text-[14px] text-muted">
          API and CLI calls run in the desktop app only. Use manual paste here.
        </p>
      )}
    </section>
  );
}
