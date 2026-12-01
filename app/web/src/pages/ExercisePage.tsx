import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { ExerciseDetail, TestCase, TestRun } from '../../../shared/types';
import { api } from '../api';
import {
  BulbIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalIcon,
  EyeIcon,
  LockIcon,
  PlayIcon,
  RefreshIcon,
  XIcon,
} from '../components/icons';
import { Markdown } from '../components/Markdown';
import { ErrorPanel, PageLoading, ProgressBar, Spinner, button, card, itemLabel, usePageTitle } from '../components/ui';
import { formatDuration, timeAgo } from '../format';

const TUTOR_RULES = `You are my programming tutor. I'm learning React/TypeScript and I want to write
all the code myself. Rules: never write the solution or fix my code for me.
Instead: ask me questions, point me to the concept I'm missing, explain with a
DIFFERENT small example, and give hints one level at a time (nudge → direction →
analogy). If I share working code, review it like a senior engineer but don't
rewrite it. If I ask for the answer, remind me of these rules.`;

function tutorPrompt(ex: ExerciseDetail): string {
  const failing = (ex.lastRun?.files ?? [])
    .flatMap((f) => f.tests.filter((t) => t.status === 'failed'))
    .slice(0, 5)
    .map((t) => `- ${[...t.ancestors, t.name].join(' › ')}\n  ${(t.failure ?? '').split('\n').slice(0, 3).join('\n  ')}`);
  const brief = ex.spec.length > 1800 ? `${ex.spec.slice(0, 1800)}\n…` : ex.spec;
  return [
    TUTOR_RULES,
    '',
    `I'm working on exercise ${ex.item.id} · ${ex.item.title}${ex.lesson ? ` (after lesson ${ex.lesson.id} ${ex.lesson.title})` : ''}.`,
    '',
    'The brief:',
    brief,
    '',
    failing.length ? `Tests still failing:\n${failing.join('\n')}` : 'I have not run the tests yet, or they all pass.',
    '',
    "What I've tried: (fill this in before sending)",
  ].join('\n');
}

function TestRow({ test, open }: { test: TestCase; open: boolean }) {
  const name = (
    <>
      {test.ancestors.length ? <span className="text-stone-500 dark:text-stone-400">{test.ancestors.join(' › ')} › </span> : null}
      {test.name}
    </>
  );
  if (test.status !== 'failed') {
    return (
      <li className="flex items-start gap-2 py-1 text-sm">
        {test.status === 'passed' ? (
          <CheckIcon size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="passed" />
        ) : (
          <span className="mt-0.5 w-4 shrink-0 text-center text-stone-400" aria-label="skipped">
            –
          </span>
        )}
        <span className="min-w-0">{name}</span>
      </li>
    );
  }
  return (
    <li className="py-1 text-sm">
      <details open={open} className="group">
        <summary className="flex cursor-pointer list-none items-start gap-2">
          <XIcon size={16} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" aria-label="failed" />
          <span className="min-w-0 font-medium">{name}</span>
        </summary>
        {test.failure ? (
          <pre className="mt-2 ml-6 overflow-x-auto rounded-lg bg-rose-50 p-3 font-mono text-xs whitespace-pre-wrap text-rose-950 dark:bg-rose-950/40 dark:text-rose-100">
            {test.failure}
          </pre>
        ) : null}
      </details>
    </li>
  );
}

