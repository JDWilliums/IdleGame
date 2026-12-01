import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useTheme } from '../theme';
import { useServerEvents } from '../useServerEvents';
import { FlameIcon, LifebuoyIcon, MenuIcon, MonitorIcon, MoonIcon, PencilIcon, SearchIcon, SunIcon, XIcon } from './icons';
import { Outline } from './Outline';
import { button } from './ui';

function SearchBox() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const input = useRef<HTMLInputElement>(null);

  // "/" jumps to search, like on GitHub and MDN.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.isContentEditable) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <form role="search" onSubmit={submit} className="relative min-w-0 flex-1 sm:max-w-sm">
      <label htmlFor="site-search" className="sr-only">
        Search the course
      </label>
      <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-400" />
      <input
        ref={input}
        id="site-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search lessons…"
        className="w-full rounded-lg border border-stone-300 bg-white py-1.5 pr-8 pl-9 text-sm placeholder:text-stone-400 dark:border-stone-700 dark:bg-stone-900"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-stone-300 px-1.5 text-xs text-stone-400 sm:block dark:border-stone-700">
        /
      </kbd>
    </form>
  );
}

function ThemeButton() {
  const { pref, cycle } = useTheme();
  const Icon = pref === 'light' ? SunIcon : pref === 'dark' ? MoonIcon : MonitorIcon;
  const label = { system: 'Theme: follows your system', light: 'Theme: light', dark: 'Theme: dark' }[pref];
  return (
    <button type="button" onClick={cycle} className={button.ghost} aria-label={`${label}. Click to change.`} title={label}>
      <Icon />
    </button>
  );
}

export function Layout() {
  useServerEvents();
  const location = useLocation();
  const drawer = useRef<HTMLDialogElement>(null);
  const closeDrawer = () => drawer.current?.close();

  // Close the mobile menu after navigating.
  useEffect(() => {
    drawer.current?.close();
  }, [location.pathname]);

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-stone-950 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-stone-200 bg-stone-50/90 px-3 backdrop-blur sm:gap-3 sm:px-4 dark:border-stone-800 dark:bg-stone-950/90">
        <button type="button" className={`${button.ghost} lg:hidden`} aria-label="Open the course menu" onClick={() => drawer.current?.showModal()}>
          <MenuIcon />
        </button>
        <Link to="/" className="flex shrink-0 items-center gap-2 font-bold tracking-tight">
          <FlameIcon className="text-amber-500" />
          <span className="hidden sm:inline">Idle Game Academy</span>
        </Link>
        <SearchBox />
        <nav aria-label="Tools" className="ml-auto flex items-center gap-1">
          <div className="hidden items-center gap-1 md:flex">
            <NavLink to="/journal" className={({ isActive }) => `${button.ghost} ${isActive ? 'text-amber-700 dark:text-amber-300' : ''}`}>
              <PencilIcon size={16} /> Journal
            </NavLink>
            <Link to="/learn/STUCK.md" className={button.ghost}>
              <LifebuoyIcon size={16} /> I'm stuck
            </Link>
          </div>
          <ThemeButton />
        </nav>
      </header>

      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-80 shrink-0 overflow-y-auto border-r border-stone-200 lg:block dark:border-stone-800">
          <Outline />
        </aside>

        <dialog
          ref={drawer}
          aria-label="Course menu"
          className="m-0 h-dvh max-h-dvh w-[min(22rem,88vw)] max-w-none bg-stone-50 p-0 text-stone-900 backdrop:bg-stone-950/50 dark:bg-stone-950 dark:text-stone-100"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer(); // click on the backdrop
          }}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-stone-50 px-3 py-2 dark:border-stone-800 dark:bg-stone-950">
            <span className="font-semibold">Course</span>
            <button type="button" className={button.ghost} onClick={closeDrawer} aria-label="Close the course menu">
              <XIcon />
            </button>
          </div>
          <Outline onNavigate={closeDrawer} />
        </dialog>

        <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
