#!/usr/bin/env node
/**
 * Verifies docs/time-record/2026-W45-W48-time-record.txt — the November 2026
 * time record that re-spreads the month's work across every working day at
 * 8 hours/day (meetings counted inside the day), 160 hours in total.
 *
 * Checks:
 *   1. The day table covers exactly the working days 2026-11-02..2026-11-27,
 *      each row totalling 8.00 hr, and the meeting column matches the meeting
 *      table (0 on days without a meeting).
 *   2. Every task segment in the day table names a declared task, and the hours
 *      a task receives across the table equal its declared ชั่วโมง.
 *   3. A task's date line is exactly the working days on which it appears.
 *   4. Totals: work + meetings = 160.00; work = declared task sum.
 *   5. The reconciliation table maps the supplied hours to the used hours, and
 *      its "used" column equals the declared hours.
 *   6. Every Description item matches a real work-log section (word-subset
 *      match, because the supplied list uses shortened names); sections that no
 *      task covers are reported.
 *   7. The headline and summary lines still quote true numbers.
 *
 * Usage: node docs/time-record/verify-time-record.mjs
 * Exit code 0 = PASS, 1 = FAIL.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const LOGS = [
  { week: "W45", file: join(repoRoot, "docs/work-log/2026-W45.md") },
  { week: "W46", file: join(repoRoot, "docs/work-log/2026-W46.md") },
  { week: "W47", file: join(repoRoot, "docs/work-log/2026-W47.md") },
  { week: "W48", file: join(repoRoot, "docs/work-log/2026-W48.md") },
];
const DOC = join(repoRoot, "docs/time-record/2026-W45-W48-time-record.txt");
const WORKLOG = join(repoRoot, "docs/time-record/2026-11-work-log-custom.md");

const PER_DAY = 8;
const MONTH_START = "2026-11-02";
const MONTH_END = "2026-11-27";
const EPSILON = 0.001;

const read = path => readFileSync(path, "utf8");
const sum = values => values.reduce((total, value) => total + value, 0);
const unique = values => [...new Set(values)];
const same = (a, b) => Math.abs(a - b) < EPSILON;

/** Sections of one work log: { week, date, title, hours }. */
function parseWorkLog(log) {
  const sections = [];
  let date = null;
  let title = null;
  for (const line of read(log.file).split(/\r?\n/)) {
    const day = line.match(/^##\s.*?(\d{4}-\d{2}-\d{2})\s*$/);
    if (day) {
      date = day[1];
      title = null;
      continue;
    }
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) {
      title = heading[1];
      continue;
    }
    const hours = line.match(/^\*\*Spending Hour:\*\*\s*([\d.]+)\s*hr\./);
    if (hours) {
      sections.push({ week: log.week, date: date ?? "MISSING", title: title ?? `MISSING (${log.week})`, hours: Number(hours[1]) });
      title = null;
    }
  }
  return sections;
}

