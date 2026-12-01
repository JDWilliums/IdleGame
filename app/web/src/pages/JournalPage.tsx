import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { NewJournalEntry } from '../../../shared/types';
import { api, ApiError } from '../api';
import { Markdown } from '../components/Markdown';
import { ErrorPanel, PageLoading, button, card, usePageTitle } from '../components/ui';
import { localDate } from '../format';

const field =
  'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base placeholder:text-stone-400 dark:border-stone-700 dark:bg-stone-950';

export function JournalPage() {
  usePageTitle('Journal');
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({ queryKey: ['journal'], queryFn: api.journal });
  const [entry, setEntry] = useState<NewJournalEntry>({ date: localDate(), items: '', time: '', learned: '', confused: '', question: '' });
  const [saved, setSaved] = useState(false);

  // Suggest what you finished today.
  useEffect(() => {
    if (data?.suggestedItems.length) setEntry((e) => (e.items ? e : { ...e, items: data.suggestedItems.join(', ') }));
  }, [data?.suggestedItems]);

  const add = useMutation({
    mutationFn: () => api.addJournal(entry),
    onSuccess: () => {
      setEntry((e) => ({ ...e, items: '', time: '', learned: '', confused: '', question: '' }));
      setSaved(true);
      return queryClient.invalidateQueries({ queryKey: ['journal'] });
    },
  });

  const set = (key: keyof NewJournalEntry) => (e: { target: { value: string } }) => {
    setSaved(false);
    setEntry((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };

  if (isPending) return <PageLoading />;
  if (error) return <ErrorPanel error={error} />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-3xl font-bold tracking-tight">Learning journal</h1>
      <p className="mt-2 text-stone-600 dark:text-stone-400">
        Five minutes at the end of every session. Your answers are added to the top of{' '}
        <Link to="/learn/JOURNAL.md" className="underline">
          JOURNAL.md
        </Link>
        , which is also where your skills self-rating and{' '}
        <Link to="/learn/JOURNAL.md#bug-story-bank" className="underline">
          bug story bank
        </Link>{' '}
        live.
      </p>

      <form onSubmit={submit} className={`${card} mt-6 flex flex-col gap-4`} aria-labelledby="new-entry">
        <h2 id="new-entry" className="font-bold">
          New entry
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-medium">
            Date
            <input type="date" required value={entry.date} onChange={set('date')} className={field} />
          </label>
          <label className="text-sm font-medium">
            Lessons / exercises
            <input value={entry.items} onChange={set('items')} placeholder="07.4, 07-03" className={field} />
          </label>
          <label className="text-sm font-medium">
            Time spent
            <input value={entry.time} onChange={set('time')} placeholder="1h30" className={field} />
          </label>
        </div>
        <label className="text-sm font-medium">
          What I learned <span className="font-normal text-stone-500">(in my own words, as if explaining to a friend)</span>
          <textarea rows={4} value={entry.learned} onChange={set('learned')} className={field} />
        </label>
        <label className="text-sm font-medium">
          What confused me, or where I got stuck <span className="font-normal text-stone-500">(and how I got unstuck)</span>
          <textarea rows={3} value={entry.confused} onChange={set('confused')} className={field} />
        </label>
        <label className="text-sm font-medium">
          One question I still have
          <textarea rows={2} value={entry.question} onChange={set('question')} className={field} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={button.primary} disabled={add.isPending}>
            Add to my journal
          </button>
          <p aria-live="polite" className="text-sm">
            {saved ? <span className="text-emerald-700 dark:text-emerald-300">Saved to JOURNAL.md. Commit it with your progress.</span> : null}
            {add.error ? <span className="text-rose-700 dark:text-rose-300">{add.error instanceof ApiError ? add.error.message : "Couldn't save."}</span> : null}
          </p>
        </div>
      </form>

      <section className="mt-10" aria-labelledby="entries-heading">
        <h2 id="entries-heading" className="text-xl font-bold">
          Past entries
        </h2>
        {data.entries.length === 0 ? (
          <p className="mt-2 text-stone-600 dark:text-stone-400">None yet. Your first one will appear here.</p>
        ) : (
          <ol className="mt-4 flex flex-col gap-4">
            {data.entries.map((e, i) => (
              <li key={`${e.heading}-${i}`} className={card}>
                <h3 className="font-semibold text-amber-800 dark:text-amber-300">{e.heading}</h3>
                <Markdown html={e.html} className="prose-sm mt-2" />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
