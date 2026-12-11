import { invoke } from "@tauri-apps/api/core";
import type { SignedComplete } from "../domain/qr";

export type QrIdentity = {
  publicKey: string;
};

export function fetchQrIdentity(): Promise<QrIdentity> {
  return invoke<QrIdentity>("qr_identity");
}

export function rotateQrIdentity(): Promise<QrIdentity> {
  return invoke<QrIdentity>("qr_rotate");
}

export function signCompletion(
  taskId: string,
  date: string,
  nonce: string,
  score?: number,
  scoreMax?: number,
): Promise<SignedComplete> {
  return invoke<SignedComplete>("qr_sign", {
    request: { taskId, date, nonce, score, scoreMax },
  });
}
