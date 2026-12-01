import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CourseOverview, DocResponse, ExerciseDetail, TestRun } from '../shared/types';
import { createCourseApp } from './app';
import { buildIndex, createLinkResolver, type CourseIndex } from './course';
import { createMarkdownRenderer, type MarkdownRenderer } from './markdown';
import { createStateStore } from './state';

let index: CourseIndex;
let renderer: MarkdownRenderer;
let tmp: string;
let course: ReturnType<typeof createCourseApp>;
let nextRun: TestRun['status'] = 'passed';

beforeAll(async () => {
  index = buildIndex();
  renderer = await createMarkdownRenderer();
});

beforeEach(() => {
  // Work on copies, so tests never touch the real PROGRESS.md or JOURNAL.md.
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'course-app-'));
  fs.copyFileSync('PROGRESS.md', path.join(tmp, 'PROGRESS.md'));
  fs.copyFileSync('JOURNAL.md', path.join(tmp, 'JOURNAL.md'));
  nextRun = 'passed';
  course = createCourseApp({
    index,
    renderer,
    state: createStateStore({ saved: path.join(tmp, 'state.json'), local: path.join(tmp, 'local.json') }),
    allowedHosts: new Set(['localhost:4321']),
    files: { progress: path.join(tmp, 'PROGRESS.md'), journal: path.join(tmp, 'JOURNAL.md') },
    runTests: async (ex) => ({
      exerciseId: ex.id,
      status: nextRun,
      passed: nextRun === 'passed' ? 3 : 1,
      failed: nextRun === 'passed' ? 0 : 2,
      total: 3,
      finishedAt: new Date().toISOString(),
      durationMs: 5,
      files: [],
      error: null,
    }),
  });
});

