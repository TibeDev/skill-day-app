import { describe, expect, it } from "vitest";
import { getPublicKeyAsync, signAsync } from "@noble/ed25519";
import type { Pairing } from "./schemas";
import { toBase64Url, verifyCompletion } from "./qr";

async function makeSigned(overrides: { exp?: number; taskId?: string } = {}) {
  const privateKey = crypto.getRandomValues(new Uint8Array(32));
  const publicKey = await getPublicKeyAsync(privateKey);
  const payload = JSON.stringify({
    type: "complete",
    taskId: overrides.taskId ?? "t1",
    date: "2026-12-11",
    nonce: "nonce-1",
    exp: overrides.exp ?? Math.floor(Date.now() / 1000) + 600,
  });
  const signature = await signAsync(new TextEncoder().encode(payload), privateKey);
  const raw = JSON.stringify({
    payload,
    signature: toBase64Url(signature),
    publicKey: toBase64Url(publicKey),
  });
  const pairing: Pairing = {
    deviceId: "desktop",
    publicKeyPem: toBase64Url(publicKey),
    pairedAt: new Date().toISOString(),
  };
  return { raw, pairing, publicKey: toBase64Url(publicKey) };
}

describe("completion QR", () => {
  it("verifies a signed unexpired completion", async () => {
    const { raw, pairing } = await makeSigned();
    const payload = await verifyCompletion(raw, pairing, []);
    expect(payload.taskId).toBe("t1");
  });

  it("rejects expiry", async () => {
    const { raw, pairing } = await makeSigned({ exp: 1 });
    await expect(verifyCompletion(raw, pairing, [])).rejects.toThrow(/expired/i);
  });

  it("rejects used nonce", async () => {
    const { raw, pairing } = await makeSigned();
    await expect(verifyCompletion(raw, pairing, ["nonce-1"])).rejects.toThrow(/already used/i);
  });

  it("rejects unpaired devices", async () => {
    const { raw } = await makeSigned();
    await expect(verifyCompletion(raw, null, [])).rejects.toThrow(/Pair with desktop/i);
  });

  it("rejects signature replacement", async () => {
    const first = await makeSigned();
    const second = await makeSigned();
    const tampered = JSON.stringify({
      payload: first.raw.length ? JSON.parse(first.raw).payload : "",
      signature: JSON.parse(second.raw).signature,
      publicKey: first.publicKey,
    });
    await expect(verifyCompletion(tampered, first.pairing, [])).rejects.toThrow(/invalid/i);
  });
});
