// Types for _progress.mjs, so the TypeScript course app can import it.
export type ItemKind = 'Lesson' | 'Exercise' | 'Project' | 'Milestone' | 'Goal';
export type ProgressItem = { kind: ItemKind; id: string; title: string; done: boolean; line: number };
export type ProgressSection = { module: string | null; title: string; items: ProgressItem[] };
export type ProgressPart = { number: string | null; title: string; sections: ProgressSection[] };
export type Count = [done: number, total: number];
export type ProgressStats = {
  counts: Record<ItemKind, Count>;
  modules: Map<string, { lessons: Count; exercises: Count }>;
  everything: Count;
  nextUp: ProgressItem | null;
};

export const SUMMARY_START: string;
export const SUMMARY_END: string;
export function parseProgress(text: string): ProgressPart[];
export function flattenItems(parts: ProgressPart[]): ProgressItem[];
export function setDone(text: string, kind: ItemKind, id: string, done: boolean): string;
export function computeStats(parts: ProgressPart[]): ProgressStats;
export function bar(count: Count, width?: number): string;
export function pct(count: Count): number;
export function describeItem(item: ProgressItem | null): string | null;
export function writeSummary(text: string, options?: { today?: string; note?: string }): string;
