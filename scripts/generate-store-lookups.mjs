#!/usr/bin/env node
/**
 * Generates `src/cms/mocks/storeLookups.ts` from Lotus's store reference CSV.
 *
 * Usage:  node scripts/generate-store-lookups.mjs [path/to.csv]
 *
 * Default source: `docs/loop Email Update (Mar 25).csv`. That file is NOT
 * committed (it is a real staff roster with ~2,500 names and work emails), only
 * the TypeScript module this script writes is.
 *
 * Two properties of the source file are load-bearing:
 *
 *   1. It is a Windows-1252 export, not UTF-8. Every Thai character in it was
 *      already destroyed to "?" upstream (0 Thai codepoints, 183,374 "?" in the
 *      current file). Decoding the same bytes as UTF-8 does not throw here, it
 *      silently emits 87 U+FFFD replacement characters where the Windows-1252
 *      bytes are not valid UTF-8 - i.e. it corrupts values instead of failing -
 *      so the file is read with `latin1`. This is also why the generated module
 *      carries no Thai text and why the generator refuses to emit a label that
 *      still holds a "?".
 *   2. It is real CSV: the `Lat / Long` column carries quoted values that hold
 *      a comma (e.g. "13.6924626,100.6485545"), so it is parsed with an
 *      RFC4180 quote-aware parser. `split(",")` produces the wrong field count.
 *
 * The normalisation rules are NOT restated here. They live in exactly one place:
 * the header this script writes into `src/cms/mocks/storeLookups.ts` - see the
 * template in `renderModule` below. Keeping a second copy in this docblock is
 * how the two drifted apart once already (rule 3 described the pre-fix
 * behaviour while the generated file's bullet list described the fix), so this
 * file points at the generated header instead of paraphrasing it.
 *
 * Everything outside those rules is copied verbatim (trimmed), because these
 * strings become form options that later tasks persist against the store record
 * - inventing or re-casing them here would silently break matching against the
 * backend.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_CSV = path.join(REPO_ROOT, "docs", "loop Email Update (Mar 25).csv");
const OUTPUT = path.join(REPO_ROOT, "src", "cms", "mocks", "storeLookups.ts");

/**
 * Expected shape of the source snapshot. These are asserted before anything is
 * written: a row with the wrong field count means the parser (or the export)
 * changed, and a different RAW count means a human needs to re-decide the test.
 */
const EXPECTED_COLUMNS = [
  "Store ID", "RMS/GMIS", "Store ID 4 Digit", "Format", "Location Code",
  "Store Name", "Store Name Thai", "Region", "Email - Store", " AGM ZONE",
  "RD", "AGM No.", "AGM Name", "AGM Mail", "GPM", "GPM Mail",
  "Store Mgr Name", "Store manager Tel.", "SFC Assignment", "SFC",
  "SFC Mail", "SFC Tel.", "GO Date", "Open", "Province", "Address",
  "Store_Tel.", "Tel.2", "Lat / Long", "ZONE", "Remark",
];
const EXPECTED_ROWS = 2492;
const RAW_DISTINCT = { format: 4, zone: 12, agmZone: 51, rd: 4, agm: 51, gpm: 69, sfc: 208 };

const PERSON_NOT_IN_SCOPE = "not-in-scope";
const GPM_CODE_RE = /^(GPM\s+\d+)\s+(.*)$/;
const NOT_IN_SCOPE_RE = /^not\s+in\s+scope$/i;

/**
 * String fields an entry may carry. Every one of them is scanned for destroyed
 * Thai and untrimmed whitespace - the status columns and person names are where
 * the source "?" actually live, so `label` alone would miss them.
 *
 * `mail` and `tel` are NOT in this list because they are not emitted at all: the
 * roster's work emails and personal mobile numbers stay inside this script (they
 * are only read from the CSV, to cross-check that one code points at one person).
 */
const STRING_FIELDS = ["value", "code", "label", "name"];

const readCsv = (file) => fs.readFileSync(file, "latin1");

