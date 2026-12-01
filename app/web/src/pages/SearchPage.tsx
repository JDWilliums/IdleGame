import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api';
import { ErrorPanel, Spinner, card, usePageTitle } from '../components/ui';

export function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  usePageTitle(query ? `Search: ${query}` : 'Search');
  const { data, isPending, error } = useQuery({ queryKey: ['search', query], queryFn: () => api.search(query), enabled: query.length > 1 });

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-2xl font-bold tracking-tight">{query ? <>Results for “{query}”</> : 'Search the course'}</h1>
      {!query ? <p className="mt-2 text-stone-600 dark:text-stone-400">Type in the search box at the top (press / to jump there).</p> : null}
      {query && isPending ? (
        <div className="mt-4">
          <Spinner label="Searching" />
        </div>
      ) : null}
      {error ? <ErrorPanel error={error} /> : null}
      {data ? (
        data.results.length === 0 ? (
          <p className="mt-4 text-stone-600 dark:text-stone-400">Nothing found. Try fewer or different words.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-stone-500" aria-live="polite">
              {data.results.length} result{data.results.length === 1 ? '' : 's'}
            </p>
            <ol className="mt-4 flex flex-col gap-3">
              {data.results.map((r) => (
                <li key={r.path}>
                  <Link to={r.route} className={`${card} block p-4 hover:border-amber-400 dark:hover:border-amber-600`}>
                    <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">{r.kind}</span>
                    <span className="mt-0.5 block font-semibold">{r.title}</span>
                    <span className="mt-1 block text-sm text-stone-600 dark:text-stone-400" dangerouslySetInnerHTML={{ __html: r.snippetHtml }} />
                  </Link>
                </li>
              ))}
            </ol>
          </>
        )
      ) : null}
    </div>
  );
}
