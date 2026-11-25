// The `assignmentMode[]` model: decode/normalize, editing, the "unknown entries must
// survive a Save" contract, and the validation rule that replaced the retired
// org-wide `assignmentRules.mode` check.
//
// The risk these pin down is silent data loss: the adapter replaces arrays wholesale,
// so anything that reads or rebuilds this array incorrectly deletes entries the
// client does not understand - with no error anywhere and no way to notice from the UI.
import { describe, expect, it } from "vitest";
import { DEFAULT_ROUTING_MODES } from "./orgAssignmentRules";
import {
  collectAssignmentModeSubTypeIds,
  decodeOrgAssignmentMode,
  encodeOrgAssignmentMode,
  getAssignmentChoiceForSubType,
  getAssignmentTargetForSubType,
  readUnknownAssignmentModeEntries,
  setAssignmentChoiceForSubType,
  validateAssignmentMode,
} from "./orgAssignmentMode";

describe("decodeOrgAssignmentMode", () => {
  it("groups the wire shape into one entry per stage and mode", () => {
    const decoded = decodeOrgAssignmentMode([
      { caseSubTypes: ["a", "b"], mode: "auto", type: "pic" },
      { caseSubTypes: ["c"], mode: "manual", type: "pic" },
      { caseSubTypes: ["d"], mode: "auto", type: "assignment" },
    ]);

    expect(decoded).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["a", "b"] },
      { type: "pic", mode: "manual", caseSubTypes: ["c"] },
      { type: "assignment", mode: "auto", caseSubTypes: ["d"] },
    ]);
  });

  it("returns an empty array for a missing or non-array value", () => {
    expect(decodeOrgAssignmentMode(undefined)).toEqual([]);
    expect(decodeOrgAssignmentMode(null)).toEqual([]);
    expect(decodeOrgAssignmentMode({})).toEqual([]);
    expect(decodeOrgAssignmentMode("auto")).toEqual([]);
  });

  it("skips entries with an unknown stage or mode", () => {
    const decoded = decodeOrgAssignmentMode([
      { caseSubTypes: ["a"], mode: "auto", type: "escalation" },
      { caseSubTypes: ["b"], mode: "automatic", type: "pic" },
      { caseSubTypes: ["c"], mode: "auto", type: "pic" },
      null,
      "junk",
    ]);

    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["c"] }]);
  });

  it("keeps a sub-type in one mode only, last occurrence wins", () => {
    const decoded = decodeOrgAssignmentMode([
      { caseSubTypes: ["a"], mode: "auto", type: "pic" },
      { caseSubTypes: ["a"], mode: "manual", type: "pic" },
    ]);

    expect(decoded).toEqual([{ type: "pic", mode: "manual", caseSubTypes: ["a"] }]);
  });

  it("drops non-string sub-type ids", () => {
    const decoded = decodeOrgAssignmentMode([
      { caseSubTypes: ["a", 42, null, ""], mode: "auto", type: "pic" },
    ]);

    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a"] }]);
  });
});

// Decision T1/T2 (2026-11-25): a sub-type picks ONE assignment target - PIC or CASE
// ASSIGNMENT - not both. The picture before this rule let an admin stage the same
// sub-type twice, in two independent columns, and the stored array happily held both.
// PIC wins on read, so a document written under the old rule resolves deterministically
// and the next save leaves one entry behind.
describe("target exclusivity (T1/T2)", () => {
  it("keeps the pic entry and drops the assignment copy of the same sub-type", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["a"] },
    ]);

    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a"] }]);
  });

  it("does not depend on the order the raw array happens to have", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "assignment", mode: "manual", caseSubTypes: ["a"] },
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
    ]);

    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a"] }]);
  });

  it("leaves a sub-type that only has an assignment entry where it is", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "assignment", mode: "manual", caseSubTypes: ["b"] },
    ]);

    expect(decoded).toEqual([{ type: "assignment", mode: "manual", caseSubTypes: ["b"] }]);
  });

  it("keeps the other sub-types of the losing entry", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["a", "b"] },
    ]);

    expect(decoded).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["b"] },
    ]);
  });
});

describe("encodeOrgAssignmentMode", () => {
  it("re-normalizes so a caller cannot write duplicates", () => {
    const encoded = encodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "pic", mode: "auto", caseSubTypes: ["a", "b"] },
    ]);

    expect(encoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a", "b"] }]);
  });

  it("drops an entry with no sub-types - that is the 'not set' state", () => {
    expect(encodeOrgAssignmentMode([{ type: "pic", mode: "auto", caseSubTypes: [] }])).toEqual(
      []
    );
  });
});

