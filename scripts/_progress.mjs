// Reading and updating PROGRESS.md. Shared by `npm run progress` and the course
// app (`npm run app`), so both always agree on the file's format.
//
// Every function here takes the file's TEXT and returns new text: no file I/O,
// which keeps them easy to test.

/** `- [ ] Lesson \`03.2\` HTTP in depth` and friends. */
const ITEM_LINE = /^(\s*-\s\[)([ xX])(\]\s+)(Lesson|Exercise|Project|Milestone)\s+`([^`]+)`\s*(.*)$/;
/** A plain checklist line, used for the "Course complete?" goals. */
const GOAL_LINE = /^(\s*-\s\[)([ xX])(\]\s+)(.+)$/;
const PART_HEADING = /^##\s+Part\s+(\d+)\s+·\s+(.+)$/;
const GOALS_HEADING = /^##\s+Course complete\?\s*$/;
const SECTION_HEADING = /^###\s+(\d{2})\s+·\s+(.+)$/;

export const SUMMARY_START = '<!-- progress:start -->';
export const SUMMARY_END = '<!-- progress:end -->';

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

/**
 * Parse PROGRESS.md into an outline: parts → sections (modules) → items.
 * Items listed straight under a part (the capstone milestones) get a section
 * with `module: null`. The "Course complete?" goals become a final part with
 * `number: null` and items of kind "Goal" with ids G1, G2, …
 */
export function parseProgress(text) {
  const parts = [];
  let part = null;
  let section = null;
  let inGoals = false;
  let goalCount = 0;

  const ensureSection = () => {
    if (!section) {
      section = { module: null, title: part.title, items: [] };
      part.sections.push(section);
    }
    return section;
  };

  text.split(/\r?\n/).forEach((line, index) => {
    const partMatch = line.match(PART_HEADING);
    if (partMatch) {
      part = { number: partMatch[1], title: partMatch[2].trim(), sections: [] };
      parts.push(part);
      section = null;
      inGoals = false;
      return;
    }
    if (GOALS_HEADING.test(line)) {
      part = { number: null, title: 'Course complete?', sections: [] };
      parts.push(part);
      section = null;
      inGoals = true;
      return;
    }
    if (/^##\s/.test(line)) {
      part = null; // "## Summary" and anything else that isn't a part
      section = null;
      inGoals = false;
      return;
    }
    if (!part) return;

    const sectionMatch = line.match(SECTION_HEADING);
    if (sectionMatch) {
      section = { module: sectionMatch[1], title: sectionMatch[2].trim(), items: [] };
      part.sections.push(section);
      return;
    }

    const item = line.match(ITEM_LINE);
    if (item) {
      ensureSection().items.push({
        kind: item[4],
        id: item[5],
        title: item[6].trim(),
        done: item[2].toLowerCase() === 'x',
        line: index,
      });
      return;
    }
    const goal = inGoals ? line.match(GOAL_LINE) : null;
    if (goal) {
      goalCount += 1;
      ensureSection().items.push({
        kind: 'Goal',
        id: `G${goalCount}`,
        title: goal[4].trim(),
        done: goal[2].toLowerCase() === 'x',
        line: index,
      });
    }
  });

  return parts;
}

/** Every item in course order. */
export function flattenItems(parts) {
  return parts.flatMap((p) => p.sections.flatMap((s) => s.items));
}

/**
 * Tick or untick one item. `kind` is Lesson | Exercise | Project | Milestone | Goal.
 * Returns the text unchanged if the item doesn't exist.
 */
export function setDone(text, kind, id, done) {
  const item = flattenItems(parseProgress(text)).find((i) => i.kind === kind && i.id === id);
  if (!item) return text;
  const eol = eolOf(text);
  const lines = text.split(/\r?\n/);
  lines[item.line] = lines[item.line].replace(/^(\s*-\s\[)[ xX](\])/, `$1${done ? 'x' : ' '}$2`);
  return lines.join(eol);
}

/** Counts per kind and per module, plus the first unfinished item. */
export function computeStats(parts) {
  const counts = {
    Lesson: [0, 0],
    Exercise: [0, 0],
    Project: [0, 0],
    Milestone: [0, 0],
    Goal: [0, 0],
  };
  const modules = new Map(); // "01" -> { lessons: [done,total], exercises: [done,total] }
  let nextUp = null;
  for (const part of parts) {
    for (const section of part.sections) {
      for (const item of section.items) {
        counts[item.kind][1]++;
        if (item.done) counts[item.kind][0]++;
        else if (item.kind !== 'Goal') nextUp ??= item;
        if (section.module && (item.kind === 'Lesson' || item.kind === 'Exercise')) {
          if (!modules.has(section.module)) modules.set(section.module, { lessons: [0, 0], exercises: [0, 0] });
          const bucket = modules.get(section.module)[item.kind === 'Lesson' ? 'lessons' : 'exercises'];
          bucket[1]++;
          if (item.done) bucket[0]++;
        }
      }
    }
  }
  const everything = ['Lesson', 'Exercise', 'Project', 'Milestone'].reduce(
    (acc, k) => [acc[0] + counts[k][0], acc[1] + counts[k][1]],
    [0, 0],
  );
  return { counts, modules, everything, nextUp };
}

export const bar = ([done, total], width = 20) => {
  if (total === 0) return '─'.repeat(width);
  const filled = Math.round((done / total) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
};
export const pct = ([done, total]) => (total === 0 ? 0 : Math.round((done / total) * 100));

/** How an item is described in "Next up" lines. */
export function describeItem(item) {
  if (!item) return null;
  if (item.kind === 'Exercise') return `Exercise ${item.id} → npm run check ${item.id}`;
  return `${item.kind} ${item.id} ${item.title}`;
}

/** Rewrite the summary block between the progress:start/end markers. */
export function writeSummary(text, { today, note = '' } = {}) {
  const stats = computeStats(parseProgress(text));
  const { counts, everything, nextUp } = stats;
  const eol = eolOf(text);
  const md = [
    `**Overall: ${pct(everything)}%** \`${bar(everything, 30)}\` — last updated ${today}${note}`,
    '',
    `| | Done | Progress |`,
    `|---|---|---|`,
    `| Lessons | ${counts.Lesson[0]} / ${counts.Lesson[1]} | \`${bar(counts.Lesson)}\` |`,
    `| Exercises | ${counts.Exercise[0]} / ${counts.Exercise[1]} | \`${bar(counts.Exercise)}\` |`,
    `| Projects | ${counts.Project[0]} / ${counts.Project[1]} | \`${bar(counts.Project)}\` |`,
    `| Capstone milestones | ${counts.Milestone[0]} / ${counts.Milestone[1]} | \`${bar(counts.Milestone)}\` |`,
    '',
    `**Next up:** ${describeItem(nextUp) ?? 'Nothing — you finished the course. Go get that job! 🎉'}`,
  ];
  const start = text.indexOf(SUMMARY_START);
  const end = text.indexOf(SUMMARY_END);
  if (start === -1 || end === -1) return text;
  return text.slice(0, start + SUMMARY_START.length) + eol + md.join(eol) + eol + text.slice(end);
}
