import { describe, expect, it } from "vitest";
import type { Area } from "@/cms/store/api/area";
import type { Store } from "@/cms/types/store";
import {
  SERVICE_CENTER_STORE_QUERY_LENGTH,
  STORE_PREVIEW_AGM_FIELDS,
  STORE_PREVIEW_FIELD_LABEL_KEYS,
  STORE_PREVIEW_SFC_FIELDS,
  buildServiceCenterStoreQuery,
  resolveServiceCenterStorePreview
} from "./serviceCenterStorePreview";

const area = (overrides: Partial<Area> = {}): Area => ({
  id: "area-1",
  orgId: "org-1",
  countryId: "TH",
  provId: "10",
  distId: "1001",
  districtEn: "Phra Nakhon",
  districtTh: "พระนคร",
  districtActive: true,
  provinceEn: "Bangkok",
  provinceTh: "กรุงเทพมหานคร",
  provinceActive: true,
  countryEn: "Thailand",
  countryTh: "ประเทศไทย",
  countryActive: true,
  ...overrides
});

const store = (overrides: Partial<Store> = {}): Store => ({
  id: "store-1",
  storeId: "store-1",
  orgId: "org-1",
  en: "Store One",
  th: "ร้านหนึ่ง",
  active: true,
  discount: 0,
  countryId: "TH",
  provId: "10",
  distId: "1001",
  createdAt: "",
  updatedAt: "",
  createdBy: "",
  updatedBy: "",
  ...overrides
});

describe("buildServiceCenterStoreQuery", () => {
  it("builds a bounded active query from the area triad", () => {
    expect(buildServiceCenterStoreQuery(area())).toEqual({
      start: 0,
      length: SERVICE_CENTER_STORE_QUERY_LENGTH,
      countryId: "TH",
      provId: "10",
      distId: "1001",
      active: true
    });
  });

  it("returns null when any area id is missing or blank", () => {
    expect(buildServiceCenterStoreQuery(null)).toBeNull();
    expect(buildServiceCenterStoreQuery(undefined)).toBeNull();
    expect(buildServiceCenterStoreQuery(area({ countryId: "" }))).toBeNull();
    expect(buildServiceCenterStoreQuery(area({ provId: "   " }))).toBeNull();
    expect(buildServiceCenterStoreQuery(area({ distId: "" }))).toBeNull();
  });

  it("trims the area ids before sending them", () => {
    expect(buildServiceCenterStoreQuery(area({ countryId: " TH ", provId: " 10 ", distId: " 1001 " }))).toMatchObject({
      countryId: "TH",
      provId: "10",
      distId: "1001"
    });
  });
});

