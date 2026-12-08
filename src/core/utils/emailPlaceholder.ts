// src/core/utils/emailPlaceholder.ts
//
// Reads the BFF's `GetPlaceholders` payload into the UI model.
//
// Why this exists: `ApiResponse.data` is the generic `JSON` scalar, so the
// GraphQL schema does not describe the placeholder record (see
// `src/core/types/emailPlaceholder.ts` for the captured shape). This is the ONE
// place that turns that untyped payload into `EmailPlaceholder` rows, so a
// renamed or absent field degrades to a blank hint / a skipped row instead of a
// runtime crash.
//
// THE SHAPE THE LIVE API RETURNS (captured 2026-12-08) — a MAP OF MAPS, not a list:
//
//   data: {
//     system: {                       <- group (namespace)
//       cms: {                        <- group (module); today the only one
//         country: {                  <- the variable KEY, and the object holds
//           label: "Country",         its display fields
//           labelTh: "ประเทศไทย",
//           source: "area_countries"
//         },
//         ...
//       }
//     }
//   }
//
// So the key of a variable is the key of its object, not a field inside it, and
// there is no `token` field at all — which is why `{{key}}` is the token. The
// earlier "array of rows" shapes are still accepted, because that is what the
// write inputs look like and a future revision may flatten it.
//
// What it will NOT do:
//   - It never invents a record. A row with no readable key is dropped, and a
//     payload whose shape is not recognised becomes an empty list (the selector
//     then shows its empty state) rather than a guessed row.
//   - It never rewrites the token. A token supplied by the payload is copied
//     verbatim; the `{{key}}` fallback is used only when there is none.
//
// The alias sets below are the documented hand-off point: when a real payload is
// captured, trim them to the fields the API actually returns.

import type { Language } from "@/core/config/i18n";
import type { EmailPlaceholder, EmailPlaceholderGroup } from "@/core/types/emailPlaceholder";

/**
 * Field names accepted for each attribute, most specific first.
 *
 * `key`/`label`/`labelTh`/`category` come from `GlobalVariableInput` (the write
 * side of the same entity); `token`/`description`/`example` are
 * placeholder-specific names a `GetPlaceholders` response plausibly uses. None of
 * them is confirmed yet — see the type file's header.
 */
const KEY_FIELDS = ["key", "variableKey", "code"] as const;
const TOKEN_FIELDS = ["token", "placeholder", "value"] as const;
const LABEL_FIELDS = ["label", "labelEn", "label_en", "name"] as const;
const LABEL_TH_FIELDS = ["labelTh", "label_th", "nameTh", "th"] as const;
const CATEGORY_FIELDS = ["category", "group", "groupName"] as const;
const DESCRIPTION_FIELDS = ["description", "desc"] as const;
const EXAMPLE_FIELDS = ["example", "exampleValue"] as const;
const ACTIVE_FIELDS = ["active", "enabled"] as const;

/**
 * Container fields a payload may wrap its rows in (in addition to being a bare
 * array). `data` is listed because a nested envelope (`data.data`) is a shape
 * this codebase has seen from other operations.
 */
