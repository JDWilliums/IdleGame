// The course app's HTTP API. Built with createCourseApp(deps) so tests can
// pass their own files and a fake test runner (dependency injection, 15.6).
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { parseProgress, flattenItems, setDone, writeSummary } from '../../scripts/_progress.mjs';
import type {
  ExerciseDetail,
  FileResponse,
  ItemKind,
  JournalResponse,
  SolutionResponse,
  TestRun,
} from '../shared/types';
import {
  buildOverview,
  createLinkResolver,
  docMeta,
  exerciseNeighbours,
  itemKey,
  type CourseIndex,
} from './course';
import { createEventHub } from './events';
import { listExerciseFiles, parseHints, parseSpec, solutionFiles } from './exercises';
import { addEntry, parseJournal } from './journal';
import type { MarkdownRenderer, Rendered } from './markdown';
import { abs, safeRelPath, vscodeUrl } from './paths';
import { TestRunner } from './runner';
import { createSearch } from './search';
import type { StateStore } from './state';

export type CourseAppOptions = {
  index: CourseIndex;
  renderer: MarkdownRenderer;
  state: StateStore;
  /** Host headers to accept, e.g. "localhost:4321". null switches the check off (tests). */
  allowedHosts: Set<string> | null;
  files?: { progress: string; journal: string };
  /** Replace the real Vitest run (tests). */
  runTests?: ConstructorParameters<typeof TestRunner>[0]['run'];
  watchProgressFile?: boolean;
};

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const EXT_LANG: Record<string, string> = { '.ts': 'ts', '.tsx': 'tsx', '.js': 'js', '.mjs': 'js', '.json': 'json', '.css': 'css', '.html': 'html', '.yml': 'yaml', '.yaml': 'yaml', '.sql': 'sql' };

