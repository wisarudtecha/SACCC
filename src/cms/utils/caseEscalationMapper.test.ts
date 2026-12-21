// src/cms/case-escalation/utils/caseEscalationMapper.test.ts
//
// The mapping boundaries. The fixture below is the CAPTURED payload from
// `src/cms/mocks/caseEscalationCURL.sh` (GetCaseEscalationRuleById), not a shape
// invented here - a hand-written fixture would only confirm what the author already
// believed, which is how a wrong element type once made a column render empty.
import { describe, expect, it } from "vitest";
import type { CaseEscalationLevel } from "@/cms/types/caseEscalation";
import {
  groupCaseEscalationRules,
  hasActiveCaseEscalationAssignRule,
  hasCaseEscalationAssignRule,
  hasCaseEscalationDraftChanges,
  mapCaseEscalationDraftToPayload,
  mapCaseEscalationResponse,
  mapCaseEscalationRule,
  mapCaseEscalationToDraft,
  serializeCaseEscalationDraft
} from "./caseEscalationMapper";

const GROUP_ID = "bdc2be11-eb76-4159-b61a-8fbc6fbf82f8";
const TYPE_ID = "961a66be-1f90-4ce8-92c9-3de8ca65a21d";
const SUB_TYPE_ID = "fa8b029d-f225-4942-ad48-7af56b771269";
const TEMPLATE_ID = "02213556-7988-412b-99ef-5c664cab48d9";

/** Verbatim rows from the captured GetCaseEscalationRuleById response. */
const capturedRows = [
  {
    id: 19,
    groupId: GROUP_ID,
    orgId: "5c5a444c-1232-48ed-a1f7-298eb02b9c9c",
    typeId: TYPE_ID,
    sTypeId: SUB_TYPE_ID,
    level: 0,
    type: "assign",
    subject: "{{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
    to: ["nathamon.sawangpop@lotuss.com"],
    cc: ["sutthasinee.pongnumkul@lotuss.com"],
    bcc: [],
    sla: 30,
    msgId: TEMPLATE_ID,
    active: true,
    createdAt: "2026-12-09T03:31:13.052504Z",
    updatedAt: "2026-12-09T04:02:51.076956Z",
    createdBy: "apiwat.rod",
    updatedBy: "apiwat.rod"
  },
  {
    id: 20,
    groupId: GROUP_ID,
    typeId: TYPE_ID,
    sTypeId: SUB_TYPE_ID,
    level: 1,
    type: "escalate",
    subject: "Follow up + {{case.id}}",
    to: ["nathamon.sawangpop@lotuss.com"],
    cc: ["sutthasinee.pongnumkul@lotuss.com"],
    bcc: [],
    sla: 40,
    msgId: TEMPLATE_ID,
    active: true
  },
  {
    id: 21,
    groupId: GROUP_ID,
    typeId: TYPE_ID,
    sTypeId: SUB_TYPE_ID,
    level: 2,
    type: "escalate",
    subject: "Follow up + {{case.id}}",
    to: ["nathamon.sawangpop@lotuss.com"],
    cc: ["sutthasinee.pongnumkul@lotuss.com"],
    bcc: [],
    sla: 50,
    msgId: TEMPLATE_ID,
    active: false
  },
  {
    id: 22,
    groupId: GROUP_ID,
    typeId: TYPE_ID,
    sTypeId: SUB_TYPE_ID,
    level: 3,
    type: "escalate",
    subject: "Follow up + {{case.id}}",
    to: ["nathamon.sawangpop@lotuss.com"],
    cc: ["sutthasinee.pongnumkul@lotuss.com"],
    bcc: [],
    sla: 60,
    msgId: TEMPLATE_ID,
    active: true
  }
];

const draftFrom = (): CaseEscalationLevel[] =>
  mapCaseEscalationToDraft(mapCaseEscalationResponse(capturedRows));