/**
 * RFC4180 quote-aware parser. Handles quoted fields containing commas, doubled
 * `""` escapes, CRLF, and a missing trailing newline.
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

const normalize = (value) => value.trim().replace(/\s+/g, " ");

const fail = (message) => {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
};

function loadRows(csvPath) {
  if (!fs.existsSync(csvPath)) {
    fail(`CSV not found: ${csvPath}\n  The source roster is not committed - drop it at that path or pass its path as argv[2].`);
  }

  const text = readCsv(csvPath);
  const thaiCodepoints = text.match(/[\u0E00-\u0E7F]/g);
  const questionMarks = text.match(/\?/g);

  console.log(`source      : ${path.relative(REPO_ROOT, csvPath)}`);
  console.log(`encoding    : latin1  (Thai codepoints: ${thaiCodepoints ? thaiCodepoints.length : 0}, "?": ${questionMarks ? questionMarks.length : 0})`);

  const parsed = parseCsv(text);
  if (parsed.length === 0) fail("CSV parsed to zero rows.");

  const header = parsed[0];
  const headerText = header.map((name) => name.replace(/^\uFEFF/, ""));

  if (headerText.length !== EXPECTED_COLUMNS.length) {
    fail(`Expected ${EXPECTED_COLUMNS.length} columns, parsed ${headerText.length}.\n  ${JSON.stringify(headerText)}`);
  }
  for (let i = 0; i < EXPECTED_COLUMNS.length; i += 1) {
    if (headerText[i] !== EXPECTED_COLUMNS[i]) {
      fail(`Column ${i} is ${JSON.stringify(headerText[i])}, expected ${JSON.stringify(EXPECTED_COLUMNS[i])}.`);
    }
  }

  const rows = parsed.slice(1).filter((row) => row.some((field) => field.trim() !== ""));

  const wrongWidth = rows
    .map((row, index) => ({ index, width: row.length }))
    .filter((entry) => entry.width !== EXPECTED_COLUMNS.length);
  if (wrongWidth.length > 0) {
    fail(
      `${wrongWidth.length} row(s) do not have ${EXPECTED_COLUMNS.length} fields (a naive split(",") or a broken quote looks like this).\n  first offenders: ${wrongWidth
        .slice(0, 5)
        .map((entry) => `data row ${entry.index + 2} -> ${entry.width} fields`)
        .join(", ")}`
    );
  }
  if (rows.length !== EXPECTED_ROWS) {
    fail(`Expected ${EXPECTED_ROWS} data rows, parsed ${rows.length}.`);
  }

  console.log(`rows        : ${rows.length} (every row ${EXPECTED_COLUMNS.length} fields)`);
  return { rows, columnIndex: new Map(headerText.map((name, index) => [name, index])) };
}

/**
 * Collects the distinct normalised values of `column` in first-occurrence
 * order, keyed case-insensitively so rule 2 can merge spelling variants.
 */
function distinctValues(rows, columnIndex, column) {
  const at = columnIndex.get(column);
  if (at === undefined) fail(`Column ${JSON.stringify(column)} not found in the CSV header.`);

  const byKey = new Map();
  for (const row of rows) {
    const value = normalize(row[at]);
    if (value === "") fail(`Column ${JSON.stringify(column)} has an empty value.`);
    const key = value.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, value);
  }
  return byKey;
}

/** Builds a plain lookup list (value === label), one entry per distinct value. */
function buildLookup(rows, columnIndex, column) {
  return [...distinctValues(rows, columnIndex, column).values()].map((value) => ({ value, label: value }));
}

/**
 * Distinct cell strings exactly as the CSV spells them - no trimming, no case
 * folding. This is the number the test's RAW_DISTINCT was measured from, so it
 * is measured again here and compared before anything is written.
 */
function rawDistinctCount(rows, columnIndex, column) {
  const at = columnIndex.get(column);
  if (at === undefined) fail(`Column ${JSON.stringify(column)} not found in the CSV header.`);
  return new Set(rows.map((row) => row[at])).size;
}

