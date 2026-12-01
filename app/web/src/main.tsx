import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router';
import { Layout } from './components/Layout';
import { usePageTitle } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { DocPage } from './pages/DocPage';
import { ExercisePage } from './pages/ExercisePage';
import { FilePage } from './pages/FilePage';
import { JournalPage } from './pages/JournalPage';
import { SearchPage } from './pages/SearchPage';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, retry: 1 } },
});

function NotFound() {
  usePageTitle('Not found');
  return (
    <div className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2">
        <Link to="/" className="underline">
          Back to the dashboard
        </Link>
      </p>
    </div>
  );
}

/** On navigation: back to the top, and move focus to the new page for keyboard and screen-reader users. */
function RouteFocus() {
  const { pathname, hash } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!hash) window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname, hash]);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <RouteFocus />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="learn/*" element={<DocPage />} />
            <Route path="exercise/:id" element={<ExercisePage />} />
            <Route path="file/*" element={<FilePage />} />
            <Route path="journal" element={<JournalPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
