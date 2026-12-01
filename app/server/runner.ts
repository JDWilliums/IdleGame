// Running an exercise's tests from the app: spawn Vitest with the JSON
// reporter, turn its report into a TestRun, and optionally re-run whenever a
// file in the exercise folder changes (like `npm run watch`).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { TestCase, TestFileResult, TestRun } from '../shared/types';
import type { ExerciseEntry } from './course';
import { abs, rel, ROOT } from './paths';

const VITEST_BIN = abs('node_modules/vitest/vitest.mjs');
const RUN_TIMEOUT_MS = 180_000;
const WATCH_DEBOUNCE_MS = 500;
const MAX_PARALLEL_RUNS = 2;

/** The parts of Vitest's JSON report we use. */
export type VitestReport = {
  testResults: {
    name: string;
    status: string;
    message?: string;
    assertionResults: {
      ancestorTitles: string[];
      title: string;
      status: string;
      failureMessages?: string[] | null;
      duration?: number | null;
    }[];
  }[];
};

const ANSI = /\x1b\[[0-9;]*m/g;

const STACK_FRAME = /^\s+at /;
const NOISE = /node_modules|node:internal|<anonymous>/;

/**
 * Make a failure message readable: no colour codes, short paths, and only the
 * first two stack frames from your own files (where the problem probably is).
 */
export function cleanFailure(message: string, root = ROOT): string {
  // On Windows, Vitest prints C:/Users/… (forward slashes) even though the repo path is C:\Users\…
  const prefixes = [`${root}${path.sep}`, `${root}/`, `${root.replaceAll('\\', '/')}/`];
  let text = message.replace(ANSI, '').replaceAll('\r\n', '\n');
  for (const prefix of prefixes) text = text.replaceAll(prefix, '');
  const lines = text.split('\n');
  const kept: string[] = [];
  let frames = 0;
  for (const line of lines) {
    if (!STACK_FRAME.test(line)) {
      if (!NOISE.test(line)) kept.push(line);
      continue;
    }
    if (NOISE.test(line) || frames >= 2) continue;
    kept.push(line);
    frames++;
  }
  return kept.slice(0, 30).join('\n').trim();
}

export function parseVitestReport(report: VitestReport, exerciseId: string, durationMs: number, finishedAt: string): TestRun {
  const files: TestFileResult[] = report.testResults.map((file) => {
    const tests: TestCase[] = file.assertionResults.map((a) => ({
      name: a.title,
      ancestors: a.ancestorTitles,
      status: a.status === 'passed' ? 'passed' : a.status === 'failed' ? 'failed' : 'skipped',
      failure: a.failureMessages?.length ? cleanFailure(a.failureMessages.join('\n')) : null,
      durationMs: a.duration ?? null,
    }));
    const failed = file.status !== 'passed' || tests.length === 0 || tests.some((t) => t.status !== 'passed');
    return {
      file: rel(file.name),
      status: failed ? 'failed' : 'passed',
      error: file.message ? cleanFailure(file.message) : tests.length === 0 && file.status !== 'passed' ? 'This test file failed to run.' : null,
      tests,
    };
  });
  const all = files.flatMap((f) => f.tests);
  const passed = all.filter((t) => t.status === 'passed').length;
  const ok = files.length > 0 && files.every((f) => f.status === 'passed');
  return {
    exerciseId,
    status: ok ? 'passed' : 'failed',
    passed,
    failed: all.length - passed,
    total: all.length,
    finishedAt,
    durationMs,
    files,
    error: null,
  };
}

/** Environment for the child Vitest: no inherited test-runner settings, no colours. */
function childEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('VITEST') || key === 'NODE_OPTIONS' || key === 'SOLUTIONS') continue;
    env[key] = value;
  }
  return { ...env, NO_COLOR: '1', FORCE_COLOR: '0' };
}

