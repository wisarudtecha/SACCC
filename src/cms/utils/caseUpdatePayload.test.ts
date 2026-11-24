// Guards the case-update body contract: assignmentType / assignmentMode are read
// from the SOP payload for display and must never travel back on a save.
import { describe, expect, test } from "vitest";
import {
  DISPLAY_ONLY_CASE_FIELDS,
  stripDisplayOnlyCaseFields,
} from "./caseUpdatePayload";

describe("stripDisplayOnlyCaseFields", () => {
  test("removes assignmentType and assignmentMode", () => {
    const record = {
      caseId: "D261102-00005",
      caseDetail: "detail",
      assignmentType: "auto",
      assignmentMode: "pic",
    };

    const body = stripDisplayOnlyCaseFields(record);

    expect(body).not.toHaveProperty("assignmentType");
    expect(body).not.toHaveProperty("assignmentMode");
  });

  test("keeps every writable field, values and types untouched", () => {
    const record = {
      caseId: "D261102-00005",
      caseDetail: "detail",
      priority: 7,
      scheduleFlag: false,
      attachments: [{ attId: "a1" }],
      assignmentType: "auto",
    };

    const body = stripDisplayOnlyCaseFields(record);

    expect(body).toEqual({
      caseId: "D261102-00005",
      caseDetail: "detail",
      priority: 7,
      scheduleFlag: false,
      attachments: [{ attId: "a1" }],
    });
  });

  test("does not mutate the record it was given", () => {
    // `sopData.data` is the query cache: deleting from it in place would blank the
    // field out of the screen being edited.
    const record = { caseId: "D261102-00005", assignmentType: "auto" };

    stripDisplayOnlyCaseFields(record);

    expect(record).toHaveProperty("assignmentType", "auto");
  });

  test("treats a missing record as an empty body", () => {
    expect(stripDisplayOnlyCaseFields(null)).toEqual({});
    expect(stripDisplayOnlyCaseFields(undefined)).toEqual({});
  });

  test("only strips top-level keys - a same-named form answer survives", () => {
    const record = {
      caseId: "D261102-00005",
      formData: { formFieldJson: [{ label: "assignmentType", value: "auto" }] },
    };

    const body = stripDisplayOnlyCaseFields(record);

    expect(body.formData).toEqual({ formFieldJson: [{ label: "assignmentType", value: "auto" }] });
  });

  test("names exactly the two fields, so the GraphQL omit list cannot drift", () => {
    expect([...DISPLAY_ONLY_CASE_FIELDS]).toEqual(["assignmentType", "assignmentMode"]);
  });
});
