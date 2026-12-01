import { useEffect } from 'react';
import { Link } from 'react-router';
import type { Count, CourseItem, ItemKind } from '../../../shared/types';
import { ApiError } from '../api';
import { BookIcon, CheckIcon, FlagIcon, FlaskIcon, HammerIcon, StarIcon } from './icons';

export const button = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-amber-500 dark:text-stone-950 dark:hover:bg-amber-400',
  secondary:
    'inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 shadow-sm transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800',
  success:
    'inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-stone-950 dark:hover:bg-emerald-400',
  ghost:
    'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-white',
};

export const card = 'rounded-xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900';

export const kindLabel: Record<ItemKind, string> = {
  Lesson: 'Lesson',
  Exercise: 'Exercise',
  Project: 'Project',
  Milestone: 'Milestone',
  Goal: 'Goal',
};

export function KindIcon({ kind, size = 16 }: { kind: ItemKind; size?: number }) {
  switch (kind) {
    case 'Lesson':
      return <BookIcon size={size} />;
    case 'Exercise':
      return <FlaskIcon size={size} />;
    case 'Project':
      return <HammerIcon size={size} />;
    case 'Milestone':
      return <FlagIcon size={size} />;
    case 'Goal':
      return <StarIcon size={size} />;
  }
}

/** A done tick or the item's kind icon, with the state spelled out for screen readers. */
export function StatusIcon({ item, size = 16 }: { item: Pick<CourseItem, 'kind' | 'done'>; size?: number }) {
  return item.done ? (
    <span className="grid shrink-0 place-items-center rounded-full bg-emerald-600 p-0.5 text-white dark:bg-emerald-500 dark:text-stone-950">
      <CheckIcon size={size - 4} strokeWidth={3} />
      <span className="sr-only">Done:</span>
    </span>
  ) : (
    <span className="shrink-0 text-stone-400 dark:text-stone-500">
      <KindIcon kind={item.kind} size={size} />
      <span className="sr-only">Not done:</span>
    </span>
  );
}

export const percent = ([done, total]: Count) => (total === 0 ? 0 : Math.round((done / total) * 100));

export function ProgressBar({ value, label, className = '' }: { value: Count; label: string; className?: string }) {
  const pct = percent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${value[0]} of ${value[1]}`}
      className={`h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800 ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${pct === 100 ? 'bg-emerald-500' : 'bg-amber-500'}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function itemLabel(item: Pick<CourseItem, 'kind' | 'id'>) {
  return `${kindLabel[item.kind]} ${item.id}`;
}

export function ItemLink({ item, className = '' }: { item: CourseItem; className?: string }) {
  const content = (
    <>
      <StatusIcon item={item} />
      <span className="min-w-0">
        <span className="block text-xs font-medium text-stone-500 dark:text-stone-400">{itemLabel(item)}</span>
        <span className="block truncate font-medium">{item.title}</span>
      </span>
    </>
  );
  const base = `flex items-center gap-3 rounded-lg px-3 py-2 ${className}`;
  return item.route ? (
    <Link to={item.route} className={`${base} hover:bg-stone-100 dark:hover:bg-stone-800`}>
      {content}
    </Link>
  ) : (
    <div className={base}>{content}</div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-stone-500 dark:text-stone-400">
      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      {label}…
    </span>
  );
}

export function PageLoading() {
  return (
    <div className="p-8">
      <Spinner />
    </div>
  );
}

export function ErrorPanel({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <div className="mx-auto max-w-2xl p-6 sm:p-10">
      <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-5 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
        <h1 className="text-lg font-semibold">{notFound ? 'Not found' : "That didn't work"}</h1>
        <p className="mt-1">{message}</p>
        <Link to="/" className="mt-3 inline-block font-semibold underline">
          Back to the dashboard
        </Link>
      </div>
    </div>
  );
}

export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Idle Game Academy` : 'Idle Game Academy';
  }, [title]);
}