function buildAgmPersons(rows, columnIndex) {
  const groups = new Map();
  const at = (row) => ({
    code: normalize(row[columnIndex.get("AGM No.")]),
    fullName: normalize(row[columnIndex.get("AGM Name")]),
    mail: normalize(row[columnIndex.get("AGM Mail")]),
  });

  for (const row of rows) {
    const { code, fullName, mail } = at(row);
    if (!code || !fullName || !mail) fail(`Incomplete AGM row: ${JSON.stringify({ code, fullName, mail })}`);

    const key = code.toLowerCase();
    const existing = groups.get(key);
    if (existing) {
      if (existing.label !== fullName || existing.mail !== mail) {
        fail(`AGM code ${JSON.stringify(code)} maps to more than one person: ${JSON.stringify(existing.label)} / ${JSON.stringify(fullName)}.`);
      }
      continue;
    }

    // "Hyper AGM-11 Sombat Tangkapanich" and "Go Fresh AGM 15-Wirot Rujisart"
    // both carry the code inside AGM Name; the display name is what follows it.
    if (!fullName.toLowerCase().startsWith(key)) {
      fail(`AGM Name ${JSON.stringify(fullName)} does not start with its code ${JSON.stringify(code)}.`);
    }
    const name = fullName.slice(code.length).replace(/^[\s\-–—:]+/, "").trim();
    if (name === "") fail(`AGM Name ${JSON.stringify(fullName)} has no name after the code ${JSON.stringify(code)}.`);

    groups.set(key, { value: code, code, label: fullName, name, mail });
  }

  return [...groups.values()];
}

function buildGpmPersons(rows, columnIndex) {
  const at = (row) => ({
    raw: normalize(row[columnIndex.get("GPM")]),
    mail: normalize(row[columnIndex.get("GPM Mail")]),
  });

  // First collect one entry per distinct "GPM" cell (rule 2 folds whitespace /
  // casing variants), then decide the value once all codes are known - a code
  // is only usable as an identifier if exactly one person owns it (rule 5).
  const entries = new Map();
  for (const row of rows) {
    const { raw, mail } = at(row);
    const match = raw.match(GPM_CODE_RE);
    if (!match) fail(`GPM cell ${JSON.stringify(raw)} does not look like "GPM <n> <name>".`);

    const code = match[1];
    const name = match[2].trim();
    const key = raw.toLowerCase();
    const existing = entries.get(key);
    if (existing) {
      if (existing.mail !== mail) fail(`GPM ${JSON.stringify(raw)} maps to more than one mail: ${JSON.stringify(existing.mail)} / ${JSON.stringify(mail)}.`);
      continue;
    }
    entries.set(key, { code, name, mail, raw });
  }

  const peopleByCode = new Map();
  const codeSpelling = new Map();
  for (const entry of entries.values()) {
    const key = entry.code.toLowerCase();
    codeSpelling.set(key, entry.code);
    if (!peopleByCode.has(key)) peopleByCode.set(key, new Set());
    peopleByCode.get(key).add(`${entry.name}|${entry.mail}`);
  }
  const ambiguousCodes = new Set(
    [...peopleByCode].filter(([, people]) => people.size > 1).map(([code]) => code)
  );
  for (const code of ambiguousCodes) {
    console.log(`  ! GPM code ${JSON.stringify(codeSpelling.get(code))} is shared by ${peopleByCode.get(code).size} different people -> their value falls back to the full GPM cell`);
  }

  return [...entries.values()].map((entry) => ({
    // `value` is the unique stored key; `code` is the business code and stays
    // "GPM <n>" even for the shared-code pair (see the generated header).
    value: ambiguousCodes.has(entry.code.toLowerCase()) ? entry.raw : entry.code,
    code: entry.code,
    label: entry.raw,
    name: entry.name,
    mail: entry.mail
  }));
}

