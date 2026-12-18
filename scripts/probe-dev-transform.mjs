// Probes the RUNNING dev server for the "empty transform" signature recorded in
// .agents/skills/anti-regression: a module served with HTTP 200, far smaller than its source on disk,
// and without the export the importers need. Disk bytes are the truth; the served bytes are the
// suspect.
//
// Usage: node scripts/probe-dev-transform.mjs [baseUrl] [--all]
//   default  -> every tracked .ts/.tsx file that changed since 64889c2 (the base of this work)
//   --all    -> every .ts/.tsx under src
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const BASE_URL = (process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "http://localhost:5173").replace(/\/+$/, "");
const ALL = process.argv.includes("--all");
const SINCE = "64889c2";

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const child = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(child) : /\.(ts|tsx)$/.test(entry.name) ? [child] : [];
  });

const changed = () => {
  try {
    const out = execFileSync("git", ["diff", "--name-only", `${SINCE}..HEAD`], { encoding: "utf8" });
    const dirty = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" });
    const dirtyPaths = dirty
      .split("\n")
      .map((line) => line.slice(3).trim().replace(/^"|"$/g, ""))
      .filter(Boolean);
    return [...new Set([...out.split("\n"), ...dirtyPaths])].filter((p) => /\.(ts|tsx)$/.test(p) && existsSync(p));
  } catch (error) {
    console.error("could not read git state:", error.message);
    process.exit(1);
  }
};

/** Runtime exports are the ones an importer can actually miss. Interfaces/types vanish on transform. */
const RUNTIME_EXPORT = /^export\s+(default|const|function|async function|class|let|var)\b/m;

const files = (ALL ? walk("src") : changed()).filter((file) => !file.endsWith(".test.ts") && !file.endsWith(".test.tsx"));

const rows = [];
for (const file of files) {
  const disk = readFileSync(file, "utf8");
  const diskBytes = Buffer.byteLength(disk);
  const url = `${BASE_URL}/${file.replace(/\\/g, "/")}`;
  let status = "?";
  let served = 0;
  let hasExport = false;
  let isModule = false;
  let ok = true;
  try {
    const response = await fetch(url);
    status = String(response.status);
    const contentType = response.headers.get("content-type") ?? "";
    const body = await response.text();
    served = Buffer.byteLength(body);
    // A dev-server ERROR ANSWER is not a module: Vite replies 500 (or an HTML overlay) when the
    // transform itself fails. Counting that as an "empty transform" manufactured two false defects on
    // the first run of this script - the body was the overlay, not code.
    isModule = response.ok && contentType.includes("javascript");
    hasExport = isModule && /\bexport\b/.test(body);
  } catch (error) {
    ok = false;
    status = `ERR ${error.message}`;
  }

  const expectsRuntimeExport = RUNTIME_EXPORT.test(disk);
  const suspicious = ok && isModule && expectsRuntimeExport && (!hasExport || served < Math.min(400, diskBytes * 0.3));
  const typeOnly = !expectsRuntimeExport;

  rows.push({ file, diskBytes, status, served, hasExport, isModule, suspicious, typeOnly });
}

const suspicious = rows.filter((row) => row.suspicious);
const failed = rows.filter((row) => row.status.startsWith("ERR"));
const notModules = rows.filter((row) => !row.suspicious && !row.typeOnly && !row.isModule && !row.status.startsWith("ERR"));
const typeOnly = rows.filter((row) => row.typeOnly);

console.log(`probed ${rows.length} modules against ${BASE_URL}`);
console.log(`type-only (an empty transform is CORRECT for these): ${typeOnly.length}`);
for (const row of typeOnly) {
  console.log(`  - ${row.file} (disk ${row.diskBytes} B, served ${row.served} B)`);
}
if (notModules.length > 0) {
  console.log(`\nNOT SERVED AS A MODULE (${notModules.length}) - the dev server answered a transform error:`);
  for (const row of notModules) {
    console.log(`  - ${row.file}: status ${row.status}`);
  }
}
if (failed.length > 0) {
  console.log(`\nUNREACHABLE (${failed.length}):`);
  for (const row of failed) {
    console.log(`  - ${row.file}: ${row.status}`);
  }
}
if (suspicious.length === 0) {
  console.log("\nOK - every module with runtime code is served with its export present.");
} else {
  console.log(`\nEMPTY TRANSFORM (${suspicious.length}) - these need a content change to invalidate the cache:`);
  for (const row of suspicious) {
    console.log(`  - ${row.file}: disk ${row.diskBytes} B -> served ${row.served} B, hasExport=${row.hasExport}`);
  }
  process.exitCode = 1;
}
