// The Store list filters on the browser side: the screen already fetches the whole
// filtered set once and pages it locally, so a zone/format filter costs no request.
// The rule worth pinning down: `undefined` means "do not filter". `false` is a real
// filter value, so a truthiness test would silently keep inactive stores when
// `active: false`.
//
// There is no district case any more - `filterStores` lost its `districtValue` branch and
// `storeDistrictLabel` is gone with it (rulings R20/R23: nothing called either, and the district
// surface is deferred until it can own the Area-tree fetch). The tests for them went too, rather
// than staying to document an API that no longer exists.
import { describe, expect, it } from "vitest";
import type { Store } from "@/cms/types/store";
import { filterStores } from "./storeListFilters";

const makeStore = (overrides: Partial<Store> = {}): Store => ({
  id: "1",
  createdAt: "",
  updatedAt: "",
  createdBy: "",
  updatedBy: "",
  orgId: "org-1",
  storeId: "store-1",
  active: true,
  discount: 0,
  en: "HYPERMARKET_SEACON",
  th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
  ...overrides,
});

const SEACON = makeStore({
  id: "1", storeId: "s-1", zone: "Hyper_BKK/Vicinities", storeFormat: "Hypermarket",
  countryId: "REG-HS", provId: "BKK", distId: "SEACON",
});
const PINKLAO_MINI = makeStore({
  id: "2", storeId: "s-2", en: "MINI_PINKLAO", th: "มินิ_ปิ่นเกล้า",
  zone: "Mini_BKK", storeFormat: "Mini Supermarket",
  countryId: "REG-HS", provId: "BKK", distId: "PINKLAO",
});
const NONTHABURI_SEACON = makeStore({
  id: "3", storeId: "s-3", en: "MINI_SEACON", th: "มินิ_ซีคอนสแควร์",
  zone: "Mini_BKK", storeFormat: "Mini Supermarket",
  countryId: "REG-HS", provId: "NBI", distId: "SEACON",
});
const CLOSED_CPFM = makeStore({
  id: "4", storeId: "s-4", en: "CPFM_LADPRAO", th: "ซีพีเอฟเอ็ม_ลาดพร้าว",
  active: false, zone: "Hyper_BKK/Vicinities", storeFormat: "CPFM",
  countryId: "REG-HS", provId: "BKK", distId: "LADPRAO",
});

const ALL = [SEACON, PINKLAO_MINI, NONTHABURI_SEACON, CLOSED_CPFM];

const ids = (stores: Store[]) => stores.map(store => store.storeId);

describe("filterStores", () => {
  it("ไม่มี filter เลย = คืนทุกรายการ", () => {
    expect(ids(filterStores(ALL, {}))).toEqual(["s-1", "s-2", "s-3", "s-4"]);
  });

  it("zone: เก็บเฉพาะสาขาที่ zone ตรง", () => {
    expect(ids(filterStores(ALL, { zone: "Mini_BKK" }))).toEqual(["s-2", "s-3"]);
  });

  it("zone: ค่าไม่ตรงกับสาขาใดเลย = ได้ list ว่าง", () => {
    expect(filterStores(ALL, { zone: "Zone ที่ไม่มีจริง" })).toEqual([]);
  });

  it("zone: '' (ค่าเดียวกับตอนกด clear ใน select) ต้องถือว่าไม่กรอง", () => {
    expect(ids(filterStores(ALL, { zone: "" }))).toEqual(["s-1", "s-2", "s-3", "s-4"]);
  });

  it("storeFormat: เก็บเฉพาะ format ที่ตรง", () => {
    expect(ids(filterStores(ALL, { storeFormat: "Hypermarket" }))).toEqual(["s-1"]);
  });

  it("zone + storeFormat: ต้องตรงทั้งคู่ (AND)", () => {
    expect(ids(filterStores(ALL, { zone: "Hyper_BKK/Vicinities", storeFormat: "CPFM" })))
      .toEqual(["s-4"]);
  });

  it("active: false ต้องกรองสาขาที่ inactive จริง (ไม่ใช่ปล่อยผ่านเพราะ falsy)", () => {
    expect(ids(filterStores(ALL, { active: false }))).toEqual(["s-4"]);
  });

  it("active: true เก็บเฉพาะสาขาที่ active", () => {
    expect(ids(filterStores(ALL, { active: true }))).toEqual(["s-1", "s-2", "s-3"]);
  });

  it("active: undefined = ไม่กรอง ต้องได้ทั้ง active และ inactive", () => {
    expect(ids(filterStores(ALL, { active: undefined }))).toEqual(["s-1", "s-2", "s-3", "s-4"]);
  });

  it("active รวมกับ filter อื่นต้องกรองครบทุกเงื่อนไข", () => {
    expect(ids(filterStores(ALL, { zone: "Hyper_BKK/Vicinities", active: false })))
      .toEqual(["s-4"]);
  });

  it("ไม่แก้ array ต้นทาง", () => {
    const stores = [...ALL];
    filterStores(stores, { zone: "Mini_BKK" });

    expect(ids(stores)).toEqual(["s-1", "s-2", "s-3", "s-4"]);
  });
});
