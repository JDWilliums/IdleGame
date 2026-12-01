// JOURNAL.md: read the entries, and add new ones in the template's format.
import type { NewJournalEntry } from '../shared/types';

const ENTRIES_HEADING = /^## Entries\s*$/m;
const NEWEST_MARKER = '<!-- Newest at the top. -->';

/** The entries section, split into one chunk per "### " entry. */
export function parseJournal(markdown: string): { heading: string; body: string }[] {
  const match = ENTRIES_HEADING.exec(markdown);
  if (!match) return [];
  const section = markdown.slice(match.index + match[0].length);
  const entries: { heading: string; body: string }[] = [];
  let current: { heading: string; lines: string[] } | null = null;
  for (const line of section.split(/\r?\n/)) {
    if (/^## /.test(line)) break;
    if (line.startsWith('### ')) {
      if (current) entries.push({ heading: current.heading, body: current.lines.join('\n').trim() });
      current = { heading: line.slice(4).trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) entries.push({ heading: current.heading, body: current.lines.join('\n').trim() });
  return entries;
}

/** One entry in the template's format. */
export function formatEntry(entry: NewJournalEntry): string {
  const heading = [entry.date, entry.items && `Lessons/exercises: ${entry.items}`, entry.time && `Time: ${entry.time}`]
    .filter(Boolean)
    .join(' · ');
  const answer = (text: string) => text.trim() || '—';
  return [
    `### ${heading}`,
    '',
    `**What I learned:** ${answer(entry.learned)}`,
    '',
    `**What confused me / where I got stuck:** ${answer(entry.confused)}`,
    '',
    `**One question I still have:** ${answer(entry.question)}`,
  ].join('\n');
}

/** Insert an entry at the top of the entries section (newest first). */
export function addEntry(markdown: string, entry: NewJournalEntry): string {
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  const block = formatEntry(entry).replaceAll('\n', eol);
  const marker = markdown.indexOf(NEWEST_MARKER);
  if (marker !== -1) {
    const at = marker + NEWEST_MARKER.length;
    return `${markdown.slice(0, at)}${eol}${eol}${block}${markdown.slice(at)}`;
  }
  const heading = ENTRIES_HEADING.exec(markdown);
  if (heading) {
    const at = heading.index + heading[0].length;
    return `${markdown.slice(0, at)}${eol}${eol}${block}${markdown.slice(at)}`;
  }
  return `${markdown.trimEnd()}${eol}${eol}## Entries${eol}${eol}${block}${eol}`;
}
