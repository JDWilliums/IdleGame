// The shapes the course app's server sends and the web app receives.
// Shared by both sides so they can never disagree (the idea from lesson 19.2).

export type ItemKind = 'Lesson' | 'Exercise' | 'Project' | 'Milestone' | 'Goal';
export type Count = [done: number, total: number];

/** One trackable thing in PROGRESS.md. */
export type CourseItem = {
  kind: ItemKind;
  /** "03.2", "03-02", "P1", "C01", "G1" */
  id: string;
  title: string;
  done: boolean;
  /** Where it opens in the app (null for the "course complete?" goals). */
  route: string | null;
};

export type CourseSection = {
  /** "03", or null for the capstone milestones and the final goals */
  module: string | null;
  title: string;
  hours: number | null;
  /** The module overview (its README), if there is one. */
  route: string | null;
  items: CourseItem[];
};

export type CoursePart = { number: string | null; title: string; sections: CourseSection[] };

export type CourseOverview = {
  parts: CoursePart[];
  counts: Record<ItemKind, Count>;
  /** Lessons + exercises + projects + milestones. */
  overall: Count;
  nextUp: CourseItem | null;
  hoursTotal: number;
  hoursRemaining: number;
  lastVisited: { route: string; title: string; at: string } | null;
  /** Items finished per day over the last 14 days, oldest first: [{ date, count }]. */
  activity: { date: string; count: number }[];
  recentRuns: { exerciseId: string; title: string; status: TestRunStatus; passed: number; total: number; finishedAt: string }[];
};

export type Heading = { id: string; text: string; level: 2 | 3 };

export type ModuleRef = { number: string; title: string; route: string | null };

export type DocResponse = {
  /** Repo-relative path, e.g. "course/03-how-the-web-works/02-http-in-depth.md" */
  path: string;
  title: string;
  html: string;
  headings: Heading[];
  /** The lesson, project or milestone this document is, if any. */
  item: CourseItem | null;
  /** The module the document belongs to (lessons and module overviews). */
  module: (ModuleRef & { items: CourseItem[] }) | null;
  prev: CourseItem | null;
  next: CourseItem | null;
  /** Exercises that come straight after this lesson. */
  exercises: CourseItem[];
  /** Saved state of the document's checkboxes (projects and milestones), else null. */
  checklist: boolean[] | null;
};

export type FileResponse = { path: string; html: string; vscodeUrl: string };

export type ExerciseFile = {
  name: string;
  /** Repo-relative path */
  path: string;
  /** edit: the file you change · read: provided code to read · test: the tests that grade you */
  role: 'edit' | 'read' | 'test';
  vscodeUrl: string;
};

export type TestRunStatus = 'passed' | 'failed' | 'error';

export type TestCase = {
  name: string;
  /** describe() block names, outermost first */
  ancestors: string[];
  status: 'passed' | 'failed' | 'skipped';
  failure: string | null;
  durationMs: number | null;
};

export type TestFileResult = {
  /** Repo-relative path of the test file */
  file: string;
  status: 'passed' | 'failed';
  /** A file-level problem, such as a syntax error that stopped every test */
  error: string | null;
  tests: TestCase[];
};

export type TestRun = {
  exerciseId: string;
  status: TestRunStatus;
  passed: number;
  failed: number;
  total: number;
  finishedAt: string;
  durationMs: number;
  files: TestFileResult[];
  /** Set when the tests couldn't run at all */
  error: string | null;
};

export type ExerciseDetail = {
  item: CourseItem;
  module: ModuleRef;
  lesson: CourseItem | null;
  /** The exercise brief: the comment at the top of the file you edit */
  spec: string;
  files: ExerciseFile[];
  hints: { introHtml: string; levels: { title: string; html: string }[] };
  hintsRevealed: number;
  solution: 'locked' | 'unlocked';
  lastRun: TestRun | null;
  running: boolean;
  watching: boolean;
  /** The terminal equivalent, e.g. "npm run watch 03-02" */
  command: string;
  prev: CourseItem | null;
  next: CourseItem | null;
};

export type SolutionResponse = { files: { path: string; html: string }[] };

export type JournalEntry = { heading: string; html: string };
export type JournalResponse = { entries: JournalEntry[]; suggestedItems: string[] };
export type NewJournalEntry = {
  date: string;
  items: string;
  time: string;
  learned: string;
  confused: string;
  question: string;
};

export type SearchResult = { path: string; route: string; title: string; kind: string; snippetHtml: string };

/** Messages pushed to the browser over /api/events (server-sent events). */
export type ServerEvent =
  | { type: 'progress' }
  | { type: 'run-started'; exerciseId: string }
  | { type: 'run-finished'; exerciseId: string; run: TestRun }
  | { type: 'watch'; exerciseId: string; watching: boolean };

export type ApiError = { error: { code: string; message: string } };
