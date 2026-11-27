#!/usr/bin/env node
// Validates one tenant's entitlement document — the config property
// `org.entitlement.properties` — against docs/contracts/entitlement.v1.schema.json.
//
// WHO RUNS THIS
//   The Provisioning team, after writing a tenant's document, and anyone debugging a
//   tenant whose paid features are locked. It is READ-ONLY: it never writes, creates
//   or deletes a config property.
//
// USAGE
//   node scripts/validate-entitlement-doc.mjs --file <path.json>
//
//   $env:ENTITLEMENT_TOKEN = "<bearer>"            # preferred: not in shell history
//   node scripts/validate-entitlement-doc.mjs [--org <orgId>] [--token <bearer>] [--url <graphql-url>]
//
// WHAT IT CHECKS
//   HARD  The schema contract: required fields, enum membership, types, integer
//         minimums, ISO dates, unknown fields under `limits`. A failure here is not a
//         style issue — the frontend decodes such a document as `invalid` and locks
//         every paid feature for that tenant.
//   WARN  `features` vs the union implied by `plan` + `skus`. Custom deals legitimately
//         differ (add-ons, negotiated bundles), so this is advisory: it catches the
//         accident ("plan enterprise, forgot entitlement.gis"), not the exception.
//   WARN  Fields the client ignores: `orgId`, `seats`, `updatedAt`, `updatedBy`.
//         Writing them suggests stored identity/usage is authoritative. It is not:
//         tenant identity comes from the session and the row, usage from a live count.
//
// Exit code 0 = no HARD failures, 1 = at least one failed.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SCHEMA_PATH = new URL("../docs/contracts/entitlement.v1.schema.json", import.meta.url);
const DEFAULT_URL = "https://cc-bff-stg.one-sky.ai/graphql";
const ENTITLEMENT_PROP_KEY = "org.entitlement.properties";

/**
 * Advisory mirror of `src/core/config/entitlements/{skuCatalog,packages}.ts`.
 * Duplicated because this script runs under plain Node (no TS/alias resolution).
 * `provisioningContract.test.ts` asserts these three tables still equal the TS
 * catalogues, so the copy cannot drift silently.
 */
export const SKU_FEATURES = {
  "CC-CORE": ["entitlement.core"],
  "CC-AGENT": ["entitlement.agent.desktop"],
  "CC-KB": ["entitlement.kb"],
  "CC-CHAT": ["entitlement.chat"],
  "CC-BOT": ["entitlement.bot"],
  "CC-GIS": ["entitlement.gis"],
  "CC-CAD": ["entitlement.cad"],
  "CC-CHANNEL": ["entitlement.channel.social"],
  "CC-SERVICE": [],
};

export const PLAN_SKUS = {
  essential: ["CC-CORE", "CC-AGENT", "CC-KB"],
  professional: ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT", "CC-CHANNEL"],
  enterprise: [
    "CC-CORE",
    "CC-AGENT",
    "CC-KB",
    "CC-CHAT",
    "CC-CHANNEL",
    "CC-GIS",
    "CC-CAD",
    "CC-BOT",
  ],
};

/** Grants that come with the tier rather than with a bundled SKU. */
export const PLAN_EXTRA_FEATURES = {
  enterprise: [
    "entitlement.kb.semantic_search",
    "entitlement.audit",
    "entitlement.rbac.advanced",
  ],
};

const IGNORED_FIELDS = ["orgId", "seats", "updatedAt", "updatedBy", "createdAt", "createdBy"];

const describeValue = (value) => {
  if (value === null) return "null";
  if (Array.isArray(value)) return `array(${value.length})`;
  return typeof value;
};

const typeMatches = (value, type) => {
  switch (type) {
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return true;
  }
};

const label = (path) => (path === "" ? "(root)" : path);