afterEach(() => {
  course.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const api = () => ({
  get: (url: string) => request(course.app).get(url).set('Host', 'localhost:4321'),
  post: (url: string, body: object = {}) =>
    request(course.app).post(url).set('Host', 'localhost:4321').set('Origin', 'http://localhost:4321').send(body),
});

describe('the course index', () => {
  it('finds every lesson, exercise, project and milestone', () => {
    expect(index.lessonPaths.size).toBe(127);
    expect(index.exercises.size).toBe(63);
    expect(index.projectPaths.size).toBe(2);
    expect(index.milestonePaths.size).toBe(12);
    expect(index.exercises.get('15-03')?.lessonId).toBe('15.5');
    expect(index.exercises.get('12-01')?.lessonId).toBe('12.2');
  });

  it('turns course links into app routes', () => {
    const resolve = createLinkResolver(index);
    const from = 'course/15-node-and-express/README.md';
    expect(resolve('05-validation-and-error-handling.md#a-validation-middleware', from)).toEqual({
      href: '/learn/course/15-node-and-express/05-validation-and-error-handling.md#a-validation-middleware',
      internal: true,
    });
    expect(resolve('../../exercises/15-node-and-express/03-validation-middleware/exercise.ts', from)?.href).toBe('/exercise/15-03');
    expect(resolve('../16-databases/', from)?.href).toBe('/learn/course/16-databases/README.md');
    expect(resolve('../../package.json', from)?.href).toBe('/file/package.json');
    expect(resolve('#checkpoint-quiz', from)).toBeNull();
    expect(resolve('../../nope.md', from)?.href).toBe('/learn/nope.md');
  });
});

describe('security', () => {
  it('refuses other hosts and cross-site posts', async () => {
    await request(course.app).get('/api/course').set('Host', 'evil.example').expect(403);
    await request(course.app)
      .post('/api/progress')
      .set('Host', 'localhost:4321')
      .set('Origin', 'https://evil.example')
      .send({ kind: 'Lesson', id: '00.1', done: true })
      .expect(403);
  });

  it('never serves solutions or files outside the repo', async () => {
    await api().get('/api/doc?path=../../etc/passwd').expect(404);
    await api().get('/api/file?path=solutions/01-javascript-refresher/02-closures/exercise.ts').expect(404);
    await api().get('/api/file?path=.git/config').expect(404);
    await api().get('/api/exercise/01-02/solution').expect(403);
  });
});

describe('progress', () => {
  it('reports the whole course', async () => {
    const res = await api().get('/api/course').expect(200);
    const overview = res.body as CourseOverview;
    expect(overview.counts.Lesson).toEqual([0, 127]);
    expect(overview.nextUp).toMatchObject({ kind: 'Lesson', id: '00.1', route: '/learn/course/00-start-here/01-how-this-course-works.md' });
    expect(overview.hoursTotal).toBeGreaterThan(450);
    expect(overview.activity).toHaveLength(14);
  });

  it('ticks a lesson in PROGRESS.md and remembers when', async () => {
    const res = await api().post('/api/progress', { kind: 'Lesson', id: '00.1', done: true }).expect(200);
    expect((res.body as CourseOverview).nextUp?.id).toBe('00.2');
    const progress = fs.readFileSync(path.join(tmp, 'PROGRESS.md'), 'utf8');
    expect(progress).toContain('- [x] Lesson `00.1` How this course works');
    expect(progress).toContain('| Lessons | 1 / 127 |');
    const overview = (await api().get('/api/course')).body as CourseOverview;
    expect(overview.activity.at(-1)?.count).toBe(1);
  });

  it("doesn't let you tick exercises by hand", async () => {
    await api().post('/api/progress', { kind: 'Exercise', id: '00-01', done: true }).expect(400);
  });
});

describe('documents', () => {
  it('renders a lesson with its place in the course', async () => {
    const res = await api().get('/api/doc?path=course/15-node-and-express/05-validation-and-error-handling.md').expect(200);
    const doc = res.body as DocResponse;
    expect(doc.title).toBe('15.5 · Validation & error handling');
    expect(doc.item).toMatchObject({ kind: 'Lesson', id: '15.5' });
    expect(doc.prev?.id).toBe('15.4');
    expect(doc.next?.id).toBe('15.6');
    expect(doc.exercises.map((e) => e.id)).toEqual(['15-03', '15-04']);
    expect(doc.module?.items.length).toBeGreaterThan(8);
    expect(doc.headings.length).toBeGreaterThan(3);
  });

  it('saves capstone checklists', async () => {
    const docPath = 'capstone/milestones/C01-project-setup.md';
    expect(((await api().get(`/api/doc?path=${docPath}`)).body as DocResponse).checklist).toEqual([]);
    await api().post('/api/checklist', { path: docPath, index: 2, checked: true }).expect(200);
    expect(((await api().get(`/api/doc?path=${docPath}`)).body as DocResponse).checklist).toEqual([false, false, true]);
    await api().post('/api/checklist', { path: 'course/00-start-here/README.md', index: 0, checked: true }).expect(400);
  });
});

describe('exercises', () => {
  it('describes an exercise', async () => {
    const res = await api().get('/api/exercise/15-03').expect(200);
    const ex = res.body as ExerciseDetail;
    expect(ex.item.title).toBe('validation-middleware');
    expect(ex.lesson?.id).toBe('15.5');
    expect(ex.files.map((f) => `${f.role}:${f.name}`)).toEqual(['edit:exercise.ts', 'test:exercise.test.ts']);
    expect(ex.spec).toContain('TASK 1');
    expect(ex.hints.levels).toHaveLength(3);
    expect(ex.solution).toBe('locked');
    expect(ex.command).toBe('npm run watch 15-03');
  });

  it('ticks a passing exercise and unlocks its solution', async () => {
    const run = (await api().post('/api/exercise/15-03/run').expect(200)).body as TestRun;
    expect(run.status).toBe('passed');
    expect(fs.readFileSync(path.join(tmp, 'PROGRESS.md'), 'utf8')).toContain('- [x] Exercise `15-03` validation-middleware');
    const ex = (await api().get('/api/exercise/15-03')).body as ExerciseDetail;
    expect(ex.solution).toBe('unlocked');
    expect(ex.lastRun?.passed).toBe(3);
    const solution = await api().get('/api/exercise/15-03/solution').expect(200);
    expect(solution.body.files[0].path).toBe('solutions/15-node-and-express/03-validation-middleware/exercise.ts');
  });

  it('unticks an exercise whose tests fail again', async () => {
    await api().post('/api/exercise/15-03/run');
    nextRun = 'failed';
    await api().post('/api/exercise/15-03/run');
    expect(fs.readFileSync(path.join(tmp, 'PROGRESS.md'), 'utf8')).toContain('- [ ] Exercise `15-03` validation-middleware');
  });

  it('remembers revealed hints and deliberate solution unlocks', async () => {
    await api().post('/api/exercise/15-03/hints', { revealed: 2 }).expect(200);
    expect(((await api().get('/api/exercise/15-03')).body as ExerciseDetail).hintsRevealed).toBe(2);
    await api().post('/api/exercise/15-03/unlock-solution', {}).expect(400);
    await api().post('/api/exercise/15-03/unlock-solution', { confirm: true }).expect(200);
    await api().get('/api/exercise/15-03/solution').expect(200);
  });

  it('404s unknown exercises', async () => {
    await api().get('/api/exercise/99-99').expect(404);
  });
});

describe('journal and search', () => {
  it('adds a journal entry', async () => {
    await api()
      .post('/api/journal', { date: '2026-12-01', items: '00.1', time: '30m', learned: 'How the course works', confused: '', question: '' })
      .expect(201);
    const journal = (await api().get('/api/journal').expect(200)).body;
    expect(journal.entries[0].heading).toBe('2026-12-01 · Lessons/exercises: 00.1 · Time: 30m');
    await api().post('/api/journal', { date: '2026-12-01', items: '', time: '', learned: ' ', confused: '', question: '' }).expect(400);
  });

  it('finds lessons by their words', async () => {
    const res = await api().get('/api/search?q=optimistic concurrency').expect(200);
    const paths = res.body.results.map((r: { path: string }) => r.path);
    expect(paths).toContain('course/16-databases/04-constraints-transactions-and-concurrency.md');
  });
});
