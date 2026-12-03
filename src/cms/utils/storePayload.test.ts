// Guards the Store write contract, which is now TWO contracts:
//
//   create  CreateStore's `StoreInput` accepts the customer's own field names (`format`, `email`,
//           `goDate`, `openTime`, `latLong`, ...) - verified against the live schema on
//           2026-12-03 - so `toStoreCreateInput` builds that body. A key the schema does not
//           define fails the whole save with BAD_USER_INPUT (no REST fallback in GraphQL mode).
//   update  UpdateStore is NOT confirmed yet, so its body stays byte-for-byte what the app sends
//           today and stays gated by STORE_WRITE_MODE.
import { describe, expect, it } from "vitest";
import { STORE_ATTRIBUTE_KEYS, STORE_WRITE_MODE } from "./storeAttributeContract";
import {
  composeStoreLatLong,
  composeStoreOpenTime,
  formatStoreGoDate,
  parseCoordinate,
  toStoreCreateInput,
  toStoreFormValues,
  toStoreWritePayload,
  toStoreWritePayloadWithMode,
  type StoreFormValues,
} from "./storePayload";

const FULL: StoreFormValues = {
  en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", discount: 5, active: true,
  countryId: "REG-HS", provId: "BKK", distId: "SEACON",
  storeFormat: "Hypermarket", storeCode: "5001", rmsCode: "5001", locationCode: "TH15000001",
  address: "99 ถนนพระราม 1",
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

// CreateStore's vocabulary. The mapping table lives on `StoreCreateInput`; these tests pin the
// parts that are easy to get silently wrong: renamed keys, the two folded fields, and the keys that
// must NOT travel because `StoreInput` has no field for them.
describe("toStoreCreateInput", () => {
  it("ส่งชื่อ field ตาม StoreInput ไม่ใช่ชื่อ field ของฟอร์ม", () => {
    const input = toStoreCreateInput(FULL);

    expect(input).toMatchObject({
      active: true,
      discount: 5,
      en: "HYPERMARKET_SEACON",
      th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
      // renamed
      format: "Hypermarket",
      email: "store001@lotuss.com",
      storeMgrName: "Chatchada Sukcharoen",
      storeMgrTel: "095-459-2068",
      // the CC lists keep their `;` format (decision 2026-12-03: send the list, not only entry 1)
      agmMail: "agm11@lotuss.com; agm12@lotuss.com",
      gpmMail: "gpm37@lotuss.com",
      sfcMail: "sfc.bkk2@lotuss.com; sfc.bkk3@lotuss.com",
      // the fourth CC list, under the name agreed with the backend on 2026-12-03
      ohoMail: "ho.ops@lotuss.com",
      // unchanged names
      locationCode: "TH15000001",
      countryId: "REG-HS",
      provId: "BKK",
      distId: "SEACON",
      address: "99 ถนนพระราม 1",
      storeTel: "27219088",
      tel2: "0",
    });
  });

  it("ไม่มี key ที่ StoreInput ไม่มี field รองรับ", () => {
    const input = toStoreCreateInput(FULL);
    const keys = Object.keys(input);

    // `storeCode`/`rmsCode` have no StoreInput field at all (the backend generates the store code),
    // the form's own names must never reach the wire, and `is24Hours` travels inside `openTime`.
    for (const absent of [
      "storeCode", "rmsCode", "is24Hours",
      "storeFormat", "storeEmail", "storeManagerName", "storeManagerTel",
      "goLiveDate", "agmEmails", "gpmEmails", "sfcEmails", "operationHoEmails",
      "closeTime", "latitude", "longitude",
    ]) {
      expect(keys, `${absent} must not be on the create body`).not.toContain(absent);
    }

    // The folded/renamed fields are present instead.
    expect(keys).toContain("openTime");
    expect(keys).toContain("latLong");
    expect(keys).toContain("goDate");
    expect(keys).toContain("ohoMail");
  });

  it("ค่าที่ว่างไม่ถูกส่งไป (create ไม่มีอะไรต้องล้าง)", () => {
    const input = toStoreCreateInput({ ...FULL, remark: "   ", storeEmail: "", locationCode: "" });

    expect(Object.keys(input)).not.toContain("remark");
    expect(Object.keys(input)).not.toContain("email");
    expect(Object.keys(input)).not.toContain("locationCode");
  });

  it("เปิด 24 ชั่วโมง -> openTime เป็น '24 Hrs' ค่าเดียว", () => {
    const input = toStoreCreateInput({ ...FULL, is24Hours: true });

    expect(input.openTime).toBe("24 Hrs");
  });

  it("ส่ง goDate และ latLong ที่ประกอบแล้ว", () => {
    const input = toStoreCreateInput(FULL);

    expect(input.goDate).toBe("Friday, October 28, 1994");
    expect(input.latLong).toBe("13.6924626,100.6485545");
  });
});

describe("formatStoreGoDate", () => {
  it("ISO จาก date picker -> รูปแบบที่ backend เก็บ", () => {
    expect(formatStoreGoDate("1994-10-28")).toBe("Friday, October 28, 1994");
    expect(formatStoreGoDate("2026-01-15")).toBe("Thursday, January 15, 2026");
  });

  it("รูปแบบใน roster (28-Oct-94) ก็แปลงได้", () => {
    expect(formatStoreGoDate("28-Oct-94")).toBe("Friday, October 28, 1994");
    expect(formatStoreGoDate("15-Jan-26")).toBe("Thursday, January 15, 2026");
  });

  it("ค่าที่แปลงแล้วต้องไม่ถูกแปลงซ้ำให้เพี้ยน", () => {
    expect(formatStoreGoDate("Friday, October 28, 1994")).toBe("Friday, October 28, 1994");
  });

  it("ค่าที่อ่านไม่ออกถูกส่งต่อไปตามเดิม ไม่ถูกเขียนทับ", () => {
    expect(formatStoreGoDate("TBC")).toBe("TBC");
    expect(formatStoreGoDate("  ")).toBeUndefined();
    expect(formatStoreGoDate(undefined)).toBeUndefined();
  });
});

describe("composeStoreOpenTime", () => {
  const hours = (openTime: string, closeTime: string) =>
    composeStoreOpenTime({ is24Hours: false, openTime, closeTime });

  it("ประกอบเป็นช่วงเวลาเดียวตามรูปแบบของลูกค้า", () => {
    expect(hours("09:00", "21:00")).toBe("09.00-21.00 (12Hrs)");
    // The roster's own end-of-day closing time, which is a real value rather than an invalid hour.
    expect(hours("06:00", "24:00")).toBe("06.00-24.00 (18Hrs)");
  });

  it("คำนวณชั่วโมงได้ รวมกรณีครึ่งชั่วโมง", () => {
    expect(hours("08:30", "21:00")).toBe("08.30-21.00 (12.5Hrs)");
  });

  it("ช่วงที่ข้ามเที่ยงคืนนับผ่าน 24:00 ไม่ติดลบ", () => {
    expect(hours("22:00", "06:00")).toBe("22.00-06.00 (8Hrs)");
  });

  it("มีแต่เวลาเปิด -> ส่งเวลาเปิดเดี่ยว", () => {
    expect(hours("09:00", "")).toBe("09.00");
    expect(hours("", "")).toBeUndefined();
  });
});

describe("composeStoreLatLong", () => {
  it("ประกอบเป็น 'lat,lng' เมื่อมีครบทั้งคู่", () => {
    expect(composeStoreLatLong(13.6924626, 100.6485545)).toBe("13.6924626,100.6485545");
    expect(composeStoreLatLong(0, 0)).toBe("0,0");
  });

  it("ขาดข้างใดข้างหนึ่ง -> ไม่ส่งเลย (ไม่ใส่ครึ่งพิกัด)", () => {
    expect(composeStoreLatLong(13.69, null)).toBeUndefined();
    expect(composeStoreLatLong(null, 100.6)).toBeUndefined();
    expect(composeStoreLatLong(undefined, undefined)).toBeUndefined();
    expect(composeStoreLatLong(NaN, 100.6)).toBeUndefined();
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