function buildSfcPersons(rows, columnIndex) {
  const at = (row) => ({
    assignment: normalize(row[columnIndex.get("SFC Assignment")]),
    person: normalize(row[columnIndex.get("SFC")]),
    mail: normalize(row[columnIndex.get("SFC Mail")]),
    tel: normalize(row[columnIndex.get("SFC Tel.")]),
  });

  const byAssignment = new Map();
  const firstMailByKey = new Map();
  let outOfScopeRows = 0;
  for (const row of rows) {
    const { assignment, person, mail, tel } = at(row);
    if (!assignment || !person || !mail) fail(`Incomplete SFC row: ${JSON.stringify({ assignment, person, mail })}`);

    // Rule 3: "Not in scope" is a status, not an assignment - the SFC, SFC Mail
    // and SFC Tel. columns just repeat that word (403 rows here). Such a row
    // describes nobody, so it is NOT a person option and never enters
    // SFC_PERSONS; the form appends the exported PERSON_NOT_IN_SCOPE option
    // itself. Both spellings collapse into that one sentinel, which is why the
    // list is 206 entries against 208 distinct assignments.
    if (NOT_IN_SCOPE_RE.test(assignment) || NOT_IN_SCOPE_RE.test(person) || NOT_IN_SCOPE_RE.test(mail) || NOT_IN_SCOPE_RE.test(tel)) {
      outOfScopeRows += 1;
      continue;
    }

    const key = assignment.toLowerCase();
    const existing = byAssignment.get(key);
    if (existing) {
      // Rule 2 keeps the first occurrence; a differing mail for the same
      // assignment would mean the list cannot point at one person.
      if (firstMailByKey.get(key) !== mail) {
        fail(`SFC assignment ${JSON.stringify(assignment)} maps to more than one mail: ${JSON.stringify(firstMailByKey.get(key))} / ${JSON.stringify(mail)}.`);
      }
      continue;
    }

    firstMailByKey.set(key, mail);
    byAssignment.set(key, {
      value: assignment,
      code: assignment,
      label: assignment,
      name: person,
      mail,
      ...(tel === "" ? {} : { tel })
    });
  }

  console.log(`  ! SFC: skipped ${outOfScopeRows} out-of-scope rows -> PERSON_NOT_IN_SCOPE is exported, not listed`);
  return [...byAssignment.values()];
}

