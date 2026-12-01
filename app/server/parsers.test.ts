import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats, flattenItems, parseProgress, setDone, writeSummary } from '../../scripts/_progress.mjs';
import { compareLessonIds, editFileName, parseHints, parseSpec } from './exercises';
import { addEntry, parseJournal } from './journal';
import { createMarkdownRenderer, slugify } from './markdown';
import { safeRelPath } from './paths';
import { cleanFailure, parseVitestReport, type VitestReport } from './runner';
import { plainText } from './search';

const PROGRESS = `# Progress Tracker

## Summary

<!-- progress:start -->
_Run it._
<!-- progress:end -->

## Part 0 · Orientation

### 00 · Start Here

- [x] Lesson \`00.1\` How this course works
- [ ] Lesson \`00.2\` Set up your machine
- [ ] Exercise \`00-01\` hello-course

## Part 6 · Capstone: Build Your Idle Game

- [ ] Milestone \`C01\` Repo, monorepo & CI

## Course complete?

- [ ] I deployed my game
- [x] I applied for jobs
`;

describe('PROGRESS.md parsing (scripts/_progress.mjs)', () => {
  it('builds parts, sections and items in order', () => {
    const parts = parseProgress(PROGRESS);
    expect(parts.map((p) => p.title)).toEqual(['Orientation', 'Capstone: Build Your Idle Game', 'Course complete?']);
    expect(parts[0]?.sections[0]?.module).toBe('00');
    expect(parts[1]?.sections[0]?.module).toBeNull();
    expect(flattenItems(parts).map((i) => `${i.kind}:${i.id}:${i.done}`)).toEqual([
      'Lesson:00.1:true',
      'Lesson:00.2:false',
      'Exercise:00-01:false',
      'Milestone:C01:false',
      'Goal:G1:false',
      'Goal:G2:true',
    ]);
  });

  it('ticks and unticks one line without touching anything else', () => {
    const ticked = setDone(PROGRESS, 'Lesson', '00.2', true);
    expect(ticked).toContain('- [x] Lesson `00.2` Set up your machine');
    expect(setDone(ticked, 'Lesson', '00.2', false)).toBe(PROGRESS);
    expect(setDone(PROGRESS, 'Goal', 'G1', true)).toContain('- [x] I deployed my game');
    expect(setDone(PROGRESS, 'Lesson', '99.9', true)).toBe(PROGRESS);
  });

  it('keeps Windows line endings', () => {
    const crlf = PROGRESS.replaceAll('\n', '\r\n');
    expect(setDone(crlf, 'Lesson', '00.2', true)).toContain('Set up your machine\r\n');
  });

  it('counts, finds the next item, and writes the summary', () => {
    const stats = computeStats(parseProgress(PROGRESS));
    expect(stats.counts.Lesson).toEqual([1, 2]);
    expect(stats.everything).toEqual([1, 4]);
    expect(stats.nextUp?.id).toBe('00.2');
    const summary = writeSummary(PROGRESS, { today: '2026-12-01' });
    expect(summary).toContain('**Overall: 25%**');
    expect(summary).toContain('| Lessons | 1 / 2 |');
    expect(summary).toContain('**Next up:** Lesson 00.2 Set up your machine');
    expect(summary).not.toContain('_Run it._');
  });
});

describe('exercise files', () => {
  it('knows which file the learner edits', () => {
    expect(editFileName(['exercise.test.ts', 'exercise.ts', 'types.check.ts'])).toBe('exercise.ts');
    expect(editFileName(['engine.ts', 'exercise.test.tsx', 'exercise.tsx'])).toBe('exercise.tsx');
    expect(editFileName(['exercise.test.ts', 'mutation.test.ts', 'subject.ts'])).toBe('exercise.test.ts');
  });

  it('splits the header from the brief and finds the lessons', () => {
    const source = fs.readFileSync('exercises/12-testing/01-write-unit-tests/exercise.test.ts', 'utf8');
    const spec = parseSpec(source);
    expect(spec.header).toContain('Exercise 12-01 · write-unit-tests');
    expect(spec.lessonIds).toEqual(['12.1', '12.2']);
    expect(spec.brief.startsWith('This time YOU write the tests.')).toBe(true);
  });

  it('orders lesson ids numerically', () => {
    expect(['13.10', '13.9', '13.2'].sort(compareLessonIds)).toEqual(['13.2', '13.9', '13.10']);
  });

  it('pulls one exercise’s hint levels out of HINTS.md', () => {
    const hints = parseHints(fs.readFileSync('exercises/15-node-and-express/HINTS.md', 'utf8'), '15-03');
    expect(hints.intro).toContain('one level at a time');
    expect(hints.levels.map((l) => l.title)).toEqual(['Level 1 · Nudge', 'Level 2 · Direction', 'Level 3 · Walkthrough']);
    expect(hints.levels[0]?.body).toContain('A validation middleware');
    expect(parseHints('# Hints\n', '99-99').levels).toEqual([]);
  });
});

