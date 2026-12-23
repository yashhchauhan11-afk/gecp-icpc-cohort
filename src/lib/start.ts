import rawStartMd from '../../content/start.md?raw';
import { parseFrontMatter } from './frontmatter';

export interface StartSection {
  id: string;
  heading: string;
  body: string;
}

export interface StartDocument {
  title: string;
  updatedOn: string;
  sections: StartSection[];
}

function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getStartDocument(): StartDocument {
  const { meta, body } = parseFrontMatter(rawStartMd);
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const sections: StartSection[] = [];

  let currentHeading = '';
  let currentLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (currentHeading) {
        sections.push({
          id: slugifyHeading(currentHeading),
          heading: currentHeading,
          body: currentLines.join('\n').trim(),
        });
      }
      currentHeading = line.slice(3).trim();
      currentLines = [];
    } else if (currentHeading) {
      currentLines.push(line);
    }
  }

  if (currentHeading) {
    sections.push({
      id: slugifyHeading(currentHeading),
      heading: currentHeading,
      body: currentLines.join('\n').trim(),
    });
  }

  return {
    title: meta.title || 'Start here',
    updatedOn: meta.updatedOn || '',
    sections,
  };
}
