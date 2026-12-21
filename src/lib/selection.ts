import rawSelectionMd from '../../content/selection.md?raw';
import rawSelectionConfig from '../../config/selection.json';
import { parseFrontMatter } from './frontmatter';

export interface SelectionConfig {
  maxTeams: string;
  finalDecision: string;
  tieBreak: string;
  languagePolicy: string;
  coach: string;
  feesAndTravel: string;
  appeals: string;
  lateJoiners: string;
  mockCriteria?: string;
}

export const SELECTION_CONFIG: SelectionConfig = rawSelectionConfig;

export interface SelectionSection {
  id: string;
  heading: string;
  body: string;
}

export interface SelectionQuestion {
  question: string;
  answer: string;
}

export interface SelectionDocument {
  title: string;
  updatedOn: string;
  sections: SelectionSection[];
}

function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseHeading(rawHeading: string): { id: string; heading: string } {
  const match = /^(.*?)\s*\{#([a-z0-9-]+)\}\s*$/.exec(rawHeading);
  if (match) {
    return { id: match[2], heading: match[1].trim() };
  }
  return { id: slugifyHeading(rawHeading), heading: rawHeading };
}

export function getSelectionDocument(): SelectionDocument {
  const { meta, body } = parseFrontMatter(rawSelectionMd);
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const sections: SelectionSection[] = [];

  let currentHeading = '';
  let currentLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('## ')) {
      if (currentHeading) {
        const parsed = parseHeading(currentHeading);
        sections.push({
          id: parsed.id,
          heading: parsed.heading,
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
    const parsed = parseHeading(currentHeading);
    sections.push({
      id: parsed.id,
      heading: parsed.heading,
      body: currentLines.join('\n').trim(),
    });
  }

  return {
    title: meta.title || 'How selection works',
    updatedOn: meta.updatedOn || '',
    sections,
  };
}

export function parseQuestionsBlock(body: string): SelectionQuestion[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const items: SelectionQuestion[] = [];
  let q = '';
  let ans: string[] = [];

  for (const line of lines) {
    if (line.startsWith('### ')) {
      if (q) {
        items.push({ question: q, answer: ans.join('\n').trim() });
      }
      q = line.slice(4).trim();
      ans = [];
    } else if (q) {
      ans.push(line);
    }
  }

  if (q) {
    items.push({ question: q, answer: ans.join('\n').trim() });
  }

  return items;
}
