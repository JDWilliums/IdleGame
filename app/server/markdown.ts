// Markdown → HTML for the course app: GitHub-flavoured Markdown (marked), code
// highlighted for light and dark themes (shiki), heading anchors, and links
// rewritten so they open inside the app instead of as raw files.
import path from 'node:path';
import { Marked, type Tokens } from 'marked';
import { createHighlighter, type Highlighter } from 'shiki';
import type { Heading } from '../shared/types';

const LANGS = ['ts', 'tsx', 'js', 'jsx', 'css', 'bash', 'sql', 'json', 'jsonc', 'html', 'http', 'yaml', 'markdown', 'dockerfile'] as const;
const ALIASES: Record<string, string> = {
  typescript: 'ts',
  javascript: 'js',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
};

export type LinkTarget = { href: string; internal: boolean };
/** Decide where a link in `docPath` should point. Return null to leave it unchanged. */
export type LinkResolver = (href: string, docPath: string) => LinkTarget | null;

export type Rendered = { title: string; html: string; headings: Heading[] };

export type MarkdownRenderer = {
  render(source: string, docPath: string, resolveLink: LinkResolver): Rendered;
  highlight(code: string, lang: string): string;
};

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const decodeEntities = (s: string) =>
  s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');

const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ''));

/** GitHub-style heading anchor: "4.4 Smithing (processing)" → "44-smithing-processing". */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-');
}

export async function createMarkdownRenderer(): Promise<MarkdownRenderer> {
  const highlighter: Highlighter = await createHighlighter({
    themes: ['github-light', 'github-dark'],
    langs: [...LANGS],
  });
  const loaded = new Set(highlighter.getLoadedLanguages());

  function highlight(code: string, lang: string): string {
    const wanted = ALIASES[lang.toLowerCase()] ?? lang.toLowerCase();
    return highlighter.codeToHtml(code, {
      lang: loaded.has(wanted) ? wanted : 'text',
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false, // colours come from CSS variables, so the theme toggle works
    });
  }

  function render(source: string, docPath: string, resolveLink: LinkResolver): Rendered {
    const headings: Heading[] = [];
    const usedSlugs = new Map<string, number>();
    let title = '';

    const marked = new Marked({ gfm: true });
    marked.use({
      renderer: {
        heading({ tokens, depth }: Tokens.Heading) {
          const inner = this.parser.parseInline(tokens);
          const text = stripTags(inner).trim();
          if (depth === 1 && !title) title = text;
          const base = slugify(text) || 'section';
          const seen = usedSlugs.get(base) ?? 0;
          usedSlugs.set(base, seen + 1);
          const id = seen === 0 ? base : `${base}-${seen}`;
          if (depth === 2 || depth === 3) headings.push({ id, text, level: depth });
          return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
        },
        link({ href, title: linkTitle, tokens }: Tokens.Link) {
          const inner = this.parser.parseInline(tokens);
          const titleAttr = linkTitle ? ` title="${escapeHtml(linkTitle)}"` : '';
          if (/^(https?:)?\/\//i.test(href) || href.startsWith('mailto:')) {
            return `<a href="${escapeHtml(href)}"${titleAttr} target="_blank" rel="noopener noreferrer">${inner}</a>`;
          }
          const target = resolveLink(href, docPath);
          if (!target) return `<a href="${escapeHtml(href)}"${titleAttr}>${inner}</a>`;
          const internal = target.internal ? ' data-internal' : '';
          return `<a href="${escapeHtml(target.href)}"${titleAttr}${internal}>${inner}</a>`;
        },
        code({ text, lang }: Tokens.Code) {
          const language = (lang ?? '').trim().split(/\s+/)[0] ?? '';
          return `<div class="code-block">${highlight(text, language || 'text')}</div>\n`;
        },
      },
    });

    let html = marked.parse(source, { async: false });
    // Tables scroll sideways on phones instead of breaking the layout.
    html = html.replaceAll('<table>', '<div class="table-wrap"><table>').replaceAll('</table>', '</table></div>');
    // Number task-list checkboxes so the app can remember which ones you ticked.
    let checkbox = 0;
    html = html.replace(/<input ((?:checked="" )?)disabled="" type="checkbox">/g, (_match, checked: string) => {
      const index = checkbox++;
      return `<input ${checked}disabled="" type="checkbox" data-check-index="${index}">`;
    });

    return { title: title || path.basename(docPath, '.md'), html, headings };
  }

  return { render, highlight };
}

export { escapeHtml };
