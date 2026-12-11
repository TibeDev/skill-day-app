import { useEffect, useState } from "react";
import { BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import type { DailyTask, Pairing } from "../../domain/schemas";
import type { CompletePayload } from "../../domain/qr";
import {
  createPairPayload,
  createTaskPayload,
  parsePairPayload,
  parseSignedComplete,
  parseTaskPayload,
  verifyCompletion,
} from "../../domain/qr";
import { platform } from "../../platform";
import {
  fetchQrIdentity,
  rotateQrIdentity,
  signCompletion,
  type QrIdentity,
} from "../../platform/qr-tauri";
import { QrImage } from "./QrImage";

type Props = {
  deviceId: string;
  pairing: Pairing | null;
  onPairing: (pairing: Pairing) => void;
  task: DailyTask | null;
  usedNonces: string[];
  onCompletion: (payload: CompletePayload) => void;
  onTask: (task: DailyTask) => void;
};

async function scanRaw(): Promise<string> {
  const result = await BarcodeScanner.scan();
  const raw = result.barcodes[0]?.rawValue ?? result.barcodes[0]?.displayValue;
  if (!raw) throw new Error("No QR code found.");
  return raw;
}

export function PairScreen({
  deviceId,
  pairing,
  onPairing,
  task,
  usedNonces,
  onCompletion,
  onTask,
}: Props) {
  const [identity, setIdentity] = useState<QrIdentity | null>(null);
  const [manual, setManual] = useState("");
  const [taskManual, setTaskManual] = useState("");
  const [completionManual, setCompletionManual] = useState("");
  const [taskQr, setTaskQr] = useState("");
  const [completion, setCompletion] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const isDesktop = platform.kind === "tauri";
  const isPhone = platform.kind === "capacitor";

  useEffect(() => {
    if (!isDesktop) return;
    void fetchQrIdentity()
      .then(setIdentity)
      .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, [isDesktop]);

  const pairPayload = identity
    ? JSON.stringify(createPairPayload(deviceId, identity.publicKey))
    : "";

  async function rotate() {
    setBusy(true);
    setError("");
    try {
      setIdentity(await rotateQrIdentity());
      setNotice("New key created. Re-pair every phone. Old completion QRs no longer verify.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function acceptPair(raw: string) {
    const payload = parsePairPayload(raw);
    onPairing({
      deviceId: payload.deviceId,
      publicKeyPem: payload.publicKey,
      pairedAt: new Date().toISOString(),
    });
    setManual("");
    setNotice("Paired with desktop.");
    setError("");
  }

  async function scanPairing() {
    setBusy(true);
    setError("");
    try {
      acceptPair(await scanRaw());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function showTaskQr() {
    if (!task) return;
    setTaskQr(JSON.stringify(createTaskPayload(task)));
    setNotice("Task QR ready. Scan it on the phone.");
  }

  function acceptTask(raw: string) {
    const payload = parseTaskPayload(raw);
    onTask(payload.task);
    setTaskManual("");
    setNotice("Today's task loaded from desktop.");
    setError("");
  }

  async function scanTask() {
    setBusy(true);
    setError("");
    try {
      acceptTask(await scanRaw());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function sign() {
    if (!task) return;
    setBusy(true);
    setError("");
    try {
      const signed = await signCompletion(task.id, task.date, crypto.randomUUID());
      setCompletion(JSON.stringify(signed));
      setNotice("Completion QR valid for 10 minutes and single use.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function acceptCompletion(raw: string) {
    if (!task) throw new Error("No task on this phone. Send today's task from desktop first.");
    const payload = await verifyCompletion(raw, pairing, usedNonces);
    if (payload.taskId !== task.id) throw new Error("QR belongs to a different task.");
    if (payload.date !== task.date) throw new Error("QR belongs to a different day.");
    onCompletion(payload);
    setCompletion("");
    setCompletionManual("");
    setNotice("Task complete. Blocks lifted.");
    setError("");
  }

  async function scanCompletion() {
    setBusy(true);
    setError("");
    try {
      await acceptCompletion(await scanRaw());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function acceptManualCompletion() {
    setBusy(true);
    setError("");
    try {
      parseSignedComplete(completionManual);
      await acceptCompletion(completionManual);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Pair with desktop</h2>
        <p className="mt-1 text-sm text-slate-600">
          Pair once. Completion QRs are signed with the desktop key and expire after 10 minutes.
        </p>

        {isDesktop && (
          <>
            {pairPayload ? (
              <div className="mt-4">
                <QrImage value={pairPayload} />
                <p className="mt-2 text-center text-xs text-slate-500">
                  Scan on the phone: Pair tab.
                </p>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                Creating desktop key…
              </p>
            )}
            <button
              onClick={() => void rotate()}
              disabled={busy}
              className="mt-3 min-h-11 w-full rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
            >
              Rotate pairing key
            </button>
          </>
        )}

        {isPhone && (
          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={() => void scanPairing()}
              disabled={busy}
              className="min-h-12 rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
            >
              Scan pairing QR
            </button>
            <textarea
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              rows={4}
              placeholder="Or paste the pairing payload"
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
            <button
              onClick={() => {
                try {
                  acceptPair(manual);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : String(cause));
                }
              }}
              disabled={!manual.trim()}
              className="min-h-11 rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
            >
              Use pasted pairing
            </button>
          </div>
        )}

        {!isDesktop && !isPhone && (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            Pairing needs the desktop keychain and phone camera. Use the desktop or Android build.
          </p>
        )}

        {pairing && (
          <p className="mt-3 break-all rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
            Paired device: {pairing.deviceId}
            <br />
            Key: {pairing.publicKeyPem.slice(0, 24)}…
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Send today's task</h2>
        <p className="mt-1 text-sm text-slate-600">
          The phone owns the deadline and blocking for the task it receives.
        </p>
        {isDesktop ? (
          <>
            <button
              onClick={showTaskQr}
              disabled={!task}
              className="mt-3 min-h-12 w-full rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
            >
              {task ? "Show task QR" : "No task yet"}
            </button>
            {taskQr && (
              <div className="mt-4">
                <QrImage value={taskQr} />
              </div>
            )}
          </>
        ) : isPhone ? (
          <div className="mt-3 flex flex-col gap-2">
            <button
              onClick={() => void scanTask()}
              disabled={busy}
              className="min-h-12 rounded-xl bg-slate-900 px-4 font-semibold text-white disabled:opacity-50"
            >
              Scan task QR
            </button>
            <textarea
              value={taskManual}
              onChange={(event) => setTaskManual(event.target.value)}
              rows={3}
              placeholder="Or paste the task payload"
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
            <button
              onClick={() => {
                try {
                  acceptTask(taskManual);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : String(cause));
                }
              }}
              disabled={!taskManual.trim()}
              className="min-h-11 rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
            >
              Use pasted task
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Use the desktop or Android build.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Completion</h2>
        {!task ? (
          <p className="mt-1 text-sm text-slate-600">No task loaded on this device.</p>
        ) : task.status !== "passed" ? (
          <p className="mt-1 text-sm text-slate-600">
            Finish and pass today's task first. The completion QR appears after a pass.
          </p>
        ) : isDesktop ? (
          <>
            <p className="mt-1 text-sm text-slate-600">
              Signed QR for {task.title}. Expires after 10 minutes, single use.
            </p>
            <button
              onClick={() => void sign()}
              disabled={busy}
              className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
            >
              Create completion QR
            </button>
            {completion && (
              <div className="mt-4">
                <QrImage value={completion} />
              </div>
            )}
          </>
        ) : isPhone ? (
          <div className="mt-2 flex flex-col gap-2">
            <button
              onClick={() => void scanCompletion()}
              disabled={busy || !pairing}
              className="min-h-12 rounded-xl bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
            >
              Scan completion QR
            </button>
            {!pairing && (
              <p className="text-sm text-amber-800">Pair with desktop first.</p>
            )}
            <textarea
              value={completionManual}
              onChange={(event) => setCompletionManual(event.target.value)}
              rows={4}
              placeholder="Or paste the signed completion payload"
              className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
            <button
              onClick={() => void acceptManualCompletion()}
              disabled={!completionManual.trim() || !pairing || busy}
              className="min-h-11 rounded-xl border border-slate-300 px-4 font-medium text-slate-700 disabled:opacity-50"
            >
              Use pasted completion
            </button>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-800">Your device</h3>
        <p className="mt-1 break-all font-mono text-xs text-slate-600">{deviceId}</p>
        {usedNonces.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            {usedNonces.length} completion QR{usedNonces.length === 1 ? "" : "s"} used on this
            device.
          </p>
        )}
      </section>

      {notice && <p className="text-sm text-emerald-800">{notice}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}
