// `npm run app`: start the course app on http://localhost:4321 and open it.
//
//   npm run app                 start and open your browser
//   npm run app -- --no-open    start without opening a browser
//   npm run app -- --port 5000  use another port
import { spawn } from 'node:child_process';
import http from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createServer as createViteServer } from 'vite';
import { color } from '../../scripts/_course.mjs';
import { createCourseApp } from './app';
import { buildIndex } from './course';
import { createMarkdownRenderer } from './markdown';
import { abs } from './paths';
import { createStateStore } from './state';

function option(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

/** Listen on the first free port from `preferred` upwards (local only). */
function listen(server: http.Server, preferred: number, attempts = 10): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (port: number, left: number) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && left > 0) tryPort(port + 1, left - 1);
        else reject(err);
      });
      server.listen(port, '127.0.0.1', () => resolve(port));
    };
    tryPort(preferred, attempts);
  });
}

function openBrowser(url: string) {
  const windows = process.platform === 'win32';
  const [command, args]: [string, string[]] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : windows
        ? ['cmd', ['/c', 'start', '""', url]] // the empty "" is the window title `start` expects first
        : ['xdg-open', [url]];
  try {
    // On Windows, pass the arguments exactly as written so cmd sees `start "" http://…`.
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: windows });
    child.on('error', () => {}); // no browser available: the URL is printed anyway
    child.unref();
  } catch {
    // ignore
  }
}

async function main() {
  const preferredPort = Number(option('--port') ?? process.env.COURSE_APP_PORT ?? 4321);
  const shouldOpen = !process.argv.includes('--no-open') && !process.env.CI;

  const [renderer, index] = await Promise.all([createMarkdownRenderer(), Promise.resolve(buildIndex())]);
  const state = createStateStore();

  const server = http.createServer();
  const port = await listen(server, preferredPort);
  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const course = createCourseApp({ index, renderer, state, allowedHosts, watchProgressFile: true });

  // Vite serves the React front end straight from source: no build step needed.
  const vite = await createViteServer({
    configFile: false,
    root: abs('app/web'),
    appType: 'spa',
    plugins: [react(), tailwindcss()],
    server: { middlewareMode: true, hmr: { server } },
    logLevel: 'warn',
    clearScreen: false,
  });
  course.app.use(vite.middlewares);
  server.on('request', course.app);

  const url = `http://localhost:${port}`;
  console.log(`\n  ${color.bold('Idle Game Academy')} ${color.dim('· course app')}`);
  console.log(`\n  ${color.green('➜')}  ${color.cyan(url)}`);
  console.log(color.dim('\n  Your progress is saved in PROGRESS.md and .course-app/state.json. Press Ctrl+C to stop.\n'));
  if (shouldOpen) openBrowser(url);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    course.close();
    await vite.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err: unknown) => {
  console.error(color.red('\nThe course app failed to start:'));
  console.error(err);
  process.exit(1);
});
