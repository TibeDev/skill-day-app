import type { BlockConfig, DailyTask } from "./schemas";

export function localDateISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function deadlineFor(dateISO: string, time: string): string {
  return new Date(`${dateISO}T${time}:00`).toISOString();
}

export function isDeadlinePassed(deadlineISO: string, now = new Date()): boolean {
  return now.getTime() >= new Date(deadlineISO).getTime();
}

export function shouldBlock(
  task: Pick<DailyTask, "status" | "deadlineISO"> | null,
  config: BlockConfig,
  now = new Date(),
): boolean {
  if (!config.enabled || config.blockedPackages.length === 0) return false;
  if (!task || task.status === "passed") return false;
  return isDeadlinePassed(task.deadlineISO, now);
}

export function formatCountdown(deadlineISO: string, now = new Date()): string {
  const remaining = new Date(deadlineISO).getTime() - now.getTime();
  if (remaining <= 0) return "Deadline passed";
  const minutes = Math.ceil(remaining / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m left` : `${rest}m left`;
}
