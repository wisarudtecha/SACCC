import { describe, expect, it } from "vitest";
import type { Store } from "@/cms/types/store";
import {
  emptyStoreAreaSelection,
  findStoreFormTabForField,
  fromStoreFormDraft,
  resolveStoreFieldAccess,
  selectStoreCountry,
  selectStoreDistrict,
  selectStoreProvince,
  STORE_FORM_FIELDS,
  STORE_FORM_SECTIONS,
  STORE_FORM_TABS,
  toStoreFormDraft,
  validateStoreFormDraft,
  type StoreFormAreaSelection
} from "./storeFormFields";

const SELECTION: StoreFormAreaSelection = {
  countryId: "REG-HS",
  provId: "BKK",
  distId: "SEACON"
};

const EMPTY = emptyStoreAreaSelection();

const store = (overrides: Partial<Store> = {}): Store => ({
  id: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdBy: "tester",
  updatedBy: "tester",
  storeId: "ST-0001",
  orgId: "org-1",
  active: true,
  discount: 5,
  en: "STORE (EN)",
  th: "ชื่อร้าน",
  ...overrides
});

describe("emptyStoreAreaSelection", () => {
  it("เริ่มจากว่างทั้งสามระดับ (ไม่กรอง = หา district ได้ทุกอัน)", () => {
    expect(EMPTY).toEqual({ countryId: "", provId: "", distId: "" });
  });
});

describe("selectStoreCountry", () => {
  it("เปลี่ยนประเทศแล้วเคลียร์จังหวัดและอำเภอที่ค้างอยู่", () => {
    expect(selectStoreCountry(SELECTION, "REG-NORTH")).toEqual({
      countryId: "REG-NORTH",
      provId: "",
      distId: ""
    });
  });

  it("เลือกประเทศเดิมซ้ำไม่ทำให้ค่าอื่นหาย", () => {
    expect(selectStoreCountry(SELECTION, "REG-HS")).toEqual(SELECTION);
  });
});

describe("selectStoreProvince", () => {
  it("เลือกจังหวัดได้โดยไม่ต้องเลือกประเทศก่อน และประเทศถูกเติมจากจังหวัดนั้น", () => {
    expect(selectStoreProvince(EMPTY, "BKK", "REG-HS")).toEqual({
      countryId: "REG-HS",
      provId: "BKK",
      distId: ""
    });
  });

  it("เปลี่ยนจังหวัดแล้วอำเภอของจังหวัดเดิมต้องถูกเคลียร์", () => {
    expect(selectStoreProvince(SELECTION, "NBI", "REG-HS")).toEqual({
      countryId: "REG-HS",
      provId: "NBI",
      distId: ""
    });
  });

  it("จังหวัดเดิมซ้ำไม่ทำให้อำเภอหาย", () => {
    expect(selectStoreProvince(SELECTION, "BKK", "REG-HS")).toEqual(SELECTION);
  });
});

describe("selectStoreDistrict", () => {
  it("เลือกอำเภอแล้ว Parent ถูกเลือกให้ด้วย (requirement #4)", () => {
    expect(selectStoreDistrict(EMPTY, "REG-HS", "BKK", "SEACON")).toEqual(SELECTION);
  });

  it("เลือกอำเภอข้ามจังหวัดแล้ว Parent เปลี่ยนตาม ไม่ค้างค่าเดิม", () => {
    expect(selectStoreDistrict(SELECTION, "REG-HS", "NBI", "SEACON")).toEqual({
      countryId: "REG-HS",
      provId: "NBI",
      distId: "SEACON"
    });
  });
});

describe("toStoreFormDraft", () => {
  it("seed สามระดับจาก record เดิม", () => {
    const draft = toStoreFormDraft(store({ countryId: "REG-HS", provId: "BKK", distId: "SEACON" }));

    expect(draft.text.area).toEqual(SELECTION);
  });

  it("record ที่ยังไม่มี Area ids -> ว่างทั้งสาม ไม่ใช่ undefined", () => {
    expect(toStoreFormDraft(store()).text.area).toEqual(EMPTY);
    expect(toStoreFormDraft(null).text.area).toEqual(EMPTY);
  });
});

describe("validateStoreFormDraft", () => {
  it("โหมด live + สร้างใหม่: ต้องมีอำเภอ (ตัดสินจาก area.distId)", () => {
    const base = toStoreFormDraft(store({ storeFormat: "Hypermarket" }));

    expect(validateStoreFormDraft({ ...base, text: { ...base.text, area: EMPTY } }, "live", true))
      .toContain("district");
    expect(validateStoreFormDraft({ ...base, text: { ...base.text, area: SELECTION } }, "live", true))
      .not.toContain("district");
  });

  it("มีจังหวัด/ประเทศแต่ยังไม่มีอำเภอ = ยังไม่ผ่าน (จังหวัดไม่ใช่คำตอบของอำเภอ)", () => {
    const base = toStoreFormDraft(store({ storeFormat: "Hypermarket" }));
    const provinceOnly = { countryId: "REG-HS", provId: "BKK", distId: "" };

    expect(validateStoreFormDraft({ ...base, text: { ...base.text, area: provinceOnly } }, "live", true))
      .toContain("district");
  });
});

