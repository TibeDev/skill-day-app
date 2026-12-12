import { describe, expect, it } from "vitest";
import { getPublicKeyAsync, signAsync } from "@noble/ed25519";
import type { LearnerProfile, Pairing, PlannedTask } from "./schemas";
import {
  parseSyncPayload,
  toBase64Url,
  verifyCompletion,
  verifySyncResponse,
} from "./qr";
import { assembleLearningPlan, createSyncPackage } from "./plan";

async function makeSigned(overrides: { exp?: number; taskId?: string; score?: number } = {}) {
  const privateKey = crypto.getRandomValues(new Uint8Array(32));
  const publicKey = await getPublicKeyAsync(privateKey);
  const payload = JSON.stringify({
    type: "complete",
    taskId: overrides.taskId ?? "t1",
    date: "2026-12-11",
    nonce: "nonce-1",
    exp: overrides.exp ?? Math.floor(Date.now() / 1000) + 600,
    ...(overrides.score !== undefined ? { score: overrides.score, scoreMax: 100 } : {}),
  });
  const signature = await signAsync(new TextEncoder().encode(payload), privateKey);
  const raw = JSON.stringify({
    payload,
    signature: toBase64Url(signature),
    publicKey: toBase64Url(publicKey),
  });
  const pairing: Pairing = {
    deviceId: "desktop",
    publicKey: toBase64Url(publicKey),
    pairedAt: new Date().toISOString(),
  };
  return { raw, pairing, publicKey: toBase64Url(publicKey), privateKey };
}

const profile: LearnerProfile = {
  id: "profile-1",
  displayName: "Alex",
  goals: [],
  interests: [],
  currentLevel: "beginner",
  dailyMinutes: 60,
  targetSkills: [],
  existingSkills: [],
  desiredOutcome: "",
  pastAttempts: "",
  pace: "",
  scheduleNote: "",
  preferredFormats: [],
  constraints: "",
  motivation: "",
  surveyResponses: [],
  agentBrief: "Learn CSS.",
  onboardingCompletedAt: "2026-12-11T00:00:00.000Z",
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

const plannedTask: PlannedTask = {
  id: "task-1",
  date: "2026-12-11",
  difficulty: "easy",
  title: "Learn CSS",
  objectives: ["Style one page"],
  steps: ["Read", "Practice"],
  resources: [],
  estMinutes: 45,
  kind: "quick",
  spec: { summary: "Basics", checklist: ["Style it"] },
};

function packageJson(): string {
  const plan = assembleLearningPlan({
    title: "Test plan",
    startDate: "2026-12-11",
    profileId: profile.id,
    sourceProfileUpdatedAt: profile.createdAt,
    generatedBy: "manual",
    days: [{ date: plannedTask.date, tasks: [plannedTask] }],
  });
  return JSON.stringify(createSyncPackage(profile, plan));
}

async function signedSyncResponse() {
  const privateKey = crypto.getRandomValues(new Uint8Array(32));
  const publicKey = await getPublicKeyAsync(privateKey);
  const pkg = packageJson();
  const signature = await signAsync(new TextEncoder().encode(pkg), privateKey);
  return {
    publicKey: toBase64Url(publicKey),
    response: JSON.stringify({
      package: pkg,
      signature: toBase64Url(signature),
      publicKey: toBase64Url(publicKey),
    }),
    privateKey,
  };
}

describe("completion QR", () => {
  it("verifies a signed unexpired completion", async () => {
    const { raw, pairing } = await makeSigned();
    const payload = await verifyCompletion(raw, pairing, []);
    expect(payload.taskId).toBe("t1");
  });

  it("keeps an optional score", async () => {
    const { raw, pairing } = await makeSigned({ score: 94 });
    const payload = await verifyCompletion(raw, pairing, []);
    expect(payload.score).toBe(94);
    expect(payload.scoreMax).toBe(100);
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
    await expect(verifyCompletion(raw, null, [])).rejects.toThrow(/Link to desktop/i);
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

  it("rejects a signing key that is not the linked key", async () => {
    const first = await makeSigned();
    const second = await makeSigned();
    await expect(verifyCompletion(second.raw, first.pairing, [])).rejects.toThrow(/linked desktop/i);
  });
});

describe("sync payload", () => {
  const now = 1_800_000_000;

  it("accepts a fresh private LAN HTTP link", () => {
    const payload = parseSyncPayload(
      JSON.stringify({
        type: "sync",
        deviceId: "desktop",
        publicKey: "key",
        url: "http://192.168.1.20:4000/package/token",
        issuedAt: now - 10,
      }),
      now,
    );
    expect(payload.url).toContain("192.168.1.20");
  });

  it("rejects public, HTTPS, and malformed addresses", () => {
    for (const url of [
      "http://8.8.8.8/package/token",
      "https://192.168.1.20/package/token",
      "not a url",
    ]) {
      expect(() =>
        parseSyncPayload(
          JSON.stringify({
            type: "sync",
            deviceId: "desktop",
            publicKey: "key",
            url,
            issuedAt: now,
          }),
          now,
        ),
      ).toThrow();
    }
  });

  it("rejects expired and far-future links", () => {
    const base = {
      type: "sync",
      deviceId: "desktop",
      publicKey: "key",
      url: "http://192.168.1.20:4000/package/token",
    };
    expect(() => parseSyncPayload(JSON.stringify({ ...base, issuedAt: now - 301 }), now)).toThrow(
      /expired/i,
    );
    expect(() => parseSyncPayload(JSON.stringify({ ...base, issuedAt: now + 61 }), now)).toThrow(
      /clocks/i,
    );
  });
});

describe("sync package verification", () => {
  it("accepts a signature over the exact package", async () => {
    const { response, publicKey } = await signedSyncResponse();
    const pkg = await verifySyncResponse(response, publicKey);
    expect(pkg.profile.displayName).toBe("Alex");
    expect(pkg.plan.days).toHaveLength(1);
  });

  it("rejects a tampered package", async () => {
    const { response, publicKey } = await signedSyncResponse();
    const parsed = JSON.parse(response);
    const tampered = JSON.stringify({
      ...parsed,
      package: parsed.package.replace("Learn CSS", "Learn Rust"),
    });
    await expect(verifySyncResponse(tampered, publicKey)).rejects.toThrow(/invalid/i);
  });

  it("rejects a different desktop key", async () => {
    const { response } = await signedSyncResponse();
    const other = await signedSyncResponse();
    await expect(verifySyncResponse(response, other.publicKey)).rejects.toThrow(/different/i);
  });
});