/** Working-day expansion of "2026-11-02 - 2026-11-06" or a single date. */
function expandRange(text) {
  const dates = [...text.matchAll(/\d{4}-\d{2}-\d{2}/g)].map(match => match[0]).sort();
  if (dates.length === 0) return [];
  const first = dates[0];
  const last = dates[dates.length - 1];
  const days = [];
  const cursor = new Date(`${first}T00:00:00Z`);
  const end = new Date(`${last}T00:00:00Z`);
  while (cursor <= end) {
    const dayOfWeek = cursor.getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** "Name 5.50 + Other 2.50" -> [{ name, hours }]. */
function segmentsOf(row) {
  if (row.segments === "-") return [];
  return row.segments.split("+").map(entry => entry.trim()).map(part => {
    const match = part.match(/^(.+?)\s+([\d.]+)$/);
    return match ? { name: match[1], hours: Number(match[2]) } : { name: part, hours: Number.NaN };
  });
}

/** Days and sections of the custom daily work log. */
function parseCustomWorkLog(text) {
  const days = [];
  let day = null;
  let section = null;

  for (const line of text.split(/\r?\n/)) {
    const dayMatch = line.match(/^##\s+.*?\u2014\s+(\d{4}-\d{2}-\d{2})\s*$/);
    if (dayMatch) {
      day = { date: dayMatch[1], sections: [], effort: null };
      days.push(day);
      section = null;
      continue;
    }
    if (!day) continue;

    const sectionMatch = line.match(/^###\s+(.+?)\s*$/);
    if (sectionMatch) {
      section = { title: sectionMatch[1], hours: null };
      day.sections.push(section);
      continue;
    }
    const hoursMatch = line.match(/^\*\*Spending Hour:\*\*\s*([\d.]+)\s*hr\./);
    if (hoursMatch && section) {
      section.hours = Number(hoursMatch[1]);
      continue;
    }
    const effortMatch = line.match(/^\*\*Daily Estimated Effort:\*\*\s*([\d.]+)\s*hr\./);
    if (effortMatch) day.effort = Number(effortMatch[1]);
  }
  return days;
}

/** All working days of the month window. */
function monthWorkingDays() {
  const days = [];
  const cursor = new Date(`${MONTH_START}T00:00:00Z`);
  const end = new Date(`${MONTH_END}T00:00:00Z`);
  while (cursor <= end) {
    const dayOfWeek = cursor.getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

// --- parse the document ------------------------------------------------------
const docText = read(DOC);
const lines = docText.split(/\r?\n/);

const tasks = [];
for (let index = 0; index < lines.length; index += 1) {
  const dateLine = lines[index].match(/^-\s+วันที่ทำ:\s+(.+?)\s*$/);
  if (!dateLine) continue;

  let title = null;
  for (let back = index - 1; back >= 0; back -= 1) {
    const candidate = lines[back].trim();
    if (candidate === "") continue;
    if (!candidate.startsWith("-")) title = candidate;
    break;
  }

  const hours = lines[index + 1]?.match(/^-\s+ชั่วโมง:\s+([\d.]+)\s*$/);
  const description = lines[index + 2]?.match(/^-\s+Description:\s+(.+?)\s*$/);

  tasks.push({
    title,
    range: dateLine[1],
    days: expandRange(dateLine[1]),
    hours: hours ? Number(hours[1]) : Number.NaN,
    items: description ? description[1].split("|").map(item => item.trim()).filter(Boolean) : [],
  });
}

const dayRows = [];
const meetingRows = [];
for (const line of lines) {
  const cells = line.split("|").map(cell => cell.trim());
  if (/^\d{4}-\d{2}-\d{2}$/.test(cells[0]) && cells.length === 4) {
    dayRows.push({ date: cells[0], segments: cells[1], meeting: Number(cells[2]), total: Number(cells[3]) });
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(cells[0]) && cells.length === 2) {
    meetingRows.push({ date: cells[0], hours: Number(cells[1]) });
  }
}

const reconciliation = [];
for (const line of lines) {
  const match = line.match(/^([\d.]+)\s*->\s*([\d.]+)\s*\|\s*(.+?)\s*$/);
  if (match) reconciliation.push({ given: Number(match[1]), used: Number(match[2]), title: match[3] });
}

// --- checks ------------------------------------------------------------------
const failures = [];
const fail = message => failures.push(message);

const workingDays = monthWorkingDays();
const meetingByDate = new Map(meetingRows.map(row => [row.date, row.hours]));

// 1. day table coverage, 8 hours per day, meeting column
if (dayRows.length !== workingDays.length) {
  fail(`day table has ${dayRows.length} rows, the month has ${workingDays.length} working days`);
}
if (dayRows.map(row => row.date).join(",") !== workingDays.join(",")) {
  fail(`day table dates do not match the working days ${MONTH_START}..${MONTH_END}`);
}
for (const row of dayRows) {
  if (!same(row.total, PER_DAY)) fail(`${row.date}: day total ${row.total}, expected ${PER_DAY}`);
  const meeting = meetingByDate.get(row.date) ?? 0;
  if (!same(row.meeting, meeting)) fail(`${row.date}: meeting ${row.meeting}, meeting table says ${meeting}`);
  const segments = segmentsOf(row);
  const segmentHours = sum(segments.map(segment => segment.hours));
  if (!same(segmentHours + row.meeting, row.total)) {
    fail(`${row.date}: segments ${segmentHours} + meeting ${row.meeting} != total ${row.total}`);
  }
  for (const segment of segments) {
    if (!Number.isFinite(segment.hours)) fail(`${row.date}: cannot parse segment "${segment.name}"`);
  }
}

// 2 + 3. per-task hours from the day table, and the date line matches it
const perTask = new Map();
const perTaskDays = new Map();
for (const row of dayRows) {
  for (const segment of segmentsOf(row)) {
    if (!Number.isFinite(segment.hours)) continue;
    const name = segment.name;
    if (!tasks.some(task => task.title === name)) {
      fail(`${row.date}: segment "${name}" is not a declared Tech Task`);
      continue;
    }
    perTask.set(name, (perTask.get(name) ?? 0) + segment.hours);
    const days = perTaskDays.get(name) ?? [];
    days.push(row.date);
    perTaskDays.set(name, days);
  }
}

for (const task of tasks) {
  if (!task.title) {
    fail(`a task with date line "${task.range}" has no title`);
    continue;
  }
  if (!Number.isFinite(task.hours)) fail(`"${task.title}": missing or non-numeric ชั่วโมง`);
  const fromTable = perTask.get(task.title) ?? 0;
  if (!same(fromTable, task.hours)) {
    fail(`"${task.title}": declares ${task.hours} hr, day table gives ${fromTable.toFixed(2)} hr`);
  }
  const daysInTable = unique(perTaskDays.get(task.title) ?? []).sort();
  // The date line may span a day that is fully consumed by a meeting (no task
  // hours), but every other declared day must actually carry hours for the task.
  const missingDays = task.days.filter(day => !daysInTable.includes(day));
  for (const day of missingDays) {
    const meeting = meetingByDate.get(day) ?? 0;
    if (!same(meeting, PER_DAY)) {
      fail(`"${task.title}": date line includes ${day} but the day table gives it no hours (meeting ${meeting}, not a full meeting day)`);
    }
  }
  const usedOutsideRange = daysInTable.filter(day => !task.days.includes(day));
  if (usedOutsideRange.length > 0) {
    fail(`"${task.title}": day table uses ${usedOutsideRange.join(", ")}, outside the date line ${task.range}`);
  }
  if (task.items.length === 0) fail(`"${task.title}": empty Description`);
}

// 4. totals
const workHours = sum(tasks.map(task => task.hours));
const meetingHours = sum(meetingRows.map(row => row.hours));
const grandTotal = workHours + meetingHours;
if (!same(workHours + meetingHours, PER_DAY * workingDays.length)) {
  fail(`work ${workHours} + meetings ${meetingHours} != ${PER_DAY * workingDays.length} (${workingDays.length} days x ${PER_DAY})`);
}
for (const row of dayRows) {
  if (!meetingByDate.has(row.date) && !same(row.meeting, 0)) {
    fail(`${row.date}: meeting hours recorded on a day with no meeting`);
  }
}

// 5. reconciliation table
if (reconciliation.length !== tasks.length) {
  fail(`reconciliation table has ${reconciliation.length} rows, there are ${tasks.length} tasks`);
}
for (const row of reconciliation) {
  const task = tasks.find(candidate => candidate.title === row.title);
  if (!task) {
    fail(`reconciliation table lists "${row.title}", which is not a Tech Task`);
    continue;
  }
  if (!same(row.used, task.hours)) fail(`reconciliation: "${row.title}" used ${row.used}, block says ${task.hours}`);
}
const givenTotal = sum(reconciliation.map(row => row.given));

// 6. descriptions must name real work-log sections
const sections = LOGS.flatMap(parseWorkLog);
const words = text => text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
const matchedSections = new Set();
for (const task of tasks) {
  for (const item of task.items) {
    const itemWords = words(item);
    const matches = sections.filter(section => {
      const sectionWords = new Set(words(section.title));
      return itemWords.every(word => sectionWords.has(word));
    });
    if (matches.length === 0) {
      fail(`"${task.title}": Description item "${item}" matches no work-log section`);
      continue;
    }
    for (const section of matches) matchedSections.add(`${section.date}|${section.title}`);
  }
}
const uncovered = sections.filter(section => !matchedSections.has(`${section.date}|${section.title}`));

// --- 6b. the custom daily work log must agree with the day table -------------
const customDays = parseCustomWorkLog(read(WORKLOG));
if (customDays.length !== workingDays.length) {
  fail(`work log has ${customDays.length} days, the month has ${workingDays.length} working days`);
}
if (customDays.map(day => day.date).join(",") !== workingDays.join(",")) {
  fail(`work log days do not match the working days ${MONTH_START}..${MONTH_END}`);
}
for (const day of customDays) {
  const row = dayRows.find(candidate => candidate.date === day.date);
  if (!row) {
    fail(`work log ${day.date} has no row in the time record day table`);
    continue;
  }
  const sectionsTotal = sum(day.sections.map(section => section.hours ?? Number.NaN));
  if (!same(sectionsTotal, PER_DAY)) {
    fail(`work log ${day.date}: sections total ${sectionsTotal} hr, expected ${PER_DAY}`);
  }
  if (day.effort === null || !same(day.effort, PER_DAY)) {
    fail(`work log ${day.date}: Daily Estimated Effort ${day.effort}, expected ${PER_DAY}`);
  }

  const meetingSection = day.sections.find(section => section.title === "Team Meeting");
  const loggedMeeting = meetingSection?.hours ?? 0;
  if (!same(loggedMeeting, row.meeting)) {
    fail(`work log ${day.date}: meeting ${loggedMeeting} hr, time record says ${row.meeting} hr`);
  }

  const tableSegments = segmentsOf(row);
  for (const segment of tableSegments) {
    const section = day.sections.find(candidate => candidate.title === segment.name);
    if (!section) {
      fail(`work log ${day.date}: no section for "${segment.name}" (time record gives it ${segment.hours} hr)`);
    } else if (!same(section.hours, segment.hours)) {
      fail(`work log ${day.date}: "${segment.name}" ${section.hours} hr, time record says ${segment.hours} hr`);
    }
  }
  for (const section of day.sections) {
    if (section.title === "Team Meeting") continue;
    if (!tableSegments.some(segment => segment.name === section.title)) {
      fail(`work log ${day.date}: section "${section.title}" is not in the time record day table`);
    }
  }
}

// 7. quoted numbers
const flatDoc = docText.replace(/\s+/g, " ");
const checks = [
  `${tasks.length} Tech Tasks · งาน ${workHours.toFixed(2)} ชม. + ประชุม ${meetingHours.toFixed(2)} ชม. = ${grandTotal.toFixed(2)} ชม.`,
  `${workingDays.length} วันทำการ (${MONTH_START} – ${MONTH_END})`,
  `รวมงาน | ${workHours.toFixed(2)}`,
  `รวมประชุม | ${meetingHours.toFixed(2)}`,
  `รวมทั้งเดือน | ${grandTotal.toFixed(2)}`,
  `รวม | ${meetingHours.toFixed(2)}`,
  `รวม | ${givenTotal.toFixed(2)} -> ${workHours.toFixed(2)}`,
];
for (const expected of checks) {
  if (!flatDoc.includes(expected)) fail(`quoted number out of date, expected: "${expected}"`);
}

// --- report ------------------------------------------------------------------
console.log(`tasks            : ${tasks.length} (${workHours.toFixed(2)} hr)`);
console.log(`working days     : ${workingDays.length} x ${PER_DAY} = ${(PER_DAY * workingDays.length).toFixed(2)} hr`);
console.log(`meetings         : ${meetingRows.length} days, ${meetingHours.toFixed(2)} hr`);
console.log(`custom work log  : ${customDays.length} days, ${sum(customDays.flatMap(day => day.sections.map(section => section.hours ?? Number.NaN))).toFixed(2)} hr, ${customDays.reduce((total, day) => total + day.sections.length, 0)} sections`);
console.log(`supplied hours   : ${givenTotal.toFixed(2)} hr -> used ${workHours.toFixed(2)} hr`);
console.log("");
console.log("per task :");
for (const task of tasks) {
  console.log(`  ${task.hours.toFixed(2).padStart(6)} hr  ${String(task.days.length).padStart(2)} days  ${task.days[0]}..${task.days[task.days.length - 1]}  ${task.title}`);
}
console.log("");
console.log(`work-log sections not covered by any task: ${uncovered.length}`);
for (const section of uncovered) console.log(`  - ${section.title} (${section.date}, ${section.hours} hr)`);

console.log("");
if (failures.length > 0) {
  console.log(`FAIL — ${failures.length} problem(s):`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log("PASS — every working day totals 8.00 hr including meetings, task hours match the day table,");
console.log("       date lines match the days used, the month totals 160.00 hr, and no invented work item.");
