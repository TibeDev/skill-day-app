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
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-semibold">Link desktop</h2>
        <p className="mt-1 text-sm text-slate-600">
          The phone only shows and tracks the plan. Generate the plan on desktop, then scan one QR on the
          same Wi-Fi.
        </p>
        {onCancel && (
          <button onClick={onCancel} className="mt-2 text-sm font-medium text-slate-500">
            Back to settings
          </button>
        )}

        {platform.kind !== "web" && (
          <button
            onClick={() => void scan()}
            disabled={busy}
            className="mt-4 min-h-12 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
          >
            Scan sync QR
          </button>
        )}
        {qr && (
          <button
            onClick={() => void fetchPackage(qr)}
            disabled={busy}
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
          >
            Try again
          </button>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-800">Paste sync QR</h3>
        <textarea
          value={qrPaste}
          onChange={(event) => setQrPaste(event.target.value)}
          rows={4}
          placeholder='{"type":"sync","deviceId":"…","publicKey":"…","url":"…","issuedAt":0}'
          className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
        />
        <button
          onClick={() => acceptQr(qrPaste)}
          disabled={!qrPaste.trim() || busy}
          className="mt-2 min-h-11 w-full rounded-xl bg-indigo-600 px-4 font-semibold text-white disabled:opacity-50"
        >
          Use QR payload
        </button>
      </section>

      {qr && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-800">Paste package response</h3>
          <p className="mt-1 text-xs text-slate-500">
            Use this only when the Wi-Fi fetch fails. It still must match the QR key and signature.
          </p>
          <textarea
            value={responsePaste}
            onChange={(event) => setResponsePaste(event.target.value)}
            rows={6}
            placeholder='{"package":"…","signature":"…","publicKey":"…"}'
            className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
          />
          <button
            onClick={() => void fetchPackage(qr, responsePaste)}
            disabled={!responsePaste.trim() || busy}
            className="mt-2 min-h-11 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
          >
            Verify pasted package
          </button>
        </section>
      )}

      {busy && <p className="text-sm text-indigo-800">Fetching and verifying the signed package…</p>}
      {error && (
        <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          <p>{error}</p>
          <p className="mt-1 text-xs">
            Keep the desktop QR open, confirm both devices are on the same Wi-Fi, then try again.
          </p>
        </div>
      )}
    </div>
  );
}
