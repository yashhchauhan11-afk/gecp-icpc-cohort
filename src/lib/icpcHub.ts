import { parseFrontMatter } from './frontmatter';
import { isSafeHttpUrl } from './url';

export type { ParsedFrontMatter } from './frontmatter';
export { parseFrontMatter };

export interface IcpcHubPageData {
  slug: string;
  title: string;
  source: string;
  verifiedOn: string;
  order: number;
  body: string;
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
