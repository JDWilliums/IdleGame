import path from 'node:path';
import { ROOT, toPosix } from '../../scripts/_course.mjs';

export { ROOT, toPosix };

/** Absolute path for a repo-relative one. */
export const abs = (rel: string) => path.join(ROOT, rel);

/** Repo-relative, forward-slashed path for an absolute one. */
export const rel = (absolute: string) => toPosix(path.relative(ROOT, absolute));

const BLOCKED_SEGMENTS = new Set(['node_modules', '.git']);

/**
 * Turn a path that came from the browser into a safe, normalised repo-relative
 * path, or null if it could escape the repository or reach somewhere private.
 * Never trust input, even from your own UI (lesson 15.5).
 */
export function safeRelPath(input: unknown): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > 400 || input.includes('\0')) return null;
  const normalised = path.posix.normalize(input.replaceAll('\\', '/')).replace(/^\/+/, '');
  if (normalised === '.' || normalised.startsWith('../') || normalised === '..') return null;
  if (normalised.split('/').some((segment) => BLOCKED_SEGMENTS.has(segment))) return null;
  const resolved = path.resolve(ROOT, normalised);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) return null;
  return toPosix(path.relative(ROOT, resolved));
}

/** A link that opens the file in VS Code (vscode://file/<absolute path>). */
export function vscodeUrl(relPath: string): string {
  const absolute = toPosix(abs(relPath));
  return `vscode://file${absolute.startsWith('/') ? '' : '/'}${encodeURI(absolute)}`;
}
