/** Return true only for http:// or https:// URLs. */
export function isSafeHttpUrl(raw: string | undefined | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
