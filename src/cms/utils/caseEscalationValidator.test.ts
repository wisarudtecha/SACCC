// src/cms/case-escalation/utils/caseEscalationValidator.test.ts
//
// The validation contract, including the acceptance criteria that are easiest to
// get subtly wrong:
//   - an INACTIVE assign rule still satisfies the minimum-assign rule;
//   - "no active assign" is a WARNING, never a blocker;
//   - SLA 0 is valid, decimals and negatives are not;
//   - an SLAs absence is legitimate (the input field is optional);
//   - a configuration above the frontend limit is reported, never truncated.
import { describe, expect, it } from "vitest";
import {
  MAX_CASE_ESCALATION_LEVELS,
  type CaseEscalationLevel
} from "@/cms/types/caseEscalation";
import {
  collectCaseEscalationIssueCodes,
  findInvalidCaseEscalationRecipients,
  isValidCaseEscalationSla,
  validateCaseEscalationConfiguration
} from "./caseEscalationValidator";

const level = (
  number: number,
  type: string,
  overrides: Partial<CaseEscalationLevel> = {}
): CaseEscalationLevel => ({
  level: number,
  type,
  subject: `subject-${number}`,
  to: ["someone@example.com"],
  cc: [],
  bcc: [],
  sla: 30,
  msgId: "template-1",
  active: true,
  ...overrides
});

const codes = (levels: CaseEscalationLevel[]): string[] =>
  collectCaseEscalationIssueCodes(validateCaseEscalationConfiguration(levels));

describe("isValidCaseEscalationSla", () => {
  it("accepts integers of 0 and above", () => {
    expect(isValidCaseEscalationSla(0)).toBe(true);
    expect(isValidCaseEscalationSla(1)).toBe(true);
    expect(isValidCaseEscalationSla(1440)).toBe(true);
  });

  it("rejects decimals, negatives and non-numbers", () => {
    expect(isValidCaseEscalationSla(1.5)).toBe(false);
    expect(isValidCaseEscalationSla(-1)).toBe(false);
    expect(isValidCaseEscalationSla(Number.NaN)).toBe(false);
    expect(isValidCaseEscalationSla("30")).toBe(false);
    expect(isValidCaseEscalationSla(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe("findInvalidCaseEscalationRecipients", () => {
  it("reports the entries that are not addresses, and only those", () => {
    expect(
      findInvalidCaseEscalationRecipients(["a@example.com", "nope", "b@example.co.th"])
    ).toEqual(["nope"]);
  });

  it("accepts an empty list", () => {
    expect(findInvalidCaseEscalationRecipients([])).toEqual([]);
  });
});

describe("validateCaseEscalationConfiguration — group level", () => {
  it("passes a minimal valid configuration", () => {
    const result = validateCaseEscalationConfiguration([level(0, "assign")]);
    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("refuses an empty configuration", () => {
    expect(codes([])).toContain("no_levels");
    expect(validateCaseEscalationConfiguration([]).isValid).toBe(false);
  });

  it("refuses a configuration with no assign rule", () => {
    const result = validateCaseEscalationConfiguration([level(0, "escalate")]);
    expect(result.isValid).toBe(false);
    expect(result.errors.map(issue => issue.code)).toContain("missing_assign");
  });

  it("counts an INACTIVE assign rule as satisfying the minimum-assign rule", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign", { active: false }),
      level(1, "escalate"),
      level(2, "escalate")
    ]);

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
    // ...and it is a warning, not an error.
    expect(result.warnings.map(issue => issue.code)).toEqual(["no_active_assign"]);
  });

  it("does not warn when the assign rule is active", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign", { active: true }),
      level(1, "escalate")
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("refuses more than one assign rule", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign"),
      level(1, "assign")
    ]);
    expect(result.isValid).toBe(false);
    expect(result.errors.map(issue => issue.code)).toContain("multiple_assign");
  });

  it("refuses more levels than the frontend maximum", () => {
    const levels = Array.from({ length: MAX_CASE_ESCALATION_LEVELS + 1 }, (_, index) =>
      level(index, index === 0 ? "assign" : "escalate")
    );
    const result = validateCaseEscalationConfiguration(levels);
    expect(result.isValid).toBe(false);
    expect(result.errors.map(issue => issue.code)).toContain("too_many_levels");
  });

  it("accepts exactly the maximum", () => {
    const levels = Array.from({ length: MAX_CASE_ESCALATION_LEVELS }, (_, index) =>
      level(index, index === 0 ? "assign" : "escalate")
    );
    expect(validateCaseEscalationConfiguration(levels).isValid).toBe(true);
  });

  it("refuses level numbers that do not start at 0", () => {
    const result = validateCaseEscalationConfiguration([level(1, "assign")]);
    expect(result.errors.map(issue => issue.code)).toContain("level_start");
  });

  it("refuses duplicate level numbers", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign"),
      level(0, "escalate")
    ]);
    expect(result.errors.map(issue => issue.code)).toContain("duplicate_level");
  });

  it("refuses a gap in the numbering", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign"),
      level(2, "escalate")
    ]);
    expect(result.errors.map(issue => issue.code)).toContain("level_sequential");
  });
});