export function createCourseApp(options: CourseAppOptions) {
  const { index, renderer, state } = options;
  const files = options.files ?? { progress: abs('PROGRESS.md'), journal: abs('JOURNAL.md') };
  const events = createEventHub();
  const search = createSearch(index);
  const resolveLink = createLinkResolver(index);
  const lastRuns = new Map<string, TestRun>();
  const docCache = new Map<string, { mtimeMs: number; rendered: Rendered }>();

  const readProgress = () => fs.readFileSync(files.progress, 'utf8');

  /** Apply a change to PROGRESS.md, refresh its summary, and remember completion dates. */
  function changeProgress(kind: ItemKind, id: string, done: boolean): boolean {
    const before = readProgress();
    const item = flattenItems(parseProgress(before)).find((i) => i.kind === kind && i.id === id);
    if (!item) return false;
    if (item.done === done) return true;
    fs.writeFileSync(files.progress, writeSummary(setDone(before, kind, id, done), { today: today() }));
    state.updateSaved((s) => {
      if (done) s.completions[itemKey(kind, id)] = new Date().toISOString();
      else delete s.completions[itemKey(kind, id)];
    });
    events.broadcast({ type: 'progress' });
    return true;
  }

  const runner = new TestRunner({
    findExercise: (id) => index.exercises.get(id),
    run: options.runTests,
    onStart: (id) => events.broadcast({ type: 'run-started', exerciseId: id }),
    onFinish: (id, run) => {
      lastRuns.set(id, run);
      state.updateLocal((s) => {
        s.runs[id] = { status: run.status, passed: run.passed, total: run.total, finishedAt: run.finishedAt };
      });
      if (run.status === 'passed') {
        state.updateSaved((s) => {
          s.solutions[id] ??= 'passed';
        });
      }
      // Exactly the rule `npm run progress` uses: ticked when every test passes.
      if (run.status !== 'error') changeProgress('Exercise', id, run.status === 'passed');
      events.broadcast({ type: 'run-finished', exerciseId: id, run });
    },
  });

  function render(docPath: string): Rendered {
    const absolute = abs(docPath);
    const { mtimeMs } = fs.statSync(absolute);
    const cached = docCache.get(docPath);
    if (cached && cached.mtimeMs === mtimeMs) return cached.rendered;
    const rendered = renderer.render(fs.readFileSync(absolute, 'utf8'), docPath, resolveLink);
    docCache.set(docPath, { mtimeMs, rendered });
    return rendered;
  }

  function exercise(id: string) {
    const ex = index.exercises.get(id);
    if (!ex) throw new HttpError(404, 'NOT_FOUND', `There's no exercise ${id}`);
    return ex;
  }

  /** Only the student's own documents: no solutions, nothing outside the repo. */
  function readablePath(input: unknown, { markdown }: { markdown: boolean }): string {
    const relPath = safeRelPath(input);
    if (!relPath || relPath.startsWith('solutions/') || relPath.startsWith('.course-app/')) {
      throw new HttpError(404, 'NOT_FOUND', 'That file is not available');
    }
    if (markdown !== relPath.endsWith('.md')) throw new HttpError(404, 'NOT_FOUND', 'That file is not available');
    const absolute = abs(relPath);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new HttpError(404, 'NOT_FOUND', `${relPath} doesn't exist`);
    return relPath;
  }

  const app = express();
  app.disable('x-powered-by');

  // Only this computer's browser may use the app. Checking Host stops DNS
  // rebinding; checking Origin stops other websites posting to it (17.6).
  app.use((req, res, next) => {
    if (!options.allowedHosts) return next();
    const host = req.headers.host ?? '';
    const origin = req.headers.origin;
    const originOk = !origin || [...options.allowedHosts].some((h) => origin === `http://${h}`);
    if (!options.allowedHosts.has(host) || (req.method !== 'GET' && !originOk)) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Open the course app from http://localhost' } });
      return;
    }
    next();
  });
  app.use('/api', express.json({ limit: '100kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/course', (_req, res) => {
    res.json(buildOverview(index, readProgress(), state.saved(), state.local()));
  });

  const ProgressBody = z.object({
    kind: z.enum(['Lesson', 'Project', 'Milestone', 'Goal']),
    id: z.string().min(1).max(10),
    done: z.boolean(),
  });
  app.post('/api/progress', (req, res) => {
    const body = ProgressBody.parse(req.body);
    if (!changeProgress(body.kind, body.id, body.done)) throw new HttpError(404, 'NOT_FOUND', `No ${body.kind} ${body.id} in PROGRESS.md`);
    res.json(buildOverview(index, readProgress(), state.saved(), state.local()));
  });

  const VisitBody = z.object({ route: z.string().startsWith('/').max(400), title: z.string().max(200) });
  app.post('/api/visit', (req, res) => {
    const visit = VisitBody.parse(req.body);
    state.updateLocal((s) => {
      s.lastVisited = { ...visit, at: new Date().toISOString() };
    });
    res.status(204).end();
  });

  app.get('/api/doc', (req, res) => {
    const docPath = readablePath(req.query.path, { markdown: true });
    const rendered = render(docPath);
    res.json({ path: docPath, ...rendered, ...docMeta(index, readProgress(), state.saved(), docPath) });
  });

  const ChecklistBody = z.object({ path: z.string(), index: z.number().int().min(0).max(500), checked: z.boolean() });
  app.post('/api/checklist', (req, res) => {
    const body = ChecklistBody.parse(req.body);
    const docPath = readablePath(body.path, { markdown: true });
    const kind = index.docItems.get(docPath)?.kind;
    if (kind !== 'Project' && kind !== 'Milestone') throw new HttpError(400, 'NOT_A_CHECKLIST', 'Only projects and milestones have saved checklists');
    const saved = state.updateSaved((s) => {
      const list = s.checklists[docPath] ?? [];
      while (list.length <= body.index) list.push(false);
      list[body.index] = body.checked;
      s.checklists[docPath] = list;
    });
    res.json({ checklist: saved.checklists[docPath] });
  });

  app.get('/api/file', (req, res) => {
    const filePath = readablePath(req.query.path, { markdown: false });
    const absolute = abs(filePath);
    if (fs.statSync(absolute).size > 300_000) throw new HttpError(413, 'TOO_LARGE', 'That file is too large to show here');
    const lang = EXT_LANG[path.extname(filePath)] ?? 'text';
    const body: FileResponse = { path: filePath, html: renderer.highlight(fs.readFileSync(absolute, 'utf8'), lang), vscodeUrl: vscodeUrl(filePath) };
    res.json(body);
  });

  app.get('/api/exercise/:id', (req, res) => {
    const ex = exercise(req.params.id);
    const nav = exerciseNeighbours(index, readProgress(), ex.id);
    if (!nav.item) throw new HttpError(404, 'NOT_FOUND', `Exercise ${ex.id} isn't listed in PROGRESS.md`);
    const exerciseFiles = listExerciseFiles(ex);
    const edit = exerciseFiles.find((f) => f.role === 'edit');
    const spec = edit ? parseSpec(fs.readFileSync(abs(edit.path), 'utf8')).brief : '';
    const hintsText = fs.existsSync(abs(ex.hints)) ? fs.readFileSync(abs(ex.hints), 'utf8') : '';
    const hints = parseHints(hintsText, ex.id);
    const renderPart = (md: string) => renderer.render(md, ex.hints, resolveLink).html;
    const saved = state.saved();
    const body: ExerciseDetail = {
      item: nav.item,
      module: nav.module(ex.module),
      lesson: nav.lesson(ex.lessonId),
      spec,
      files: exerciseFiles,
      hints: { introHtml: renderPart(hints.intro), levels: hints.levels.map((l) => ({ title: l.title, html: renderPart(l.body) })) },
      hintsRevealed: Math.min(saved.hints[ex.id] ?? 0, hints.levels.length),
      solution: nav.item.done || saved.solutions[ex.id] ? 'unlocked' : 'locked',
      lastRun: lastRuns.get(ex.id) ?? null,
      running: runner.isRunning(ex.id),
      watching: runner.isWatching(ex.id),
      command: `npm run watch ${ex.id}`,
      prev: nav.prev,
      next: nav.next,
    };
    res.json(body);
  });

  app.post('/api/exercise/:id/run', async (req, res) => {
    const ex = exercise(req.params.id);
    res.json(await runner.run(ex.id));
  });

  app.post('/api/exercise/:id/watch', (req, res) => {
    const ex = exercise(req.params.id);
    const { on } = z.object({ on: z.boolean() }).parse(req.body);
    const watching = runner.setWatching(ex.id, on);
    state.updateLocal((s) => {
      s.watching = runner.watched();
    });
    events.broadcast({ type: 'watch', exerciseId: ex.id, watching });
    if (watching) void runner.run(ex.id).catch(() => {});
    res.json({ watching });
  });

  app.post('/api/exercise/:id/hints', (req, res) => {
    const ex = exercise(req.params.id);
    const { revealed } = z.object({ revealed: z.number().int().min(0).max(10) }).parse(req.body);
    const saved = state.updateSaved((s) => {
      s.hints[ex.id] = revealed;
    });
    res.json({ revealed: saved.hints[ex.id] });
  });

  app.get('/api/exercise/:id/solution', (req, res) => {
    const ex = exercise(req.params.id);
    const done = exerciseNeighbours(index, readProgress(), ex.id).item?.done ?? false;
    if (!done && !state.saved().solutions[ex.id]) {
      throw new HttpError(403, 'SOLUTION_LOCKED', 'Pass the exercise first, or unlock the solution deliberately');
    }
    const body: SolutionResponse = {
      files: solutionFiles(ex).map((p) => ({ path: p, html: renderer.highlight(fs.readFileSync(abs(p), 'utf8'), EXT_LANG[path.extname(p)] ?? 'ts') })),
    };
    res.json(body);
  });

  app.post('/api/exercise/:id/unlock-solution', (req, res) => {
    const ex = exercise(req.params.id);
    z.object({ confirm: z.literal(true) }).parse(req.body);
    state.updateSaved((s) => {
      s.solutions[ex.id] ??= 'forced';
    });
    res.json({ solution: 'unlocked' });
  });

  app.get('/api/journal', (_req, res) => {
    const text = fs.existsSync(files.journal) ? fs.readFileSync(files.journal, 'utf8') : '';
    const entries = parseJournal(text).map((e) => ({ heading: e.heading, html: renderer.render(e.body, 'JOURNAL.md', resolveLink).html }));
    const doneToday = Object.entries(state.saved().completions)
      .filter(([, at]) => at.slice(0, 10) === today())
      .map(([key]) => key.split(':')[1] ?? '')
      .filter(Boolean);
    const body: JournalResponse = { entries, suggestedItems: doneToday };
    res.json(body);
  });

  const JournalBody = z.object({
    date: z.iso.date(),
    items: z.string().max(300),
    time: z.string().max(40),
    learned: z.string().max(10_000),
    confused: z.string().max(10_000),
    question: z.string().max(5_000),
  });
  app.post('/api/journal', (req, res) => {
    const entry = JournalBody.parse(req.body);
    if (!entry.learned.trim() && !entry.confused.trim() && !entry.question.trim()) {
      throw new HttpError(400, 'EMPTY_ENTRY', 'Write at least one answer');
    }
    const text = fs.existsSync(files.journal) ? fs.readFileSync(files.journal, 'utf8') : '# Learning Journal\n';
    fs.writeFileSync(files.journal, addEntry(text, entry));
    res.status(201).json({ ok: true });
  });

  app.get('/api/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '';
    res.json({ results: search.search(q) });
  });

  app.get('/api/events', (req, res) => {
    events.subscribe(res);
  });

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'No such API route')));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: z.prettifyError(err) } });
      return;
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong in the course app (see the terminal)' } });
  });

  // Notice edits made outside the app (by hand, or by `npm run progress`).
  let progressWatcher = false;
  if (options.watchProgressFile) {
    fs.watchFile(files.progress, { interval: 1000 }, () => events.broadcast({ type: 'progress' }));
    progressWatcher = true;
  }

  // Resume watching the exercises that were being watched last time.
  for (const id of state.local().watching) runner.setWatching(id, true);

  return {
    app,
    runner,
    events,
    close() {
      runner.stopAll();
      events.close();
      if (progressWatcher) fs.unwatchFile(files.progress);
    },
  };
}