describe("mapCaseEscalationRule", () => {
  it("maps a captured row, including the numeric rule id", () => {
    const rule = mapCaseEscalationRule(capturedRows[0]);
    expect(rule).toMatchObject({
      id: "19",
      groupId: GROUP_ID,
      typeId: TYPE_ID,
      sTypeId: SUB_TYPE_ID,
      level: 0,
      type: "assign",
      sla: 30,
      msgId: TEMPLATE_ID,
      active: true,
      updatedAt: "2026-12-09T04:02:51.076956Z",
      createdAt: "2026-12-09T03:31:13.052504Z"
    });
    expect(rule?.to).toEqual(["nathamon.sawangpop@lotuss.com"]);
    expect(rule?.cc).toEqual(["sutthasinee.pongnumkul@lotuss.com"]);
    expect(rule?.bcc).toEqual([]);
  });

  it("leaves updatedAt null when the server did not stamp it, so createdAt can be used", () => {
    const rule = mapCaseEscalationRule({
      ...capturedRows[0],
      updatedAt: null,
      updatedBy: "fix-script"
    });
    expect(rule?.updatedAt).toBeNull();
    expect(rule?.createdAt).toBe("2026-12-09T03:31:13.052504Z");
  });

  it("refuses a row with no groupId, since nothing group-level could identify it", () => {
    expect(mapCaseEscalationRule({ ...capturedRows[0], groupId: undefined })).toBeNull();
  });

  it("keeps an unsupported stored type rather than rewriting it", () => {
    const rule = mapCaseEscalationRule({ ...capturedRows[0], type: "notify" });
    expect(rule?.type).toBe("notify");
  });

  it("keeps an invalid stored address rather than silently dropping it", () => {
    const rule = mapCaseEscalationRule({ ...capturedRows[0], to: ["not-an-email"] });
    expect(rule?.to).toEqual(["not-an-email"]);
  });

  it("normalises a delimited string recipient list", () => {
    const rule = mapCaseEscalationRule({
      ...capturedRows[0],
      to: "a@example.com; b@example.com",
      cc: null
    });
    expect(rule?.to).toEqual(["a@example.com", "b@example.com"]);
    expect(rule?.cc).toEqual([]);
  });

  it("treats a missing SLA and template as null, not as zero", () => {
    const rule = mapCaseEscalationRule({
      ...capturedRows[0],
      sla: undefined,
      msgId: null
    });
    expect(rule?.sla).toBeNull();
    expect(rule?.msgId).toBeNull();
  });

  it("keeps SLA 0, which is a valid configuration", () => {
    expect(mapCaseEscalationRule({ ...capturedRows[0], sla: 0 })?.sla).toBe(0);
  });

  it("reads active strictly, so a stray string is not rendered as Active", () => {
    expect(mapCaseEscalationRule({ ...capturedRows[0], active: "true" })?.active).toBe(false);
  });
});

describe("mapCaseEscalationResponse", () => {
  it("maps every captured row", () => {
    expect(mapCaseEscalationResponse(capturedRows)).toHaveLength(4);
  });

  it("yields nothing for a non-array payload", () => {
    expect(mapCaseEscalationResponse(null)).toEqual([]);
    expect(mapCaseEscalationResponse([])).toEqual([]);
    expect(mapCaseEscalationResponse({ data: [] })).toEqual([]);
  });
});

describe("groupCaseEscalationRules", () => {
  it("collapses the flattened rows into ONE group keyed by groupId", () => {
    const groups = groupCaseEscalationRules(mapCaseEscalationResponse(capturedRows));
    expect(groups).toHaveLength(1);
    expect(groups[0].groupId).toBe(GROUP_ID);
    expect(groups[0].levels).toHaveLength(4);
  });

  it("separates rows that carry different groupIds", () => {
    const other = { ...capturedRows[0], id: 40, groupId: "other-group", level: 0 };
    const groups = groupCaseEscalationRules(
      mapCaseEscalationResponse([...capturedRows, other])
    );
    expect(groups.map(group => group.groupId)).toEqual([GROUP_ID, "other-group"]);
  });

  it("sorts each group's levels by level number", () => {
    const shuffled = [capturedRows[3], capturedRows[1], capturedRows[0], capturedRows[2]];
    const [group] = groupCaseEscalationRules(mapCaseEscalationResponse(shuffled));
    expect(group.levels.map(rule => rule.level)).toEqual([0, 1, 2, 3]);
  });
});

describe("mapCaseEscalationToDraft", () => {
  it("sorts by level and preserves every field", () => {
    const draft = draftFrom();
    expect(draft.map(level => level.level)).toEqual([0, 1, 2, 3]);
    expect(draft[0]).toEqual({
      level: 0,
      type: "assign",
      subject: "{{case.typeName}} + {{case.subTypeName}} + {{case.id}} + {{crm.name}}",
      to: ["nathamon.sawangpop@lotuss.com"],
      cc: ["sutthasinee.pongnumkul@lotuss.com"],
      bcc: [],
      sla: 30,
      msgId: TEMPLATE_ID,
      active: true
    });
    expect(draft[2].active).toBe(false);
  });

  it("does not renumber on read: a gap in stored data stays visible", () => {
    const gapped = [capturedRows[0], { ...capturedRows[3], level: 5 }];
    const draft = mapCaseEscalationToDraft(mapCaseEscalationResponse(gapped));
    expect(draft.map(level => level.level)).toEqual([0, 5]);
  });

  it("does not truncate a configuration above the frontend limit", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...capturedRows[0],
      id: 100 + index,
      level: index
    }));
    expect(mapCaseEscalationToDraft(mapCaseEscalationResponse(many))).toHaveLength(12);
  });
});