/** Mirrors the assertions in storeLookups.test.ts so a bad generation fails here first. */
function verify(lists, rows, columnIndex) {
  const counts = { format: lists.formats.length, zone: lists.zones.length, agmZone: lists.agmZones.length, rd: lists.rd.length, agm: lists.agm.length, gpm: lists.gpm.length, sfc: lists.sfc.length };

  // RAW is measured from the CSV, never taken from the constant - otherwise the
  // table would only restate what the test already asserts.
  const table = [
    ["Format", "format", counts.format],
    ["ZONE", "zone", counts.zone],
    [" AGM ZONE", "agmZone", counts.agmZone],
    ["RD", "rd", counts.rd],
    ["AGM No.", "agm", counts.agm],
    ["GPM", "gpm", counts.gpm],
    ["SFC Assignment", "sfc", counts.sfc],
  ];

  console.log("\ncolumn                     RAW  NORMALISED  (test expects RAW)");
  console.log("-------------------------  ----  ----------  -------------------");
  const problems = [];
  for (const [column, key, normalised] of table) {
    const raw = rawDistinctCount(rows, columnIndex, column);
    const matches = raw === RAW_DISTINCT[key] ? "" : `  <- expected ${RAW_DISTINCT[key]}`;
    if (raw !== RAW_DISTINCT[key]) problems.push(`${column}: measured ${raw} RAW distinct values, test expects ${RAW_DISTINCT[key]}`);
    console.log(`${column.padEnd(25)}  ${String(raw).padStart(4)}  ${String(normalised).padStart(10)}${matches}`);
  }

  const expectCount = (name, actual, expected) => {
    if (actual !== expected) problems.push(`${name}: ${actual} entries, expected ${expected}`);
  };
  expectCount("STORE_FORMATS", counts.format, RAW_DISTINCT.format);
  expectCount("STORE_ZONES", counts.zone, RAW_DISTINCT.zone);
  expectCount("AGM_ZONES", counts.agmZone, RAW_DISTINCT.agmZone);
  expectCount("RD_PERSONS", counts.rd, RAW_DISTINCT.rd);
  expectCount("AGM_PERSONS", counts.agm, RAW_DISTINCT.agm);
  expectCount("GPM_PERSONS", counts.gpm, RAW_DISTINCT.gpm);
  // 208 distinct assignments, minus the two out-of-scope spellings that merge
  // into the one PERSON_NOT_IN_SCOPE sentinel, which is not a person.
  expectCount("SFC_PERSONS", counts.sfc, RAW_DISTINCT.sfc - 2);

  for (const [name, list] of [["AGM_PERSONS", lists.agm], ["GPM_PERSONS", lists.gpm], ["SFC_PERSONS", lists.sfc]]) {
    const codes = list.map((item) => item.value);
    const unique = new Set(codes);
    if (unique.size !== codes.length) {
      const seen = new Set();
      const duplicates = codes.filter((code) => (seen.has(code) ? true : (seen.add(code), false)));
      problems.push(`${name}: duplicate value(s) ${JSON.stringify([...new Set(duplicates)])}`);
    }
    for (const code of unique) {
      const mails = new Set(list.filter((item) => item.value === code).map((item) => item.mail));
      if (mails.size !== 1) problems.push(`${name}: value ${JSON.stringify(code)} points at ${mails.size} mails`);
    }
  }

  const all = [...lists.formats, ...lists.zones, ...lists.agmZones, ...lists.rd, ...lists.agm, ...lists.gpm, ...lists.sfc];
  for (const option of all) {
    // Check EVERY present string field, not just `label`: the destroyed Thai
    // lives in the person columns (SFC name, for one), so a "?" or stray
    // whitespace could reach `name` while `label` stayed clean.
    for (const field of STRING_FIELDS) {
      const text = option[field];
      if (text === undefined) continue;
      if (/\?/.test(text)) problems.push(`${field} ${JSON.stringify(text)} still holds a "?" (Thai was destroyed in the source)`);
      if (text !== text.trim()) problems.push(`${field} ${JSON.stringify(text)} is not trimmed`);
    }
    if (option.label === "") problems.push(`empty label for value ${JSON.stringify(option.value)}`);
  }

  // Every person entry must carry its business code, so no consumer has to
  // parse `value` for a pattern (see the `value` vs `code` note in the header).
  const personLists = { RD_PERSONS: lists.rd, AGM_PERSONS: lists.agm, GPM_PERSONS: lists.gpm, SFC_PERSONS: lists.sfc };
  for (const [name, list] of Object.entries(personLists)) {
    for (const option of list) {
      if (typeof option.code !== "string" || option.code.trim() === "") {
        problems.push(`${name}: entry ${JSON.stringify(option.value)} has no code`);
      }
    }
  }

  if (problems.length > 0) fail(`Generated data failed its own checks:\n  - ${problems.join("\n  - ")}`);
}

const literal = (value) => JSON.stringify(value);

function renderOption(option) {
  const fields = [`value: ${literal(option.value)}`, `label: ${literal(option.label)}`];
  return `  { ${fields.join(", ")} },`;
}

function renderPerson(option) {
  // No `mail`, no `tel`: see the "Personal data deliberately NOT in this file"
  // note in the generated header. The values are still read from the CSV above,
  // because they are what proves a code belongs to exactly one person.
  const fields = [`value: ${literal(option.value)}`];
  if (option.code !== undefined) fields.push(`code: ${literal(option.code)}`);
  fields.push(
    `label: ${literal(option.label)}`,
    `name: ${literal(option.name)}`,
  );
  return `  { ${fields.join(", ")} },`;
}

