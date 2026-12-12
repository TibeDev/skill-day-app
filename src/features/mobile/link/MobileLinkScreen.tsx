import { useState } from "react";
import type { SyncPayload } from "../../../domain/qr";
import { parseSyncPayload, verifySyncResponse } from "../../../domain/qr";
import type { SyncPackage } from "../../../domain/schemas";
import { platform } from "../../../platform";
import { scanQrCode } from "../../../platform/scan";

export function MobileLinkScreen({
  onLinked,
  onCancel,
}: {
  onLinked: (pkg: SyncPackage, qr: SyncPayload) => void;
  onCancel?: () => void;
}) {
  const [qr, setQr] = useState<SyncPayload | null>(null);
  const [qrPaste, setQrPaste] = useState("");
  const [responsePaste, setResponsePaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPaste, setShowPaste] = useState(platform.kind === "web");

  async function fetchPackage(payload: SyncPayload, responseText?: string) {
    setBusy(true);
    setError("");
    try {
      let text = responseText;
      if (!text) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 10_000);
        try {
          const response = await fetch(payload.url, { signal: controller.signal });
          if (!response.ok) throw new Error(`Desktop returned ${response.status}.`);
          text = await response.text();
        } finally {
          window.clearTimeout(timer);
        }
      }
      const pkg = await verifySyncResponse(text, payload.publicKey);
      onLinked(pkg, payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function acceptQr(raw: string) {
    setError("");
    try {
      const payload = parseSyncPayload(raw);
      setQr(payload);
      void fetchPackage(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function scan() {
    setBusy(true);
    setError("");
    try {
      acceptQr(await scanQrCode());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="card">
        <h2 className="font-display text-[22px] leading-tight font-bold text-heading">Link desktop</h2>
        <p className="mt-1 text-[15px] text-muted">
          Generate the plan on desktop, then scan the QR on the same Wi-Fi.
        </p>
        {onCancel && (
          <button onClick={onCancel} className="text-btn mt-2">
            Back to settings
          </button>
        )}

        {platform.kind !== "web" && (
          <button
            onClick={() => void scan()}
            disabled={busy}
            className="push-btn push-btn-blue mt-4 w-full"
          >
            Scan QR
          </button>
        )}
        {qr && (
          <button
            onClick={() => void fetchPackage(qr)}
            disabled={busy}
            className="text-btn mt-3"
          >
            Try again
          </button>
        )}
        {platform.kind !== "web" && (
          <button
            onClick={() => setShowPaste((current) => !current)}
            className="text-btn mt-3"
          >
            {showPaste ? "Hide paste" : "Paste code instead"}
          </button>
        )}
      </section>

      {showPaste && (
        <section className="pop-in card">
          <h3 className="font-display text-[18px] font-bold text-heading">Paste sync QR</h3>
          <textarea
            value={qrPaste}
            onChange={(event) => setQrPaste(event.target.value)}
            rows={4}
            placeholder='{"type":"sync","deviceId":"…","publicKey":"…","url":"…","issuedAt":0}'
            className="field mt-2 font-mono text-[13px]"
          />
          <button
            onClick={() => acceptQr(qrPaste)}
            disabled={!qrPaste.trim() || busy}
            className="push-btn push-btn-green mt-3 w-full"
          >
            Use QR payload
          </button>
        </section>
      )}

      {qr && (
        <section className="pop-in card">
          <h3 className="font-display text-[18px] font-bold text-heading">Paste package response</h3>
          <p className="mt-1 text-[13px] text-muted">Use when Wi-Fi fetch fails. Signature still applies.</p>
          <textarea
            value={responsePaste}
            onChange={(event) => setResponsePaste(event.target.value)}
            rows={6}
            placeholder='{"package":"…","signature":"…","publicKey":"…"}'
            className="field mt-2 font-mono text-[13px]"
          />
          <button
            onClick={() => void fetchPackage(qr, responsePaste)}
            disabled={!responsePaste.trim() || busy}
            className="push-btn push-btn-white mt-3 w-full"
          >
            Verify pasted package
          </button>
        </section>
      )}

      {busy && <p className="text-[14px] font-semibold text-selected-ink">Fetching and verifying…</p>}
      {error && (
        <div className="banner banner-incorrect p-3">
          <p className="text-[15px] font-semibold">{error}</p>
          <p className="mt-1 text-[13px]">Keep the desktop QR open and use the same Wi-Fi.</p>
        </div>
      )}
    </div>
  );
}
