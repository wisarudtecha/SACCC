import { describe, expect, it } from "vitest";
import type { AreaCountryTree } from "@/cms/types/area";
import { buildStoreDistrictOptions, findStoreDistrictOption } from "./storeDistrictOptions";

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

describe("buildStoreDistrictOptions", () => {
  it("ประกอบ label เป็น District-Province-Country ตามตัวอย่างของธุรกิจ", () => {
    const [option] = buildStoreDistrictOptions(TREES);
    expect(option.labelEn).toBe("HYPERMARKET_SEACON-BANGKOK-Hyper SOUTH");
    expect(option.labelTh).toBe("ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์-กรุงเทพมหานครฯ-ไฮเปอร์มาร์เก็ต ใต้");
    expect(option.value).toBe("REG-HS|BKK|SEACON");
  });

  it("ตัด district ที่ inactive ออก", () => {
    expect(buildStoreDistrictOptions(TREES)).toHaveLength(1);
  });

  it("distId เดียวกันคนละจังหวัด ต้องได้ value คนละตัวและอยู่ครบทั้งคู่", () => {
    const two: AreaCountryTree[] = [{
      ...TREES[0],
      provinces: [
        TREES[0].provinces[0],
        { id: 5, provId: "NBI", en: "NONTHABURI", th: "นนทบุรี", active: true,
          districts: [{ id: 6, distId: "SEACON", en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", active: true }] },
      ],
    }];
    const options = buildStoreDistrictOptions(two);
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