describe("readUnknownAssignmentModeEntries", () => {
  it("keeps entries whose stage or mode this client does not know", () => {
    const unknown = readUnknownAssignmentModeEntries([
      { caseSubTypes: ["a"], mode: "auto", type: "escalation" },
      { caseSubTypes: ["b"], mode: "semi-auto", type: "pic" },
      { caseSubTypes: ["c"], mode: "auto", type: "pic" },
    ]);

    expect(unknown).toEqual([
      { caseSubTypes: ["a"], mode: "auto", type: "escalation" },
      { caseSubTypes: ["b"], mode: "semi-auto", type: "pic" },
    ]);
  });

  it("drops values that are not objects at all", () => {
    expect(readUnknownAssignmentModeEntries([null, "junk", 7])).toEqual([]);
  });
});

describe("getAssignmentChoiceForSubType", () => {
  const entries = [{ type: "pic" as const, mode: "auto" as const, caseSubTypes: ["a"] }];

  it("returns the target and its mode for a configured sub-type", () => {
    expect(getAssignmentChoiceForSubType(entries, "a")).toEqual({
      target: "pic",
      mode: "auto",
    });
  });

  it("returns null for a sub-type nobody configured", () => {
    expect(getAssignmentChoiceForSubType(entries, "z")).toBeNull();
  });

  it("reports the target alone, for a caller that does not need the mode", () => {
    expect(getAssignmentTargetForSubType(entries, "a")).toBe("pic");
    expect(getAssignmentTargetForSubType(entries, "z")).toBeNull();
  });
});

describe("setAssignmentChoiceForSubType", () => {
  it("adds a new entry for a sub-type that was not set", () => {
    expect(setAssignmentChoiceForSubType([], "a", "pic", "auto")).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
    ]);
  });

  it("moves a sub-type between modes inside the same target", () => {
    const start = [{ type: "pic" as const, mode: "auto" as const, caseSubTypes: ["a", "b"] }];
    const next = setAssignmentChoiceForSubType(start, "a", "pic", "manual");

    expect(next).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["b"] },
      { type: "pic", mode: "manual", caseSubTypes: ["a"] },
    ]);
  });

  it("clears the entry, and drops the group once it is empty", () => {
    const start = [{ type: "pic" as const, mode: "auto" as const, caseSubTypes: ["a"] }];
    expect(setAssignmentChoiceForSubType(start, "a", "pic", null)).toEqual([]);
  });

  it("leaves another sub-type in the other target untouched", () => {
    const start = [
      { type: "pic" as const, mode: "auto" as const, caseSubTypes: ["a"] },
      { type: "assignment" as const, mode: "manual" as const, caseSubTypes: ["b"] },
    ];
    const next = setAssignmentChoiceForSubType(start, "a", "pic", null);

    expect(next).toEqual([{ type: "assignment", mode: "manual", caseSubTypes: ["b"] }]);
  });
});

describe("collectAssignmentModeSubTypeIds", () => {
  it("lists every referenced id once, across stages", () => {
    const ids = collectAssignmentModeSubTypeIds([
      { type: "pic", mode: "auto", caseSubTypes: ["a", "b"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["b", "c"] },
    ]);

    expect(ids).toEqual(["a", "b", "c"]);
  });
});

describe("validateAssignmentMode", () => {
  const noCriteria = DEFAULT_ROUTING_MODES; // every criterion false

  it("rejects any staging of auto when no routing criterion is selected", () => {
    const errors = validateAssignmentMode(
      [{ type: "assignment", mode: "auto", caseSubTypes: ["a"] }],
      noCriteria
    );

    expect(errors["assignmentMode"]).toBe(
      "settings.assignment.validation.no_criteria_selected"
    );
  });

  it("accepts auto once a criterion is selected", () => {
    expect(
      validateAssignmentMode(
        [{ type: "pic", mode: "auto", caseSubTypes: ["a"] }],
        { ...noCriteria, unitProperty: true }
      )
    ).toEqual({});
  });

  it("accepts a manual-only configuration with no criteria - that is a valid setup", () => {
    expect(
      validateAssignmentMode(
        [{ type: "pic", mode: "manual", caseSubTypes: ["a"] }],
        noCriteria
      )
    ).toEqual({});
  });

  it("accepts an unconfigured document", () => {
    expect(validateAssignmentMode([], noCriteria)).toEqual({});
  });
});
