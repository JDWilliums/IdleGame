import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { CourseItem, DocResponse } from '../../../shared/types';
import { api } from '../api';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from '../components/icons';
import { Markdown } from '../components/Markdown';
import { ErrorPanel, ItemLink, PageLoading, ProgressBar, StatusIcon, button, card, itemLabel, kindLabel, usePageTitle } from '../components/ui';

function PrevNext({ prev, next }: { prev: CourseItem | null; next: CourseItem | null }) {
  if (!prev && !next) return null;
  const linkClass = `${card} group flex flex-1 flex-col gap-1 p-4 hover:border-amber-400 dark:hover:border-amber-600`;
  return (
    <nav aria-label="Previous and next" className="mt-10 flex flex-col gap-3 sm:flex-row">
      {prev?.route ? (
        <Link to={prev.route} className={linkClass}>
          <span className="flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
            <ChevronLeftIcon size={14} /> Previous · {itemLabel(prev)}
          </span>
          <span className="font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-300">{prev.title}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next?.route ? (
        <Link to={next.route} className={`${linkClass} sm:items-end sm:text-right`}>
          <span className="flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
            Next · {itemLabel(next)} <ChevronRightIcon size={14} />
          </span>
          <span className="font-semibold group-hover:text-amber-700 dark:group-hover:text-amber-300">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}

function CompleteButton({ item, path }: { item: CourseItem; path: string }) {
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: () => api.setProgress(item.kind as 'Lesson' | 'Project' | 'Milestone', item.id, !item.done),
    onSuccess: (overview) => {
      queryClient.setQueryData(['course'], overview);
      return queryClient.invalidateQueries({ queryKey: ['doc', path] });
    },
  });
  const noun = kindLabel[item.kind].toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={item.done ? button.success : button.primary}
        onClick={() => toggle.mutate()}
        disabled={toggle.isPending}
        aria-pressed={item.done}
      >
        {item.done ? (
          <>
            <CheckIcon size={16} /> {kindLabel[item.kind]} complete
          </>
        ) : (
          `Mark ${noun} as complete`
        )}
      </button>
      {item.done ? (
        <span className="text-sm text-stone-500 dark:text-stone-400">Click again to untick it.</span>
      ) : item.kind === 'Lesson' ? (
        <span className="text-sm text-stone-500 dark:text-stone-400">Tick it once you can answer “Check your understanding” without looking.</span>
      ) : null}
    </div>
  );
}

function ModulePanel({ module }: { module: NonNullable<DocResponse['module']> }) {
  const work = module.items.filter((i) => i.kind !== 'Goal');
  const done = work.filter((i) => i.done).length;
  return (
    <section className={`${card} not-prose mb-8`} aria-labelledby="module-items">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="module-items" className="font-bold">
          In this module
        </h2>
        <span className="text-sm tabular-nums text-stone-600 dark:text-stone-400">
          {done} / {work.length} done
        </span>
      </div>
      <ProgressBar value={[done, work.length]} label="Module progress" className="mt-2" />
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {module.items.map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <ItemLink item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Toc({ doc }: { doc: DocResponse }) {
  if (doc.headings.length < 3) return null;
  return (
    <aside className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-56 shrink-0 self-start overflow-y-auto xl:block">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">On this page</h2>
      <ul className="mt-2 flex flex-col gap-1 border-l border-stone-200 text-sm dark:border-stone-800">
        {doc.headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              className={`-ml-px block border-l border-transparent py-0.5 text-stone-600 hover:border-amber-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white ${h.level === 3 ? 'pl-6' : 'pl-3'}`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function DocPage() {
  const path = useParams()['*'] ?? '';
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: doc, isPending, error } = useQuery({ queryKey: ['doc', path], queryFn: () => api.doc(path) });
  usePageTitle(doc?.title);

  // Remember course pages (not guides like STUCK.md) for "continue where you left off".
  const visitTitle = doc && (doc.item || doc.module) ? doc.title : null;
  useEffect(() => {
    if (visitTitle) void api.visit(location.pathname, visitTitle).catch(() => {});
  }, [visitTitle, location.pathname]);

  const check = useMutation({
    mutationFn: ({ index, checked }: { index: number; checked: boolean }) => api.checklist(path, index, checked),
    onSuccess: ({ checklist }) => queryClient.setQueryData<DocResponse>(['doc', path], (old) => (old ? { ...old, checklist } : old)),
  });

  if (isPending) return <PageLoading />;
  if (error) return <ErrorPanel error={error} />;

  // The page draws the title itself (above the module panel), so drop the document's own <h1>.
  const body = doc.html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  const totalChecks = (doc.html.match(/data-check-index=/g) ?? []).length;
  const ticked = doc.checklist?.filter(Boolean).length ?? 0;
  const isModuleOverview = doc.module !== null && doc.path.endsWith('/README.md');

  return (
    <div className="mx-auto flex max-w-6xl gap-10 px-4 py-6 sm:px-8 sm:py-10">
      <article className="min-w-0 max-w-3xl flex-1">
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {doc.module && !isModuleOverview && doc.module.route ? (
            <Link to={doc.module.route} className="font-medium text-amber-700 hover:underline dark:text-amber-300">
              Module {doc.module.number} · {doc.module.title}
            </Link>
          ) : null}
          {doc.item ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200/70 px-2.5 py-0.5 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
              <StatusIcon item={doc.item} size={14} /> {itemLabel(doc.item)}
            </span>
          ) : null}
          {doc.checklist !== null && totalChecks > 0 ? (
            <span className="inline-flex items-center gap-2 text-stone-600 dark:text-stone-400">
              {ticked} / {totalChecks} boxes ticked
              <ProgressBar value={[ticked, totalChecks]} label="Checklist progress" className="w-24" />
            </span>
          ) : null}
        </div>

        <h1 className="mb-6 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{doc.title}</h1>

        {isModuleOverview && doc.module ? <ModulePanel module={doc.module} /> : null}

        <Markdown
          html={body}
          checklist={doc.checklist}
          onCheck={(index, checked) => check.mutate({ index, checked })}
        />

        {doc.exercises.length > 0 ? (
          <section className={`${card} mt-10 border-amber-300 dark:border-amber-800/60`} aria-labelledby="lesson-exercises">
            <h2 id="lesson-exercises" className="font-bold">
              Exercises for this lesson
            </h2>
            <ul className="mt-2">
              {doc.exercises.map((ex) => (
                <li key={ex.id}>
                  <ItemLink item={ex} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {doc.item ? (
          <div className="mt-10 border-t border-stone-200 pt-6 dark:border-stone-800">
            <CompleteButton item={doc.item} path={path} />
          </div>
        ) : null}

        <PrevNext prev={doc.prev} next={doc.next} />
      </article>
      <Toc doc={doc} />
    </div>
  );
}
