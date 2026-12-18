// Stale-transform audit for the running dev server.
//
// Both incidents today were the same defect: Vite served a CACHED transform of an intermediate
// version of a file (an empty one, then one missing a new import), while the file on disk was
// correct. Size alone does not catch it. What does: every local import that exists on disk must
// appear in the served module. A missing one is a stale transform.
import fs from "node:fs";
import path from "node:path";

const BASE = "http://localhost:5173";
const ROOT = process.cwd();

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: node audit-stale.mjs <file> [file…]");
  process.exit(2);
}

const resolveSpecifier = (fromFile, specifier) => {
  if (specifier.startsWith("@/")) {
    return `/src/${specifier.slice(2)}`;
  }
  if (specifier.startsWith(".")) {
    const resolved = path.resolve(path.dirname(path.join(ROOT, fromFile)), specifier);
    return `/${path.relative(ROOT, resolved).replace(/\\/g, "/")}`;
  }
  return null;
};

let stale = 0;
let checked = 0;

for (const file of files) {
  const abs = path.join(ROOT, file);
  if (!fs.existsSync(abs)) {
    console.log(`MISSING  ${file} (no such file on disk)`);
    stale += 1;
    continue;
  }
  const source = fs.readFileSync(abs, "utf8");
  // `import type …` is erased by the transform, so its absence from the served module proves
  // nothing. Strip those statements, then treat every remaining `from "…"` as a VALUE import that
  // must survive.
  const withoutTypeImports = source.replace(/import\s+type\b[\s\S]*?from\s+"[^"]+";?/g, "");
  const specifiers = [...withoutTypeImports.matchAll(/from\s+"([^"]+)"/g)]
    .map(match => resolveSpecifier(file, match[1]))
    .filter(Boolean);

  const url = `${BASE}/${file.replace(/\\/g, "/")}`;
  let served;
  try {
    const response = await fetch(url);
    served = await response.text();
  } catch (error) {
    console.log(`FETCH FAILED  ${file}: ${error instanceof Error ? error.message : error}`);
    stale += 1;
    continue;
  }

  const missing = specifiers.filter(fragment => !served.includes(fragment));
  checked += 1;
  if (missing.length > 0) {
    stale += 1;
    console.log(`STALE    ${file}  (served ${served.length} bytes; missing ${missing.length} local import(s))`);
    for (const fragment of missing) {
      console.log(`         - ${fragment}`);
    }
  } else {
    console.log(`ok       ${file}  (${served.length} bytes, ${specifiers.length} local imports present)`);
  }
}

console.log(`\n${checked} file(s) served, ${stale} stale`);
process.exit(stale === 0 ? 0 : 1);
