// Guards the Store write contract: the BFF's StoreInput accepts only
// {active, discount, en, id, th}, and every environment runs VITE_USE_GRAPHQL="true",
// so ONE unknown key fails the whole save with BAD_USER_INPUT. While
// STORE_WRITE_MODE is "pending-backend" the outgoing body must stay byte-for-byte
// what the app sends today.
import { describe, expect, it } from "vitest";
import { STORE_ATTRIBUTE_KEYS, STORE_WRITE_MODE } from "./storeAttributeContract";
import {
  parseCoordinate,
  toStoreFormValues,
  toStoreWritePayload,
  toStoreWritePayloadWithMode,
  type StoreFormValues,
} from "./storePayload";

const FULL: StoreFormValues = {
  en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", discount: 5, active: true,
  countryId: "REG-HS", provId: "BKK", distId: "SEACON",
  storeFormat: "Hypermarket", storeCode: "5001", rmsCode: "5001", address: "99 ถนนพระราม 1",
  storeEmail: "store001@lotuss.com",
  // The four Loop Email CC fields, in the customer's own `;`-separated format.
  agmEmails: "agm11@lotuss.com; agm12@lotuss.com",
  gpmEmails: "gpm37@lotuss.com",
  sfcEmails: "sfc.bkk2@lotuss.com; sfc.bkk3@lotuss.com",
  operationHoEmails: "ho.ops@lotuss.com",
  storeTel: "27219088", tel2: "0",
  storeManagerName: "Chatchada Sukcharoen", storeManagerTel: "095-459-2068",
  goLiveDate: "1994-10-28", openTime: "09:00", closeTime: "21:00", is24Hours: false,
  latitude: 13.6924626, longitude: 100.6485545, remark: "",
};

describe("toStoreWritePayload", () => {
  it("pending-backend: payload ต้องเหมือนของวันนี้เป๊ะ ไม่มี key ใหม่เลย", () => {
    expect(STORE_WRITE_MODE).toBe("pending-backend");

    const payload = toStoreWritePayload(FULL);

    // toStrictEqual, not toEqual: toEqual ignores a key whose value is `undefined`, so an
    // attribute accidentally attached as `undefined` would slip through the assertion that
    // matters most in this file.
    expect(payload).toStrictEqual({
      active: true, discount: 5, en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
    });
    expect(Object.keys(payload).sort()).toEqual(["active", "discount", "en", "th"]);
  });

  it("live: ส่ง attribute ใหม่ครบทุกคีย์ที่ประกาศไว้", () => {
    // The mode is injected here instead of mutating the module constant, so the first test
    // keeps proving the real default.
    const payload = toStoreWritePayloadWithMode(FULL, "live");

    for (const key of STORE_ATTRIBUTE_KEYS) {
      expect(Object.prototype.hasOwnProperty.call(payload, key), `ขาด key ${key}`).toBe(true);
    }
    // Nothing else, and the four legacy keys are still there.
    expect(Object.keys(payload)).toHaveLength(4 + STORE_ATTRIBUTE_KEYS.length);
    expect(payload).toMatchObject({ active: true, discount: 5, en: "HYPERMARKET_SEACON" });
    expect(payload).toMatchObject({
      countryId: "REG-HS",
      storeFormat: "Hypermarket",
      latitude: 13.6924626,
      longitude: 100.6485545,
    });
  });

  it("live: ส่งสามระดับ Area ไปพร้อมกัน (Store List + Parent ที่ใช้แยกความกำกวม)", () => {
    // Decision 2026-12-02: the request carries all three ids even though the form lets the admin
    // pick only the store list. A district code is NOT unique across provinces in this tenant, so
    // sending `distId` alone would leave the backend unable to tell two stores apart - the parents
    // are a filter in the UI and part of the record's identity on the wire.
    const payload = toStoreWritePayloadWithMode(FULL, "live");

    expect(payload).toMatchObject({
      countryId: "REG-HS",
      provId: "BKK",
      distId: "SEACON",
    });
  });

  it("is24Hours = true ต้องเคลียร์ openTime/closeTime", () => {
    const payload = toStoreWritePayloadWithMode({ ...FULL, is24Hours: true }, "live");

    expect(payload.openTime).toBeUndefined();
    expect(payload.closeTime).toBeUndefined();
    expect(payload.is24Hours).toBe(true);
    // Not sent at all - an empty string would read back as a real (broken) time.
    expect(Object.keys(payload)).not.toContain("openTime");
    expect(Object.keys(payload)).not.toContain("closeTime");
  });

  it("ตัวเลขที่ผู้ใช้พิมพ์เป็น string ต้องถูก coerce", () => {
    const payload = toStoreWritePayloadWithMode({ ...FULL, discount: "5" as unknown as number }, "live");
    expect(payload.discount).toBe(5);

    // An untouched <input type="number"> is "" - 0%, never NaN on the wire.
    expect(toStoreWritePayload({ ...FULL, discount: "" as unknown as number }).discount).toBe(0);
  });
});

describe("parseCoordinate", () => {
  it("แปลง 'TBC' เป็น null ไม่ใช่ 0 หรือ NaN", () => {
    expect(parseCoordinate("TBC")).toBeNull();
    expect(parseCoordinate("")).toBeNull();
    expect(parseCoordinate(null)).toBeNull();
    expect(parseCoordinate("13.6924626")).toBe(13.6924626);
    // The two roster rows with "TBC" also carry an undefined side and stray whitespace.
    expect(parseCoordinate(undefined)).toBeNull();
    expect(parseCoordinate("  ")).toBeNull();
    expect(parseCoordinate(NaN)).toBeNull();
    expect(parseCoordinate("100.6485545 ")).toBe(100.6485545);
  });
});

describe("toStoreFormValues", () => {
  it("store ที่ยังไม่มี attribute ใหม่เลย ต้องได้ค่า default ที่ save กลับได้", () => {
    const values = toStoreFormValues({
      id: "1", storeId: "s1", orgId: "o1", en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
      discount: 5, active: true, createdAt: "", updatedAt: "", createdBy: "", updatedBy: "",
    });
    expect(values.en).toBe("HYPERMARKET_SEACON");
    expect(values.discount).toBe(5);
    expect(values.active).toBe(true);
    expect(values.distId).toBeUndefined();
    expect(values.is24Hours).toBe(false);
    expect(values.latitude).toBeNull();
  });

  it("null (create case) ต้องได้ค่าที่ Form เริ่มต้นได้", () => {
    const values = toStoreFormValues(null);

    expect(values).toMatchObject({ active: true, discount: 0, en: "", th: "", is24Hours: false });
    expect(values.latitude).toBeNull();
    expect(values.longitude).toBeNull();
  });

  it("store ที่มี attribute ใหม่ ต้องพาค่ามาครบ", () => {
    const values = toStoreFormValues({
      id: "1", storeId: "s1", orgId: "o1", en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
      discount: 5, active: true, createdAt: "", updatedAt: "", createdBy: "", updatedBy: "",
      countryId: "REG-HS", provId: "BKK", distId: "SEACON", storeFormat: "Hypermarket",
      is24Hours: true, latitude: 13.6924626, longitude: 100.6485545, remark: "",
    });

    expect(values).toMatchObject({
      countryId: "REG-HS", provId: "BKK", distId: "SEACON", storeFormat: "Hypermarket",
      is24Hours: true, latitude: 13.6924626, longitude: 100.6485545,
    });
    // The form's own shape carries no record identity - it is not sent back.
    expect(values).not.toHaveProperty("storeId");
    expect(values).not.toHaveProperty("id");
  });
});
