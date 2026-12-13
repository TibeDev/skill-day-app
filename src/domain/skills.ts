import type { PreferredFormat, SavedSkill } from "./schemas";

export type SavedSkillInput = {
  name: string;
  level: string;
  focus: string;
  preferredFormats: PreferredFormat[];
  lessonMinutesMin: number;
  lessonMinutesMax: number;
};

export function upsertSavedSkill(
  library: SavedSkill[],
  input: SavedSkillInput,
): SavedSkill[] {
  const name = input.name.trim();
  if (!name) return library;
  const now = new Date().toISOString();
  const existing = library.find(
    (skill) => skill.name.toLowerCase() === name.toLowerCase(),
  );
  const next: SavedSkill = {
    id: existing?.id ?? crypto.randomUUID(),
    name,
    level: input.level,
    focus: input.focus.trim(),
    preferredFormats: input.preferredFormats,
    lessonMinutesMin: input.lessonMinutesMin,
    lessonMinutesMax: input.lessonMinutesMax,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return existing
    ? library.map((skill) => (skill.id === existing.id ? next : skill))
    : [...library, next];
}

export function upsertSavedSkills(
  library: SavedSkill[],
  inputs: SavedSkillInput[],
): SavedSkill[] {
  return inputs.reduce(upsertSavedSkill, library);
}

export function updateSavedSkill(
  library: SavedSkill[],
  id: string,
  patch: Partial<Omit<SavedSkill, "id" | "createdAt">>,
): SavedSkill[] {
  return library.map((skill) =>
    skill.id === id ? { ...skill, ...patch, updatedAt: new Date().toISOString() } : skill,
  );
}

export function removeSavedSkill(library: SavedSkill[], id: string): SavedSkill[] {
  return library.filter((skill) => skill.id !== id);
}