function renderModule(lists, csvPath) {
  const sourceName = path.basename(csvPath);
  return `// src/cms/mocks/storeLookups.ts
/**
 * GENERATED FILE - do not edit by hand.
 *
 *   node scripts/generate-store-lookups.mjs
 *
 * Placeholder store-attribute lookup lists for the CRM Store screen, derived
 * from the source roster "${sourceName}".
 *
 * That roster is a real staff list and is NOT committed - only this module is.
 * Regenerate it when the roster moves on, and delete this file once the backend
 * serves these lists (they are read through \`useStoreLookups\`, the single
 * place call sites touch them).
 *
 * Normalisation applied - the complete list, nothing beyond it. This block is
 * the ONLY copy of these rules; the generator that writes this file points here
 * rather than restating them, so edit them here and nowhere else.
 * 1. Every value is trimmed and runs of whitespace collapse to one space.
 * 2. Values equal case-insensitively keep their first occurrence, which is what
 *    merges the "Not in scope" / "Not In Scope" spelling pair.
 * 3. An out-of-scope SFC row describes nobody: its SFC / SFC Mail / SFC Tel.
 *    columns repeat the status word "Not in scope" (403 rows in this snapshot).
 *    Of the 208 distinct "SFC Assignment" strings, 206 are real assignments and
 *    2 are the two spellings of that status, which merge into ONE value. That
 *    merged value is exported as \`PERSON_NOT_IN_SCOPE\` and is NOT listed in
 *    \`SFC_PERSONS\` - it is not a person, so it must not appear as a blank
 *    option; the form appends it itself. Hence 206 entries from 208 raw.
 * 4. GPM slots filled by "Vacancy" stay separate entries - they are unfilled
 *    positions, not duplicates - so nothing is deduplicated by mail.
 * 5. A GPM code shared by more than one person ("GPM 46") cannot be stored as
 *    an identifier, so its \`value\` falls back to the full GPM cell; \`code\`
 *    still carries "GPM 46". See the \`value\` vs \`code\` note below.
 *
 * \`value\` vs \`code\` on every person entry:
 * - \`value\` is the UNIQUE key a store record stores. It is never parsed for a
 *   pattern - no consumer may assume it looks like "GPM <n>" or "SFC - ...".
 * - \`code\` is the business code with no uniqueness promise. It is present on
 *   every entry here (RD has no code in the CSV, so its own name is used), and
 *   it is the field to group or report by.
 * - They differ only for the GPM pair above: "GPM 46" names two different
 *   people (Narumon Kantajan and Sudjitr Choosri), so those two entries share
 *   \`code: "GPM 46"\` and differ in \`value\` (the full cell). 69 GPM entries,
 *   68 distinct codes - by design, not a bug.
 *
 * Personal data deliberately NOT in this file:
 * - The roster's work email (\`AGM Mail\`, \`GPM Mail\`, \`SFC Mail\`) and personal
 *   mobile (\`SFC Tel.\`) columns are not emitted. Nothing in this app reads
 *   either one, and a committed module is the wrong home for a staff roster's
 *   mobile numbers and mail addresses. The generator still reads both, because
 *   they are what proves a code belongs to exactly one person.
 * - \`mail\`/\`tel\` arrive from the API instead. When the backend serves these
 *   lists it serves them together with those two fields, at which point
 *   \`PersonLookupOption\` gains them back as optional and this file is deleted -
 *   no call site changes, because every list is read through \`useStoreLookups\`.
 * - \`code\` and \`name\` stay. \`name\` is the display half of decision D2 (the
 *   store records the code, the UI shows the person) and already appears inside
 *   \`label\`; \`code\` is what a store record actually stores.
 *
 * Provenance and traps worth knowing before "fixing" a value here:
 * - The CSV is a Windows-1252 export whose Thai text was already destroyed to
 *   "?" upstream, so every string below is the Latin text only. That is why the
 *   generator refuses to publish a "?" in any field, not just \`label\`.
 * - Values are the CSV's own strings, trimmed and whitespace-collapsed. They
 *   are what a stored store record has to match, so they are not re-cased or
 *   prettified.
 * - \`STORE_FORMATS\`, \`STORE_ZONES\`, \`AGM_ZONES\`: \`value === label\`.
 * - \`RD_PERSONS\`: the CSV has no RD code, so \`value\`/\`label\`/\`name\` and
 *   \`code\` are the person's name.
 * - \`AGM_PERSONS\`: \`value\`/\`code\` are the AGM code ("Hyper AGM-11"),
 *   \`label\` is the full CSV cell, \`name\` is the part after the code.
 * - \`GPM_PERSONS\`: \`value\` is "GPM <n>" except for the shared-code pair,
 *   where it is the full cell; \`code\` is always "GPM <n>". Unfilled slots
 *   ("Vacancy") are separate entries.
 * - \`SFC_PERSONS\`: \`value\`/\`code\` are the SFC assignment. Out-of-scope rows
 *   are NOT listed (they describe nobody); the form appends the exported
 *   \`PERSON_NOT_IN_SCOPE\` option instead, which is also why this list holds 206
 *   entries against 208 distinct assignments.
 */

export interface LookupOption {
  value: string;
  label: string;
}

export interface PersonLookupOption extends LookupOption {
  /** The person's display name. Empty only on the form's own sentinel option. */
  name: string;
  /**
   * Business code ("Hyper AGM-11", "GPM 37", the SFC assignment). Optional so a
   * future API-sourced option may omit it; every entry generated here has one.
   * \`code\` is NOT unique - see the header note.
   */
  code?: string;
}

/**
 * Sentinel for "this store has no person assigned to the SFC role". The CSV
 * spells it as "Not in scope" (two casings); that status is not a person, so it
 * is exported here and deliberately excluded from \`SFC_PERSONS\`. The form
 * appends it as an option itself when the sentinel must be selectable.
 */
export const PERSON_NOT_IN_SCOPE = ${literal(PERSON_NOT_IN_SCOPE)};

export const STORE_FORMATS: LookupOption[] = [
${lists.formats.map(renderOption).join("\n")}
];

export const STORE_ZONES: LookupOption[] = [
${lists.zones.map(renderOption).join("\n")}
];

export const AGM_ZONES: LookupOption[] = [
${lists.agmZones.map(renderOption).join("\n")}
];

/** Region Director - the CSV lists a name only. */
export const RD_PERSONS: PersonLookupOption[] = [
${lists.rd.map(renderPerson).join("\n")}
];

export const AGM_PERSONS: PersonLookupOption[] = [
${lists.agm.map(renderPerson).join("\n")}
];

export const GPM_PERSONS: PersonLookupOption[] = [
${lists.gpm.map(renderPerson).join("\n")}
];

export const SFC_PERSONS: PersonLookupOption[] = [
${lists.sfc.map(renderPerson).join("\n")}
];
`;
}

function main() {
  const csvPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_CSV;
  const { rows, columnIndex } = loadRows(csvPath);

  const lists = {
    formats: buildLookup(rows, columnIndex, "Format"),
    zones: buildLookup(rows, columnIndex, "ZONE"),
    agmZones: buildLookup(rows, columnIndex, " AGM ZONE"),
    // The CSV has no RD code, so the person's own name is both key and code.
    rd: buildLookup(rows, columnIndex, "RD").map((option) => ({ ...option, name: option.label, mail: "", code: option.label })),
    agm: buildAgmPersons(rows, columnIndex),
    gpm: buildGpmPersons(rows, columnIndex),
    sfc: buildSfcPersons(rows, columnIndex),
  };

  verify(lists, rows, columnIndex);

  const module = renderModule(lists, csvPath);
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, module, "utf8");
  console.log(`\n✓ wrote ${path.relative(REPO_ROOT, OUTPUT)} (${Buffer.byteLength(module, "utf8")} bytes)`);
}

main();
