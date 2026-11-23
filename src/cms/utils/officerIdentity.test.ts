import { describe, expect, it } from "vitest";
import { resolveOfficerLabel } from "./officerIdentity";

describe("resolveOfficerLabel", () => {
  it("puts the person first and the unit id in parentheses", () => {
    expect(
      resolveOfficerLabel({ personName: "สมชาย ใจดี", unitName: "First Responder-0986", unitId: "UNIT-0986" })
    ).toEqual({ label: "สมชาย ใจดี (UNIT-0986)", primary: "สมชาย ใจดี", secondary: "UNIT-0986" });
  });

  it("falls back to the unit name when no user lookup resolved a person", () => {
    expect(resolveOfficerLabel({ unitName: "First Responder-0986", unitId: "UNIT-0986" })).toEqual({
      label: "First Responder-0986 (UNIT-0986)",
      primary: "First Responder-0986",
      secondary: "UNIT-0986"
    });
  });

  it("falls back to the username before the unit id", () => {
    expect(resolveOfficerLabel({ username: "first_responder_0986", unitId: "UNIT-0986" }).label).toBe(
      "first_responder_0986 (UNIT-0986)"
    );
  });

  it("returns the unit id alone when it is the only identity there is", () => {
    expect(resolveOfficerLabel({ unitId: "UNIT-0986" })).toEqual({
      label: "UNIT-0986",
      primary: "UNIT-0986",
      secondary: undefined
    });
  });

  it("does not repeat the id when it is already the label", () => {
    expect(resolveOfficerLabel({ personName: "UNIT-0986", unitId: "UNIT-0986" }).label).toBe("UNIT-0986");
  });

  it("omits the parentheses when there is no unit id", () => {
    expect(resolveOfficerLabel({ personName: "สมชาย ใจดี" })).toEqual({
      label: "สมชาย ใจดี",
      primary: "สมชาย ใจดี",
      secondary: undefined
    });
  });

  it("trims whitespace and ignores blank fields", () => {
    expect(
      resolveOfficerLabel({ personName: "  สมชาย ใจดี  ", unitName: "   ", username: "", unitId: " UNIT-0986 " })
    ).toEqual({ label: "สมชาย ใจดี (UNIT-0986)", primary: "สมชาย ใจดี", secondary: "UNIT-0986" });
  });

  it("never renders an empty label", () => {
    expect(resolveOfficerLabel({})).toEqual({ label: "-", primary: "-", secondary: undefined });
  });

  it("keeps `primary` free of the id so avatar initials stay the person's", () => {
    const identity = resolveOfficerLabel({ personName: "สมชาย ใจดี", unitId: "UNIT-0986" });

    expect(identity.label).toContain("UNIT-0986");
    expect(identity.primary).not.toContain("UNIT-0986");
  });
});
