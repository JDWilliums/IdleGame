import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { CourseSection } from '../../../shared/types';
import { api } from '../api';
import { ChevronRightIcon, HomeIcon, PencilIcon } from './icons';
import { ProgressBar, Spinner, StatusIcon } from './ui';

const sectionKey = (section: CourseSection) => section.module ?? section.title;

function sectionDone(section: CourseSection): [number, number] {
  const items = section.items.filter((i) => i.kind !== 'Goal');
  return [items.filter((i) => i.done).length, items.length];
}

/** The whole course as a collapsible tree, with your progress on every item. */
export function Outline({ onNavigate }: { onNavigate?: () => void }) {
  const { data, isPending, error } = useQuery({ queryKey: ['course'], queryFn: api.course });
  const location = useLocation();
  const [open, setOpen] = useState<Set<string>>(new Set());

  // Open the section that contains the current page.
  const current = useMemo(() => {
    if (!data) return null;
    for (const part of data.parts) {
      for (const section of part.sections) {
        if (section.route === location.pathname || section.items.some((i) => i.route === location.pathname)) return sectionKey(section);
      }
    }
    return null;
  }, [data, location.pathname]);

  useEffect(() => {
    if (current) setOpen((prev) => (prev.has(current) ? prev : new Set(prev).add(current)));
  }, [current]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
      isActive
        ? 'bg-amber-100 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
        : 'text-stone-700 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-stone-800'
    }`;

  if (isPending) return <div className="p-4"><Spinner /></div>;
  if (error || !data) return <p className="p-4 text-sm text-rose-700 dark:text-rose-300">Couldn't load the course outline.</p>;

  return (
    <nav aria-label="Course outline" className="flex flex-col gap-1 p-3 pb-10">
      <div className="mb-2 rounded-lg bg-stone-100 p-3 dark:bg-stone-900">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-semibold">Your progress</span>
          <span className="tabular-nums text-stone-600 dark:text-stone-400">
            {data.overall[0]} / {data.overall[1]}
          </span>
        </div>
        <ProgressBar value={data.overall} label="Overall course progress" className="mt-2" />
      </div>

      <NavLink to="/" end className={navClass} onClick={onNavigate}>
        <HomeIcon size={16} /> Dashboard
      </NavLink>
      <NavLink to="/journal" className={navClass} onClick={onNavigate}>
        <PencilIcon size={16} /> Journal
      </NavLink>

      {data.parts.map((part) => (
        <div key={part.title} className="mt-4">
          <h2 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            {part.number !== null ? `Part ${part.number} · ${part.title}` : part.title}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {part.sections.map((section) => {
              const key = sectionKey(section);
              const isOpen = open.has(key);
              const [done, total] = sectionDone(section);
              const listId = `outline-${key.replace(/\W+/g, '-')}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={listId}
                    onClick={() => toggle(key)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-stone-800 hover:bg-stone-200/60 dark:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <ChevronRightIcon size={14} className={`shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                    <span className="min-w-0 flex-1 truncate">
                      {section.module ? <span className="tabular-nums text-stone-500 dark:text-stone-400">{section.module} · </span> : null}
                      {section.title}
                    </span>
                    {total > 0 ? (
                      <span
                        className={`shrink-0 rounded-full px-1.5 text-xs tabular-nums ${
                          done === total ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {done}/{total}
                      </span>
                    ) : null}
                  </button>
                  {isOpen ? (
                    <ul id={listId} className="my-1 ml-4 flex flex-col gap-0.5 border-l border-stone-200 pl-2 dark:border-stone-800">
                      {section.route ? (
                        <li>
                          <NavLink to={section.route} end className={navClass} onClick={onNavigate}>
                            <span className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Overview</span>
                          </NavLink>
                        </li>
                      ) : null}
                      {section.items.map((item) =>
                        item.route ? (
                          <li key={`${item.kind}-${item.id}`}>
                            <NavLink to={item.route} className={navClass} onClick={onNavigate}>
                              <StatusIcon item={item} size={15} />
                              <span className="w-11 shrink-0 text-xs tabular-nums text-stone-500 dark:text-stone-400">{item.id}</span>
                              <span className="min-w-0 flex-1 truncate">{item.title}</span>
                            </NavLink>
                          </li>
                        ) : (
                          <li key={`${item.kind}-${item.id}`} className="flex items-center gap-2 px-2 py-1.5 text-sm text-stone-600 dark:text-stone-400">
                            <StatusIcon item={item} size={15} />
                            <span className="min-w-0 flex-1">{item.title}</span>
                          </li>
                        ),
                      )}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
