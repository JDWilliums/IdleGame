import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { CourseItem, CourseOverview, CoursePart } from '../../../shared/types';
import { api } from '../api';
import { BookIcon, ChevronRightIcon, FlaskIcon, LifebuoyIcon, PencilIcon, StarIcon } from '../components/icons';
import { ErrorPanel, KindIcon, PageLoading, ProgressBar, button, card, itemLabel, percent, usePageTitle } from '../components/ui';
import { timeAgo } from '../format';

const startVerb: Record<CourseItem['kind'], string> = {
  Lesson: 'Start the lesson',
  Exercise: 'Open the exercise',
  Project: 'Open the project',
  Milestone: 'Open the milestone',
  Goal: 'Open',
};

function NextUp({ item }: { item: CourseItem | null }) {
  if (!item) {
    return (
      <section className={card}>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Next up</h2>
        <p className="mt-2 text-xl font-bold">You've finished the course. 🎉</p>
        <p className="mt-1 text-stone-600 dark:text-stone-400">Now go and get that job.</p>
      </section>
    );
  }
  return (
    <section className={`${card} border-amber-300 bg-gradient-to-br from-amber-50 to-white dark:border-amber-800/60 dark:from-amber-950/40 dark:to-stone-900`}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Next up</h2>
      <p className="mt-2 flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
        <KindIcon kind={item.kind} /> {itemLabel(item)}
      </p>
      <p className="mt-1 text-xl font-bold">{item.title}</p>
      {item.kind === 'Exercise' ? (
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          Open it here, edit the file in VS Code, and turn on <strong>Watch</strong>: your tests re-run every time you save.
        </p>
      ) : null}
      {item.route ? (
        <Link to={item.route} className={`${button.primary} mt-4`}>
          {startVerb[item.kind]} <ChevronRightIcon size={16} />
        </Link>
      ) : null}
    </section>
  );
}

function Continue({ last }: { last: CourseOverview['lastVisited'] }) {
  return (
    <section className={card}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Continue where you left off</h2>
      {last ? (
        <>
          <p className="mt-2 text-xl font-bold">{last.title}</p>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Opened {timeAgo(last.at)}</p>
          <Link to={last.route} className={`${button.secondary} mt-4`}>
            Pick up here <ChevronRightIcon size={16} />
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-stone-700 dark:text-stone-300">
            Nothing yet. Start with <strong>lesson 00.1</strong>: it explains how the course, the exercises and this app fit together.
          </p>
          <Link to="/learn/course/00-start-here/01-how-this-course-works.md" className={`${button.secondary} mt-4`}>
            How this course works <ChevronRightIcon size={16} />
          </Link>
        </>
      )}
    </section>
  );
}

function Stats({ data }: { data: CourseOverview }) {
  const stats = [
    { label: 'Lessons', count: data.counts.Lesson, kind: 'Lesson' as const },
    { label: 'Exercises', count: data.counts.Exercise, kind: 'Exercise' as const },
    { label: 'Projects', count: data.counts.Project, kind: 'Project' as const },
    { label: 'Capstone milestones', count: data.counts.Milestone, kind: 'Milestone' as const },
  ];
  return (
    <section aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="sr-only">
        Totals
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className={`${card} p-4`}>
            <div className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
              <KindIcon kind={s.kind} /> {s.label}
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {s.count[0]}
              <span className="text-base font-medium text-stone-500"> / {s.count[1]}</span>
            </p>
            <ProgressBar value={s.count} label={`${s.label} done`} className="mt-2" />
          </li>
        ))}
      </ul>
    </section>
  );
}

function partCount(part: CoursePart): [number, number] {
  const items = part.sections.flatMap((s) => s.items).filter((i) => i.kind !== 'Goal');
  return [items.filter((i) => i.done).length, items.length];
}

