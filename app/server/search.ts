// A small full-text search over the course's Markdown files.
import fs from 'node:fs';
import path from 'node:path';
import type { SearchResult } from '../shared/types';
import type { CourseIndex } from './course';
import { escapeHtml } from './markdown';
import { abs, rel } from './paths';

type Doc = { path: string; title: string; titleLower: string; text: string; textLower: string; kind: string };

const ROOT_DOCS = ['README.md', 'SYLLABUS.md', 'STUCK.md', 'GLOSSARY.md', 'CLAUDE.md'];

function markdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.md'))
    .map((f) => rel(path.join(dir, f)));
}

/** Markdown → searchable text: no link targets, no formatting characters. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/<[^>]+>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_>#|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function kindOf(index: CourseIndex, docPath: string): string {
  const item = index.docItems.get(docPath);
  if (item) return item.kind;
  if (/^course\/\d{2}-[^/]+\/README\.md$/.test(docPath)) return 'Module';
  if (docPath.startsWith('capstone/')) return 'Capstone';
  return 'Guide';
}

export function createSearch(index: CourseIndex) {
  let docs: Doc[] | null = null;

  function build(): Doc[] {
    const files = [...markdownFiles(abs('course')), ...markdownFiles(abs('capstone')), ...ROOT_DOCS.filter((f) => fs.existsSync(abs(f)))];
    return files.map((file) => {
      const source = fs.readFileSync(abs(file), 'utf8');
      const title = /^# (.+)$/m.exec(source)?.[1]?.trim() ?? file;
      const text = plainText(source);
      return { path: file, title, titleLower: title.toLowerCase(), text, textLower: text.toLowerCase(), kind: kindOf(index, file) };
    });
  }

  function snippet(doc: Doc, terms: string[]): string {
    const first = terms.map((t) => doc.textLower.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
    const start = Math.max(0, first - 70);
    const end = Math.min(doc.text.length, first + 150);
    let html = escapeHtml(doc.text.slice(start, end));
    for (const term of terms) {
      const escaped = escapeHtml(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      html = html.replace(new RegExp(escaped, 'gi'), (m) => `<mark>${m}</mark>`);
    }
    return `${start > 0 ? '…' : ''}${html}${end < doc.text.length ? '…' : ''}`;
  }

  return {
    search(query: string, limit = 30): SearchResult[] {
      const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1).slice(0, 8);
      if (terms.length === 0) return [];
      docs ??= build();
      return docs
        .flatMap((doc) => {
          if (!terms.every((t) => doc.textLower.includes(t) || doc.titleLower.includes(t))) return [];
          const score = terms.reduce((sum, t) => {
            const inTitle = doc.titleLower.includes(t) ? 25 : 0;
            const count = Math.min(doc.textLower.split(t).length - 1, 15);
            return sum + inTitle + count;
          }, 0);
          return [{ doc, score }];
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ doc }) => ({
          path: doc.path,
          route: `/learn/${doc.path}`,
          title: doc.title,
          kind: doc.kind,
          snippetHtml: snippet(doc, terms),
        }));
    },
  };
}
