const PROFILE_URL_RE = /codeforces\.com\/profile\/([^/?#\s]+)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type HandleParseResult =
  | { kind: 'empty' }
  | { kind: 'email' }
  | { kind: 'handle'; handle: string };

/**
 * Normalize a Codeforces handle using the same rules as scripts/sync.py's clean_handle,
 * while flagging pasted email addresses before stripping @ characters.
 */
export function parseHandleInput(raw: string): HandleParseResult {
  const value = raw.trim();
  if (!value) {
    return { kind: 'empty' };
  }

  const match = PROFILE_URL_RE.exec(value);
  let extracted: string;
  if (match) {
    extracted = match[1];
  } else if (EMAIL_RE.test(value)) {
    return { kind: 'email' };
  } else if (value.toLowerCase().includes('codeforces.com')) {
    return { kind: 'empty' };
  } else {
    extracted = value;
  }

  const cleaned = extracted.replace(/[\s@]+/g, '').toLowerCase();
  if (!cleaned || cleaned.includes('/') || cleaned.includes(':')) {
    return { kind: 'empty' };
  }
  return { kind: 'handle', handle: cleaned };
}