describe("fromStoreFormDraft", () => {
  it("คืนสาม id จาก draft ที่เลือกไว้", () => {
    const draft = toStoreFormDraft(store());
    const values = fromStoreFormDraft({ ...draft, text: { ...draft.text, area: SELECTION } });

    expect(values.countryId).toBe("REG-HS");
    expect(values.provId).toBe("BKK");
    expect(values.distId).toBe("SEACON");
  });

  it("ไม่มีอำเภอ -> ไม่ส่ง id ใดเลย (ไม่ใช่ string ว่าง)", () => {
    const values = fromStoreFormDraft(toStoreFormDraft(store()));

    expect(values.countryId).toBeUndefined();
    expect(values.provId).toBeUndefined();
    expect(values.distId).toBeUndefined();
  });
});

// The team's rulings about the shape of the form itself: three tabs, four attribute sections in a
// fixed order, no heading on the legacy block, and two fields that are not freely editable.
describe("STORE_FORM_TABS", () => {
  const tabSections = (id: string): string[] =>
    STORE_FORM_TABS.find(tab => tab.id === id)?.sections.map(section => section.id) ?? [];

  it("มีสามแท็บ เรียงตามที่กำหนด", () => {
    expect(STORE_FORM_TABS.map(tab => tab.id)).toEqual(["general", "additional", "loopEmail"]);
  });

  it("Additional Info เรียง Store Codes & Format -> Location -> Contact -> Operation", () => {
    expect(tabSections("additional")).toEqual(["storeCodes", "location", "contact", "operation"]);
  });

  it("Loop Email แยกไปแท็บของตัวเอง ไม่ปนกับ Additional Info", () => {
    expect(tabSections("loopEmail")).toEqual(["loopEmail"]);
    expect(tabSections("additional")).not.toContain("loopEmail");
  });

  it("General มี section เดียว และ section นั้นไม่มีหัวข้อของตัวเอง", () => {
    expect(tabSections("general")).toEqual(["identity"]);

    const identity = STORE_FORM_SECTIONS.find(section => section.id === "identity");

    expect(identity?.showTitle).toBe(false);
    expect(STORE_FORM_SECTIONS.filter(section => section.showTitle).map(section => section.id))
      .toEqual(["storeCodes", "location", "contact", "operation", "loopEmail"]);
  });
});

describe("STORE_FORM_FIELDS", () => {
  const fieldOf = (key: string) => {
    const field = STORE_FORM_FIELDS.find(entry => entry.key === key);

    if (!field) {
      throw new Error(`no field ${key}`);
    }

    return field;
  };

  it("Location ใช้ label Level 1 / 2 / 3 แทนชื่อระดับของ Area", () => {
    expect(fieldOf("areaCountry").label).toBe("crud.store.form.location.level1");
    expect(fieldOf("areaProvince").label).toBe("crud.store.form.location.level2");
    expect(fieldOf("district").label).toBe("crud.store.form.location.level3");
  });

  it("Go-live Date เป็น date picker ที่แก้ได้ตอนสร้าง และล็อกตอนแก้ไข", () => {
    const goLive = fieldOf("goLiveDate");

    expect(goLive.type).toBe("date");
    expect(resolveStoreFieldAccess(goLive, { isCreating: true })).toBe("editable");
    expect(resolveStoreFieldAccess(goLive, { isCreating: false })).toBe("readonly");
  });

  it("Store Code แสดงอย่างเดียวทั้งสองโหมด (backend generate ให้)", () => {
    const storeCode = fieldOf("storeCode");

    expect(resolveStoreFieldAccess(storeCode, { isCreating: true })).toBe("readonly");
    expect(resolveStoreFieldAccess(storeCode, { isCreating: false })).toBe("readonly");
  });
});

describe("findStoreFormTabForField", () => {
  it("ชี้แท็บที่เก็บ field นั้นจริง เพื่อพาไปหา error ที่มองไม่เห็น", () => {
    expect(findStoreFormTabForField("th")).toBe("general");
    expect(findStoreFormTabForField("storeCode")).toBe("additional");
    expect(findStoreFormTabForField("district")).toBe("additional");
    expect(findStoreFormTabForField("storeEmail")).toBe("loopEmail");
    expect(findStoreFormTabForField("agmEmails")).toBe("loopEmail");
    expect(findStoreFormTabForField("goLiveDate")).toBe("additional");
  });
});
