export interface ParsedFrontMatter {
  meta: Record<string, string>;
  body: string;
}

/** Parse minimal key: value YAML front matter at the top of a Markdown file. */
export function parseFrontMatter(raw: string): ParsedFrontMatter {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, body: normalized };
  }
  const endIndex = normalized.indexOf('\n---\n', 4);
  if (endIndex === -1) {
    return { meta: {}, body: normalized };
  }
  const fmBlock = normalized.slice(4, endIndex);
  const body = normalized.slice(endIndex + 5).trim();
  const meta: Record<string, string> = {};

  for (const line of fmBlock.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      continue;
    }
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key) {
      meta[key] = val;
    }
  }
  return { meta, body };
}
