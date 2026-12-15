// src/cms/case-escalation/utils/caseEscalationScope.test.ts
//
// The pair rules. They matter because a wrong pair does not fail loudly: Save
// identifies the group by `typeId + sTypeId`, so an inconsistent pair would write a
// configuration against a combination the product does not have.
import { describe, expect, it } from "vitest";
import type { CaseTypeSubType } from "@/cms/types/case";
import {
  applyCaseEscalationScopeChange,
  buildCaseEscalationScopeIndex,
  isCaseEscalationScopeComplete,
  matchesCaseEscalationScope,
  readCaseEscalationSubTypeIds,
  readCaseEscalationSubTypeName,
  readCaseEscalationTypeName
} from "./caseEscalationScope";

const row = (
  typeId: string,
  en: string,
  th: string,
  sTypeId: string,
  subTypeEn: string,
  subTypeTh: string
): CaseTypeSubType =>
  ({
    typeId,
    en,
    th,
    sTypeId,
    subTypeEn,
    subTypeTh,
    sTypeCode: subTypeEn,
    orgId: "org",
    active: true,
    subTypeActive: true,
    wfId: "",
    caseSla: "0",
    priority: 1,
    userSkillList: [],
    unitPropLists: []
  }) as CaseTypeSubType;

const rows = [
  row("type-1", "Incident", "เหตุขัดข้อง", "sub-1", "Network Outage", "เน็ตล่ม"),
  row("type-1", "Incident", "เหตุขัดข้อง", "sub-2", "Power Outage", "ไฟดับ"),
  row("type-2", "Service Request", "คำขอบริการ", "sub-3", "New Installation", "ติดตั้งใหม่")
];

const index = buildCaseEscalationScopeIndex(rows);

describe("names", () => {
  it("reads the name in the active language", () => {
    expect(readCaseEscalationTypeName(index, "type-1", false)).toBe("Incident");
    expect(readCaseEscalationTypeName(index, "type-1", true)).toBe("เหตุขัดข้อง");
    expect(readCaseEscalationSubTypeName(index, "sub-3", false)).toBe("New Installation");
    expect(readCaseEscalationSubTypeName(index, "sub-3", true)).toBe("ติดตั้งใหม่");
  });

  it("falls back to the id for a type the list no longer carries", () => {
    // A deactivated type can still have a stored configuration.
    expect(readCaseEscalationTypeName(index, "type-gone", false)).toBe("type-gone");
    expect(readCaseEscalationSubTypeName(index, "sub-gone", true)).toBe("sub-gone");
  });

  it("falls back across languages when one name is blank", () => {
    const partial = buildCaseEscalationScopeIndex([row("t", "Only English", "", "s", "Sub EN", "")]);
    expect(readCaseEscalationTypeName(partial, "t", true)).toBe("Only English");
    expect(readCaseEscalationSubTypeName(partial, "s", true)).toBe("Sub EN");
  });
});

describe("sub-type list", () => {
  it("returns only the children of the chosen type", () => {
    expect(readCaseEscalationSubTypeIds(index, "type-1")).toEqual(["sub-1", "sub-2"]);
    expect(readCaseEscalationSubTypeIds(index, "type-2")).toEqual(["sub-3"]);
  });

  it("returns every sub-type when no type is chosen, because they are picked independently", () => {
    expect(readCaseEscalationSubTypeIds(index, "")).toEqual(["sub-1", "sub-2", "sub-3"]);
  });
});

describe("applyCaseEscalationScopeChange", () => {
  it("keeps a sub-type that belongs to the newly chosen type", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "sub-1" },
      { typeId: "type-1" },
      index
    );
    expect(next).toEqual({ typeId: "type-1", sTypeId: "sub-1" });
  });

  it("clears the sub-type when it does not belong to the newly chosen type", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "sub-1" },
      { typeId: "type-2" },
      index
    );
    expect(next).toEqual({ typeId: "type-2", sTypeId: "" });
  });

  it("leaves the sub-type alone when the type is unchanged and the child is still valid", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-2", sTypeId: "" },
      { typeId: "type-2" },
      index
    );
    expect(next).toEqual({ typeId: "type-2", sTypeId: "" });
  });

  it("fills the type in when a sub-type is chosen first", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "", sTypeId: "" },
      { sTypeId: "sub-3" },
      index
    );
    expect(next).toEqual({ typeId: "type-2", sTypeId: "sub-3" });
  });

  it("moves the type to the child's real parent when they disagree", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "" },
      { sTypeId: "sub-3" },
      index
    );
    expect(next).toEqual({ typeId: "type-2", sTypeId: "sub-3" });
  });

  it("clears both when the type is cleared", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "sub-1" },
      { typeId: "" },
      index
    );
    expect(next).toEqual({ typeId: "", sTypeId: "" });
  });

  it("keeps the type when the sub-type is cleared", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "sub-1" },
      { sTypeId: "" },
      index
    );
    expect(next).toEqual({ typeId: "type-1", sTypeId: "" });
  });

  it("does not invent a parent for a sub-type the index does not carry", () => {
    const next = applyCaseEscalationScopeChange(
      { typeId: "type-1", sTypeId: "" },
      { sTypeId: "sub-gone" },
      index
    );
    expect(next).toEqual({ typeId: "type-1", sTypeId: "sub-gone" });
  });
});

describe("completeness and filtering", () => {
  it("needs both halves for Save", () => {
    expect(isCaseEscalationScopeComplete({ typeId: "type-1", sTypeId: "sub-1" })).toBe(true);
    expect(isCaseEscalationScopeComplete({ typeId: "type-1", sTypeId: "" })).toBe(false);
    expect(isCaseEscalationScopeComplete({ typeId: "", sTypeId: "sub-1" })).toBe(false);
  });

  it("treats an empty side as a wildcard, which is what makes the filters optional", () => {
    const all = { typeId: "", sTypeId: "" };
    const incident = { typeId: "type-1", sTypeId: "" };
    const pair = { typeId: "type-1", sTypeId: "sub-2" };

    expect(matchesCaseEscalationScope({ typeId: "type-2", sTypeId: "sub-3" }, all)).toBe(true);
    expect(matchesCaseEscalationScope({ typeId: "type-1", sTypeId: "sub-1" }, incident)).toBe(true);
    expect(matchesCaseEscalationScope({ typeId: "type-2", sTypeId: "sub-3" }, incident)).toBe(false);
    expect(matchesCaseEscalationScope({ typeId: "type-1", sTypeId: "sub-2" }, pair)).toBe(true);
    expect(matchesCaseEscalationScope({ typeId: "type-1", sTypeId: "sub-1" }, pair)).toBe(false);
  });
});
