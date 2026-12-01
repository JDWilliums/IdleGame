// Typed calls to the course app's server. Every response type comes from
// app/shared/types.ts, which the server uses too.
import type {
  CourseOverview,
  DocResponse,
  ExerciseDetail,
  FileResponse,
  JournalResponse,
  NewJournalEntry,
  SearchResult,
  SolutionResponse,
  TestRun,
} from '../../shared/types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', "Can't reach the course app. Is `npm run app` still running?");
  }
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, error?.code ?? 'UNKNOWN', error?.message ?? res.statusText);
  }
  return body as T;
}

const post = <T>(url: string, body: unknown = {}) => request<T>(url, { method: 'POST', body: JSON.stringify(body) });
const q = encodeURIComponent;

export const api = {
  course: () => request<CourseOverview>('/api/course'),
  setProgress: (kind: 'Lesson' | 'Project' | 'Milestone' | 'Goal', id: string, done: boolean) =>
    post<CourseOverview>('/api/progress', { kind, id, done }),
  visit: (route: string, title: string) => post<void>('/api/visit', { route, title }),

  doc: (path: string) => request<DocResponse>(`/api/doc?path=${q(path)}`),
  checklist: (path: string, index: number, checked: boolean) =>
    post<{ checklist: boolean[] }>('/api/checklist', { path, index, checked }),
  file: (path: string) => request<FileResponse>(`/api/file?path=${q(path)}`),

  exercise: (id: string) => request<ExerciseDetail>(`/api/exercise/${q(id)}`),
  run: (id: string) => post<TestRun>(`/api/exercise/${q(id)}/run`),
  watch: (id: string, on: boolean) => post<{ watching: boolean }>(`/api/exercise/${q(id)}/watch`, { on }),
  revealHints: (id: string, revealed: number) => post<{ revealed: number }>(`/api/exercise/${q(id)}/hints`, { revealed }),
  solution: (id: string) => request<SolutionResponse>(`/api/exercise/${q(id)}/solution`),
  unlockSolution: (id: string) => post<{ solution: 'unlocked' }>(`/api/exercise/${q(id)}/unlock-solution`, { confirm: true }),

  journal: () => request<JournalResponse>('/api/journal'),
  addJournal: (entry: NewJournalEntry) => post<{ ok: true }>('/api/journal', entry),

  search: (query: string) => request<{ results: SearchResult[] }>(`/api/search?q=${q(query)}`),
};