const ROW_COLLECTION_FIELDS = ["placeholders", "items", "list", "variables", "data"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/**
 * Fields whose presence marks an object as ONE placeholder rather than as a
 * container of them.
 *
 * This is what separates `{ country: { label, labelTh, source } }` (a container:
 * its values are rows) from `{ label: "Country", labelTh: "ประเทศ" }` (a row).
 * Only a non-blank STRING counts, so a container that happens to carry a boolean
 * or nested field is not mistaken for a row.
 */
const ROW_MARKER_FIELDS = [
  ...KEY_FIELDS,
  ...TOKEN_FIELDS,
  ...LABEL_FIELDS,
  ...LABEL_TH_FIELDS,
  ...DESCRIPTION_FIELDS,
  ...EXAMPLE_FIELDS,
  "source"
] as const;

/** First non-blank string among the given field names, verbatim (never trimmed or rewritten). */
const readField = (record: Record<string, unknown>, fields: readonly string[]): string => {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  return "";
};

/**
 * Whether the backend explicitly marks the variable inactive.
 *
 * Only an explicit `false` (or the string "false") counts: the field may be
 * absent, and an absent flag must not be read as "inactive". Whether
 * `GetPlaceholders` already filters by this is unverified, so the filter lives
 * here where it is visible.
 */
const isExplicitlyInactive = (record: Record<string, unknown>): boolean =>
  ACTIVE_FIELDS.some((field) => {
    const value = record[field];
    return value === false || (typeof value === "string" && value.trim().toLowerCase() === "false");
  });

/** The `{{variable}}` convention, used only when the payload carries no token of its own. */
export const buildPlaceholderToken = (key: string): string => `{{${key}}}`;

/** One payload row -> `EmailPlaceholder`, or null when there is no key to identify it by. */
export const toEmailPlaceholder = (raw: unknown): EmailPlaceholder | null => {
  if (!isRecord(raw)) {
    return null;
  }

  const key = readField(raw, KEY_FIELDS);
  if (!key) {
    return null;
  }

  if (isExplicitlyInactive(raw)) {
    return null;
  }

  return {
    key,
    token: readField(raw, TOKEN_FIELDS) || buildPlaceholderToken(key),
    label: readField(raw, LABEL_FIELDS) || key,
    labelTh: readField(raw, LABEL_TH_FIELDS),
    category: readField(raw, CATEGORY_FIELDS),
    description: readField(raw, DESCRIPTION_FIELDS),
    example: readField(raw, EXAMPLE_FIELDS)
  };
};

/** Whether one object carries placeholder attributes itself (see `ROW_MARKER_FIELDS`). */
const looksLikePlaceholderRow = (record: Record<string, unknown>): boolean =>
  ROW_MARKER_FIELDS.some((field) => typeof record[field] === "string" && record[field] !== "");

/**
 * The payload's rows, whichever of the accepted shapes it uses:
 *   1. a bare array of rows;
 *   2. an object holding one of `ROW_COLLECTION_FIELDS` as an array, possibly
 *      wrapped more than once (e.g. `{ data: { placeholders: [...] } }`);
 *   3. an object mapping category -> array of rows (the category then becomes the
 *      row's category when the row does not carry one);
 *   4. a nested map `group -> group -> key -> { label, labelTh, source }` — the
 *      shape the live API returns. The map key becomes the row's key and the
 *      deepest enclosing group its category (see the file header).
 * Anything else is an empty list.
 *
 * `groupName` is the name of the container we are currently inside; it is what
 * shape 4 reports as the category.
 */
const readRows = (raw: unknown, depth = 0, groupName = ""): unknown[] => {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (!isRecord(raw) || depth > 4) {
    return [];
  }

  for (const field of ROW_COLLECTION_FIELDS) {
    const candidate = raw[field];
    if (Array.isArray(candidate)) {
      return candidate;
    }
    if (isRecord(candidate)) {
      const nested = readRows(candidate, depth + 1, groupName);
      if (nested.length > 0) {
        return nested;
      }
    }
  }

  // A single row handed over on its own (not wrapped in a list).
  if (looksLikePlaceholderRow(raw)) {
    return [raw];
  }

  const rows: unknown[] = [];
  for (const [name, value] of Object.entries(raw)) {
    // Shape 3: category -> rows.
    if (Array.isArray(value)) {
      for (const row of value) {
        rows.push(
          isRecord(row) && !readField(row, CATEGORY_FIELDS)
            ? { ...row, category: name }
            : row
        );
      }
      continue;
    }
    if (!isRecord(value)) {
      continue;
    }

    // Shape 4 leaf: `<container>.<key> = { label, labelTh, source }`. The map key
    // IS the variable key, and the container is the category.
    if (looksLikePlaceholderRow(value)) {
      rows.push({
        ...value,
        key: readField(value, KEY_FIELDS) || name,
        category: readField(value, CATEGORY_FIELDS) || groupName
      });
      continue;
    }

    // Shape 4 branch: another level of grouping (`system` -> `cms`).
    rows.push(...readRows(value, depth + 1, name));
  }
  return rows;
};

/**
 * `GetPlaceholders` payload -> placeholders, in backend order.
 *
 * Duplicate keys are collapsed (first occurrence wins) because the key is what
 * the selector uses as its React key and as the search identity.
 */
export const toEmailPlaceholderList = (raw: unknown): EmailPlaceholder[] => {
  const seen = new Set<string>();
  const placeholders: EmailPlaceholder[] = [];

  for (const row of readRows(raw)) {
    const placeholder = toEmailPlaceholder(row);
    if (!placeholder || seen.has(placeholder.key)) {
      continue;
    }
    seen.add(placeholder.key);
    placeholders.push(placeholder);
  }

  return placeholders;
};

/**
 * Placeholders grouped by category, in first-seen order.
 *
 * Records with no category keep `category: ""` and are rendered without a
 * heading, so a payload that does not categorise produces exactly one ungrouped
 * list rather than a fabricated category name.
 */
export const groupEmailPlaceholders = (
  placeholders: EmailPlaceholder[]
): EmailPlaceholderGroup[] => {
  const groups: EmailPlaceholderGroup[] = [];
  const byCategory = new Map<string, EmailPlaceholderGroup>();

  for (const placeholder of placeholders) {
    let group = byCategory.get(placeholder.category);
    if (!group) {
      group = { category: placeholder.category, placeholders: [] };
      byCategory.set(placeholder.category, group);
      groups.push(group);
    }
    group.placeholders.push(placeholder);
  }

  return groups;
};

/** Client-side search over every displayed attribute (key, token, both labels, category, description). */
export const filterEmailPlaceholders = (
  placeholders: EmailPlaceholder[],
  term: string
): EmailPlaceholder[] => {
  const needle = term.trim().toLowerCase();
  if (!needle) {
    return placeholders;
  }

  return placeholders.filter((placeholder) =>
    [
      placeholder.key,
      placeholder.token,
      placeholder.label,
      placeholder.labelTh,
      placeholder.category,
      placeholder.description
    ].some((value) => value.toLowerCase().includes(needle))
  );
};

/**
 * The label to show for the active UI language.
 *
 * Only English and Thai labels exist on this entity, so `cn` falls back to
 * English — the same rule the rest of the app uses for two-language records.
 */
export const resolveEmailPlaceholderLabel = (
  placeholder: EmailPlaceholder,
  language: Language
): string => {
  if (language === "th") {
    return placeholder.labelTh || placeholder.label || placeholder.key;
  }
  return placeholder.label || placeholder.labelTh || placeholder.key;
};
