import { isSafeHttpUrl } from './url';

export interface IcpcHubPageData {
  slug: string;
  title: string;
  source: string;
  verifiedOn: string;
  order: number;
  body: string;
}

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

export function hasVerifiedSource(source: string): boolean {
  return isSafeHttpUrl(source);
}

const rawModules = import.meta.glob('../../content/icpc/*.md', {
  query: '?raw',
  eager: true,
  import: 'default',
}) as Record<string, string>;

export const ICPC_HUB_PAGES: IcpcHubPageData[] = Object.entries(rawModules)
  .map(([filePath, raw]) => {
    const fileName = filePath.split('/').pop() ?? '';
    const slug = fileName.replace(/\.md$/i, '');
    const { meta, body } = parseFrontMatter(raw);
    const parsedOrder = Number.parseInt(meta.order ?? '99', 10);
    return {
      slug,
      title: meta.title || slug,
      source: meta.source || 'TODO source',
      verifiedOn: meta.verifiedOn || '',
      order: Number.isNaN(parsedOrder) ? 99 : parsedOrder,
      body,
    };
  })
  .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.title.localeCompare(b.title)));
