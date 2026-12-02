import { describe, expect, it } from "vitest";
import type { AreaCountryTree } from "@/cms/types/area";
import {
  buildStoreDistrictOptions,
  districtParents,
  filterStoreDistrictOptions,
  findStoreDistrictOption,
  findUniqueDistrictOption,
  storeDistrictLabel
} from "./storeDistrictOptions";

const TREES: AreaCountryTree[] = [{
  id: 1, countryId: "REG-HS", en: "Hyper SOUTH", th: "ไฮเปอร์มาร์เก็ต ใต้", active: true,
  provinces: [{
    id: 2, provId: "BKK", en: "BANGKOK", th: "กรุงเทพมหานครฯ", active: true,
    districts: [
      { id: 3, distId: "SEACON", en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", active: true },
      { id: 4, distId: "PINKLAO", en: "HYPERMARKET_PINKLAO", th: "ไฮเปอร์มาร์เก็ต_ปิ่นเกล้า", active: false },
    ],
  }],
}];

const TWO_PROVINCES: AreaCountryTree[] = [{
  ...TREES[0],
  provinces: [
    TREES[0].provinces[0],
    { id: 5, provId: "NBI", en: "NONTHABURI", th: "นนทบุรี", active: true,
      districts: [{ id: 6, distId: "SEACON", en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", active: true }] },
  ],
}];

/** This tenant's real data has districts with no Thai name at all. */
const NO_THAI: AreaCountryTree[] = [{
  id: 1, countryId: "REG-HS", en: "Hyper SOUTH", th: "", active: true,
  provinces: [{
    id: 2, provId: "BKK", en: "BANGKOK", th: "", active: true,
    districts: [
      { id: 3, distId: "LADPRAO", en: "HYPERMARKET_LADPRAO", th: "", active: true },
      { id: 4, distId: "NAMED", en: "", th: "", active: true },
    ],
  }],
}];

describe("buildStoreDistrictOptions", () => {
  it("ประกอบ option ด้วยรหัสจริง และไม่มี label ที่ต่อชื่อ province/country แล้ว", () => {
    const [option] = buildStoreDistrictOptions(TREES);

    expect(option.value).toBe("REG-HS|BKK|SEACON");
    expect(option.countryId).toBe("REG-HS");
    expect(option.provId).toBe("BKK");
    expect(option.distId).toBe("SEACON");
    // The composite label fields are gone on purpose: each level is shown in its own
    // control now, so a second copy of the parents inside the district label is the
    // exact thing that made the list unreadable.
    expect("labelEn" in option).toBe(false);
    expect("labelTh" in option).toBe(false);
  });

  it("ตัด district ที่ inactive ออก", () => {
    expect(buildStoreDistrictOptions(TREES)).toHaveLength(1);
  });

  it("distId เดียวกันคนละจังหวัด ต้องได้ value คนละตัวและอยู่ครบทั้งคู่", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);
    expect(options.map(o => o.value)).toEqual(["REG-HS|BKK|SEACON", "REG-HS|NBI|SEACON"]);
  });

  it("find คืน undefined เมื่อไม่พบ (ให้ UI แสดง 'ไม่พบใน Area' เอง)", () => {
    expect(findStoreDistrictOption(buildStoreDistrictOptions(TREES), "REG-HS|BKK|GONE")).toBeUndefined();
    expect(findStoreDistrictOption(buildStoreDistrictOptions(TREES), undefined)).toBeUndefined();
  });

  it("find คืน option ที่ตรงจริง (ไม่ใช่แค่ไม่ throw) - branch ที่ form และ district picker ใช้", () => {
    // The two cases above assert the undefined branches only, so a finder stubbed to always return
    // undefined would pass every test here while the form lost the store's district. This is the
    // hit branch (deferred minor 13), and it also pins exact matching: the value is the whole
    // composite key, never a prefix of one.
    const options = buildStoreDistrictOptions(TREES);
    const found = findStoreDistrictOption(options, "REG-HS|BKK|SEACON");

    expect(found).toBe(options[0]);
    expect(found?.distId).toBe("SEACON");
    expect(found?.districtEn).toBe("HYPERMARKET_SEACON");
    expect(findStoreDistrictOption(options, "REG-HS|BKK|SEAC")).toBeUndefined();
  });
});

describe("storeDistrictLabel", () => {
  it("คืนชื่อ district เดี่ยว ๆ ตามภาษา ไม่ต่อ province/country", () => {
    const [option] = buildStoreDistrictOptions(TREES);

    expect(storeDistrictLabel(option, "en")).toBe("HYPERMARKET_SEACON");
    expect(storeDistrictLabel(option, "th")).toBe("ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์");
  });

  it("ชื่อไทยว่าง -> ใช้ชื่ออังกฤษ ไม่ปล่อยแถวเปล่า", () => {
    const [ladprao] = buildStoreDistrictOptions(NO_THAI);

    expect(storeDistrictLabel(ladprao, "th")).toBe("HYPERMARKET_LADPRAO");
  });

  it("ทั้งสองภาษาไม่มีชื่อ -> ใช้ distId เป็นทางสุดท้าย", () => {
    const [, named] = buildStoreDistrictOptions(NO_THAI);

    expect(storeDistrictLabel(named, "en")).toBe("NAMED");
  });
});

describe("filterStoreDistrictOptions", () => {
  it("ไม่เลือก parent = ได้ทุก district", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);

    expect(filterStoreDistrictOptions(options, {})).toHaveLength(2);
    expect(filterStoreDistrictOptions(options, { countryId: "", provId: "" })).toHaveLength(2);
  });

  it("เลือก country อย่างเดียว = เฉพาะ district ในประเทศนั้น", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);

    expect(filterStoreDistrictOptions(options, { countryId: "REG-HS" })).toHaveLength(2);
    expect(filterStoreDistrictOptions(options, { countryId: "REG-OTHER" })).toHaveLength(0);
  });

  it("เลือก province = เฉพาะ district ในจังหวัดนั้น (ประเทศไม่ต้องเลือกก็ได้)", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);

    expect(filterStoreDistrictOptions(options, { provId: "NBI" }).map(o => o.value))
      .toEqual(["REG-HS|NBI|SEACON"]);
  });

  it("เลือกทั้งคู่ = ต้องตรงทั้งสองเงื่อนไข", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);

    expect(filterStoreDistrictOptions(options, { countryId: "REG-HS", provId: "BKK" }))
      .toHaveLength(1);
    expect(filterStoreDistrictOptions(options, { countryId: "REG-OTHER", provId: "BKK" }))
      .toHaveLength(0);
  });
});

