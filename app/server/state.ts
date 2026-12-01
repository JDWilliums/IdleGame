// The app's own memory, in two files:
//
//   .course-app/state.json   YOUR data: hints you've opened, solutions you've unlocked,
//                            capstone checklists, when you finished things. Commit it
//                            with PROGRESS.md so it follows you between computers.
//   .progress/app-local.json this computer only (git-ignored): where you were last,
//                            and the most recent test runs.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { TestRunStatus } from '../shared/types';
import { abs } from './paths';

const SavedSchema = z.object({
  version: z.literal(1).default(1),
  hints: z.record(z.string(), z.number().int().nonnegative()).default({}),
  solutions: z.record(z.string(), z.enum(['passed', 'forced'])).default({}),
  checklists: z.record(z.string(), z.array(z.boolean())).default({}),
  /** "Lesson:03.2" → ISO timestamp of when it was ticked */
  completions: z.record(z.string(), z.string()).default({}),
});
export type SavedState = z.infer<typeof SavedSchema>;

const RunSummarySchema = z.object({
  status: z.enum(['passed', 'failed', 'error']),
  passed: z.number(),
  total: z.number(),
  finishedAt: z.string(),
});
export type RunSummary = { status: TestRunStatus; passed: number; total: number; finishedAt: string };

const LocalSchema = z.object({
  lastVisited: z.object({ route: z.string(), title: z.string(), at: z.string() }).nullable().default(null),
  runs: z.record(z.string(), RunSummarySchema).default({}),
  watching: z.array(z.string()).default([]),
});
export type LocalState = z.infer<typeof LocalSchema>;

function readJson<T>(file: string, schema: z.ZodType<T>): T {
  try {
    const result = schema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (result.success) return result.data;
    // Keep a corrupt file instead of silently overwriting it (13.10's rule for saves, too).
    fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`);
  } catch {
    // missing or unreadable: start fresh
  }
  return schema.parse({});
}

function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  const json = `${JSON.stringify(value, null, 2)}\n`;
  fs.writeFileSync(tmp, json);
  try {
    fs.renameSync(tmp, file); // atomic on the same disk: never a half-written file
  } catch {
    // Windows refuses the rename if another program (an editor, antivirus) has the file open.
    fs.writeFileSync(file, json);
    fs.rmSync(tmp, { force: true });
  }
}

export type StateStore = {
  saved(): SavedState;
  local(): LocalState;
  updateSaved(change: (state: SavedState) => void): SavedState;
  updateLocal(change: (state: LocalState) => void): LocalState;
};

export function createStateStore(files = { saved: abs('.course-app/state.json'), local: abs('.progress/app-local.json') }): StateStore {
  let saved = readJson(files.saved, SavedSchema);
  let local = readJson(files.local, LocalSchema);
  return {
    saved: () => saved,
    local: () => local,
    updateSaved(change) {
      const next = structuredClone(saved);
      change(next);
      saved = SavedSchema.parse(next);
      writeJson(files.saved, saved);
      return saved;
    },
    updateLocal(change) {
      const next = structuredClone(local);
      change(next);
      local = LocalSchema.parse(next);
      writeJson(files.local, local);
      return local;
    },
  };
}
