// The course as data: what exists (from the files and SYLLABUS.md) combined
// with what you've done (from PROGRESS.md and the app's saved state).
import fs from 'node:fs';
import path from 'node:path';
import { listExercises, moduleTitle, type ExerciseInfo } from '../../scripts/_course.mjs';
import { computeStats, parseProgress, type ProgressItem, type ProgressPart } from '../../scripts/_progress.mjs';
import type {
  CourseItem,
  CourseOverview,
  CoursePart,
  DocResponse,
  ItemKind,
  ModuleRef,
} from '../shared/types';
import { compareLessonIds, lessonForExercise } from './exercises';
import type { LinkResolver } from './markdown';
import { abs } from './paths';
import type { LocalState, SavedState } from './state';

export type ModuleInfo = { number: string; dir: string; title: string; readme: string; hours: number | null };
export type ExerciseEntry = ExerciseInfo & { lessonId: string | null };
type DocKind = 'Lesson' | 'Project' | 'Milestone';

export type CourseIndex = {
  modules: Map<string, ModuleInfo>;
  /** "03.2" → "course/03-how-the-web-works/02-http-in-depth.md" */
  lessonPaths: Map<string, string>;
  projectPaths: Map<string, string>;
  milestonePaths: Map<string, string>;
  exercises: Map<string, ExerciseEntry>;
  /** document path → the item it is */
  docItems: Map<string, { kind: DocKind; id: string }>;
  projectHours: Map<string, number>;
  capstoneHours: number;
};

export function buildIndex(): CourseIndex {
  const syllabus = fs.readFileSync(abs('SYLLABUS.md'), 'utf8');
  const moduleHours = new Map<string, number>();
  for (const m of syllabus.matchAll(/^### Module (\d{2}) · .*?\((\d+)h\)/gm)) moduleHours.set(m[1]!, Number(m[2]));
  const capstoneHours = Number(/^## Part 6 .*?\((\d+)h\)/m.exec(syllabus)?.[1] ?? 0);

  const lessonPaths = new Map<string, string>();
  for (const m of syllabus.matchAll(/^\| (\d{2}\.\d+) \| \[.+?\]\((course\/[^)]+\.md)\) \|/gm)) lessonPaths.set(m[1]!, m[2]!);
  const projectPaths = new Map<string, string>();
  for (const m of syllabus.matchAll(/^Project: \*\*(P\d+)\*\* \[.+?\]\((course\/projects\/[^)]+\.md)\)/gm)) projectPaths.set(m[1]!, m[2]!);
  const milestonePaths = new Map<string, string>();
  for (const m of syllabus.matchAll(/^\| (C\d{2}) \| \[.+?\]\((capstone\/milestones\/[^)]+\.md)\) \|/gm)) milestonePaths.set(m[1]!, m[2]!);

  const modules = new Map<string, ModuleInfo>();
  for (const dir of fs.readdirSync(abs('course')).sort()) {
    const match = /^(\d{2})-/.exec(dir);
    if (!match || !fs.statSync(abs(`course/${dir}`)).isDirectory()) continue;
    modules.set(match[1]!, {
      number: match[1]!,
      dir,
      title: moduleTitle(match[1]!),
      readme: `course/${dir}/README.md`,
      hours: moduleHours.get(match[1]!) ?? null,
    });
  }

  const exercises = new Map<string, ExerciseEntry>();
  for (const ex of listExercises()) exercises.set(ex.id, { ...ex, lessonId: lessonForExercise(ex) });

  const docItems = new Map<string, { kind: DocKind; id: string }>();
  for (const [id, p] of lessonPaths) docItems.set(p, { kind: 'Lesson', id });
  for (const [id, p] of projectPaths) docItems.set(p, { kind: 'Project', id });
  for (const [id, p] of milestonePaths) docItems.set(p, { kind: 'Milestone', id });

  const projectHours = new Map<string, number>();
  for (const [id, p] of projectPaths) {
    const hours = /⏱ ~(\d+) hours/.exec(fs.readFileSync(abs(p), 'utf8'))?.[1];
    projectHours.set(id, hours ? Number(hours) : 0);
  }

  return { modules, lessonPaths, projectPaths, milestonePaths, exercises, docItems, projectHours, capstoneHours };
}

