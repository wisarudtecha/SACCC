// src/core/utils/messageTemplate.test.ts
//
// Pins the behaviours the Email Template screen depends on and cannot get from
// the schema (the BFF declares the list/by-id payload as the generic `JSON`
// scalar), using the record shape confirmed against staging on 2026-12-08:
//
//   1. the record is keyed by `msgId`, not `id`, and that becomes the local id;
//   2. the body is passed through byte-for-byte, placeholders included - the
//      create/edit form must never "helpfully" rewrite HTML or `{{...}}`;
//   3. pagination stays usable when the envelope omits its totals, because
//      `normalizeToApiResponse` substitutes `totalPage: 1` / `totalFiltered: 0`.
import { describe, expect, it } from "vitest";
import {
  readMessageTemplateListTotals,
  toMessageTemplate,
  toMessageTemplateList
} from "./messageTemplate";

describe("toMessageTemplate", () => {
  it("reads a verified backend record and maps msgId to the local id", () => {
    // Shape observed from staging on 2026-12-08 (list row and by-id are identical).
    expect(toMessageTemplate({
      msgId: "20adebd9-2ecc-4b1f-bcfa-16353a28f16a",
      orgId: "org-1",
      name: "case-escalation",
      type: "email",
      body: "<p>Hi</p>",
      active: true,
      createdAt: "2026-12-08T07:00:00Z",
      updatedAt: "2026-12-08T07:00:00Z",
      createdBy: "u1",
      updatedBy: "u1"
    })).toEqual({
      id: "20adebd9-2ecc-4b1f-bcfa-16353a28f16a",
      name: "case-escalation",
      type: "email",
      body: "<p>Hi</p>",
      active: true
    });
  });

  it("preserves HTML and placeholder syntax verbatim", () => {
    const body = "<p>Dear {{assigneeName}},</p>\n<p>Case {{caseId}}</p>";

    const template = toMessageTemplate({ msgId: "a", type: "email", body, active: true });

    expect(template?.body).toBe(body);
  });

  it("accepts id as the secondary spelling used by the request inputs", () => {
    expect(toMessageTemplate({ id: "a", name: "n", type: "email", active: true }))
      .toMatchObject({ id: "a", active: true });
  });

  it("returns null when there is no id to key actions on", () => {
    expect(toMessageTemplate({ name: "no id" })).toBeNull();
    expect(toMessageTemplate(null)).toBeNull();
    expect(toMessageTemplate("row")).toBeNull();
    expect(toMessageTemplate([])).toBeNull();
  });

  it("uses the requested id when a by-id payload omits it", () => {
    expect(toMessageTemplate({ name: "n", type: "email", body: "<p/>" }, "requested-id"))
      .toMatchObject({ id: "requested-id", name: "n" });
  });

  it("never reads active from a truthy non-boolean", () => {
    // A stringified "true" must not silently render as Active.
    expect(toMessageTemplate({ id: "a", active: "true" })?.active).toBe(false);
  });
});

describe("toMessageTemplateList", () => {
  it("drops rows that cannot be acted on", () => {
    const rows = toMessageTemplateList([
      { msgId: "a", name: "keep" },
      { name: "no id" },
      null
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe("a");
  });

  it("treats a non-array payload as empty rather than throwing", () => {
    expect(toMessageTemplateList(null)).toEqual([]);
    expect(toMessageTemplateList({})).toEqual([]);
  });
});

describe("readMessageTemplateListTotals", () => {
  it("uses the backend's own totals", () => {
    expect(readMessageTemplateListTotals({ totalFiltered: 45, totalPage: 3 }, 20))
      .toEqual({ totalFiltered: 45, totalPage: 3 });
  });

  it("recovers the page count when totalPage is the normalizer's 1 but records span pages", () => {
    expect(readMessageTemplateListTotals({ totalFiltered: 45, totalPage: 1 }, 20))
      .toEqual({ totalFiltered: 45, totalPage: 3 });
  });

  it("reports at least one page for an empty list", () => {
    expect(readMessageTemplateListTotals(null, 20)).toEqual({ totalFiltered: 0, totalPage: 1 });
  });

  it("ignores unusable counts", () => {
    expect(readMessageTemplateListTotals({ totalFiltered: "n/a", totalPage: -2 }, 20))
      .toEqual({ totalFiltered: 0, totalPage: 1 });
  });
});
