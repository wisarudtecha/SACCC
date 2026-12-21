// src/cms/case-escalation/utils/caseEscalationLevel.test.ts
//
// Level ordering rules. These encode the confirmed requirements that are easiest to
// break later: numbering is continuous from 0, assigned by draft ORDER, and NOTHING
// about a level's content may move. A rule's kind and its active flag are explicitly
// checked here, because "the type drifted when I deleted level 0" is the failure this
// file exists to catch.
import { describe, expect, it } from "vitest";
import {
  MAX_CASE_ESCALATION_LEVELS,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";
import {
  addCaseEscalationLevel,
  canAddCaseEscalationLevel,
  createCaseEscalationLevel,
  createInitialCaseEscalationLevels,
  removeCaseEscalationLevel,
  renumberCaseEscalationLevels,
  updateCaseEscalationLevel
} from "./caseEscalationLevel";

/** A level with recognisable content, so a preservation bug is visible. */
const level = (
  number: number,
  type: string,
  overrides: Partial<CaseEscalationLevel> = {}
): CaseEscalationLevel => ({
  level: number,
  type,
  subject: `subject-${number}`,
  to: [`to-${number}@example.com`],
  cc: [`cc-${number}@example.com`],
  bcc: [],
  sla: number * 10,
  msgId: `msg-${number}`,
  active: true,
  ...overrides
});

describe("renumberCaseEscalationLevels", () => {
  it("assigns 0..n-1 from array order", () => {
    const result = renumberCaseEscalationLevels([level(7, "assign"), level(9, "escalate")]);
    expect(result.map(item => item.level)).toEqual([0, 1]);
  });

  it("preserves everything except the number", () => {
    const before = level(5, "escalate", { active: false, sla: 0, msgId: null });
    const [after] = renumberCaseEscalationLevels([before]);
    expect(after).toEqual({ ...before, level: 0 });
  });

  it("returns the same references when the numbers are already correct", () => {
    const input = [level(0, "assign"), level(1, "escalate")];
    const result = renumberCaseEscalationLevels(input);
    expect(result[0]).toBe(input[0]);
    expect(result[1]).toBe(input[1]);
  });
});

describe("createCaseEscalationLevel", () => {
  it("defaults a newly added level to escalate, a blank SLA and empty config", () => {
    const created = createCaseEscalationLevel();
    expect(created.type).toBe("escalate");
    expect(created.subject).toBe("");
    expect(created.to).toEqual([]);
    // SLA is optional and starts blank; the payload sends 0 when it is left blank.
    expect(created.sla).toBeNull();
    expect(created.msgId).toBeNull();
  });

  it("starts a new configuration with no levels", () => {
    expect(createInitialCaseEscalationLevels()).toEqual([]);
  });
});

describe("removeCaseEscalationLevel", () => {
  // The confirmed requirement's own example:
  //   0: assign, 1: escalate, 2: assign, 3: escalate
  //   remove level 0 -> 0: escalate, 1: assign, 2: escalate
  it("renumbers the survivors and keeps their kinds", () => {
    const before = [
      level(0, "assign"),
      level(1, "escalate"),
      level(2, "assign"),
      level(3, "escalate")
    ];

    const after = removeCaseEscalationLevel(before, 0);

    expect(after.map(item => item.level)).toEqual([0, 1, 2]);
    expect(after.map(item => item.type)).toEqual(["escalate", "assign", "escalate"]);
  });

  it("does not force the new level 0 to become assign", () => {
    const after = removeCaseEscalationLevel([level(0, "assign"), level(1, "escalate")], 0);
    expect(after[0]).toMatchObject({ level: 0, type: "escalate" });
  });

  it("preserves recipients, subject, SLA, template and active state", () => {
    const kept = level(1, "escalate", {
      subject: "follow up",
      to: ["a@example.com", "b@example.com"],
      cc: ["c@example.com"],
      bcc: ["d@example.com"],
      sla: 40,
      msgId: "template-1",
      active: false
    });

    const after = removeCaseEscalationLevel([level(0, "assign"), kept], 0);

    expect(after[0]).toEqual({ ...kept, level: 0 });
  });

  it("removes the middle level and closes the gap", () => {
    const after = removeCaseEscalationLevel(
      [level(0, "assign"), level(1, "escalate"), level(2, "escalate")],
      1
    );
    expect(after.map(item => item.level)).toEqual([0, 1]);
    expect(after.map(item => item.subject)).toEqual(["subject-0", "subject-2"]);
  });

  it("returns a new array with unchanged contents for an out-of-range index", () => {
    const before = [level(0, "assign")];
    const after = removeCaseEscalationLevel(before, 5);
    expect(after).toEqual(before);
    expect(after).not.toBe(before);
  });

  it("allows removing every level; the validator is what refuses to save", () => {
    expect(removeCaseEscalationLevel([level(0, "assign")], 0)).toEqual([]);
  });
});

describe("addCaseEscalationLevel", () => {
  it("adds the first level as assign and later ones as escalate", () => {
    const first = addCaseEscalationLevel([]);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ level: 0, type: "assign", sla: null });

    const second = addCaseEscalationLevel(first);
    expect(second).toHaveLength(2);
    expect(second[1]).toMatchObject({ level: 1, type: "escalate" });
  });

  it("defaults a new level to assign while the draft has no assign rule", () => {
    const after = addCaseEscalationLevel([level(0, "escalate")]);
    expect(after).toHaveLength(2);
    expect(after[1]).toMatchObject({ level: 1, type: "assign" });
  });

  it("appends at the end with the next sequential number", () => {
    const after = addCaseEscalationLevel([level(0, "assign"), level(1, "escalate")]);
    expect(after.map(item => item.level)).toEqual([0, 1, 2]);
    expect(after[2].type).toBe("escalate");
  });

  it("refuses the 11th level and returns the input unchanged", () => {
    const full = Array.from({ length: MAX_CASE_ESCALATION_LEVELS }, (_, index) =>
      level(index, "escalate")
    );

    expect(canAddCaseEscalationLevel(full)).toBe(false);
    expect(addCaseEscalationLevel(full)).toBe(full);
  });

  it("allows exactly MAX_CASE_ESCALATION_LEVELS and no more", () => {
    let levels: CaseEscalationLevel[] = [];
    for (let index = 0; index < MAX_CASE_ESCALATION_LEVELS + 3; index += 1) {
      levels = addCaseEscalationLevel(levels);
    }
    expect(levels).toHaveLength(MAX_CASE_ESCALATION_LEVELS);
    expect(levels.map(item => item.level)).toEqual(
      Array.from({ length: MAX_CASE_ESCALATION_LEVELS }, (_, index) => index)
    );
  });
});

describe("updateCaseEscalationLevel", () => {
  it("changes only the addressed level", () => {
    const before = [level(0, "assign"), level(1, "escalate")];
    const after = updateCaseEscalationLevel(before, 1, { type: "assign" });

    expect(after[0]).toBe(before[0]);
    expect(after[1]).toMatchObject({ level: 1, type: "assign" });
  });

  it("never lets a patch change the level number", () => {
    const after = updateCaseEscalationLevel([level(0, "assign")], 0, { active: false });
    expect(after[0].level).toBe(0);
  });

  it("does not renumber when a type or active flag changes", () => {
    const before = [level(0, "assign"), level(1, "escalate"), level(2, "escalate")];
    const afterType = updateCaseEscalationLevel(before, 0, { type: "escalate" });
    const afterActive = updateCaseEscalationLevel(before, 1, { active: false });

    expect(afterType.map(item => item.level)).toEqual([0, 1, 2]);
    expect(afterActive.map(item => item.level)).toEqual([0, 1, 2]);
  });
});
