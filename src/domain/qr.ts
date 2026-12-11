import { z } from "zod";
import { verifyAsync } from "@noble/ed25519";
import { dailyTaskSchema } from "./schemas";
import type { DailyTask, Pairing } from "./schemas";

export const pairPayloadSchema = z.object({
  type: z.literal("pair"),
  deviceId: z.string().min(1),
  publicKey: z.string().min(1),
  issuedAt: z.number(),
});

export const completePayloadSchema = z.object({
  type: z.literal("complete"),
  taskId: z.string().min(1),
  date: z.string().min(1),
  nonce: z.string().min(1),
  exp: z.number(),
});

export const taskPayloadSchema = z.object({
  type: z.literal("task"),
  task: dailyTaskSchema,
  issuedAt: z.number(),
});

export const signedCompleteSchema = z.object({
  payload: z.string().min(1),
  signature: z.string().min(1),
  publicKey: z.string().min(1),
});

export type PairPayload = z.infer<typeof pairPayloadSchema>;
export type CompletePayload = z.infer<typeof completePayloadSchema>;
export type TaskPayload = z.infer<typeof taskPayloadSchema>;
export type SignedComplete = z.infer<typeof signedCompleteSchema>;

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

export function createPairPayload(deviceId: string, publicKey: string): PairPayload {
  return {
    type: "pair",
    deviceId,
    publicKey,
    issuedAt: Math.floor(Date.now() / 1000),
  };
}

export function parsePairPayload(raw: string): PairPayload {
  return pairPayloadSchema.parse(JSON.parse(raw));
}

export function parseSignedComplete(raw: string): SignedComplete {
  return signedCompleteSchema.parse(JSON.parse(raw));
}

export function createTaskPayload(task: DailyTask): TaskPayload {
  return { type: "task", task, issuedAt: Math.floor(Date.now() / 1000) };
}

export function parseTaskPayload(raw: string): TaskPayload {
  return taskPayloadSchema.parse(JSON.parse(raw));
}

export async function verifyCompletion(
  raw: string,
  pairing: Pairing | null,
  usedNonces: string[],
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<CompletePayload> {
  const signed = parseSignedComplete(raw);
  if (!pairing) throw new Error("Pair with desktop first.");
  if (signed.publicKey !== pairing.publicKeyPem) {
    throw new Error("QR was not signed by the paired desktop.");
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