describe("findUniqueDistrictOption", () => {
  it("รหัสอำเภอที่ไม่ซ้ำ -> คืน option นั้น (ใช้ซ่อม record ที่ Parent ไม่ตรงกับ Area)", () => {
    const options = buildStoreDistrictOptions(TREES);

    expect(findUniqueDistrictOption(options, "SEACON")?.value).toBe("REG-HS|BKK|SEACON");
  });

  it("รหัสซ้ำสองจังหวัด = กำกวม ไม่เดา (คืน undefined)", () => {
    const options = buildStoreDistrictOptions(TWO_PROVINCES);

    expect(options.filter(option => option.distId === "SEACON")).toHaveLength(2);
    expect(findUniqueDistrictOption(options, "SEACON")).toBeUndefined();
  });

  it("รหัสว่างหรือไม่พบ = undefined", () => {
    const options = buildStoreDistrictOptions(TREES);

    expect(findUniqueDistrictOption(options, "")).toBeUndefined();
    expect(findUniqueDistrictOption(options, "GONE")).toBeUndefined();
  });
});

describe("districtParents", () => {  it("ถอด country/prov จาก composite value", () => {
    expect(districtParents("REG-HS|BKK|SEACON")).toEqual({ countryId: "REG-HS", provId: "BKK" });
  });

  it("ค่าว่างหรือรูปแบบไม่ครบ -> null ไม่คืน Parent บางส่วน", () => {
    expect(districtParents("")).toBeNull();
    expect(districtParents("broken")).toBeNull();
    expect(districtParents("REG-HS|SEACON")).toBeNull();
    expect(districtParents("REG-HS||SEACON")).toBeNull();
    expect(districtParents("|BKK|SEACON")).toBeNull();
  });
});
