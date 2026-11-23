// Regression guard for the "cancelled officer's chip never clears" bug.
//
// The manifest of the fix: the chips read the LIVE `unitLists`, and the empty /
// absent forms of it are normalised to `[]` so the last cancelled officer leaves
// the screen instead of living on in a copy until a page reload.
import { describe, expect, it } from "vitest";
import type { CaseSop, CaseSopUnit } from "@/cms/types/dispatch";
import {
  assignedUnitsSignature,
  joinAssignedUnits,
  readAssignedUnits
} from "./assignedUnits";

const unit = (unitId: string, username = `user-${unitId}`): CaseSopUnit => ({
  unitId,
  username,
  firstName: "First",
  lastName: "Last",
  createdBy: "dispatcher",
  statusId: "S002"
});

/** Only the fields the chips read are meaningful here. */
const sop = (caseId: string) => ({ caseId } as CaseSop);

describe("readAssignedUnits", () => {
  it("returns the rows when the SOP carries them", () => {
    const units = [unit("U1"), unit("U2")];

    expect(readAssignedUnits(units)).toEqual(units);
  });

  it.each([
    ["undefined (field omitted by the BFF)", undefined],
    ["null (field present but empty)", null],
    ["a non-array payload", { unitId: "U1" }],
    ["an empty array", []]
  ])("returns [] for %s", (_label, payload) => {
    expect(readAssignedUnits(payload)).toEqual([]);
  });

  it("drops rows that do not name a unit", () => {
    const rows = [unit("U1"), { username: "nameless" }, null, unit(" ")];

    expect(readAssignedUnits(rows)).toEqual([unit("U1")]);
  });
});

describe("joinAssignedUnits", () => {
  it("keeps the live list order and pairs each unit with its own SOP", () => {
    const units = [unit("U1"), unit("U2")];
    const joined = joinAssignedUnits(units, { U1: sop("C1"), U2: sop("C2") });

    expect(joined.map((item) => item.unit.unitId)).toEqual(["U1", "U2"]);
    expect(joined[0].Sop.caseId).toBe("C1");
  });

  it("does NOT resurrect a cancelled unit whose per-unit SOP is still cached", () => {
    // The regression: U1 was cancelled, so it is gone from unitLists, but its
    // per-unit SOP is still in the map that is fetched separately.
    const remaining = [unit("U2")];

    const joined = joinAssignedUnits(remaining, { U1: sop("C1"), U2: sop("C2") });

    expect(joined.map((item) => item.unit.unitId)).toEqual(["U2"]);
  });

  it("leaves out a unit whose SOP has not arrived yet", () => {
    const joined = joinAssignedUnits([unit("U1"), unit("U2")], { U2: sop("C2") });

    expect(joined.map((item) => item.unit.unitId)).toEqual(["U2"]);
  });

  it("renders nothing once the last officer has left", () => {
    expect(joinAssignedUnits([], { U1: sop("C1") })).toEqual([]);
  });
});

describe("assignedUnitsSignature", () => {
  it("changes when a unit leaves the list, which is what invalidates in-flight work", () => {
    expect(assignedUnitsSignature([unit("U1"), unit("U2")])).not.toBe(
      assignedUnitsSignature([unit("U1")])
    );
  });

  it("is stable for the same membership", () => {
    expect(assignedUnitsSignature([unit("U1")])).toBe(assignedUnitsSignature([unit("U1", "other")]));
  });
});
