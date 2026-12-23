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

/** Return true only for https://(www.)codeforces.com/contest/<digits>(/...) without credentials. */
export function isCodeforcesContestUrl(raw: string | undefined | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'codeforces.com' && host !== 'www.codeforces.com') {
      return false;
    }
    return /^\/contest\/\d+(\/.*)?$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * Return true only for https:// URLs without credentials on chat.whatsapp.com,
 * or on whatsapp.com / www.whatsapp.com with a path starting /channel/.
 */
export function isWhatsAppUrl(raw: string | undefined | null): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'chat.whatsapp.com') {
      return true;
    }
    if (host === 'whatsapp.com' || host === 'www.whatsapp.com') {
      return parsed.pathname.startsWith('/channel/');
    }
    return false;
  } catch {
    return false;
  }
}