describe("resolveServiceCenterStorePreview", () => {
  it("maps REST-array rows and filters out inactive or other-area stores", () => {
    const matching = store({
      id: "store-a",
      storeTel: " 02-111 ",
      tel2: "02-222",
      sfc: "SFC Person",
      sfcAssignment: "SFC - Bangkok 1 - 1",
      sfcTel: "081-111-1111",
      sfcMail: "sfc@lotuss.com",
      agmName: "AGM Person",
      agmNo: "Hyper AGM-01",
      agmZone: "Hyper Area General Manager 01",
      agmMail: "agm@lotuss.com"
    });
    const result = resolveServiceCenterStorePreview({
      area: area(),
      payload: [
        matching,
        store({ id: "store-inactive", active: false }),
        store({ id: "store-other-province", provId: "20" }),
        store({ id: "store-other-district", distId: "1002" })
      ],
      isError: false,
      error: null,
      language: "en"
    });

    expect(result).toEqual({
      status: "ready",
      cards: [
        {
          id: "store-a",
          name: "Store One",
          phoneNumbers: [
            { key: "storeTel", value: "02-111" },
            { key: "tel2", value: "02-222" }
          ],
          sfc: [
            { key: "sfc", value: "SFC Person" },
            { key: "sfcAssignment", value: "SFC - Bangkok 1 - 1" },
            { key: "sfcTel", value: "081-111-1111" },
            { key: "sfcMail", value: "sfc@lotuss.com" }
          ],
          agm: [
            { key: "agmName", value: "AGM Person" },
            { key: "agmNo", value: "Hyper AGM-01" },
            { key: "agmZone", value: "Hyper Area General Manager 01" },
            { key: "agmMail", value: "agm@lotuss.com" }
          ]
        }
      ]
    });
  });

  it("accepts a GraphQL success envelope", () => {
    const result = resolveServiceCenterStorePreview({
      area: area(),
      payload: {
        status: "0",
        msg: "Success",
        data: [store({ id: "store-a", storeTel: "02-111" })]
      },
      isError: false,
      error: null,
      language: "en"
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.cards).toHaveLength(1);
      expect(result.cards[0].phoneNumbers).toEqual([{ key: "storeTel", value: "02-111" }]);
    }
  });

  it("preserves multiple active stores in response order", () => {
    const result = resolveServiceCenterStorePreview({
      area: area(),
      payload: [store({ id: "b", en: "B" }), store({ id: "a", en: "A" })],
      isError: false,
      error: null,
      language: "en"
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.cards.map(card => card.id)).toEqual(["b", "a"]);
    }
  });

  it("uses Thai name when language is th and falls back to the other name/store code", () => {
    const thai = resolveServiceCenterStorePreview({
      area: area(),
      payload: [store({ id: "a", en: "EN Name", th: "ชื่อไทย" })],
      isError: false,
      error: null,
      language: "th"
    });
    expect(thai.status).toBe("ready");
    if (thai.status === "ready") {
      expect(thai.cards[0].name).toBe("ชื่อไทย");
    }

    const fallback = resolveServiceCenterStorePreview({
      area: area(),
      payload: [store({ id: "b", en: "", th: "", storeCode: "5001" })],
      isError: false,
      error: null,
      language: "en"
    });
    expect(fallback.status).toBe("ready");
    if (fallback.status === "ready") {
      expect(fallback.cards[0].name).toBe("5001");
    }
  });

  it("dedupes identical phone numbers and drops blank values", () => {
    const result = resolveServiceCenterStorePreview({
      area: area(),
      payload: [store({ storeTel: " 02-111 ", tel2: "02-111" })],
      isError: false,
      error: null,
      language: "en"
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.cards[0].phoneNumbers).toEqual([{ key: "storeTel", value: "02-111" }]);
    }

    const onlySecond = resolveServiceCenterStorePreview({
      area: area(),
      payload: [store({ storeTel: "   ", tel2: "02-222" })],
      isError: false,
      error: null,
      language: "en"
    });
    expect(onlySecond.status).toBe("ready");
    if (onlySecond.status === "ready") {
      expect(onlySecond.cards[0].phoneNumbers).toEqual([{ key: "tel2", value: "02-222" }]);
    }
  });

  it("omits missing fields and keeps stored SFC values such as 'Not in scope'", () => {
    const result = resolveServiceCenterStorePreview({
      area: area(),
      payload: [
        store({
          sfc: "Not in scope",
          sfcAssignment: "Not in scope",
          agmName: "",
          agmNo: "   "
        })
      ],
      isError: false,
      error: null,
      language: "en"
    });

    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.cards[0].sfc).toEqual([
        { key: "sfc", value: "Not in scope" },
        { key: "sfcAssignment", value: "Not in scope" }
      ]);
      expect(result.cards[0].agm).toEqual([]);
      expect(result.cards[0].phoneNumbers).toEqual([]);
    }
  });

  it("returns hidden for empty, absent, inactive-only or mismatched payloads", () => {
    const cases = [
      { payload: [] as Store[] },
      { payload: { status: "0", msg: "Success", data: [] as Store[] } },
      { payload: { status: "0", msg: "Success", data: null } },
      { payload: undefined },
      { payload: [store({ active: false })] },
      { payload: [store({ countryId: "TH", provId: "10", distId: "9999" })] }
    ];
    for (const testCase of cases) {
      expect(
        resolveServiceCenterStorePreview({
          area: area(),
          payload: testCase.payload,
          isError: false,
          error: null,
          language: "en"
        })
      ).toEqual({ status: "hidden" });
    }
  });

  it("returns hidden when area is absent or incomplete", () => {
    expect(
      resolveServiceCenterStorePreview({
        area: null,
        payload: [store()],
        isError: false,
        error: null,
        language: "en"
      })
    ).toEqual({ status: "hidden" });
    expect(
      resolveServiceCenterStorePreview({
        area: area({ distId: "" }),
        payload: [store()],
        isError: false,
        error: null,
        language: "en"
      })
    ).toEqual({ status: "hidden" });
  });

  it("returns hidden for real errors and failure envelopes (no error UI)", () => {
    expect(
      resolveServiceCenterStorePreview({
        area: area(),
        payload: [store()],
        isError: true,
        error: new Error("401"),
        language: "en"
      })
    ).toEqual({ status: "hidden" });

    for (const status of ["-1", "401", 401, 500, false]) {
      expect(
        resolveServiceCenterStorePreview({
          area: area(),
          payload: { status, msg: "Failure", desc: "Unauthorized", data: null },
          isError: false,
          error: null,
          language: "en"
        })
      ).toEqual({ status: "hidden" });
    }

    expect(
      resolveServiceCenterStorePreview({
        area: area(),
        payload: { status: "0", msg: "Success", data: [store()] },
        isError: true,
        error: new Error("network"),
        language: "en"
      })
    ).toEqual({ status: "hidden" });
  });

  it("defines an i18n label key for every exported field key", () => {
    for (const key of ["storeTel", "tel2", ...STORE_PREVIEW_SFC_FIELDS, ...STORE_PREVIEW_AGM_FIELDS]) {
      expect(STORE_PREVIEW_FIELD_LABEL_KEYS[key as keyof typeof STORE_PREVIEW_FIELD_LABEL_KEYS]).toMatch(
        /^case\.display\.service_center_store_preview\./
      );
    }
  });
});
