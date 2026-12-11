export function parseOrDefault<T>(raw: string | null, parse: (value: unknown) => T, fallback: T): T {
  if (!raw) return fallback;
  try {
    return parse(JSON.parse(raw));
  } catch {
    return fallback;
  }
}
