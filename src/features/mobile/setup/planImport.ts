import type { LearnerProfile, LearningPlan, PlannedTask } from "../../../domain/schemas";
import { assembleLearningPlan } from "../../../domain/plan";
import { platform } from "../../../platform";

type ParsedPlan = {
  title: string;
  startDate: string;
  days: { date: string; tasks: PlannedTask[] }[];
};

export async function importPlanFromClipboard(input: {
  profile: LearnerProfile;
  parse: (text: string) => ParsedPlan;
  expectedDays?: number;
  readErrorMessage: string;
  emptyMessage: string;
}): Promise<{ plan: LearningPlan } | { error: string }> {
  let reply: string;
  try {
    reply = await platform.clipboard.read();
  } catch {
    return { error: input.readErrorMessage };
  }
  if (!reply.trim()) return { error: input.emptyMessage };
  try {
    const parsed = input.parse(reply);
    return {
      plan: assembleLearningPlan({
        title: parsed.title,
        startDate: parsed.startDate,
        profileId: input.profile.id,
        sourceProfileUpdatedAt: input.profile.updatedAt ?? input.profile.createdAt,
        generatedBy: "manual",
        days: parsed.days,
        expectedDays: input.expectedDays,
      }),
    };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : String(cause) };
  }
}
