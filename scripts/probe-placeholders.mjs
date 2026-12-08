#!/usr/bin/env node
// scripts/probe-placeholders.mjs
//
// Captures the REAL shape of `GlobalVariable.GetPlaceholders` on a BFF.
//
// WHY THIS EXISTS
// ---------------
// `ApiResponse.data` is the generic `JSON` scalar, so the GraphQL schema cannot
// describe the placeholder record and `src/core/utils/emailPlaceholder.ts` has to
// read it defensively (see src/core/types/emailPlaceholder.ts). The schema was
// introspected on 2026-12-08 and the operation exists with no arguments, but the
// record itself needs one authenticated call to pin down.
//
// SAFETY
//   It sends ONE read-only query (GetPlaceholders). No mutation, nothing written.
//   It prints field NAMES and value TYPES, plus the label/key/token values only —
//   placeholder definitions are configuration, not customer data.
//
// USAGE
//   $env:PLACEHOLDER_TOKEN = "<bearer>"        # preferred: not in shell history
//   node scripts/probe-placeholders.mjs
//
//   node scripts/probe-placeholders.mjs --token <bearer> [--url <graphql-url>] [--all]
//
//   --all also prints every row, not just the first three.
//
// Exit code 0 = the operation answered, 1 = it failed or no token was supplied.

const DEFAULT_URL = "https://cc-bff-stg.one-sky.ai/graphql";
const QUERY = "query { GlobalVariable { GetPlaceholders { status msg data desc } } }";
const PREVIEW_KEYS = ["key", "variableKey", "token", "placeholder", "label", "labelTh", "category"];

const argValue = (name) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1] ?? null;
};

const token = argValue("--token") || process.env.PLACEHOLDER_TOKEN || "";
const endpoint = argValue("--url") || process.env.VITE_GRAPHQL_BASE_URL || DEFAULT_URL;
const printAll = process.argv.includes("--all");

if (!token) {
  console.error(
    "No bearer token. Set PLACEHOLDER_TOKEN or pass --token <bearer>.\n" +
      "The operation is behind auth: anonymously it answers { status: '401', msg: 'Unauthorized' }."
  );
  process.exit(1);
}

const describe = (value) => {
  if (Array.isArray(value)) return `array[${value.length}]`;
  if (value === null) return "null";
  return typeof value;
};

const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ query: QUERY }),
}).then((r) => r.json());

const envelope = response?.data?.GlobalVariable?.GetPlaceholders;
if (!envelope) {
  console.error("No GetPlaceholders envelope in the response:", JSON.stringify(response).slice(0, 600));
  process.exit(1);
}

console.log(`endpoint: ${endpoint}`);
console.log(`envelope: status=${JSON.stringify(envelope.status)} msg=${JSON.stringify(envelope.msg)} desc=${JSON.stringify(envelope.desc)}`);
console.log(`data:     ${describe(envelope.data)}`);

const payload = envelope.data;
const rows = Array.isArray(payload)
  ? payload
  : payload && typeof payload === "object"
    ? Object.entries(payload).find(([, value]) => Array.isArray(value))?.[1] ?? null
    : null;

if (!rows) {
  console.log(
    "\nThe payload is not an array and holds no array-valued field, so it is either\n" +
      "an object of category -> rows (the reader accepts that) or an unexpected shape.\n" +
      "Top-level fields: " +
      (payload && typeof payload === "object" ? Object.keys(payload).join(", ") : "(none)")
  );
  process.exit(0);
}

console.log(`\nrows: ${rows.length}`);
const first = rows[0];
console.log(`row fields: ${first && typeof first === "object" ? Object.keys(first).join(", ") : "(not an object)"}`);

const show = printAll ? rows : rows.slice(0, 3);
for (const [index, row] of show.entries()) {
  const preview = Object.fromEntries(
    PREVIEW_KEYS.filter((key) => row && key in row).map((key) => [key, row[key]])
  );
  console.log(`  [${index}] ${JSON.stringify(preview)}`);
}

const hasTokenField = rows.some(
  (row) => row && (typeof row.token === "string" || typeof row.placeholder === "string")
);
console.log(
  hasTokenField
    ? "\ntoken field: PRESENT - the selector inserts the backend's own token verbatim."
    : "\ntoken field: ABSENT - the selector falls back to {{key}} (src/core/utils/emailPlaceholder.ts)."
);
console.log(
  "If the field names differ from the ones the reader accepts (see the alias sets in\n" +
    "src/core/utils/emailPlaceholder.ts), update those sets and this script's PREVIEW_KEYS together."
);
