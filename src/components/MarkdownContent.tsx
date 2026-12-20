import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { isSafeHttpUrl } from '../lib/url';

function isSafeInternalPath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
}

type Block =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

/** Strip raw HTML tags from Markdown lines so raw HTML is ignored. */
function stripRawHtml(text: string): string {
  return text.replace(/<\/?[a-zA-Z][^>]*>/g, '');
}

function isRawHtmlBlockLine(trimmed: string): boolean {
  return /^<\/?[a-zA-Z][^>]*>?$/.test(trimmed) || /^<!--[\s\S]*-->$/.test(trimmed);
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || isRawHtmlBlockLine(trimmed)) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'heading', level: 3, text: stripRawHtml(trimmed.slice(4).trim()) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      const offset = trimmed.startsWith('## ') ? 3 : 2;
      blocks.push({ type: 'heading', level: 2, text: stripRawHtml(trimmed.slice(offset).trim()) });
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(stripRawHtml(lines[i].trim().replace(/^[-*]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(stripRawHtml(lines[i].trim().replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !isRawHtmlBlockLine(lines[i].trim())
    ) {
      paraLines.push(stripRawHtml(lines[i].trim()));
      i += 1;
    }
    const text = paraLines.join(' ').trim();
    if (text) {
      blocks.push({ type: 'paragraph', text });
    }
  }

  return blocks;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const label = linkMatch[1];
      const url = linkMatch[2].trim();
      if (isSafeInternalPath(url)) {
        return (
          <Link
            key={idx}
            to={url}
            className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
          >
            {label}
          </Link>
        );
      }
      if (isSafeHttpUrl(url)) {
        return (
          <a
            key={idx}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--muted)]"
          >
            {label}
          </a>
        );
      }
      return <span key={idx}>{label}</span>;
    }
    return part;
  });
}

interface MarkdownContentProps {
  markdown: string;
}

export function MarkdownContent({ markdown }: MarkdownContentProps) {
  const blocks = parseBlocks(markdown);

  return (
    <div className="max-w-[75ch] space-y-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level === 2) {
            return (
              <h3
                key={idx}
                className="pt-2 font-heading text-lg font-semibold text-[var(--text)]"
              >
                {renderInline(block.text)}
              </h3>
            );
          }
          return (
            <h4 key={idx} className="pt-1 font-heading text-base font-semibold text-[var(--text)]">
              {renderInline(block.text)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc space-y-2 pl-5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal space-y-2 pl-5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
