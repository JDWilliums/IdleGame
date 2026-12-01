// Reading exercise folders: which file you edit, the brief at the top of it,
// the lesson it follows, its hints and its reference solution.
import fs from 'node:fs';
import path from 'node:path';
import type { ExerciseInfo } from '../../scripts/_course.mjs';
import type { ExerciseFile } from '../shared/types';
import { abs, rel, vscodeUrl } from './paths';

const TEST_FILE = /\.test\.tsx?$/;

/** The file the learner changes. In Module 12 that's the test file itself. */
export function editFileName(files: string[]): string | null {
  if (files.includes('mutation.test.ts')) return files.find((f) => /^exercise\.test\.tsx?$/.test(f)) ?? null;
  return files.find((f) => /^exercise\.tsx?$/.test(f)) ?? null;
}

export function listExerciseFiles(ex: ExerciseInfo): ExerciseFile[] {
  const names = fs.readdirSync(ex.dir).filter((f) => /\.(tsx?|jsx?)$/.test(f)).sort();
  const edit = editFileName(names);
  const role = (name: string): ExerciseFile['role'] => {
    if (name === edit) return 'edit';
    if (TEST_FILE.test(name) || name.startsWith('types.check')) return 'test';
    return 'read';
  };
  const order = { edit: 0, read: 1, test: 2 } as const;
  return names
    .map((name) => {
      const relPath = `${ex.relDir}/${name}`;
      return { name, path: relPath, role: role(name), vscodeUrl: vscodeUrl(relPath) };
    })
    .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));
}

/** The first /** … *\/ comment in a file, without the leading asterisks. */
export function leadingDocComment(source: string): string {
  const start = source.indexOf('/**');
  const end = start === -1 ? -1 : source.indexOf('*/', start);
  if (start === -1 || end === -1) return '';
  return source
    .slice(start + 3, end)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\* ?/, ''))
    .join('\n');
}

const RULE = /^─{5,}\s*$/;

/**
 * Split an exercise header into its title block (Exercise / Lesson / Run lines
 * between the ─── rules) and the brief that follows.
 */
export function parseSpec(source: string): { header: string; brief: string; lessonIds: string[] } {
  const comment = leadingDocComment(source);
  const lines = comment.split('\n');
  const rules = lines.flatMap((line, i) => (RULE.test(line.trim()) ? [i] : []));
  let header = '';
  let brief = comment;
  if (rules.length >= 2) {
    header = lines.slice(rules[0]! + 1, rules[1]).join('\n').trim();
    brief = lines.slice(rules[1]! + 1).join('\n');
  }
  const lessonLine = header.split('\n').find((l) => /^Lessons?:/.test(l.trim())) ?? '';
  const lessonIds = [...lessonLine.matchAll(/\b(\d{2}\.\d+)\b/g)].map((m) => m[1]!);
  return { header, brief: brief.replace(/^\n+/, '').trimEnd(), lessonIds };
}

/** Compare "13.10" and "13.9" as lesson numbers, not strings. */
export function compareLessonIds(a: string, b: string): number {
  const [am, al] = a.split('.').map(Number);
  const [bm, bl] = b.split('.').map(Number);
  return (am ?? 0) - (bm ?? 0) || (al ?? 0) - (bl ?? 0);
}

/** The lesson an exercise follows: the latest one its header names. */
export function lessonForExercise(ex: ExerciseInfo): string | null {
  const files = fs.readdirSync(ex.dir);
  const edit = editFileName(files);
  if (!edit) return null;
  const { lessonIds } = parseSpec(fs.readFileSync(path.join(ex.dir, edit), 'utf8'));
  return lessonIds.sort(compareLessonIds).at(-1) ?? null;
}

export type ParsedHints = { intro: string; levels: { title: string; body: string }[] };

/**
 * Pull one exercise's hints out of a module's HINTS.md. Each level is a
 * <details><summary>Level N · …</summary> … </details> block.
 */
export function parseHints(markdown: string, exerciseId: string): ParsedHints {
  const lines = markdown.split(/\r?\n/);
  const firstBreak = lines.findIndex((l, i) => i > 0 && (/^---\s*$/.test(l) || /^## /.test(l)));
  const intro = lines
    .slice(1, firstBreak === -1 ? 1 : firstBreak)
    .join('\n')
    .trim();

  const start = lines.findIndex((l) => l.startsWith(`## ${exerciseId} `));
  if (start === -1) return { intro, levels: [] };
  let end = lines.findIndex((l, i) => i > start && (/^## /.test(l) || /^---\s*$/.test(l)));
  if (end === -1) end = lines.length;
  const section = lines.slice(start + 1, end).join('\n');

  const levels = [...section.matchAll(/<details><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({
    title: m[1]!.trim(),
    body: m[2]!.trim(),
  }));
  return { intro, levels };
}

/** Repo-relative paths of an exercise's reference solution files. */
export function solutionFiles(ex: ExerciseInfo): string[] {
  const dir = abs(ex.solution);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(tsx?|jsx?)$/.test(f) && !f.startsWith('.'))
    .sort()
    .map((f) => rel(path.join(dir, f)));
}