function Results({ ex }: { ex: ExerciseDetail }) {
  const run: TestRun | null = ex.lastRun;
  const [announcement, setAnnouncement] = useState('');
  const lastAnnounced = useRef<string | null>(null);

  useEffect(() => {
    if (!run || run.finishedAt === lastAnnounced.current) return;
    lastAnnounced.current = run.finishedAt;
    setAnnouncement(
      run.status === 'passed'
        ? `All ${run.total} tests pass.`
        : run.status === 'error'
          ? 'The tests could not run.'
          : `${run.passed} of ${run.total} tests pass. ${run.failed} failing.`,
    );
  }, [run]);

  let failuresShown = 0;
  return (
    <section className={card} aria-labelledby="results-heading">
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="flex items-center justify-between gap-3">
        <h2 id="results-heading" className="font-bold">
          Test results
        </h2>
        {ex.running ? <Spinner label="Running tests" /> : null}
      </div>

      {!run ? (
        <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
          Not run yet. Press <strong>Run tests</strong>, or turn on <strong>Watch</strong> to re-run every time you save.
        </p>
      ) : run.status === 'error' ? (
        <div className="mt-3">
          <p className="font-semibold text-rose-700 dark:text-rose-300">The tests couldn't run.</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-rose-50 p-3 font-mono text-xs whitespace-pre-wrap dark:bg-rose-950/40">{run.error}</pre>
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <p className={`text-lg font-bold ${run.status === 'passed' ? 'text-emerald-700 dark:text-emerald-300' : ''}`}>
              {run.status === 'passed' ? `All ${run.total} tests pass` : `${run.passed} of ${run.total} passing`}
            </p>
            <span className="text-xs text-stone-500" title={run.finishedAt}>
              {formatDuration(run.durationMs)} · {timeAgo(run.finishedAt)}
            </span>
          </div>
          <ProgressBar value={[run.passed, run.total]} label="Tests passing" className="mt-2" />
          <div className="mt-4 flex flex-col gap-4">
            {run.files.map((file) => (
              <div key={file.file}>
                <h3 className="font-mono text-xs text-stone-500 dark:text-stone-400">{file.file.split('/').pop()}</h3>
                {file.error ? (
                  <pre className="mt-1 overflow-x-auto rounded-lg bg-rose-50 p-3 font-mono text-xs whitespace-pre-wrap text-rose-950 dark:bg-rose-950/40 dark:text-rose-100">
                    {file.error}
                  </pre>
                ) : null}
                <ul className="mt-1">
                  {file.tests.map((test, i) => {
                    const open = test.status === 'failed' && failuresShown++ < 3;
                    return <TestRow key={`${test.name}-${i}`} test={test} open={open} />;
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Hints({ ex }: { ex: ExerciseDetail }) {
  const queryClient = useQueryClient();
  const reveal = useMutation({
    mutationFn: (revealed: number) => api.revealHints(ex.item.id, revealed),
    onSuccess: ({ revealed }) =>
      queryClient.setQueryData<ExerciseDetail>(['exercise', ex.item.id], (old) => (old ? { ...old, hintsRevealed: revealed } : old)),
  });
  const { levels } = ex.hints;
  if (levels.length === 0) return null;
  const next = levels[ex.hintsRevealed];

  return (
    <section className={card} aria-labelledby="hints-heading">
      <h2 id="hints-heading" className="flex items-center gap-2 font-bold">
        <BulbIcon className="text-amber-500" /> Hints
      </h2>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
        One level at a time. Give each level a real attempt before opening the next.
      </p>
      <div className="mt-4 flex flex-col gap-3">
        {levels.slice(0, ex.hintsRevealed).map((level) => (
          <div key={level.title} className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
            <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300">{level.title}</h3>
            <Markdown html={level.html} className="prose-sm mt-1" />
          </div>
        ))}
      </div>
      {next ? (
        <button type="button" className={`${button.secondary} mt-4`} onClick={() => reveal.mutate(ex.hintsRevealed + 1)} disabled={reveal.isPending}>
          <EyeIcon size={16} /> Show {next.title}
        </button>
      ) : (
        <p className="mt-4 text-sm text-stone-600 dark:text-stone-400">
          That's every hint. Still stuck? Follow{' '}
          <Link to="/learn/STUCK.md" className="font-semibold underline">
            the stuck protocol
          </Link>
          , or ask an AI tutor below.
        </p>
      )}
    </section>
  );
}

function TutorPrompt({ ex }: { ex: ExerciseDetail }) {
  const [state, setState] = useState<'idle' | 'copied' | 'show'>('idle');
  const prompt = tutorPrompt(ex);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setState('copied');
      setTimeout(() => setState('idle'), 2500);
    } catch {
      setState('show');
    }
  };
  return (
    <section className={card} aria-labelledby="tutor-heading">
      <h2 id="tutor-heading" className="font-bold">
        Ask an AI tutor
      </h2>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
        Copies a prompt that keeps the AI in tutor mode (hints and questions, never your solution), with this exercise's brief and failing tests
        filled in. Add what you've tried before sending it.
      </p>
      <button type="button" className={`${button.secondary} mt-3`} onClick={copy}>
        <CopyIcon size={16} /> {state === 'copied' ? 'Copied!' : 'Copy tutor prompt'}
      </button>
      {state === 'show' ? (
        <textarea readOnly value={prompt} className="mt-3 h-48 w-full rounded-lg border border-stone-300 p-2 font-mono text-xs dark:border-stone-700 dark:bg-stone-950" aria-label="Tutor prompt" />
      ) : null}
    </section>
  );
}

function Solution({ ex }: { ex: ExerciseDetail }) {
  const queryClient = useQueryClient();
  const [show, setShow] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const solution = useQuery({ queryKey: ['solution', ex.item.id], queryFn: () => api.solution(ex.item.id), enabled: show && ex.solution === 'unlocked' });
  const unlock = useMutation({
    mutationFn: () => api.unlockSolution(ex.item.id),
    onSuccess: () => {
      dialog.current?.close();
      queryClient.setQueryData<ExerciseDetail>(['exercise', ex.item.id], (old) => (old ? { ...old, solution: 'unlocked' } : old));
      setShow(true);
    },
  });

  return (
    <section className={card} aria-labelledby="solution-heading">
      <h2 id="solution-heading" className="flex items-center gap-2 font-bold">
        {ex.solution === 'locked' ? <LockIcon size={18} /> : null} Reference solution
      </h2>
      {ex.solution === 'locked' ? (
        <>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Unlocks when your tests pass, so you can compare approaches. Reading it before you've solved it skips the part where you learn.
          </p>
          <button type="button" className={`${button.ghost} mt-2 px-0 underline`} onClick={() => dialog.current?.showModal()}>
            Unlock it anyway…
          </button>
          <dialog
            ref={dialog}
            aria-labelledby="unlock-title"
            className="m-auto w-[min(32rem,92vw)] rounded-xl border border-stone-300 bg-white p-6 text-stone-900 backdrop:bg-stone-950/60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            <h3 id="unlock-title" className="text-lg font-bold">
              Read the solution before passing?
            </h3>
            <p className="mt-2 text-sm">
              It's fine as a last resort, after you've worked through the{' '}
              <Link to="/learn/STUCK.md" className="font-semibold underline">
                stuck protocol
              </Link>{' '}
              and the hints. If you do: read it, close it, <strong>wait an hour</strong>, then solve the exercise again from a blank file without looking,
              and write in your journal what you were missing.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className={button.secondary} onClick={() => dialog.current?.close()} autoFocus>
                Keep trying
              </button>
              <button type="button" className={button.primary} onClick={() => unlock.mutate()} disabled={unlock.isPending}>
                Unlock the solution
              </button>
            </div>
          </dialog>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Compare it with yours: what's different, and why? Neither is automatically better.
          </p>
          <button type="button" className={`${button.secondary} mt-3`} onClick={() => setShow((s) => !s)} aria-expanded={show}>
            <EyeIcon size={16} /> {show ? 'Hide' : 'Show'} the reference solution
          </button>
          {show ? (
            <div className="mt-4 flex flex-col gap-4">
              {solution.isPending ? <Spinner /> : null}
              {solution.data?.files.map((file) => (
                <div key={file.path}>
                  <h3 className="font-mono text-xs text-stone-500">{file.path}</h3>
                  <div className="doc" dangerouslySetInnerHTML={{ __html: file.html }} />
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

export function ExercisePage() {
  const id = useParams().id ?? '';
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: ex, isPending, error } = useQuery({ queryKey: ['exercise', id], queryFn: () => api.exercise(id) });
  usePageTitle(ex ? `${ex.item.id} ${ex.item.title}` : undefined);

  const visitTitle = ex ? `Exercise ${ex.item.id} · ${ex.item.title}` : null;
  useEffect(() => {
    if (visitTitle) void api.visit(location.pathname, visitTitle).catch(() => {});
  }, [visitTitle, location.pathname]);

  const run = useMutation({
    mutationFn: () => api.run(id),
    onMutate: () => queryClient.setQueryData<ExerciseDetail>(['exercise', id], (old) => (old ? { ...old, running: true } : old)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['exercise', id] }),
  });
  const watch = useMutation({
    mutationFn: (on: boolean) => api.watch(id, on),
    onSuccess: ({ watching }) => queryClient.setQueryData<ExerciseDetail>(['exercise', id], (old) => (old ? { ...old, watching } : old)),
  });
  const [copied, setCopied] = useState(false);

  if (isPending) return <PageLoading />;
  if (error) return <ErrorPanel error={error} />;

  const editFile = ex.files.find((f) => f.role === 'edit');
  const passed = ex.item.done;
  const roleLabel = { edit: 'You edit this', read: 'Read this', test: "Tests (don't edit)" } as const;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {ex.module.route ? (
          <Link to={ex.module.route} className="font-medium text-amber-700 hover:underline dark:text-amber-300">
            Module {ex.module.number} · {ex.module.title}
          </Link>
        ) : null}
        {ex.lesson?.route ? (
          <Link to={ex.lesson.route} className="text-stone-600 hover:underline dark:text-stone-400">
            After lesson {ex.lesson.id} · {ex.lesson.title}
          </Link>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          <span className="text-stone-500 tabular-nums dark:text-stone-400">{ex.item.id}</span> {ex.item.title}
        </h1>
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${
            passed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200' : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
          }`}
        >
          {passed ? '✓ Passed' : 'Not passed yet'}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" className={button.primary} onClick={() => run.mutate()} disabled={ex.running}>
          {ex.running ? <RefreshIcon size={16} className="animate-spin" /> : <PlayIcon size={16} />} {ex.running ? 'Running…' : 'Run tests'}
        </button>
        <button type="button" className={button.secondary} aria-pressed={ex.watching} onClick={() => watch.mutate(!ex.watching)} disabled={watch.isPending}>
          <span className={`size-2.5 rounded-full ${ex.watching ? 'animate-pulse bg-emerald-500' : 'bg-stone-400'}`} aria-hidden="true" />
          Watch {ex.watching ? 'on' : 'off'}
        </button>
        {editFile ? (
          <a href={editFile.vscodeUrl} className={button.secondary}>
            <ExternalIcon size={16} /> Open {editFile.name} in VS Code
          </a>
        ) : null}
        <button
          type="button"
          className={`${button.ghost} font-mono text-xs`}
          title="Copy the terminal command"
          onClick={() =>
            void navigator.clipboard.writeText(ex.command).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
        >
          <CopyIcon size={14} /> {copied ? 'Copied!' : ex.command}
        </button>
      </div>
      {ex.watching ? (
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">Watching: the tests run again every time you save a file in this exercise.</p>
      ) : null}

      {passed ? (
        <div role="status" className="mt-6 rounded-xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="font-bold text-emerald-900 dark:text-emerald-100">Nice work: every test passes. ✓</p>
          <p className="mt-1 text-sm text-emerald-900 dark:text-emerald-200">
            Compare your code with the reference solution below, then write two lines in your{' '}
            <Link to="/journal" className="font-semibold underline">
              journal
            </Link>
            .{' '}
            {ex.next?.route ? (
              <>
                Next up:{' '}
                <Link to={ex.next.route} className="font-semibold underline">
                  {itemLabel(ex.next)} · {ex.next.title}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-6 lg:col-span-3">
          <section className={card} aria-labelledby="brief-heading">
            <h2 id="brief-heading" className="font-bold">
              The brief
            </h2>
            <pre className="mt-3 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap text-stone-800 dark:text-stone-200">
              {ex.spec || 'Open the exercise file: the instructions are at the top.'}
            </pre>
          </section>

          <section className={card} aria-labelledby="files-heading">
            <h2 id="files-heading" className="font-bold">
              Files
            </h2>
            <ul className="mt-2 divide-y divide-stone-200 dark:divide-stone-800">
              {ex.files.map((file) => (
                <li key={file.path} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-mono text-sm">{file.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      file.role === 'edit'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100'
                        : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                    }`}
                  >
                    {roleLabel[file.role]}
                  </span>
                  <span className="ml-auto flex gap-1">
                    <Link to={`/file/${file.path}`} className={button.ghost}>
                      View
                    </Link>
                    <a href={file.vscodeUrl} className={button.ghost}>
                      VS Code
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <Hints ex={ex} />
          <TutorPrompt ex={ex} />
          <Solution ex={ex} />
        </div>

        <div className="lg:col-span-2">
          <div className="lg:sticky lg:top-20">
            <Results ex={ex} />
          </div>
        </div>
      </div>

      <nav aria-label="Previous and next" className="mt-10 flex flex-wrap justify-between gap-3">
        {ex.prev?.route ? (
          <Link to={ex.prev.route} className={button.secondary}>
            <ChevronLeftIcon size={16} /> {itemLabel(ex.prev)}
          </Link>
        ) : (
          <span />
        )}
        {ex.next?.route ? (
          <Link to={ex.next.route} className={button.secondary}>
            {itemLabel(ex.next)} <ChevronRightIcon size={16} />
          </Link>
        ) : null}
      </nav>
    </div>
  );
}