describe("mapCaseEscalationDraftToPayload", () => {
  const scope = { typeId: TYPE_ID, sTypeId: SUB_TYPE_ID };

  it("sends the complete levels array with sequential numbers from 0", () => {
    const payload = mapCaseEscalationDraftToPayload(scope, draftFrom());
    expect(payload.typeId).toBe(TYPE_ID);
    expect(payload.sTypeId).toBe(SUB_TYPE_ID);
    expect(payload.levels.map(level => level.level)).toEqual([0, 1, 2, 3]);
    expect(payload.levels.map(level => level.type)).toEqual([
      "assign",
      "escalate",
      "escalate",
      "escalate"
    ]);
  });

  it("sends exactly the nine fields the input type defines", () => {
    const [first] = mapCaseEscalationDraftToPayload(scope, draftFrom()).levels;
    expect(Object.keys(first).sort()).toEqual(
      ["active", "bcc", "cc", "level", "msgId", "sla", "subject", "to", "type"].sort()
    );
  });

  it("never sends groupId or a rule id", () => {
    const payload = mapCaseEscalationDraftToPayload(scope, draftFrom());
    expect(payload).not.toHaveProperty("groupId");
    for (const level of payload.levels) {
      expect(level).not.toHaveProperty("id");
      expect(level).not.toHaveProperty("groupId");
    }
  });

  it("always sends an SLA number, turning a cleared field into 0", () => {
    // The product reads "the admin left it empty" as "no delay", so the payload carries
    // 0 rather than omitting the field (which would leave the stored value untouched).
    const draft = draftFrom();
    const [first, second, third] = mapCaseEscalationDraftToPayload(scope, [
      { ...draft[0], sla: 0, msgId: null },
      { ...draft[1], sla: null },
      { ...draft[2], sla: 15, msgId: TEMPLATE_ID }
    ]).levels;

    expect(first.sla).toBe(0);
    // An unset `msgId` is OMITTED, not sent as null - but it is not a submittable
    // configuration: the server rejects such a save and the validator blocks it first
    // (`empty_msgId`). This test is about the mapper's shape.
    expect(first).not.toHaveProperty("msgId");
    expect(second.sla).toBe(0);
    expect(third.sla).toBe(15);
  });

  it("renumbers by draft order, so a removed level is simply absent", () => {
    const draft = draftFrom();
    // Remove level 1 from the draft: what was level 3 becomes level 2.
    const withoutSecond = [draft[0], draft[2], draft[3]];
    const payload = mapCaseEscalationDraftToPayload(scope, withoutSecond);
    expect(payload.levels.map(level => level.level)).toEqual([0, 1, 2]);
    expect(payload.levels.map(level => level.sla)).toEqual([30, 50, 60]);
  });

  it("preserves each rule's active flag independently", () => {
    const draft = draftFrom();
    const payload = mapCaseEscalationDraftToPayload(scope, [
      { ...draft[0], active: false },
      { ...draft[1], active: true },
      { ...draft[2], active: false }
    ]);
    expect(payload.levels.map(level => level.active)).toEqual([false, true, false]);
  });

  it("keeps placeholder tokens in the subject verbatim", () => {
    const [first] = mapCaseEscalationDraftToPayload(scope, draftFrom()).levels;
    expect(first.subject).toContain("{{case.id}}");
  });
});

describe("hasCaseEscalationAssignRule", () => {
  it("counts an INACTIVE assign rule as satisfying the requirement", () => {
    const draft = draftFrom();
    const withInactiveAssign = [{ ...draft[0], active: false }, draft[1]];
    expect(hasCaseEscalationAssignRule(withInactiveAssign)).toBe(true);
  });

  it("is false when every rule escalates", () => {
    expect(
      hasCaseEscalationAssignRule([
        { ...draftFrom()[1], type: "escalate" },
        { ...draftFrom()[2], type: "escalate" }
      ])
    ).toBe(false);
  });

  it("reports no ACTIVE assign separately, which is the warning case", () => {
    const draft = draftFrom();
    const inactiveAssign = [{ ...draft[0], active: false }, { ...draft[1], active: true }];
    expect(hasCaseEscalationAssignRule(inactiveAssign)).toBe(true);
    expect(hasActiveCaseEscalationAssignRule(inactiveAssign)).toBe(false);
  });
});

describe("hasCaseEscalationDraftChanges", () => {
  it("is false for an untouched draft", () => {
    const draft = draftFrom();
    expect(hasCaseEscalationDraftChanges(draft, draftFrom())).toBe(false);
  });

  it("detects a subject edit", () => {
    const original = draftFrom();
    const edited = original.map((level, index) =>
      index === 0 ? { ...level, subject: "changed" } : level
    );
    expect(hasCaseEscalationDraftChanges(edited, original)).toBe(true);
  });

  it("detects an active-flag flip", () => {
    const original = draftFrom();
    const edited = original.map((level, index) =>
      index === 1 ? { ...level, active: false } : level
    );
    expect(hasCaseEscalationDraftChanges(edited, original)).toBe(true);
  });

  it("ignores a difference the payload would not express", () => {
    const original = draftFrom();
    // A stale level number is overwritten from draft order when the payload is
    // built, so it cannot constitute an unsaved change.
    const renumberedButEqual = original.map((level, index) => ({ ...level, level: index + 100 }));
    expect(serializeCaseEscalationDraft(renumberedButEqual)).toBe(
      serializeCaseEscalationDraft(original)
    );
    expect(hasCaseEscalationDraftChanges(renumberedButEqual, original)).toBe(false);
  });
});