export function routeFor(index: CourseIndex, kind: ItemKind, id: string): string | null {
  switch (kind) {
    case 'Lesson': {
      const p = index.lessonPaths.get(id);
      return p ? `/learn/${p}` : null;
    }
    case 'Exercise':
      return index.exercises.has(id) ? `/exercise/${id}` : null;
    case 'Project': {
      const p = index.projectPaths.get(id);
      return p ? `/learn/${p}` : null;
    }
    case 'Milestone': {
      const p = index.milestonePaths.get(id);
      return p ? `/learn/${p}` : null;
    }
    case 'Goal':
      return null;
  }
}

const toItem = (index: CourseIndex, item: ProgressItem): CourseItem => ({
  kind: item.kind,
  id: item.id,
  title: item.title,
  done: item.done,
  route: routeFor(index, item.kind, item.id),
});

export const itemKey = (kind: ItemKind, id: string) => `${kind}:${id}`;

function moduleRef(index: CourseIndex, number: string): ModuleRef {
  const m = index.modules.get(number);
  return { number, title: m?.title ?? `Module ${number}`, route: m ? `/learn/${m.readme}` : null };
}

/** Every trackable item except the final goals, in course order. */
function orderedItems(index: CourseIndex, parts: ProgressPart[]): CourseItem[] {
  return parts.flatMap((p) => p.sections.flatMap((s) => s.items.filter((i) => i.kind !== 'Goal').map((i) => toItem(index, i))));
}

export function buildOverview(
  index: CourseIndex,
  progressText: string,
  saved: SavedState,
  local: LocalState,
  now = new Date(),
): CourseOverview {
  const raw = parseProgress(progressText);
  const stats = computeStats(raw);
  let hoursTotal = 0;
  let hoursRemaining = 0;

  const parts: CoursePart[] = raw.map((part) => ({
    number: part.number,
    title: part.title,
    sections: part.sections.map((section) => {
      const items = section.items.map((i) => toItem(index, i));
      let hours: number | null = null;
      if (section.module) {
        hours = index.modules.get(section.module)?.hours ?? null;
        const work = items.filter((i) => i.kind === 'Lesson' || i.kind === 'Exercise');
        const done = work.filter((i) => i.done).length;
        if (hours) {
          hoursTotal += hours;
          hoursRemaining += work.length ? hours * (1 - done / work.length) : hours;
        }
      } else if (items.some((i) => i.kind === 'Milestone')) {
        hours = index.capstoneHours;
        const milestones = items.filter((i) => i.kind === 'Milestone');
        hoursTotal += hours;
        hoursRemaining += hours * (1 - milestones.filter((i) => i.done).length / milestones.length);
      }
      for (const project of items.filter((i) => i.kind === 'Project')) {
        const h = index.projectHours.get(project.id) ?? 0;
        hoursTotal += h;
        if (!project.done) hoursRemaining += h;
      }
      return {
        module: section.module,
        title: section.title,
        hours,
        route: section.module ? moduleRef(index, section.module).route : items.some((i) => i.kind === 'Milestone') ? '/learn/capstone/README.md' : null,
        items,
      };
    }),
  }));

  // Items finished per day, for the last 14 days.
  const days = new Map<string, number>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    days.set(d.toISOString().slice(0, 10), 0);
  }
  for (const at of Object.values(saved.completions)) {
    const day = at.slice(0, 10);
    if (days.has(day)) days.set(day, (days.get(day) ?? 0) + 1);
  }

  const recentRuns = Object.entries(local.runs)
    .sort(([, a], [, b]) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, 5)
    .map(([exerciseId, run]) => ({ exerciseId, title: index.exercises.get(exerciseId)?.name ?? exerciseId, ...run }));

  return {
    parts,
    counts: stats.counts,
    overall: stats.everything,
    nextUp: stats.nextUp ? toItem(index, stats.nextUp) : null,
    hoursTotal: Math.round(hoursTotal),
    hoursRemaining: Math.round(hoursRemaining),
    lastVisited: local.lastVisited,
    activity: [...days].map(([date, count]) => ({ date, count })),
    recentRuns,
  };
}

