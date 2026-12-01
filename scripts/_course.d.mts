// Types for _course.mjs, so the TypeScript course app can import it.
export const ROOT: string;
export const EXERCISES_DIR: string;
export const COURSE_DIR: string;
export const PROGRESS_FILE: string;
export function toPosix(p: string): string;
export const color: Record<'green' | 'red' | 'yellow' | 'cyan' | 'dim' | 'bold', (s: string) => string>;

export type ExerciseInfo = {
  /** "03-02" */
  id: string;
  /** "03" */
  module: string;
  /** "03-how-the-web-works" */
  moduleDir: string;
  /** "typed-api-client" */
  name: string;
  /** absolute path of the exercise folder */
  dir: string;
  /** "exercises/03-how-the-web-works/02-typed-api-client" */
  relDir: string;
  /** "exercises/03-how-the-web-works/HINTS.md" */
  hints: string;
  /** "solutions/03-how-the-web-works/02-typed-api-client" */
  solution: string;
};
export function listExercises(): ExerciseInfo[];
export function moduleTitle(moduleNumber: string): string;
export function runVitest(args: string[], options?: { inherit?: boolean }): Promise<number>;