export function runVitestJson(exercise: ExerciseEntry): Promise<TestRun> {
  const outDir = abs('.progress/app-runs');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${exercise.id}.json`);
  fs.rmSync(outFile, { force: true });
  const started = Date.now();

  return new Promise((resolve) => {
    const child = spawn(process.execPath, [VITEST_BIN, 'run', exercise.relDir, '--reporter=json', `--outputFile=${outFile}`], {
      cwd: ROOT,
      env: childEnv(),
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-8_000);
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT_MS);

    child.on('close', () => {
      clearTimeout(timer);
      const finishedAt = new Date().toISOString();
      const durationMs = Date.now() - started;
      try {
        const report = JSON.parse(fs.readFileSync(outFile, 'utf8')) as VitestReport;
        resolve(parseVitestReport(report, exercise.id, durationMs, finishedAt));
      } catch {
        resolve({
          exerciseId: exercise.id,
          status: 'error',
          passed: 0,
          failed: 0,
          total: 0,
          finishedAt,
          durationMs,
          files: [],
          error: cleanFailure(stderr) || 'The tests could not run. Try `npm test` in a terminal to see why.',
        });
      }
    });
  });
}

type RunnerOptions = {
  findExercise: (id: string) => ExerciseEntry | undefined;
  onStart: (id: string) => void;
  onFinish: (id: string, run: TestRun) => void;
  run?: (exercise: ExerciseEntry) => Promise<TestRun>;
};

export class TestRunner {
  private readonly running = new Map<string, Promise<TestRun>>();
  private readonly rerun = new Set<string>();
  private readonly watchers = new Map<string, { watcher: fs.FSWatcher; timer: NodeJS.Timeout | null }>();
  private readonly waiting: (() => void)[] = [];
  private active = 0;
  private readonly options: RunnerOptions;

  constructor(options: RunnerOptions) {
    this.options = options;
  }

  isRunning(id: string) {
    return this.running.has(id);
  }

  isWatching(id: string) {
    return this.watchers.has(id);
  }

  watched(): string[] {
    return [...this.watchers.keys()];
  }

  /** Run an exercise's tests. A request during a run queues exactly one more run. */
  run(id: string): Promise<TestRun> {
    const current = this.running.get(id);
    if (current) {
      this.rerun.add(id);
      return current;
    }
    const exercise = this.options.findExercise(id);
    if (!exercise) return Promise.reject(new Error(`Unknown exercise ${id}`));

    const promise = (async () => {
      await this.slot();
      try {
        this.options.onStart(id);
        const result = await (this.options.run ?? runVitestJson)(exercise);
        this.options.onFinish(id, result);
        return result;
      } finally {
        this.release();
        this.running.delete(id);
        if (this.rerun.delete(id)) void this.run(id).catch(() => {});
      }
    })();
    this.running.set(id, promise);
    return promise;
  }

  setWatching(id: string, on: boolean): boolean {
    const existing = this.watchers.get(id);
    if (!on) {
      if (existing) {
        existing.watcher.close();
        if (existing.timer) clearTimeout(existing.timer);
        this.watchers.delete(id);
      }
      return false;
    }
    if (existing) return true;
    const exercise = this.options.findExercise(id);
    if (!exercise) return false;
    const entry = { watcher: fs.watch(exercise.dir), timer: null as NodeJS.Timeout | null };
    entry.watcher.on('change', () => {
      if (entry.timer) clearTimeout(entry.timer);
      entry.timer = setTimeout(() => void this.run(id).catch(() => {}), WATCH_DEBOUNCE_MS);
    });
    entry.watcher.on('error', () => this.setWatching(id, false));
    this.watchers.set(id, entry);
    return true;
  }

  stopAll() {
    for (const id of [...this.watchers.keys()]) this.setWatching(id, false);
  }

  private slot(): Promise<void> {
    if (this.active < MAX_PARALLEL_RUNS) {
      this.active++;
      return Promise.resolve();
    }
    return new Promise((resolve) =>
      this.waiting.push(() => {
        this.active++;
        resolve();
      }),
    );
  }

  private release() {
    this.active--;
    this.waiting.shift()?.();
  }
}
