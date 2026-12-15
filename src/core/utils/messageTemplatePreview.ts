// src/core/utils/messageTemplatePreview.ts
//
// What the Preview shows in place of a `{{key}}` data field.
//
// The preview has to answer "would this read correctly?", so a field cannot stay a
// badge (the admin already sees that while editing) and must never show its raw
// token (the whole UI is built so nobody reads `{{country}}`). Two levels:
//
//   1. a demo value, for the fields a case escalation message actually uses, so the
//      sentence reads like a real email;
//   2. `[Field label]` for anything else — honest about not knowing the value, and
//      still readable.
//
// The demo values are the frontend's own fixtures, not data from a case. Callers
// must label the preview as sample data (see `preview.hint` in the catalogs).

/** Field key -> demo value. Keys outside this map fall back to `[label]`. */
export const PREVIEW_SAMPLE_VALUES: Record<string, string> = {
  id: "CC-2026-0001",
  typeName: "Complaint",
  subTypeName: "Product quality",
  priority: "High",
  status: "In progress",
  sla: "4 hours",
  openedAt: "09/12/2026 09:15",
  startedAt: "09/12/2026 09:40",
  createdBy: "Somchai P.",
  country: "Thailand",
  province: "Bangkok",
  district: "Watthana",
  phone: "081-234-5678",
  origin: "Phone",
  detail: "The customer reports a fault in the delivered unit.",
  locationAddr: "88 Sukhumvit Road",
  locationDesc: "2nd floor, service counter",
  resultDetail: "Replacement arranged"
};

/** Replaces one field key with the text to display. */
export type PreviewTokenResolver = (key: string) => string;

/**
 * A resolver for the preview: demo value when known, otherwise the field's label in
 * brackets, otherwise its key in brackets. Never the raw `{{key}}`.
 *
 * KEY NAMESPACING: the backend's keys are namespaced (`case.id`, `case.typeName`,
 * `crm.name`) while this map is written in plain names, so the exact match is tried
 * first and then the LAST SEGMENT (`case.id` -> `id`). Without that, every escalation
 * preview would fall back to `[label]` and the panel would show no realistic value at
 * all - which defeats the point of a preview. The label fallback still wins over an
 * unrelated guess: a key that matches nothing stays `[label]`.
 */
export const createPreviewTokenResolver = (
  labels: Record<string, string>,
  samples: Record<string, string> = PREVIEW_SAMPLE_VALUES
): PreviewTokenResolver => (key) => {
  const sample = samples[key] ?? samples[key.split(".").pop() ?? key];
  if (sample !== undefined) {
    return sample;
  }
  return `[${labels[key] ?? key}]`;
};

/** The `{{key}}` form, matching what the editor treats as a data field. */
const TOKEN_PATTERN = /\{\{([A-Za-z0-9_.-]+)\}\}/g;

/**
 * The same substitution for text that is DISPLAYED as text rather than rendered as
 * HTML (the View modal's source panel). It deliberately substitutes the label and
 * not a demo value: the source view is there to show the stored markup, and a fake
 * case value inside it would be a lie.
 */
export const maskTokensForPreviewSource = (
  html: string,
  labels: Record<string, string>
): string =>
  html.replace(TOKEN_PATTERN, (_match, key: string) => `[${labels[key] ?? key}]`);

/**
 * The same substitution for PLAIN TEXT (an escalation subject, which is a single line
 * of text rather than HTML). Never leaves a `{{key}}` on screen: an unknown field
 * becomes `[label]`, exactly like the HTML preview.
 *
 * Kept beside the HTML path so both surfaces substitute the same way - two
 * implementations would drift, and a subject that still showed `{{case.id}}` would
 * contradict the rule the whole feature follows.
 */
export const resolvePreviewText = (
  text: string,
  resolveToken: PreviewTokenResolver
): string => (text ?? "").replace(TOKEN_PATTERN, (_match, key: string) => resolveToken(key));
