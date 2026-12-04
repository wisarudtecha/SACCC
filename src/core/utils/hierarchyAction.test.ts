// The delete-with-children rule must not depend on the UI language.
//
// What is pinned here is the bug that made the tooltip English-only: the rule used to
// read the LABEL, and every non-English catalogue translates "Delete", so a Thai or
// Chinese row was disabled with no explanation while the English one explained itself.
import { describe, expect, it } from "vitest";
import { isDeleteAction } from "./hierarchyAction";

describe("isDeleteAction", () => {
  it("matches on the key whatever the label says", () => {
    expect(isDeleteAction({ key: "delete", label: "ลบ" })).toBe(true);
    expect(isDeleteAction({ key: "delete", label: "删除" })).toBe(true);
    expect(isDeleteAction({ key: "delete", label: "Delete" })).toBe(true);
  });

  it("ignores case and surrounding spaces on the key", () => {
    expect(isDeleteAction({ key: " DELETE ", label: "ลบ" })).toBe(true);
  });

  it("does not treat another action as delete just because its label mentions it", () => {
    expect(isDeleteAction({ key: "delete-all", label: "Delete all drafts" })).toBe(false);
    expect(isDeleteAction({ key: "edit", label: "Edit" })).toBe(false);
  });

  it("falls back to the label for an action configured without a key", () => {
    expect(isDeleteAction({ label: "Delete" })).toBe(true);
    expect(isDeleteAction({ label: "ลบ" })).toBe(false);
  });
});
