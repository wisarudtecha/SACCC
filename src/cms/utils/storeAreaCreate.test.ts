// The Area create dialog's pure half: what the Store form may create, what it demands, and what
// it sends. Kept React-free so every branch is provable here.
//
// The rules pinned below are the ones that are invisible when wrong:
// - a district cannot be created without a province, and a province without a country (the dialog
//   walks down a level after each parent it creates);
// - the required set is the same five fields Area Management marks `required` - a dialog that
//   demanded less would create records the Area Management form itself would refuse;
// - the payload carries `nameSpace: ""` (every `*CreateData` type declares it required) and OMITS
//   `coordinates` (nothing was drawn, so there is nothing to clear);
// - the packed district key is the one the option list builds, because that string is what the
//   store form selects after the record is created.
import { describe, expect, it } from "vitest";
import type { AreaCountryTree } from "@/cms/types/area";
import {
  changeStoreAreaLevel,
  emptyStoreAreaDraft,
  isStoreAreaCodeTooLong,
  STORE_AREA_CODE_MAX_LENGTH,
  STORE_AREA_LEVELS,
  toStoreAreaCreateRequest,
  validateStoreAreaDraft,
  type StoreAreaDraft
} from "./storeAreaCreate";
import { buildStoreCountryOptions, buildStoreProvinceOptions } from "./storeAreaOptions";
import { storeDistrictValue } from "./storeDistrictOptions";

const draft = (overrides: Partial<StoreAreaDraft> = {}): StoreAreaDraft => ({
  ...emptyStoreAreaDraft("district", { countryId: "CT", provId: "PV" }),
  code: "DT",
  en: "District EN",
  th: "District TH",
  ...overrides
});

const tree = (overrides: Partial<AreaCountryTree> = {}): AreaCountryTree => ({
  id: 1,
  countryId: "CT",
  en: "Central",
  th: "กลาง",
  active: true,
  provinces: [
    {
      id: 2,
      provId: "PV",
      en: "Bangkok",
      th: "กรุงเทพ",
      active: true,
      districts: []
    }
  ],
  ...overrides
});

describe("emptyStoreAreaDraft", () => {
  it("carries the parent selection it was opened with", () => {
    expect(emptyStoreAreaDraft("district", { countryId: "CT", provId: "PV" })).toEqual({
      level: "district",
      countryId: "CT",
      provId: "PV",
      code: "",
      en: "",
      th: "",
      active: true
    });
  });

  it("starts empty when no parent is given", () => {
    expect(emptyStoreAreaDraft("country")).toMatchObject({ countryId: "", provId: "", code: "" });
  });
});

describe("changeStoreAreaLevel", () => {
  it("clears the record's own values but keeps the parent selection", () => {
    const changed = changeStoreAreaLevel(draft(), "province");

    // The country must survive: the admin is creating the province BECAUSE it was missing, and
    // losing the country would lose the reason they opened the dialog.
    expect(changed).toMatchObject({ level: "province", countryId: "CT", provId: "PV", code: "", en: "", th: "" });
  });
});

describe("validateStoreAreaDraft", () => {
  it("accepts a complete draft on every level", () => {
    for (const level of STORE_AREA_LEVELS) {
      expect(validateStoreAreaDraft(draft({ level }))).toEqual([]);
    }
  });

  it("demands the country on the province and district levels only", () => {
    expect(validateStoreAreaDraft(draft({ level: "country", countryId: "" }))).toEqual([]);
    expect(validateStoreAreaDraft(draft({ level: "province", countryId: "  " }))).toEqual(["countryId"]);
    expect(validateStoreAreaDraft(draft({ level: "district", countryId: "" }))).toEqual(["countryId"]);
  });

  it("demands the province on the district level only", () => {
    expect(validateStoreAreaDraft(draft({ level: "province", provId: "" }))).toEqual([]);
    expect(validateStoreAreaDraft(draft({ level: "district", provId: "" }))).toEqual(["provId"]);
  });

  it("demands code, Thai name and English name on every level", () => {
    expect(validateStoreAreaDraft(draft({ code: " ", en: "", th: "" }))).toEqual(["code", "en", "th"]);
  });
});

