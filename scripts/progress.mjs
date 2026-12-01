#!/usr/bin/env node
// Usage:
//   npm run progress            run every exercise's tests, tick them in PROGRESS.md, print a report
//   npm run progress -- --fast  skip the tests; just recount the boxes you ticked by hand
//
// Lessons, projects and capstone milestones are ticked BY YOU in PROGRESS.md
// (or with the buttons in the course app, `npm run app`).
// Exercises are ticked BY THIS SCRIPT, based on whether their tests pass.
import fs from 'node:fs';
import path from 'node:path';
import { PROGRESS_FILE, ROOT, color, listExercises, moduleTitle, runVitest, toPosix } from './_course.mjs';
import { bar, computeStats, describeItem, parseProgress, pct, setDone, writeSummary } from './_progress.mjs';

const fast = process.argv.includes('--fast');
const exercises = listExercises();
const RESULTS = path.join(ROOT, '.progress', 'results.json');

// ── 1. Work out which exercises pass ──────────────────────────────────────────
const passed = new Set();
if (!fast) {
  console.log(color.dim(`\nRunning the tests for ${exercises.length} exercises (this takes ~30s)…`));
  fs.mkdirSync(path.dirname(RESULTS), { recursive: true });
  fs.rmSync(RESULTS, { force: true });
  await runVitest(['run', 'exercises', '--reporter=json', `--outputFile=${RESULTS}`], { inherit: false });
  if (!fs.existsSync(RESULTS)) {
    console.log(color.red('Could not run the tests. Try `npm install`, then `npm test` to see the error.'));
    process.exit(1);
  }
  const report = JSON.parse(fs.readFileSync(RESULTS, 'utf8'));
  const fileStatus = new Map(); // relDir -> boolean (all files in that dir passed)
  for (const file of report.testResults) {
    const rel = toPosix(path.relative(ROOT, file.name));
    const dir = rel.slice(0, rel.lastIndexOf('/'));
    const ok =
      file.status === 'passed' &&
      file.assertionResults.length > 0 &&
      file.assertionResults.every((a) => a.status === 'passed');
    fileStatus.set(dir, (fileStatus.get(dir) ?? true) && ok);
  }
  for (const ex of exercises) if (fileStatus.get(ex.relDir)) passed.add(ex.id);
}

// ── 2. Update PROGRESS.md ─────────────────────────────────────────────────────
const original = fs.readFileSync(PROGRESS_FILE, 'utf8');
let text = original;
if (!fast) {
  for (const ex of exercises) text = setDone(text, 'Exercise', ex.id, passed.has(ex.id));
}
text = writeSummary(text, {
  today: new Date().toISOString().slice(0, 10),
  note: fast ? ' (fast mode: exercises not re-tested)' : '',
});
if (text !== original) fs.writeFileSync(PROGRESS_FILE, text);

// ── 3. Print the report ───────────────────────────────────────────────────────
const { counts, modules, everything, nextUp } = computeStats(parseProgress(text));
console.log(`\n${color.bold('Your progress')}  ${color.green(bar(everything, 30))} ${pct(everything)}%\n`);
for (const [num, m] of [...modules.entries()].sort()) {
  const title = moduleTitle(num).padEnd(38).slice(0, 38);
  const lessonCol = `${m.lessons[0]}/${m.lessons[1]} lessons`.padEnd(14);
  const exCol = m.exercises[1] ? `${m.exercises[0]}/${m.exercises[1]} exercises` : '';
  const complete = m.lessons[0] === m.lessons[1] && m.exercises[0] === m.exercises[1];
  const line = `  ${num}  ${title} ${bar([m.lessons[0] + m.exercises[0], m.lessons[1] + m.exercises[1]], 12)}  ${lessonCol} ${exCol}`;
  console.log(complete ? color.green(line) : line);
}
console.log(`\n  Projects: ${counts.Project[0]}/${counts.Project[1]}   Capstone milestones: ${counts.Milestone[0]}/${counts.Milestone[1]}`);
console.log(`\n  ${color.bold('Next up:')} ${color.cyan(describeItem(nextUp) ?? 'You are done!')}`);
console.log(color.dim(`\n  PROGRESS.md updated. Commit it: git add PROGRESS.md && git commit -m "Progress update"\n`));