/** Walks the subset of JSON Schema this contract uses. Returns HARD failures. */
const validateAgainstSchema = (value, schema, path, errors) => {
  if (schema.type && !typeMatches(value, schema.type)) {
    errors.push(`${label(path)}: expected ${schema.type}, got ${describeValue(value)}`);
    return;
  }
  if ("const" in schema && value !== schema.const) {
    errors.push(
      `${label(path)}: must be ${JSON.stringify(schema.const)} (got ${JSON.stringify(value)})`,
    );
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(
      `${label(path)}: ${JSON.stringify(value)} is not one of [${schema.enum.join(", ")}]`,
    );
  }
  if (schema.type === "integer" && typeof schema.minimum === "number" && value < schema.minimum) {
    errors.push(`${label(path)}: must be >= ${schema.minimum} (got ${value})`);
  }
  if (schema.type === "string" && schema.format === "date-time" && Number.isNaN(Date.parse(value))) {
    errors.push(`${label(path)}: not an ISO-8601 date-time`);
  }

  if (schema.type === "object") {
    for (const key of schema.required ?? []) {
      if (!(key in value)) {
        errors.push(`${label(path)}: missing required "${key}"`);
      }
    }
    const properties = schema.properties ?? {};
    for (const [key, childSchema] of Object.entries(properties)) {
      if (key in value) {
        validateAgainstSchema(value[key], childSchema, path ? `${path}.${key}` : key, errors);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(key in properties)) {
          errors.push(`${label(path)}: unknown field "${key}"`);
        }
      }
    }
  }

  if (schema.type === "array") {
    const itemSchema = schema.items ?? {};
    value.forEach((item, index) => {
      validateAgainstSchema(item, itemSchema, `${path}[${index}]`, errors);
    });
    if (schema.uniqueItems) {
      const seen = new Set();
      value.forEach((item) => {
        const key = JSON.stringify(item);
        if (seen.has(key)) {
          errors.push(`${label(path)}: duplicate entry ${key}`);
        }
        seen.add(key);
      });
    }
  }
};

/** Features `plan` + `skus` imply, for the advisory consistency check. */
export const impliedFeatures = (plan, skus) => {
  const implied = new Set();
  for (const sku of skus) {
    for (const feature of SKU_FEATURES[sku] ?? []) {
      implied.add(feature);
    }
  }
  for (const feature of PLAN_EXTRA_FEATURES[plan] ?? []) {
    implied.add(feature);
  }
  return implied;
};

/**
 * Validate one document. Pure, so the drift test can call it directly.
 * Returns `{ errors, warnings }`; both are human-readable strings.
 */
export const validateDocument = (document, schema) => {
  const errors = [];
  const warnings = [];

  validateAgainstSchema(document, schema, "", errors);

  // Only compare when the enforcement field itself is sound — otherwise the enum
  // errors already said everything, and a diff against `[]` is just noise.
  const features = document?.features;
  const skus = document?.skus;
  const plan = document?.plan;
  if (Array.isArray(features) && Array.isArray(skus) && typeof plan === "string") {
    const implied = impliedFeatures(plan, skus);
    const actual = new Set(features.filter((entry) => typeof entry === "string"));
    for (const feature of implied) {
      if (!actual.has(feature)) {
        warnings.push(`features is missing ${feature} (implied by plan/skus)`);
      }
    }
    for (const feature of actual) {
      if (!implied.has(feature)) {
        warnings.push(`features grants ${feature}, which plan/skus do not imply`);
      }
    }
    for (const sku of PLAN_SKUS[plan] ?? []) {
      if (!skus.includes(sku)) {
        warnings.push(`skus is missing ${sku}, a SKU bundled with "${plan}"`);
      }
    }
  }

  for (const field of IGNORED_FIELDS) {
    if (document && Object.prototype.hasOwnProperty.call(document, field)) {
      warnings.push(`${field} is ignored by the client — keep it out of propVal`);
    }
  }

  return { errors, warnings };
};

// ─── CLI ──────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const readArg = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
};

const SUCCESS_TOKENS = ["true", "0", "ok", "success", "succeeded"];
const FAILURE_TOKENS = ["false", "-1", "error", "fail", "failed"];

/** Mirrors the FE's `readEnvelopeStatus`, so the script reads a result the same way. */
const classifyStatus = (status) => {
  if (status === true) return "success";
  if (status === false) return "failure";
  if (typeof status === "number") {
    return status === 0 ? "success" : status === -1 ? "unknown" : "failure";
  }
  if (typeof status === "string") {
    const token = status.trim().toLowerCase();
    if (token === "") return "unknown";
    if (SUCCESS_TOKENS.includes(token)) return "success";
    if (FAILURE_TOKENS.includes(token)) return "failure";
    return "unknown";
  }
  return "unknown";
};

const envelopeMessage = (envelope) => {
  for (const candidate of [envelope.desc, envelope.msg]) {
    if (typeof candidate === "string" && candidate.trim() !== "") return candidate;
  }
  return "";
};

const gql = async (url, token, query, variables) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (body.errors?.length) {
    const message = body.errors.map((entry) => entry.message).join(" | ");
    throw new Error(`GraphQL errors (HTTP ${response.status}): ${message}`);
  }
  // { data: { ConfigProperty: { <operationName>: { status, msg, data, desc } } } }
  const root = body.data?.ConfigProperty ?? {};
  return Object.values(root)[0] ?? {};
};