describe('markdown rendering', async () => {
  const renderer = await createMarkdownRenderer();

  it('makes GitHub-style heading anchors', () => {
    expect(slugify('4.4 Smithing (processing)')).toBe('44-smithing-processing');
    expect(slugify('Why `useEffect`?')).toBe('why-useeffect');
  });

  it('renders headings, rewritten links, numbered checkboxes and scrollable tables', () => {
    const md = '# Title\n\n## Part A\n\n## Part A\n\n[next](02-next.md) [web](https://example.com)\n\n- [ ] one\n- [x] two\n\n| a |\n|---|\n| 1 |\n';
    const out = renderer.render(md, 'course/01-x/01-a.md', (href) => ({ href: `/learn/${href}`, internal: true }));
    expect(out.title).toBe('Title');
    expect(out.headings).toEqual([
      { id: 'part-a', text: 'Part A', level: 2 },
      { id: 'part-a-1', text: 'Part A', level: 2 },
    ]);
    expect(out.html).toContain('<a href="/learn/02-next.md" data-internal>next</a>');
    expect(out.html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(out.html).toContain('data-check-index="0"');
    expect(out.html).toContain('checked="" disabled="" type="checkbox" data-check-index="1"');
    expect(out.html).toContain('<div class="table-wrap"><table>');
  });

  it('highlights code for both themes', () => {
    const out = renderer.render('```ts\nconst a = 1;\n```\n', 'x.md', () => null);
    expect(out.html).toContain('class="code-block"');
    expect(out.html).toContain('--shiki-dark');
  });
});

describe('paths from the browser', () => {
  it('rejects anything outside the repo or in private folders', () => {
    expect(safeRelPath('course/00-start-here/README.md')).toBe('course/00-start-here/README.md');
    expect(safeRelPath('/course//00-start-here/./README.md')).toBe('course/00-start-here/README.md');
    for (const bad of ['../etc/passwd', 'course/../../x', 'node_modules/x/README.md', '.git/config', '', 42, 'a\0b']) {
      expect(safeRelPath(bad), String(bad)).toBeNull();
    }
  });
});

describe('vitest reports', () => {
  const report: VitestReport = {
    testResults: [
      {
        name: `${process.cwd()}/exercises/01-x/01-y/exercise.test.ts`,
        status: 'failed',
        assertionResults: [
          { ancestorTitles: ['sum'], title: 'adds', status: 'passed', failureMessages: [], duration: 3 },
          {
            ancestorTitles: ['sum'],
            title: 'handles empty',
            status: 'failed',
            failureMessages: [`\x1b[31mAssertionError: expected 1 to be 0\x1b[0m\n    at ${process.cwd()}/exercises/01-x/01-y/exercise.test.ts:9:3\n    at node_modules/vitest/x.js:1:1`],
            duration: 2,
          },
        ],
      },
    ],
  };

  it('summarises a run, with clean failure messages', () => {
    const run = parseVitestReport(report, '01-01', 1200, '2026-12-01T10:00:00.000Z');
    expect(run).toMatchObject({ status: 'failed', passed: 1, failed: 1, total: 2 });
    expect(run.files[0]?.file).toBe('exercises/01-x/01-y/exercise.test.ts');
    expect(run.files[0]?.tests[1]?.failure).toBe('AssertionError: expected 1 to be 0\n    at exercises/01-x/01-y/exercise.test.ts:9:3');
  });

  it('only passes when every file passes and has tests', () => {
    const passing = structuredClone(report);
    passing.testResults[0]!.status = 'passed';
    passing.testResults[0]!.assertionResults = passing.testResults[0]!.assertionResults.slice(0, 1);
    expect(parseVitestReport(passing, '01-01', 1, 'now').status).toBe('passed');
    const empty = { testResults: [{ name: 'x.test.ts', status: 'failed', message: 'SyntaxError: Unexpected token', assertionResults: [] }] };
    const broken = parseVitestReport(empty, '01-01', 1, 'now');
    expect(broken.status).toBe('failed');
    expect(broken.files[0]?.error).toBe('SyntaxError: Unexpected token');
  });

  it('strips colours and library frames', () => {
    expect(cleanFailure('\x1b[2mhi\x1b[0m\n at node_modules/a.js\nend', '/root')).toBe('hi\nend');
  });

  it('shortens Windows paths, which Vitest prints with forward slashes', () => {
    const message = 'Error: nope\r\n    at f (C:/Users/jo/IdleGame/exercises/01-x/01-y/exercise.ts:3:9)\r\n';
    expect(cleanFailure(message, 'C:\\Users\\jo\\IdleGame')).toBe('Error: nope\n    at f (exercises/01-x/01-y/exercise.ts:3:9)');
  });
});

describe('journal', () => {
  const journal = '# Learning Journal\n\nIntro\n\n## Entries\n\n<!-- Newest at the top. -->\n';
  const entry = { date: '2026-12-01', items: '01.2, 01-02', time: '1h', learned: 'Closures!', confused: '', question: 'Why?' };

  it('adds entries newest first in the template format', () => {
    const once = addEntry(journal, entry);
    const twice = addEntry(once, { ...entry, date: '2026-12-02', learned: 'Promises' });
    expect(once).toContain('### 2026-12-01 · Lessons/exercises: 01.2, 01-02 · Time: 1h\n\n**What I learned:** Closures!');
    expect(once).toContain('**What confused me / where I got stuck:** —');
    expect(parseJournal(twice).map((e) => e.heading)).toEqual([
      '2026-12-02 · Lessons/exercises: 01.2, 01-02 · Time: 1h',
      '2026-12-01 · Lessons/exercises: 01.2, 01-02 · Time: 1h',
    ]);
  });

  it('reads the real journal template without inventing entries', () => {
    expect(parseJournal(fs.readFileSync('JOURNAL.md', 'utf8'))).toEqual([]);
  });
});

describe('search text', () => {
  it('drops link targets and formatting', () => {
    expect(plainText('## A **bold** [link](x.md) `code`')).toBe('A bold link code');
  });
});
