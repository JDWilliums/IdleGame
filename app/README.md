# The course app

A local web app for working through Idle Game Academy: read lessons, run exercises, track progress and keep your journal, all in one place.

```bash
npm run app
```

It opens **http://localhost:4321** in your browser. Keep it open beside VS Code while you work. Press **Ctrl+C** in the terminal to stop it.

```bash
npm run app -- --no-open     # start without opening a browser
npm run app -- --port 5000   # use a different port
```

You don't *have* to use it: everything it does is also possible with the terminal commands in the main [README](../README.md). It just makes the everyday loop smoother.

## What it does

| Page | What you get |
|---|---|
| **Dashboard** | overall progress, "next up", where you left off, every part and module at a glance, your last two weeks, recent test runs |
| **Lessons** | every lesson rendered with highlighted code, an "On this page" list, the exercises that follow it, previous/next, and a button to tick the lesson off |
| **Exercises** | the brief, the files (one click opens them in VS Code), **Run tests** and **Watch** (re-runs on every save), readable failures, hints revealed one level at a time, a copyable AI-tutor prompt with your failing tests filled in, and the reference solution, unlocked once you pass |
| **Capstone & projects** | the milestone specs with their acceptance-criteria checkboxes saved as you tick them |
| **Journal** | a form for each session's entry, written into `JOURNAL.md` in the template's format |
| **Search** | every lesson, guide and milestone. Press <kbd>/</kbd> anywhere to jump to it |

It works on a phone-sized window too, and follows your system's light or dark theme (or pick one with the button in the corner).

## Where your data lives

The app keeps **no database**. It reads and writes the same files you'd edit by hand:

| File | What's in it | Commit it? |
|---|---|---|
| `PROGRESS.md` | what you've finished: lessons you tick, exercises whose tests pass | ✅ yes |
| `JOURNAL.md` | your journal entries | ✅ yes |
| `.course-app/state.json` | hints you've opened, solutions unlocked, capstone checklists, when you finished things | ✅ yes, so it follows you to other computers |
| `.progress/` | this computer only: where you were last, recent test runs (ignored by git) | ❌ no |

Exercises are ticked by the **same rule** as `npm run progress`: an exercise is done when every one of its tests passes. If you edit `PROGRESS.md` by hand, or run `npm run progress`, the app notices and updates itself.

## Rules it follows

The app is built around the course's ground rules (see [`CLAUDE.md`](../CLAUDE.md) and [`STUCK.md`](../STUCK.md)):

- **Hints are revealed one level at a time**, and the app remembers which you've opened.
- **Reference solutions stay locked until your tests pass.** You *can* unlock one early, deliberately, after a reminder of the stuck protocol's last step.
- **The AI tutor prompt** asks for hints and questions, never your solution.
- **It only runs on your computer.** The server listens on `127.0.0.1`, and rejects requests from any other host or website.

## How it works

You'll understand every part of this by the end of Module 19. It's a real full-stack TypeScript app, small enough to read in an afternoon. A good exercise for lesson 22.1 ("reading a codebase you didn't write") is to trace what happens when you press **Run tests**.

```
app/
├── shared/types.ts        the API's request/response types, used by both sides (19.2)
├── server/                Express 5, run with tsx
│   ├── main.ts            composition root: builds everything, starts Vite in middleware mode, listens
│   ├── app.ts             createCourseApp(deps): every /api route, host checks, error handling (15.5–15.6)
│   ├── course.ts          the course as data: SYLLABUS.md + PROGRESS.md + exercise folders
│   ├── markdown.ts        Markdown → HTML (marked + shiki), with course links rewritten to app routes
│   ├── exercises.ts       briefs, files, hints and solutions for each exercise
│   ├── runner.ts          runs Vitest with the JSON reporter; watch mode; one run at a time per exercise
│   ├── state.ts           .course-app/state.json and .progress/app-local.json, validated with Zod
│   ├── journal.ts         reading and adding JOURNAL.md entries
│   ├── search.ts          a small full-text search over the course's Markdown
│   ├── events.ts          server-sent events: pushes "tests finished" and "progress changed" to the browser
│   └── *.test.ts          the app's own tests (npm run app:test)
└── web/                   React 19 + React Router + TanStack Query + Tailwind
    ├── index.html
    └── src/
        ├── main.tsx       routes
        ├── api.ts         typed fetch client
        ├── useServerEvents.ts
        ├── components/    layout, course outline, Markdown view, UI pieces, icons
        └── pages/         dashboard, lesson, exercise, file, journal, search
```

It shares `scripts/_progress.mjs` with `npm run progress`, so both read and write `PROGRESS.md` identically.

## Developing the app

```bash
npm run app:test        # the app's tests (Vitest + supertest; they work on copies of your files)
npm run app:typecheck   # type-check the app
```

The front end hot-reloads when you edit `app/web/src`. Changes to `app/server` need a restart (Ctrl+C, then `npm run app`).

## Troubleshooting

| Problem | Fix |
|---|---|
| "The course app's dependencies aren't installed yet", or `'tsx' is not recognized` | Run `npm install` in the course folder. Do it again after any `git pull` that changes `package.json`. If it still happens, check that the `NODE_ENV` environment variable isn't set to `production` (that makes npm skip the tools the course needs). |
| "Port 4321 is in use" | The app tries the next ten ports automatically; read the URL it prints. Or use `--port`. |
| The browser didn't open | Open the URL printed in the terminal yourself. |
| "Open in VS Code" does nothing | VS Code must be installed. Its `vscode://` links open the file in the window you already have open. |
| A page says "Can't reach the course app" | The server stopped. Run `npm run app` again. |
| Tests say they "couldn't run" | Run `npm test` in a terminal to see the full error. Often `npm install` fixes it. |