describe("validateCaseEscalationConfiguration — level level", () => {
  it("refuses an unsupported rule type", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign"),
      level(1, "notify")
    ]);
    const issue = result.errors.find(entry => entry.code === "invalid_type");
    expect(issue).toMatchObject({ levelIndex: 1, field: "type", values: "notify" });
    expect(result.isValid).toBe(false);
  });

  it("accepts SLA 0", () => {
    expect(
      validateCaseEscalationConfiguration([level(0, "assign", { sla: 0 })]).isValid
    ).toBe(true);
  });

  it("refuses a decimal or negative SLA", () => {
    expect(
      validateCaseEscalationConfiguration([level(0, "assign", { sla: 1.5 })]).errors.map(i => i.code)
    ).toContain("invalid_sla");
    expect(
      validateCaseEscalationConfiguration([level(0, "assign", { sla: -5 })]).errors.map(i => i.code)
    ).toContain("invalid_sla");
  });

  it("accepts an absent SLA, because the input field is optional", () => {
    expect(
      validateCaseEscalationConfiguration([level(0, "assign", { sla: null })]).isValid
    ).toBe(true);
  });

  it("reports each recipient field that holds an invalid address", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign", {
        to: ["ok@example.com", "bad"],
        cc: ["also-bad"],
        bcc: ["fine@example.com"]
      })
    ]);

    const recipientIssues = result.errors.filter(issue => issue.code === "invalid_recipient");
    expect(recipientIssues.map(issue => issue.field)).toEqual(["to", "cc"]);
    expect(recipientIssues[0].values).toBe("bad");
    expect(result.isValid).toBe(false);
  });

  it("refuses an email that appears in more than one recipient field", () => {
    const result = validateCaseEscalationConfiguration([
      level(0, "assign", {
        to: ["shared@example.com"],
        cc: ["SHARED@example.com"],
        bcc: []
      })
    ]);
    const issue = result.errors.find(entry => entry.code === "duplicate_recipient");
    expect(issue).toMatchObject({ levelIndex: 0, fields: ["to", "cc"] });
    expect(issue?.values).toBe("shared@example.com");
    expect(result.isValid).toBe(false);
  });

  it("refuses an empty TO list: an escalation with nobody to notify is not usable", () => {
    const result = validateCaseEscalationConfiguration([level(0, "assign", { to: [] })]);
    const issue = result.errors.find(entry => entry.code === "empty_to");
    expect(issue).toMatchObject({ levelIndex: 0, field: "to" });
    expect(result.isValid).toBe(false);
  });

  it("refuses an empty subject, and treats whitespace as empty", () => {
    const empty = validateCaseEscalationConfiguration([level(0, "assign", { subject: "" })]);
    expect(empty.errors.find(entry => entry.code === "empty_subject")).toMatchObject({
      levelIndex: 0,
      field: "subject"
    });
    expect(empty.isValid).toBe(false);

    const blanks = validateCaseEscalationConfiguration([level(0, "assign", { subject: "   " })]);
    expect(blanks.errors.map(entry => entry.code)).toContain("empty_subject");
  });

  it("accepts a subject that only holds a placeholder-free value", () => {
    expect(
      validateCaseEscalationConfiguration([level(0, "assign", { subject: "Heads up" })]).isValid
    ).toBe(true);
  });

  it("refuses a level with no email template, because the server rejects that save", () => {
    // Measured on staging 2026-12-14: `SaveCaseEscalationRule` answers
    //   { status: "-1", desc: "msgId must be a valid uuid for every level" }
    // even though `CaseEscalationRuleLevelInput.msgId` is nullable in the schema.
    const result = validateCaseEscalationConfiguration([level(0, "assign", { msgId: null })]);
    const issue = result.errors.find(entry => entry.code === "empty_msgId");
    expect(issue).toMatchObject({ levelIndex: 0, field: "msgId" });
    expect(result.isValid).toBe(false);
  });
});

describe("the Definition of Done scenario", () => {
  it("accepts four levels where level 1 is inactive and the only assign rule is level 0", () => {
    const levels = [
      level(0, "assign", { to: ["a@example.com"], sla: 30 }),
      level(1, "escalate", { to: ["b@example.com"], sla: 40, active: false }),
      level(2, "escalate", { to: ["c@example.com"], sla: 50 }),
      level(3, "escalate", { to: ["d@example.com"], sla: 60 })
    ];

    const result = validateCaseEscalationConfiguration(levels);
    expect(result.errors).toEqual([]);
    expect(result.isValid).toBe(true);
  });
});