const GET_BY_KEY = `query GetByKey($input: ConfigPropertyKeyInput) {
  ConfigProperty { GetConfigPropertyByKey(input: $input) { status msg data desc } }
}`;

/** propVal may arrive decoded, as JSON text, or wrapped in a row — accept all three. */
const unwrapPropVal = (data) => {
  if (data === null || data === undefined) return { shape: "null", document: null };
  if (typeof data === "object" && !Array.isArray(data) && typeof data.propKey === "string") {
    const raw = data.propVal;
    const document =
      typeof raw === "string" ? JSON.parse(raw) : raw && typeof raw === "object" ? raw : null;
    return { shape: "row", document, row: data };
  }
  if (typeof data === "string") return { shape: "json-text", document: JSON.parse(data) };
  if (typeof data === "object") return { shape: "document", document: data };
  return { shape: typeof data, document: null };
};

const printSection = (title) => console.log(`\n${title}`);

const main = async () => {
  const filePath = readArg("file");
  const token = readArg("token") || process.env.ENTITLEMENT_TOKEN || "";
  const url = readArg("url") || process.env.ENTITLEMENT_GRAPHQL_URL || DEFAULT_URL;
  const expectedOrg = readArg("org");

  if (args.includes("--help") || args.includes("-h")) {
    console.log(
      "Usage:\n" +
        "  node scripts/validate-entitlement-doc.mjs --file <path.json>\n" +
        "  node scripts/validate-entitlement-doc.mjs [--org <orgId>] [--token <bearer>] [--url <graphql-url>]",
    );
    return 0;
  }

  const schema = JSON.parse(readFileSync(SCHEMA_PATH, "utf8"));
  let document = null;

  if (filePath) {
    console.log(`Source: file ${filePath}`);
    document = JSON.parse(readFileSync(filePath, "utf8"));
  } else {
    if (!token) {
      console.error(
        "No document. Pass --file <path.json>, or set $env:ENTITLEMENT_TOKEN (preferred) / --token <bearer> to read it from the BFF.",
      );
      return 1;
    }
    console.log(`Source: ${url} key="${ENTITLEMENT_PROP_KEY}"`);
    const envelope = await gql(url, token, GET_BY_KEY, {
      input: { propKey: ENTITLEMENT_PROP_KEY },
    });
    const outcome = classifyStatus(envelope.status);
    const message = envelopeMessage(envelope);

    if (outcome === "failure" && !/not\s*found/i.test(message)) {
      console.error(`  FAIL  read rejected: ${message || JSON.stringify(envelope.status)}`);
      return 1;
    }

    const unwrapped = unwrapPropVal(envelope.data);
    if (!unwrapped.document) {
      console.log(
        `\n  NOT PROVISIONED  ${message || "no config property row"} — the tenant falls back to the Essential baseline.`,
      );
      return 0;
    }

    console.log(`  propVal shape: ${unwrapped.shape}`);
    if (unwrapped.row?.updatedAt) {
      console.log(`  row updatedAt: ${unwrapped.row.updatedAt}`);
    }
    if (expectedOrg && unwrapped.row?.orgId && unwrapped.row.orgId !== expectedOrg) {
      console.error(
        `  FAIL  the row belongs to orgId ${unwrapped.row.orgId}, not ${expectedOrg}`,
      );
      return 1;
    }
    document = unwrapped.document;
  }

  const { errors, warnings } = validateDocument(document, schema);

  printSection("Schema (hard)");
  if (errors.length === 0) {
    console.log("  PASS  document matches entitlement.v1");
  } else {
    for (const error of errors) console.log(`  FAIL  ${error}`);
  }

  printSection("Consistency (advisory)");
  if (warnings.length === 0) {
    console.log("  PASS  plan/skus/features agree");
  } else {
    for (const warning of warnings) console.log(`  WARN  ${warning}`);
  }

  console.log(
    `\n${errors.length === 0 ? "OK" : "INVALID"} — ${errors.length} error(s), ${warnings.length} warning(s).`,
  );
  if (errors.length > 0) {
    console.log(
      "The frontend decodes this document as `invalid` and locks every paid feature for the tenant.",
    );
  }
  return errors.length === 0 ? 0 : 1;
};

const isMainModule =
  typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(`\nERROR: ${error.message}`);
      process.exitCode = 1;
    });
}