/** Everything about a document except its rendered HTML. */
export function docMeta(
  index: CourseIndex,
  progressText: string,
  saved: SavedState,
  docPath: string,
): Omit<DocResponse, 'path' | 'title' | 'html' | 'headings'> {
  const parts = parseProgress(progressText);
  const ordered = orderedItems(index, parts);
  const ref = index.docItems.get(docPath);
  const item = ref ? (ordered.find((i) => i.kind === ref.kind && i.id === ref.id) ?? null) : null;

  const moduleNumber = /^course\/(\d{2})-[^/]+\//.exec(docPath)?.[1] ?? null;
  let module: DocResponse['module'] = null;
  if (moduleNumber) {
    const section = parts.flatMap((p) => p.sections).find((s) => s.module === moduleNumber);
    module = { ...moduleRef(index, moduleNumber), items: section ? section.items.map((i) => toItem(index, i)) : [] };
  }

  let prev: CourseItem | null = null;
  let next: CourseItem | null = null;
  if (item) {
    const at = ordered.findIndex((i) => i.kind === item.kind && i.id === item.id);
    prev = ordered[at - 1] ?? null;
    next = ordered[at + 1] ?? null;
  } else if (module && docPath.endsWith('/README.md')) {
    next = module.items[0] ?? null;
  }

  const exercises =
    item?.kind === 'Lesson'
      ? ordered.filter((i) => i.kind === 'Exercise' && index.exercises.get(i.id)?.lessonId === item.id)
      : [];

  const checklist =
    item?.kind === 'Project' || item?.kind === 'Milestone' ? (saved.checklists[docPath] ?? []) : null;

  return { item, module, prev, next, exercises, checklist };
}

export function exerciseNeighbours(index: CourseIndex, progressText: string, id: string) {
  const ordered = orderedItems(index, parseProgress(progressText));
  const at = ordered.findIndex((i) => i.kind === 'Exercise' && i.id === id);
  return {
    item: ordered[at] ?? null,
    prev: at > 0 ? (ordered[at - 1] ?? null) : null,
    next: at >= 0 ? (ordered[at + 1] ?? null) : null,
    lesson: (lessonId: string | null) => (lessonId ? (ordered.find((i) => i.kind === 'Lesson' && i.id === lessonId) ?? null) : null),
    module: (number: string) => moduleRef(index, number),
  };
}

/** Where links inside course documents should point within the app. */
export function createLinkResolver(index: CourseIndex): LinkResolver {
  return (href, docPath) => {
    if (href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const hashAt = href.indexOf('#');
    const rawPath = hashAt === -1 ? href : href.slice(0, hashAt);
    const hash = hashAt === -1 ? '' : href.slice(hashAt);
    let decoded: string;
    try {
      decoded = decodeURI(rawPath);
    } catch {
      return null;
    }
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(docPath), decoded)).replace(/\/$/, '');
    if (target.startsWith('..')) return null;

    // Anything inside an exercise (or its solution) opens the exercise page.
    const exercise = /^(?:exercises|solutions)\/(\d{2})-[^/]+\/(\d{2})-[^/]+/.exec(target);
    if (exercise && index.exercises.has(`${exercise[1]}-${exercise[2]}`)) {
      return { href: `/exercise/${exercise[1]}-${exercise[2]}`, internal: true };
    }

    let file = target;
    const absolute = abs(file);
    if (fs.existsSync(absolute) && fs.statSync(absolute).isDirectory()) {
      if (!fs.existsSync(path.join(absolute, 'README.md'))) return null;
      file = `${file}/README.md`;
    }
    if (file.endsWith('.md')) return { href: `/learn/${file}${hash}`, internal: true };
    if (fs.existsSync(abs(file))) return { href: `/file/${file}`, internal: true };
    return null;
  };
}

export { compareLessonIds };
