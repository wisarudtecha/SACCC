import { describe, expect, it } from "vitest";
import {
  AGM_PERSONS, AGM_ZONES, GPM_PERSONS, PERSON_NOT_IN_SCOPE, RD_PERSONS, SFC_PERSONS,
  STORE_FORMATS, STORE_ZONES, type LookupOption, type PersonLookupOption
} from "./storeLookups";

// ตัวเลข RAW วัดจาก docs/loop Email Update (Mar 25).csv แล้ว (2,492 แถว, 31 คอลัมน์)
const RAW_DISTINCT = { format: 4, zone: 12, agmZone: 51, rd: 4, agm: 51, gpm: 69, sfc: 208 };

/** Person fields are optional here because the flat lookup lists do not carry them. */
type AnyOption = LookupOption & Partial<Pick<PersonLookupOption, "name" | "code">>;

const PERSON_LISTS: Record<string, PersonLookupOption[]> = {
  RD_PERSONS, AGM_PERSONS, GPM_PERSONS, SFC_PERSONS
};

describe("storeLookups", () => {
  it("มีจำนวนรายการเท่ากับค่าที่วัดจาก CSV (หลัง normalize ที่ประกาศไว้)", () => {
    expect(STORE_FORMATS).toHaveLength(RAW_DISTINCT.format);
    expect(STORE_ZONES).toHaveLength(RAW_DISTINCT.zone);
    expect(AGM_ZONES).toHaveLength(RAW_DISTINCT.agmZone);
    expect(RD_PERSONS).toHaveLength(RAW_DISTINCT.rd);
    expect(AGM_PERSONS).toHaveLength(RAW_DISTINCT.agm);
    expect(GPM_PERSONS).toHaveLength(RAW_DISTINCT.gpm);
    // 208 distinct assignment strings ดิบ แยกเป็น:
    //   - 206 assignment ของคนจริง → เป็น element ของ SFC_PERSONS
    //   - 2 สะกดของสถานะเดียวกัน ("Not in scope" / "Not In Scope") ที่ merge เป็น
    //     sentinel เดียวคือ PERSON_NOT_IN_SCOPE ซึ่งไม่ใช่คน จึงไม่เป็น element
    //     ของ SFC_PERSONS (form เป็นผู้เอา sentinel ไปต่อเอง)
    expect(SFC_PERSONS).toHaveLength(RAW_DISTINCT.sfc - 2);
  });

  it("ทุก person list ใช้ value ซ้ำไม่ได้ (value คือ key ที่ store เก็บ)", () => {
    for (const list of [AGM_PERSONS, GPM_PERSONS, SFC_PERSONS] as PersonLookupOption[][]) {
      const codes = list.map(item => item.value);
      expect(new Set(codes).size).toBe(codes.length);
    }
  });

  it("ทุก person entry มี business code ที่ไม่ว่าง และ GPM code ไม่ unique ได้โดยตั้งใจ", () => {
    for (const [name, list] of Object.entries(PERSON_LISTS)) {
      for (const option of list) {
        expect(typeof option.code, `${name} entry ${option.value} ไม่มี code`).toBe("string");
        expect(option.code!.trim(), `${name} entry ${option.value} มี code ว่าง`).not.toBe("");
      }
    }

    // value ต้อง unique เสมอ (เป็น key ที่ store เก็บ)
    const gpmValues = GPM_PERSONS.map(option => option.value);
    expect(new Set(gpmValues).size).toBe(gpmValues.length);

    // code ไม่ unique: 69 entry แต่มี 68 code เพราะ "GPM 46" เป็นของสองคน
    const gpmCodes = GPM_PERSONS.map(option => option.code);
    expect(new Set(gpmCodes).size).toBe(GPM_PERSONS.length - 1);
    expect(new Set(gpmCodes).size).toBe(68);

    const sharedCode = GPM_PERSONS.filter(option => option.code === "GPM 46");
    expect(sharedCode).toHaveLength(2);
    // code เดียวกัน แต่ value ต้องต่างกัน (fallback ไปทั้ง cell) และเริ่มด้วย code
    expect(new Set(sharedCode.map(option => option.value)).size).toBe(2);
    for (const option of sharedCode) {
      expect(option.value).not.toBe("GPM 46");
      expect(option.value.startsWith("GPM 46 ")).toBe(true);
    }
  });

  it("ไม่มีค่า Thai ปลอม หลุดมาจาก CSV (ซึ่ง Thai ถูกทำลายเป็น '?')", () => {
    const all: AnyOption[] = [
      ...STORE_FORMATS, ...STORE_ZONES, ...AGM_ZONES, ...RD_PERSONS,
      ...AGM_PERSONS, ...GPM_PERSONS, ...SFC_PERSONS
    ];
    // ตรวจทุก string field ที่มีอยู่ ไม่ใช่แค่ label: Thai ที่ถูกทำลายอยู่ใน
    // คอลัมน์ชื่อคน (เช่น SFC name) ซึ่ง label ไม่ได้สะท้อน
    // `mail`/`tel` ไม่อยู่ในรายการเพราะไฟล์นี้ไม่ส่งออกสองฟิลด์นั้นเลย (ruling R21)
    const fields = ["value", "code", "label", "name"] as const;
    for (const option of all) {
      for (const field of fields) {
        const text = option[field];
        if (text === undefined) continue;
        expect(text, `${field} มี '?' : ${option.value}`).not.toMatch(/\?/);
        expect(text.trim(), `${field} ไม่ได้ trim : ${option.value}`).toBe(text);
      }
    }

    // sentinel ต้องถูก export ไว้ให้ form เอาไปต่อเอง แต่ต้องไม่เป็น element
    expect(PERSON_NOT_IN_SCOPE).toBe("not-in-scope");
    expect(SFC_PERSONS.some(option => option.value === PERSON_NOT_IN_SCOPE)).toBe(false);
  });

  it("ไม่มี mail/tel ของพนักงานหลุดเข้าไฟล์ที่ commit (ruling R21)", () => {
    // ไฟล์นี้อยู่ใน git history ตลอดไป และไม่มีโค้ดใดอ่านสองฟิลด์นี้: generate ใหม่
    // จึงต้องไม่พาอีเมลที่ทำงานหรือเบอร์มือถือกลับมา ถ้ามีคนเติมกลับใน generator
    // assertion นี้คือด่านที่ fail ก่อน
    const PERSONAL_FIELDS = ["mail", "tel"] as const;
    const all = [...RD_PERSONS, ...AGM_PERSONS, ...GPM_PERSONS, ...SFC_PERSONS];

    for (const option of all) {
      const present = Object.keys(option).filter(key => (PERSONAL_FIELDS as readonly string[]).includes(key));
      expect(present, `entry ${option.value} มี field ส่วนตัว`).toEqual([]);
    }
  });
});