function Parts({ parts }: { parts: CoursePart[] }) {
  return (
    <section className={card} aria-labelledby="parts-heading">
      <h2 id="parts-heading" className="text-lg font-bold">
        The course, part by part
      </h2>
      <ol className="mt-4 flex flex-col gap-5">
        {parts
          .filter((p) => p.number !== null)
          .map((part) => {
            const count = partCount(part);
            return (
              <li key={part.title}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-semibold">
                    <span className="text-stone-500 dark:text-stone-400">Part {part.number} · </span>
                    {part.title}
                  </h3>
                  <span className="shrink-0 text-sm tabular-nums text-stone-600 dark:text-stone-400">{percent(count)}%</span>
                </div>
                <ProgressBar value={count} label={`Part ${part.number} progress`} className="mt-1.5" />
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {part.sections.map((section) => {
                    const items = section.items.filter((i) => i.kind !== 'Goal');
                    const done = items.filter((i) => i.done).length;
                    const complete = items.length > 0 && done === items.length;
                    const label = section.module ? `${section.module} · ${section.title}` : section.title;
                    const pill = `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
                      complete
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800'
                    }`;
                    return (
                      <li key={label}>
                        {section.route ? (
                          <Link to={section.route} className={pill}>
                            {label}
                            <span className="tabular-nums opacity-70">
                              {done}/{items.length}
                            </span>
                          </Link>
                        ) : (
                          <span className={pill}>{label}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
      </ol>
    </section>
  );
}

function Activity({ activity }: { activity: CourseOverview['activity'] }) {
  const max = Math.max(1, ...activity.map((d) => d.count));
  const total = activity.reduce((sum, d) => sum + d.count, 0);
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow' });
  return (
    <section className={card} aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="font-bold">
        Last two weeks
      </h2>
      <p className="text-sm text-stone-600 dark:text-stone-400">
        {total === 0 ? 'Finish a lesson or pass an exercise to see your streak.' : `${total} item${total === 1 ? '' : 's'} finished.`}
      </p>
      <div className="mt-3 flex h-24 items-end gap-1" aria-hidden="true">
        {activity.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <div
              className={`w-full rounded-sm ${d.count ? 'bg-amber-500' : 'bg-stone-200 dark:bg-stone-800'}`}
              style={{ height: `${Math.max(6, (d.count / max) * 100)}%` }}
              title={`${d.date}: ${d.count}`}
            />
            <span className="text-[10px] text-stone-500">{weekday.format(new Date(`${d.date}T12:00:00`))}</span>
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {activity.map((d) => (
          <li key={d.date}>
            {d.date}: {d.count} finished
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecentRuns({ runs }: { runs: CourseOverview['recentRuns'] }) {
  if (runs.length === 0) return null;
  return (
    <section className={card} aria-labelledby="runs-heading">
      <h2 id="runs-heading" className="font-bold">
        Recent test runs
      </h2>
      <ul className="mt-2 flex flex-col">
        {runs.map((run) => (
          <li key={run.exerciseId}>
            <Link to={`/exercise/${run.exerciseId}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-stone-100 dark:hover:bg-stone-800">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  run.status === 'passed'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
                }`}
              >
                {run.status === 'passed' ? 'Passed' : run.status === 'error' ? 'Error' : `${run.passed}/${run.total}`}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="tabular-nums text-stone-500">{run.exerciseId}</span> {run.title}
              </span>
              <span className="shrink-0 text-xs text-stone-500">{timeAgo(run.finishedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Goals({ parts }: { parts: CoursePart[] }) {
  const queryClient = useQueryClient();
  const goals = parts.find((p) => p.number === null)?.sections.flatMap((s) => s.items) ?? [];
  const toggle = useMutation({
    mutationFn: (item: CourseItem) => api.setProgress('Goal', item.id, !item.done),
    onSuccess: (overview) => queryClient.setQueryData(['course'], overview),
  });
  if (goals.length === 0) return null;
  return (
    <section className={card} aria-labelledby="goals-heading">
      <h2 id="goals-heading" className="flex items-center gap-2 font-bold">
        <StarIcon size={18} className="text-amber-500" /> Course complete?
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {goals.map((goal) => (
          <li key={goal.id}>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={goal.done}
                disabled={toggle.isPending}
                onChange={() => toggle.mutate(goal)}
                className="mt-0.5 size-4 accent-emerald-600"
              />
              {goal.title}
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function QuickLinks() {
  const links = [
    { to: '/learn/STUCK.md', label: "I'm stuck", hint: 'The 10-step protocol and AI tutor prompt', icon: <LifebuoyIcon /> },
    { to: '/journal', label: 'Journal', hint: 'Five minutes at the end of every session', icon: <PencilIcon /> },
    { to: '/learn/SYLLABUS.md', label: 'Syllabus', hint: 'Every module, lesson and exercise', icon: <BookIcon /> },
    { to: '/learn/GLOSSARY.md', label: 'Glossary', hint: 'Jargon, decoded', icon: <FlaskIcon /> },
  ];
  return (
    <section className={card} aria-labelledby="links-heading">
      <h2 id="links-heading" className="font-bold">
        Help & tools
      </h2>
      <ul className="mt-2">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-stone-100 dark:hover:bg-stone-800">
              <span className="text-amber-600 dark:text-amber-400">{l.icon}</span>
              <span>
                <span className="block text-sm font-semibold">{l.label}</span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">{l.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Dashboard() {
  usePageTitle('Dashboard');
  const { data, isPending, error } = useQuery({ queryKey: ['course'], queryFn: api.course });
  if (isPending) return <PageLoading />;
  if (error) return <ErrorPanel error={error} />;

  const started = data.overall[0] > 0;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
      <section>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{started ? 'Welcome back' : 'Welcome to Idle Game Academy'}</h1>
        <p className="mt-2 max-w-2xl text-stone-600 dark:text-stone-400">
          {started
            ? `You're ${percent(data.overall)}% of the way through: ${data.overall[0]} of ${data.overall[1]} lessons, exercises, projects and milestones done.`
            : 'From "I know some JavaScript" to shipping a full-stack idle game. You write every line; this app keeps you on track.'}{' '}
          {started ? (
            <>
              About <strong>{data.hoursRemaining} hours</strong> of the course's {data.hoursTotal} remain.
            </>
          ) : (
            <>
              The whole course is about <strong>{data.hoursTotal} hours</strong> of work.
            </>
          )}
        </p>
        <ProgressBar value={data.overall} label="Overall course progress" className="mt-4 h-3 max-w-2xl" />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <NextUp item={data.nextUp} />
        <Continue last={data.lastVisited} />
      </div>

      <Stats data={data} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Parts parts={data.parts} />
        </div>
        <div className="flex flex-col gap-4">
          <Activity activity={data.activity} />
          <RecentRuns runs={data.recentRuns} />
          <Goals parts={data.parts} />
          <QuickLinks />
        </div>
      </div>

      <p className="text-center text-xs text-stone-500 dark:text-stone-400">
        Tick lessons as you finish them. Exercises tick themselves when their tests pass. Everything is saved in{' '}
        <Link to="/learn/PROGRESS.md" className="underline">
          PROGRESS.md
        </Link>
        , so commit it after each session.
      </p>
    </div>
  );
}

