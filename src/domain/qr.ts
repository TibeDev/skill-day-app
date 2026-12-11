import { z } from "zod";
import { verifyAsync } from "@noble/ed25519";
import type { Pairing, SyncPackage } from "./schemas";
import { parseSyncPackage } from "./plan";

export const SYNC_LINK_TTL_SECONDS = 300;
export const SYNC_CLOCK_SKEW_SECONDS = 60;

export const completePayloadSchema = z.object({
  type: z.literal("complete"),
  taskId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nonce: z.string().min(1),
  exp: z.number(),
  score: z.number().min(0).max(100).optional(),
  scoreMax: z.number().positive().optional(),
});

export const syncPayloadSchema = z.object({
  type: z.literal("sync"),
  deviceId: z.string().min(1),
  publicKey: z.string().min(1),
  url: z.string().min(1),
  issuedAt: z.number(),
});

export const signedCompleteSchema = z.object({
  payload: z.string().min(1),
  signature: z.string().min(1),
  publicKey: z.string().min(1),
});

export const syncResponseSchema = z.object({
  package: z.string().min(1),
  signature: z.string().min(1),
  publicKey: z.string().min(1),
});

export type CompletePayload = z.infer<typeof completePayloadSchema>;
export type SyncPayload = z.infer<typeof syncPayloadSchema>;
export type SignedComplete = z.infer<typeof signedCompleteSchema>;
export type SyncResponse = z.infer<typeof syncResponseSchema>;

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function parseSignedComplete(raw: string): SignedComplete {
  return signedCompleteSchema.parse(JSON.parse(raw));
}

export function isLocalSyncUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "http:") return false;
  const host = url.hostname;
  if (host === "localhost") return true;
  if (host.endsWith(".local")) return true;
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => Number(part));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false;
  if (octets[0] === 10) return true;
  if (octets[0] === 127) return true;
  if (octets[0] === 192 && octets[1] === 168) return true;
  if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
  return octets[0] === 169 && octets[1] === 254;
}

export function parseSyncPayload(
  raw: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): SyncPayload {
  const payload = syncPayloadSchema.parse(JSON.parse(raw));
  if (!isLocalSyncUrl(payload.url)) throw new Error("Sync link is not a local Wi-Fi address.");
  const age = nowSeconds - payload.issuedAt;
  if (age > SYNC_LINK_TTL_SECONDS) throw new Error("Sync QR expired. Start sync again on desktop.");
  if (age < -SYNC_CLOCK_SKEW_SECONDS) throw new Error("Phone and desktop clocks differ. Check both clocks.");
  return payload;
}

export async function verifyCompletion(
  raw: string,
  pairing: Pairing | null,
  usedNonces: string[],
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<CompletePayload> {
  const signed = parseSignedComplete(raw);
  if (!pairing) throw new Error("Link to desktop first.");
  if (signed.publicKey !== pairing.publicKey) {
    throw new Error("QR was not signed by the linked desktop.");
  }

  let valid = false;
  try {
    valid = await verifyAsync(
      fromBase64Url(signed.signature),
      new TextEncoder().encode(signed.payload),
      fromBase64Url(signed.publicKey),
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new Error("QR signature is invalid.");

  const payload = completePayloadSchema.parse(JSON.parse(signed.payload));
  if (payload.exp < nowSeconds) throw new Error("QR code expired.");
  if (usedNonces.includes(payload.nonce)) throw new Error("QR code was already used.");
  return payload;
}

export async function verifySyncResponse(
  raw: string,
  expectedPublicKey: string,
): Promise<SyncPackage> {
  const response = syncResponseSchema.parse(JSON.parse(raw));
  if (response.publicKey !== expectedPublicKey) {
    throw new Error("Sync response was signed by a different desktop key.");
  }
  let valid = false;
  try {
    valid = await verifyAsync(
      fromBase64Url(response.signature),
      new TextEncoder().encode(response.package),
      fromBase64Url(response.publicKey),
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new Error("Sync package signature is invalid.");
  return parseSyncPackage(JSON.parse(response.package));
}
