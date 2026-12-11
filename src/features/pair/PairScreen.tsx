import { useState } from "react";

type Props = {
  deviceId: string;
};

export function PairScreen({ deviceId }: Props) {
  const [issuedAt] = useState(() => new Date().toISOString());
  const payload = {
    type: "pair",
    deviceId,
    publicKeyPem: "placeholder-public-key-phase-5",
    issuedAt,
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Pair with desktop</h2>
        <p className="mt-1 text-sm text-slate-600">
          Skeleton only. Ed25519 key exchange and signature verification arrive in Phase 5.
        </p>

        <div className="mt-4 flex aspect-square w-full items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: 25 }, (_, index) => (
              <span
                key={index}
                className={`h-4 w-4 rounded-sm ${
                  (index * 7 + index * index) % 3 === 0 ? "bg-slate-900" : "bg-slate-200"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-800">Placeholder payload</h3>
          <pre className="mt-1 overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100">
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-800">Your device</h3>
        <p className="mt-1 break-all font-mono text-xs text-slate-600">{deviceId}</p>
      </section>
    </div>
  );
}
