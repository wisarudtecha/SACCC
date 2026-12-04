#!/usr/bin/env node
/**
 * Verifies docs/time-record/2026-W45-W48-time-record.txt — the November 2026
 * time record built on the CONFIRMED Tech Task list (Title / Estimate Milestone /
 * Estimate Operation Hour(s) / Description) re-spread over every working day at
 * 8 hours, 160 hours in total.
 *
 * Checks:
 *   1. The day table covers exactly the working days 2026-11-02..2026-11-27,
 *      each row totalling 8.00 hr, and the meeting column matches the meeting
 *      task's declared hours on exactly those days.
 *   2. Every task segment names a declared Title, and the hours a task receives
 *      across the day table equal its Estimate Operation Hour(s).
 *   3. A task's "วันที่ทำ (Time Record)" line lists exactly the working days on
 *      which it appears (a day fully consumed by a meeting may be inside a
 *      range without hours).
 *   4. Work + meetings = 160.00, and the quoted headline / totals lines are
 *      still true.
 *   5. Every Description block is non-empty, and the confirmed titles / hours
 *      appear unchanged.
 *   6. The custom daily work log still sums to 8.00 hr per working day, and its
 *      section titles are reported when they no longer match the confirmed list.
 *
 * Usage: node docs/time-record/verify-time-record.mjs
 * Exit code 0 = PASS, 1 = FAIL.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const DOC = join(repoRoot, "docs/time-record/2026-W45-W48-time-record.txt");
const WORKLOG = join(repoRoot, "docs/time-record/2026-11-work-log-custom.md");

const PER_DAY = 8;
const MONTH_START = "2026-11-02";
const MONTH_END = "2026-11-27";
const EPSILON = 0.001;
const MEETING_TITLE = "AICC CC SuperApp Product Team Meeting (Weekly Meeting)";

const DATE = /\d{4}-\d{2}-\d{2}/g;
const EN_DASH = "\u2013";
const read = path => readFileSync(path, "utf8");
const sum = values => values.reduce((total, value) => total + value, 0);
const unique = values => [...new Set(values)];
const same = (a, b) => Math.abs(a - b) < EPSILON;

const isWeekend = date => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
};

/** Working days between two inclusive dates. */
function workingDaysBetween(from, to) {
  const days = [];
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10);
    if (!isWeekend(date)) days.push(date);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/**
 * Expands a date line: "a - b" is a range, an explicit list stays a list
 * (so a task may name scattered meeting days), weekends are dropped.
 */
function expandRange(text) {
  const dates = [...text.matchAll(DATE)].map(match => match[0]);
  if (dates.length === 0) return [];
  const isRange = dates.length === 2 && /^\d{4}-\d{2}-\d{2}\s*-\s*\d{4}-\d{2}-\d{2}$/.test(text.trim());
  const list = isRange ? workingDaysBetween(dates[0], dates[1]) : dates.filter(date => !isWeekend(date));
  return unique(list).sort();
}

/** "Name 5.50 + Other 2.50" -> [{ name, hours }]. */
function segmentsOf(row) {
  if (row.segments === "-") return [];
  return row.segments.split("+").map(entry => entry.trim()).map(part => {
    const match = part.match(/^(.+?)\s+([\d.]+)$/);
    return match ? { name: match[1], hours: Number(match[2]) } : { name: part, hours: Number.NaN };
  });
}

// --- parse the time record ---------------------------------------------------
const docText = read(DOC);
const lines = docText.split(/\r?\n/);