describe("toStoreAreaCreateRequest", () => {  it("builds the country body from the code field", () => {
    const request = toStoreAreaCreateRequest(
      draft({ level: "country", code: " CT ", en: " Central ", th: " กลาง " })
    );

    expect(request).toEqual({
      level: "country",
      data: {
        active: true,
        countryId: "CT",
        en: "Central",
        nameSpace: "",
        th: "กลาง",
        // Omitting is the documented "nothing drawn, nothing to clear" value - see
        // toCoordinatesPayload. A create must not send an empty array, which means "clear".
        coordinates: undefined
      }
    });
  });

  it("builds the province body with its country", () => {
    const request = toStoreAreaCreateRequest(draft({ level: "province", code: "PV" }));

    expect(request).toMatchObject({
      level: "province",
      data: { countryId: "CT", provId: "PV", nameSpace: "", active: true }
    });
  });

  it("builds the district body with both parents", () => {
    const request = toStoreAreaCreateRequest(draft({ active: false }));

    expect(request).toMatchObject({
      level: "district",
      data: { countryId: "CT", provId: "PV", distId: "DT", active: false }
    });
  });

  it("produces a district key the option list recognises", () => {
    const request = toStoreAreaCreateRequest(draft());

    expect(request.level).toBe("district");

    if (request.level !== "district") {
      throw new Error("expected a district request");
    }

    // The store form selects this exact string, so it has to be the option list's own key.
    expect(storeDistrictValue(request.data.countryId, request.data.provId, request.data.distId))
      .toBe("CT|PV|DT");
  });
});

// MEASURED against staging: every one of the three code columns is `character varying(10)`, and a
// longer value is rejected with a bare "Failure" whose only readable text is the raw SQL error.
// The dialog stops the admin at that limit instead of letting the database answer.
describe("business code length", () => {
  it("is 10, the width of the column at the BFF", () => {
    expect(STORE_AREA_CODE_MAX_LENGTH).toBe(10);
  });

  it("accepts a code at the limit and rejects one past it, on every level", () => {
    for (const level of STORE_AREA_LEVELS) {
      expect(isStoreAreaCodeTooLong(draft({ level, code: "A".repeat(10) }))).toBe(false);
      expect(isStoreAreaCodeTooLong(draft({ level, code: "A".repeat(11) }))).toBe(true);
    }
  });

  it("counts the trimmed code, so trailing spaces cannot fail a save that looks short", () => {
    expect(isStoreAreaCodeTooLong(draft({ code: "ABCDEFGHIJ   " }))).toBe(false);
  });

  it("leaves an empty code to the required check, not to this one", () => {
    // Two complaints about one empty field would send the admin to two different fixes.
    expect(isStoreAreaCodeTooLong(draft({ code: "" }))).toBe(false);
  });
});

describe("buildStoreCountryOptions", () => {  it("offers active countries in the active language", () => {
    expect(buildStoreCountryOptions([tree()], "en")).toEqual([
      { value: "CT", label: "Central (กลาง)", countryId: "CT" }
    ]);
    expect(buildStoreCountryOptions([tree()], "th")).toEqual([
      { value: "CT", label: "กลาง (Central)", countryId: "CT" }
    ]);
  });

  it("skips only a country that is explicitly inactive", () => {
    expect(buildStoreCountryOptions([tree({ active: false })], "en")).toEqual([]);
    // An absent flag is not an inactive record - a payload that omits it must not empty the picker.
    expect(buildStoreCountryOptions([tree({ active: undefined })], "en")).toHaveLength(1);
  });

  it("never renders an empty parenthesis when one name is missing", () => {
    expect(buildStoreCountryOptions([tree({ th: "  " })], "th")).toEqual([
      { value: "CT", label: "Central", countryId: "CT" }
    ]);
  });
});

describe("buildStoreProvinceOptions", () => {
  it("carries the country each province belongs to", () => {
    expect(buildStoreProvinceOptions([tree()], "en")).toEqual([
      { value: "PV", label: "Bangkok (กรุงเทพ)", countryId: "CT" }
    ]);
  });

  it("drops provinces that are inactive, and provinces of an inactive country", () => {
    const inactiveProvince = tree();
    inactiveProvince.provinces[0].active = false;

    expect(buildStoreProvinceOptions([inactiveProvince], "en")).toEqual([]);
    expect(buildStoreProvinceOptions([tree({ active: false })], "en")).toEqual([]);
  });

  it("tolerates a country whose province list is absent", () => {
    expect(buildStoreProvinceOptions([tree({ provinces: undefined as unknown as [] })], "en")).toEqual([]);
  });
});
