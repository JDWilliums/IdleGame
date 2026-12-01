import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { api } from '../api';
import { ExternalIcon } from '../components/icons';
import { ErrorPanel, PageLoading, button, usePageTitle } from '../components/ui';

/** A read-only view of a source file, with a button to open it in VS Code. */
export function FilePage() {
  const path = useParams()['*'] ?? '';
  const { data, isPending, error } = useQuery({ queryKey: ['file', path], queryFn: () => api.file(path) });
  usePageTitle(path.split('/').pop());
  if (isPending) return <PageLoading />;
  if (error) return <ErrorPanel error={error} />;
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-mono text-sm break-all text-stone-700 sm:text-base dark:text-stone-300">{data.path}</h1>
        <a href={data.vscodeUrl} className={button.secondary}>
          <ExternalIcon size={16} /> Open in VS Code
        </a>
      </div>
      <div className="doc" dangerouslySetInnerHTML={{ __html: data.html }} />
    </div>
  );
}