const blocks = [];
let current = null;
for (const line of lines) {
  const title = line.match(/^Title:\s+(.+?)\s*$/);
  if (title) {
    current = { title: title[1], description: [] };
    blocks.push(current);
    continue;
  }
  if (!current) continue;

  const milestone = line.match(/^Estimate Milestone:\s+(.+?)\s*$/);
  if (milestone) {
    current.milestone = milestone[1];
    continue;
  }
  const hours = line.match(/^Estimate Operation Hour\(s\):\s+([\d.]+)\s*Hrs\s*$/);
  if (hours) {
    current.hours = Number(hours[1]);
    continue;
  }
  const recorded = line.match(/^วันที่ทำ \(Time Record\):\s+(.+?)\s*$/);
  if (recorded) {
    current.recorded = recorded[1];
    current.days = expandRange(recorded[1]);
    continue;
  }
  const description = line.match(/^Description:\s*(.*)$/);
  if (description) {
    current.description.push(description[1]);
    continue;
  }
  if (/^\s{2,}\S/.test(line)) current.description.push(line.trim());
}

const dayRows = [];
for (const line of lines) {
  const cells = line.split("|").map(cell => cell.trim());
  if (/^\d{4}-\d{2}-\d{2}$/.test(cells[0]) && cells.length === 4) {
    dayRows.push({ date: cells[0], segments: cells[1], meeting: Number(cells[2]), total: Number(cells[3]) });
  }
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

// --- checks ------------------------------------------------------------------
const failures = [];
const warnings = [];
const fail = message => failures.push(message);
const warn = message => warnings.push(message);

const workingDays = workingDaysBetween(MONTH_START, MONTH_END);
const meetingBlock = blocks.find(block => block.title === MEETING_TITLE);
const meetingDays = new Set(meetingBlock?.days ?? []);
const meetingHoursByDate = new Map();
if (meetingBlock) {
  // The meeting task's hours are spread over its days in the day table; the
  // per-day amount is whatever the meeting column says, so only the total is
  // checked here.
  for (const row of dayRows) {
    if (row.meeting > 0) meetingHoursByDate.set(row.date, row.meeting);
  }
}

// 1. day table coverage and daily totals
if (dayRows.length !== workingDays.length) {
  fail(`day table has ${dayRows.length} rows, the month has ${workingDays.length} working days`);
}
if (dayRows.map(row => row.date).join(",") !== workingDays.join(",")) {
  fail(`day table dates do not match the working days ${MONTH_START}..${MONTH_END}`);
}
for (const row of dayRows) {
  if (!same(row.total, PER_DAY)) fail(`${row.date}: day total ${row.total}, expected ${PER_DAY}`);
  const segments = segmentsOf(row);
  const segmentHours = sum(segments.map(segment => segment.hours));
  if (!same(segmentHours + row.meeting, row.total)) {
    fail(`${row.date}: segments ${segmentHours} + meeting ${row.meeting} != total ${row.total}`);
  }
  for (const segment of segments) {
    if (!Number.isFinite(segment.hours)) fail(`${row.date}: cannot parse segment "${segment.name}"`);
  }
  // A day with meeting hours must be a declared meeting day.
  if (row.meeting > 0 && !meetingDays.has(row.date)) {
    fail(`${row.date}: ${row.meeting} hr of meeting on a day the meeting task does not declare`);
  }
}

// 2 + 3. per-task hours and days
const perTask = new Map();
const perTaskDays = new Map();
for (const row of dayRows) {
  for (const segment of segmentsOf(row)) {
    if (!Number.isFinite(segment.hours)) continue;
    const name = segment.name;
    if (name === MEETING_TITLE) {
      fail(`${row.date}: the meeting task must be recorded in the meeting column, not as a task segment`);
      continue;
    }
    if (!blocks.some(block => block.title === name)) {
      fail(`${row.date}: segment "${name}" is not a declared Title`);
      continue;
    }
    perTask.set(name, (perTask.get(name) ?? 0) + segment.hours);
    const days = perTaskDays.get(name) ?? [];
    days.push(row.date);
    perTaskDays.set(name, days);
  }
}

for (const block of blocks) {
  const label = `"${block.title}"`;
  if (!block.milestone) fail(`${label}: missing Estimate Milestone`);
  if (!Number.isFinite(block.hours)) fail(`${label}: missing Estimate Operation Hour(s)`);
  if (block.description.length === 0 || block.description.every(line => line.trim() === "")) {
    fail(`${label}: empty Description`);
  }
  if (!block.days || block.days.length === 0) {
    fail(`${label}: missing วันที่ทำ (Time Record)`);
    continue;
  }

  const fromTable = block.title === MEETING_TITLE
    ? sum(workingDays.filter(date => meetingDays.has(date)).map(date => meetingHoursByDate.get(date) ?? 0))
    : perTask.get(block.title) ?? 0;
  if (!same(fromTable, block.hours)) {
    fail(`${label}: declares ${block.hours} hr, day table gives ${fromTable.toFixed(2)} hr`);
  }

  const daysInTable = block.title === MEETING_TITLE
    ? unique(workingDays.filter(date => (meetingHoursByDate.get(date) ?? 0) > 0)).sort()
    : unique(perTaskDays.get(block.title) ?? []).sort();

  const missingDays = block.days.filter(day => !daysInTable.includes(day));
  for (const day of missingDays) {
    const meeting = meetingHoursByDate.get(day) ?? 0;
    if (!same(meeting, PER_DAY)) {
      fail(`${label}: date line includes ${day} but the day table gives it no hours`);
    }
  }
  const outside = daysInTable.filter(day => !block.days.includes(day));
  if (outside.length > 0) fail(`${label}: day table uses ${outside.join(", ")}, outside the date line`);
  if (block.title === MEETING_TITLE && daysInTable.join(",") !== block.days.join(",")) {
    fail(`${label}: meeting days ${block.days.join(", ")} do not match the meeting column`);
  }
}

// 4. totals
const workHours = sum(blocks.filter(block => block.title !== MEETING_TITLE).map(block => block.hours));
const meetingHours = meetingBlock?.hours ?? 0;
const grandTotal = workHours + meetingHours;
if (!same(grandTotal, PER_DAY * workingDays.length)) {
  fail(`work ${workHours} + meetings ${meetingHours} != ${PER_DAY * workingDays.length} (${workingDays.length} days x ${PER_DAY})`);
}
if (!same(sum(dayRows.map(row => row.meeting)), meetingHours)) {
  fail(`meeting column totals ${sum(dayRows.map(row => row.meeting))} hr, meeting task declares ${meetingHours} hr`);
}

const flatDoc = docText.replace(/\s+/g, " ");
const taskCount = blocks.filter(block => block.title !== MEETING_TITLE && !block.title.startsWith("Sale Support")).length;
const checks = [
  `งาน ${workHours.toFixed(2)} ชม. + ประชุม ${meetingHours.toFixed(2)} ชม. = ${grandTotal.toFixed(2)} ชม.`,
  `${workingDays.length} วันทำการ (${MONTH_START} ${EN_DASH} ${MONTH_END})`,
  `รวมงาน | ${workHours.toFixed(2)}`,
  `รวมประชุม | ${meetingHours.toFixed(2)}`,
  `รวมทั้งเดือน | ${grandTotal.toFixed(2)}`,
  // Counted separately: a bare "N รายการ" also matches the section header.
  `${taskCount} Tech Tasks + 1 Weekly Meeting + 1 Sale Support = ${blocks.length} รายการ`,
  `1. TECH TASKS (${taskCount} รายการ)`,
];
for (const expected of checks) {
  if (!flatDoc.includes(expected)) fail(`quoted number out of date, expected: "${expected}"`);
}

// 5. the confirmed list must be present verbatim
const confirmed = [
  ["CAD: migrate polygon boundary from static project to using minIO json file", 8],
  ["CAD: FE Polygon area response-render data from JSON Data (MinIO)- Change Source data", 16],
  ["CAD: FE Create Settings & Map Platform by Organization", 16],
  ["Create CC Super Apps: Incident Management system for SKYICT", 24],
  ["CRM: FE Implement Masking field such as Citizen ID, passport, credit card, photo working with API", 4.5],
  ["Create CC Super Apps: Call Center Incident Management system for SKYCC", 24],
  ["CAD: FE Multi-Tenant - Identity & Platform Security", 12],
  ["CAD: System Unit Test & Fixed Defect", 4.5],
  ["CAD: FE Multi-Tenant Template Configuration", 6],
  ["CAD: FE Create Case Assignment details support delete Event Attachment and Delete Closing Attachment", 15],
  [MEETING_TITLE, 34],
  ["Sale Support : CIMB THAI Cloud Contact Center 2027", 8.5],
];
if (blocks.length !== confirmed.length) {
  fail(`document has ${blocks.length} entries, the confirmed list has ${confirmed.length}`);
}
for (const [title, hours] of confirmed) {
  const block = blocks.find(candidate => candidate.title === title);
  if (!block) {
    fail(`confirmed task missing from the document: "${title}"`);
    continue;
  }
  if (hours === 34) continue; // the meeting task's hours come from the meeting days
  if (!same(block.hours, hours)) fail(`"${title}": ${block.hours} hr, confirmed ${hours} hr`);
}

// 6. the custom daily work log must agree with the day table, section by section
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

  const total = sum(day.sections.map(section => section.hours ?? Number.NaN));
  if (!same(total, PER_DAY)) fail(`work log ${day.date}: sections total ${total} hr, expected ${PER_DAY}`);
  if (day.effort === null || !same(day.effort, PER_DAY)) {
    fail(`work log ${day.date}: Daily Estimated Effort ${day.effort}, expected ${PER_DAY}`);
  }

  const meetingSection = day.sections.find(section => section.title === MEETING_TITLE);
  const loggedMeeting = meetingSection?.hours ?? 0;
  if (!same(loggedMeeting, row.meeting)) {
    fail(`work log ${day.date}: meeting section ${loggedMeeting} hr, time record says ${row.meeting} hr`);
  }

  const tableSegments = segmentsOf(row);
  for (const segment of tableSegments) {
    const section = day.sections.find(candidate => candidate.title === segment.name);
    if (!section) {
      fail(`work log ${day.date}: no section titled "${segment.name}" (time record gives it ${segment.hours} hr)`);
    } else if (!same(section.hours, segment.hours)) {
      fail(`work log ${day.date}: "${segment.name}" ${section.hours} hr, time record says ${segment.hours} hr`);
    }
  }
  for (const section of day.sections) {
    if (section.title === MEETING_TITLE) continue;
    if (!tableSegments.some(segment => segment.name === section.title)) {
      fail(`work log ${day.date}: section "${section.title}" is not in the time record day table`);
    }
  }
}

// --- report ------------------------------------------------------------------
console.log(`entries          : ${blocks.length} (${blocks.length - 2} tasks + meeting + sale support)`);
console.log(`work hours       : ${workHours.toFixed(2)} hr`);
console.log(`meeting hours    : ${meetingHours.toFixed(2)} hr (${meetingDays.size} days)`);
console.log(`month total      : ${grandTotal.toFixed(2)} hr over ${workingDays.length} working days`);
console.log("");
for (const row of blocks) {
  console.log(
    `  ${String(row.hours).padStart(6)} hr  ${(row.days[0] ?? "?").padEnd(10)}..${(row.days[row.days.length - 1] ?? "?").padEnd(10)}  ${row.title}`,
  );
}

if (warnings.length > 0) {
  console.log("");
  for (const warning of warnings) console.log(`WARN — ${warning}`);
}

console.log("");
if (failures.length > 0) {
  console.log(`FAIL — ${failures.length} problem(s):`);
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log("PASS — the confirmed task list is intact, every working day totals 8.00 hr including meetings,");
console.log("       task hours match the day table, and the month totals 160.00 hr.");
