import type { LearnerProfile, LearningPlan, Lesson } from "../../../domain/schemas";
import { assembleLearningPlan } from "../../../domain/plan";
import { platform } from "../../../platform";

type ParsedPlan = {
  title: string;
  lessons: Lesson[];
};

export async function importPlanFromClipboard(input: {
  profile: LearnerProfile;
  parse: (text: string) => ParsedPlan;
  expectedLessons?: number;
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
        profileId: input.profile.id,
        sourceProfileUpdatedAt: input.profile.updatedAt ?? input.profile.createdAt,
        generatedBy: "manual",
        lessons: parsed.lessons,
        expectedLessons: input.expectedLessons,
      }),
    };
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : String(cause) };
  }
}
