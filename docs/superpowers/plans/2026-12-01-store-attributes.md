# Store Attributes (Lotus's) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่ม attribute/metadata ให้ Store CRUD (สถานที่, โซน, format, ผู้รับผิดชอบ, เวลาเปิด-ปิด, lat/long, address) โดยอ้าง location จาก Area Management (District) และไม่ทำให้ Store CRUD เดิมพังแม้ Backend จะยังไม่รองรับ `StoreInput` ใหม่

**Architecture:** แยก UI ใหม่ออกเป็นคอมโพเนนต์อิสระใน `src/cms/components/crm/stores/form/` ที่รับข้อมูลผ่าน props ล้วน (ไม่แตะ `crm/Form.tsx`, `crm/View.tsx`, `types/product.ts`) ข้อมูลตัวเลือกที่ยังไม่มี API ถูก generate จาก CSV ลง `src/cms/mocks/storeLookups.ts` แล้วห่อด้วย hook façade ที่มี shape เดียวกับ RTK query ในอนาคต การเขียน payload ผ่าน pure builder ตัวเดียวที่คุมด้วย `STORE_WRITE_MODE` — ระหว่างที่ยังเป็น `pending-backend` payload ที่ส่งออกจะเหมือนของวันนี้ทุก byte

**Tech Stack:** React 19 + TypeScript (strict, `noUnusedLocals`/`noUnusedParameters`), RTK Query, Vitest (`vitest run`, jsdom ผ่าน docblock + `createRoot`/`act` — **ไม่มี** `@testing-library/react`), Tailwind v4, i18n catalog loader (`public/i18n/{en,th,cn}.json`)

**Spec:** การตัดสินใจ D1–D5 ในบทสนทนา + `docs/loop Email Update (Mar 25).csv` (แหล่งค่า distinct ทุกตัวที่อ้างในแผนนี้)

## Global Constraints

- **ฟิลด์ใหม่ทุกตัวบน `Store` ต้องเป็น optional** — `useReadStoreQuery` ถูกใช้ต่อใน `ProductView`, `ProductStock`, `InventoryView`, `InventoryStock`, `StockModal`, `StockInBarcodeForm`, `__InventoryRequestView`; required field จะทำให้ `tsc -b` พังทุกจุด
- **ห้ามเพิ่ม key ใหม่ลง `StoreQueryParams`** — `params` ถูก merge เข้า GraphQL `input` ตรงๆ และ `ListDataInput` ไม่มี `distId`/`zone`/`storeFormat` → `BAD_USER_INPUT` ทั้ง query. filter ใหม่ทั้งหมดทำ client-side
- **ห้ามแก้** `src/cms/components/crm/Form.tsx`, `src/cms/components/crm/View.tsx`, `src/cms/types/product.ts` — UI ใหม่ต้อง independent ตาม D4
- **`STORE_WRITE_MODE` default = `"pending-backend"`** และระหว่างนี้ payload ที่ส่งออกต้องเท่ากับของวันนี้เป๊ะ: `{ active, discount, en, th }`
- **CSV ไม่มี Thai เลย** (0 Thai codepoint, `?` 183,374 ตัว) → ห้าม seed `th` จาก CSV ไม่ว่ากรณีใด
- **D1:** `Store.en`/`Store.th` = ชื่อ District เปล่าๆ (`HYPERMARKET_SEACON`) ไม่ใช่ composite; composite เป็น label ที่โชว์ใน dropdown เท่านั้น
- **D2:** person field เก็บ **code เดียว** แล้ว derive name/mail จาก lookup
- **D5:** เวลาเปิด-ปิด normalize เป็น `openTime`, `closeTime`, `is24Hours`
- **ห้ามมีฟิลด์ `locationCode`, `region`, `province`** ใน Store (ตัดออกตาม requirement) และ **ห้ามเพิ่มฟิลด์ ID ใหม่** — ใช้ `id` เดิม (`BaseEntity`); `storeId` เดิมคงไว้เพราะเป็น key ที่ API ใช้ใน path ของ update/delete ไม่ใช่ "Store ID" ที่ถูกตัดออก
- i18n: เพิ่ม key ครบทั้ง `en`, `th`, `cn`; ใช้ `t(key)` เดี่ยวๆ **ห้าม** `t(key) || "..."` (fallback ไม่มีวันทำงาน)
- repo ไม่มี CI และไม่มี git hook → ทุก task ต้องรัน `pnpm test`, `npx tsc -b`, `pnpm lint` เอง
- ทุก commit message ลงท้ายด้วย trailer สองบรรทัดนี้เสมอ และห้ามใช้ `--no-verify`:
  ```
  Co-authored-by: Monarch <sky-ai@skyai.co.th>
  AI-Assisted: Monarch (org-default)
  ```

## Review Focus

1. **Store ที่ district ถูกลบ/เปลี่ยนชื่อใน Area Management** — dropdown จะ match ไม่ได้ ผู้ใช้ต้องเห็นข้อความ "ไม่พบใน Area" พร้อมค่าเดิม ไม่ใช่ช่องว่างเงียบๆ
2. **`latitude`/`longitude` ของ 2 แถวที่เป็น `TBC`** — ต้อง parse เป็น `null` ได้ และห้ามบล็อกการ save
3. **`th` (ชื่อ Store ภาษาไทย) ไม่มีแหล่งข้อมูล** — ต้องไม่ถูก auto-fill ด้วยภาษาอังกฤษหรือ `?`; ถ้า District ไม่มี `th` ต้องปล่อยว่างและบอกผู้ใช้
4. **การ save ขณะ `pending-backend`** — payload ต้องไม่มี key ใหม่แม้แต่ตัวเดียว (พิสูจน์ได้ด้วย test ที่เทียบ object ตรงๆ)
5. **person lookup แบบ code-based** — `Not in scope` เป็น sentinel และ `Vacancy` ถูกใช้ร่วม 3 GPM code; ถ้า key ด้วย mail จะยุบคนละคนเป็นคนเดียวกัน
6. **`distId` ซ้ำข้ามจังหวัด** — value ของ option ต้องเป็น composite `${countryId}|${provId}|${distId}`

---

### Task 1: Lookup data จาก CSV + hook façade

**Files:**
- Create: `scripts/generate-store-lookups.mjs`
- Create (generated): `src/cms/mocks/storeLookups.ts`
- Test: `src/cms/mocks/storeLookups.test.ts`
- Create: `src/cms/hooks/useStoreLookups.ts`
- Modify: `src/cms/hooks/index.ts` (เพิ่ม export หนึ่งบรรทัด)

**Interfaces:**
- Produces:
  ```ts
  export interface LookupOption { value: string; label: string }
  export interface PersonLookupOption extends LookupOption { name: string; mail: string; tel?: string }

  export const STORE_FORMATS: LookupOption[];   // value = ค่าดิบใน CSV เช่น "Mini Supermarket"
  export const STORE_ZONES: LookupOption[];     // 12
  export const AGM_ZONES: LookupOption[];       // 51
  export const RD_PERSONS: PersonLookupOption[];  // 4, value = ชื่อ (CSV ไม่มี code)
  export const AGM_PERSONS: PersonLookupOption[]; // 51, value = "Hyper AGM-11"
  export const GPM_PERSONS: PersonLookupOption[]; // 69, value = "GPM 37"
  export const SFC_PERSONS: PersonLookupOption[]; // 207 (หลัง merge) value = "SFC - ... - 10"
  export const PERSON_NOT_IN_SCOPE = "not-in-scope";

  // src/cms/hooks/useStoreLookups.ts
  export interface StoreLookups {
    storeFormats: LookupOption[]; storeZones: LookupOption[]; agmZones: LookupOption[];
    rdPersons: PersonLookupOption[]; agmPersons: PersonLookupOption[];
    gpmPersons: PersonLookupOption[]; sfcPersons: PersonLookupOption[];
    isLoading: boolean;
  }
  export const useStoreLookups: () => StoreLookups;
  ```

- [ ] **Step 1: เขียน test ที่ fail ก่อน**

`src/cms/mocks/storeLookups.test.ts` — pin ทั้ง "(จำนวนที่วัดได้จาก CSV)" และ "(key ไม่ซ้ำ, code→mail 1:1)"

```ts
import { describe, expect, it } from "vitest";
import {
  AGM_PERSONS, AGM_ZONES, GPM_PERSONS, RD_PERSONS, SFC_PERSONS,
  STORE_FORMATS, STORE_ZONES, type PersonLookupOption
} from "./storeLookups";

// ตัวเลข RAW วัดจาก docs/loop Email Update (Mar 25).csv แล้ว (2,492 แถว, 31 คอลัมน์)
const RAW_DISTINCT = { format: 4, zone: 12, agmZone: 51, rd: 4, agm: 51, gpm: 69, sfc: 208 };

describe("storeLookups", () => {
  it("มีจำนวนรายการเท่ากับค่าที่วัดจาก CSV (หลัง normalize ที่ประกาศไว้)", () => {
    expect(STORE_FORMATS).toHaveLength(RAW_DISTINCT.format);
    expect(STORE_ZONES).toHaveLength(RAW_DISTINCT.zone);
    expect(AGM_ZONES).toHaveLength(RAW_DISTINCT.agmZone);
    expect(RD_PERSONS).toHaveLength(RAW_DISTINCT.rd);
    expect(AGM_PERSONS).toHaveLength(RAW_DISTINCT.agm);
    expect(GPM_PERSONS).toHaveLength(RAW_DISTINCT.gpm);
    // 208 ดิบ → merge "Not in scope"/"Not In Scope" เป็น sentinel ตัวเดียว
    expect(SFC_PERSONS).toHaveLength(RAW_DISTINCT.sfc - 1);
  });

  it("ทุก person list ใช้ code ซ้ำไม่ได้ และ code หนึ่งชี้ได้แค่ mail เดียว", () => {
    for (const list of [AGM_PERSONS, GPM_PERSONS, SFC_PERSONS] as PersonLookupOption[][]) {
      const codes = list.map(item => item.value);
      expect(new Set(codes).size).toBe(codes.length);
      const mailsByCode = new Map<string, Set<string>>();
      for (const item of list) {
        if (!mailsByCode.has(item.value)) mailsByCode.set(item.value, new Set());
        mailsByCode.get(item.value)!.add(item.mail);
      }
      for (const [code, mails] of mailsByCode) {
        expect(mails.size, `code ${code} ชี้หลาย mail`).toBe(1);
      }
    }
  });

  it("ไม่มีค่า Thai ปลอม หลุดมาจาก CSV (ซึ่ง Thai ถูกทำลายเป็น '?')", () => {
    const all = [...STORE_FORMATS, ...STORE_ZONES, ...AGM_ZONES, ...RD_PERSONS, ...AGM_PERSONS, ...GPM_PERSONS, ...SFC_PERSONS];
    for (const option of all) {
      expect(option.label, `label มี '?' : ${option.value}`).not.toMatch(/\?/);
      expect(option.label.trim()).toBe(option.label);
    }
  });
});
```

- [ ] **Step 2: รันให้เห็นว่า fail**

Run: `pnpm test src/cms/mocks/storeLookups.test.ts`
Expected: FAIL — `Failed to resolve import "./storeLookups"`

- [ ] **Step 3: เขียน generator แล้วรัน**

`scripts/generate-store-lookups.mjs` — อ่าน CSV ด้วย `latin1`, parse แบบ RFC4180 (quote-aware; ไฟล์มี quoted field ที่มี comma อยู่จริง เช่น `"13.6924626,100.6485545"`), แล้ว:

| กลุ่ม | source column | `value` | `label` | `name`/`mail`/`tel` |
|---|---|---|---|---|
| `STORE_FORMATS` | `Format` | ค่าดิบ | ค่าดิบ | — |
| `STORE_ZONES` | `ZONE` | ค่าดิบ | ค่าดิบ | — |
| `AGM_ZONES` | ` AGM ZONE` (มีช่องว่างนำหน้า) | ค่าดิบ | ค่าดิบ | — |
| `RD_PERSONS` | `RD` | ชื่อ | ชื่อ | name = ชื่อ |
| `AGM_PERSONS` | `AGM No.` + `AGM Name` + `AGM Mail` | `AGM No.` | `AGM Name` | name = ส่วนหลัง code, mail |
| `GPM_PERSONS` | `GPM` + `GPM Mail` | `GPM <n>` (จาก regex `/^(GPM\s+\d+)\s+(.*)$/`) | ค่าดิบของ `GPM` | name = กลุ่มที่ 2, mail |
| `SFC_PERSONS` | `SFC Assignment` + `SFC` + `SFC Mail` + `SFC Tel.` | `SFC Assignment` | `SFC Assignment` | name = `SFC`, mail, tel |

Normalization ที่อนุญาต **เท่านั้น** (ต้องมี comment กำกับในไฟล์ที่ generate):
1. `trim()` ทุกค่า และยุบช่องว่างซ้ำเป็นช่องเดียว
2. ค่าที่ normalize แล้วเท่ากันแบบ case-insensitive ให้เหลือตัวแรก (ใช้กับ `Not in scope`/`Not In Scope`)
3. ค่า `SFC`/`SFC Mail`/`SFC Tel.` ที่เป็น "not in scope" (ไม่สน case) → แทน `value` ด้วย `PERSON_NOT_IN_SCOPE` และไม่ใส่ใน `SFC_PERSONS`
4. ค่า `GPM` ที่ mail เป็น `Vacancy` ให้ **คงไว้แยกกัน** (ห้ามยุบตาม mail)

ให้ generator พิมพ์ตาราง `RAW distinct | NORMALISED` ออกมา แล้ว assert ว่า RAW ตรงกับ `RAW_DISTINCT` ใน test ก่อนเขียนไฟล์

- [ ] **Step 4: รัน test ให้ผ่าน**

Run: `pnpm test src/cms/mocks/storeLookups.test.ts`
Expected: PASS ทั้ง 3 case
ถ้าจำนวนไม่ตรง: ห้ามแก้ตัวเลขใน test ให้ตรงกับ output เงียบๆ — ให้รายงานส่วนต่าง (ค่า RAW vs NORMALISED ที่ generator พิมพ์) ว่าเกิดจาก merge ข้อไหน แล้วอัปเดตทั้ง `RAW_DISTINCT` และ rationale ใน test พร้อมกัน

- [ ] **Step 5: เขียน façade hook**

`src/cms/hooks/useStoreLookups.ts` — คืนค่าคงที่จาก `storeLookups.ts` ตรงๆ, `isLoading: false`, พร้อม comment ว่า "เมื่อ API พร้อม ให้เปลี่ยน body ของ hook นี้เป็น RTK query; call site ไม่ต้องแก้" แล้วเพิ่ม `export { useStoreLookups } from "@/cms/hooks/useStoreLookups";` ใน `src/cms/hooks/index.ts`

- [ ] **Step 6: ตรวจ + commit**

Run: `pnpm test src/cms/mocks/storeLookups.test.ts && npx tsc -b && pnpm lint`
Expected: ผ่านทั้งหมด

```bash
git add scripts/generate-store-lookups.mjs src/cms/mocks/storeLookups.ts src/cms/mocks/storeLookups.test.ts src/cms/hooks/useStoreLookups.ts src/cms/hooks/index.ts
git commit -m "feat(store): generate Lotus's store lookup data from CSV" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 2: District options จาก Area Management

**Files:**
- Create: `src/cms/utils/storeDistrictOptions.ts`
- Test: `src/cms/utils/storeDistrictOptions.test.ts`
- Create: `src/cms/hooks/useStoreDistrictOptions.ts`
- Modify: `src/cms/hooks/index.ts`

**Interfaces:**
- Consumes: `AreaCountryTree` จาก `@/cms/types/area`, `useOrgAreaTrees` จาก `@/cms/hooks/useOrgAreaTrees`
- Produces:
  ```ts
  export interface StoreDistrictOption {
    value: string;      // `${countryId}|${provId}|${distId}`
    labelEn: string;    // `${district.en}-${province.en}-${country.en}`
    labelTh: string;
    countryId: string; provId: string; distId: string;
    districtEn: string; districtTh: string;
    postcode?: string | null;
  }
  export const buildStoreDistrictOptions: (trees: AreaCountryTree[]) => StoreDistrictOption[];
  export const findStoreDistrictOption: (options: StoreDistrictOption[], value?: string) => StoreDistrictOption | undefined;

  // src/cms/hooks/useStoreDistrictOptions.ts
  export const useStoreDistrictOptions: () => { options: StoreDistrictOption[]; isLoading: boolean };
  ```

- [ ] **Step 1: เขียน test ที่ fail ก่อน** (fixture = ตัวอย่างที่ผู้ใช้ให้มาโดยตรง)

```ts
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
});
```

- [ ] **Step 2: รันให้เห็นว่า fail**

Run: `pnpm test src/cms/utils/storeDistrictOptions.test.ts`
Expected: FAIL — ไม่พบ module

- [ ] **Step 3: implement**

`buildStoreDistrictOptions` วน 3 ชั้น, ข้าม node ที่ `active === false` ทุกระดับ, ต่อ label ด้วย `-` ตรงๆ (ห้าม trim/escape ค่าที่มาจาก Area) และคืน array ที่เรียงตามลำดับ tree (ไม่ต้อง sort — ลำดับประเทศ/จังหวัดมาจาก API แล้ว)

- [ ] **Step 4: รัน test ให้ผ่าน**

Run: `pnpm test src/cms/utils/storeDistrictOptions.test.ts`
Expected: PASS ทั้ง 4 case

- [ ] **Step 5: เขียน hook**

`useStoreDistrictOptions` = `useOrgAreaTrees()` + `useMemo(() => buildStoreDistrictOptions(trees), [trees])` + คืน `isLoading` จาก hook เดิม; ลงทะเบียนใน `src/cms/hooks/index.ts`

- [ ] **Step 6: ตรวจ + commit**

Run: `pnpm test src/cms/utils/storeDistrictOptions.test.ts && npx tsc -b`
Expected: ผ่าน

```bash
git add src/cms/utils/storeDistrictOptions.ts src/cms/utils/storeDistrictOptions.test.ts src/cms/hooks/useStoreDistrictOptions.ts src/cms/hooks/index.ts
git commit -m "feat(store): build district options from Area Management tree" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 3: Types + write-mode contract + payload builder

**Files:**
- Modify: `src/cms/types/store.ts`
- Create: `src/cms/utils/storeAttributeContract.ts`
- Create: `src/cms/utils/storePayload.ts`
- Test: `src/cms/utils/storePayload.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types/store.ts
  export type StoreFormat = "Hypermarket" | "Supermarket" | "Mini Supermarket" | "CPFM";
  export interface Store extends BaseEntity {
    active: boolean; discount: number; en: string; id: string;
    orgId: string; storeId: string; th: string;
    countryId?: string; provId?: string; distId?: string;
    zone?: string; storeFormat?: StoreFormat;
    storeCode?: string; rmsCode?: string;
    address?: string; storeEmail?: string; storeTel?: string; tel2?: string;
    storeManagerName?: string; storeManagerTel?: string;
    agmZone?: string; agmCode?: string; rdCode?: string; gpmCode?: string; sfcCode?: string;
    goLiveDate?: string; openTime?: string; closeTime?: string; is24Hours?: boolean;
    latitude?: number | null; longitude?: number | null;
    remark?: string;
  }
  // StoreCreateData / StoreUpdateData: คงชื่อเดิมไว้ทั้งคู่ (call site อ้างอยู่) แต่เพิ่ม key ชุดเดียวกันทั้งหมดแบบ optional

  // utils/storeAttributeContract.ts
  export type StoreWriteMode = "pending-backend" | "live";
  export const STORE_WRITE_MODE: StoreWriteMode;   // = "pending-backend"
  export const STORE_ATTRIBUTE_KEYS: readonly string[]; // คีย์ใหม่ทั้งหมดที่ payload builder ต้องตัดออกเมื่อ pending

  // utils/storePayload.ts
  export interface StoreFormValues {
    en: string; th: string; discount: number; active: boolean;
    countryId?: string; provId?: string; distId?: string;
    zone?: string; storeFormat?: StoreFormat;
    storeCode?: string; rmsCode?: string; address?: string;
    storeEmail?: string; storeTel?: string; tel2?: string;
    storeManagerName?: string; storeManagerTel?: string;
    agmZone?: string; agmCode?: string; rdCode?: string; gpmCode?: string; sfcCode?: string;
    goLiveDate?: string; openTime?: string; closeTime?: string; is24Hours?: boolean;
    latitude?: number | null; longitude?: number | null; remark?: string;
  }
  export const toStoreFormValues: (store: Store | null) => StoreFormValues;
  export const toStoreWritePayload: (form: StoreFormValues) => StoreCreateData | StoreUpdateData;
  /** export เพื่อ test เท่านั้น — public builder อ่าน STORE_WRITE_MODE เอง ห้ามให้ call site ใช้ตัวนี้ */
  export const toStoreWritePayloadWithMode: (form: StoreFormValues, mode: StoreWriteMode) => StoreCreateData | StoreUpdateData;
  export const parseCoordinate: (raw: unknown) => number | null;
  ```

- [ ] **Step 1: เขียน test ที่ fail ก่อน** — ข้อสำคัญที่สุดของ task นี้คือเคสแรก

```ts
import { describe, expect, it } from "vitest";
import { STORE_WRITE_MODE } from "./storeAttributeContract";
import { parseCoordinate, toStoreFormValues, toStoreWritePayload, type StoreFormValues } from "./storePayload";

const FULL: StoreFormValues = {
  en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์", discount: 5, active: true,
  countryId: "REG-HS", provId: "BKK", distId: "SEACON", zone: "Hyper_BKK/Vicinities",
  storeFormat: "Hypermarket", storeCode: "5001", rmsCode: "5001", address: "99 ถนนพระราม 1",
  storeEmail: "store001@lotuss.com", storeTel: "27219088", tel2: "0",
  storeManagerName: "Chatchada Sukcharoen", storeManagerTel: "095-459-2068",
  agmZone: "Hyper Area General Manager 11_Eastern (Upper)", agmCode: "Hyper AGM-11",
  rdCode: "Panreuthai Julmaneotee", gpmCode: "GPM 37", sfcCode: "SFC - Bangkok 2 - 3",
  goLiveDate: "1994-10-28", openTime: "09:00", closeTime: "21:00", is24Hours: false,
  latitude: 13.6924626, longitude: 100.6485545, remark: "",
};

describe("toStoreWritePayload", () => {
  it("pending-backend: payload ต้องเหมือนของวันนี้เป๊ะ ไม่มี key ใหม่เลย", () => {
    expect(STORE_WRITE_MODE).toBe("pending-backend");
    expect(toStoreWritePayload(FULL)).toEqual({
      active: true, discount: 5, en: "HYPERMARKET_SEACON", th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
    });
  });

  it("live: ส่ง attribute ใหม่ครบทุกคีย์ที่ประกาศไว้", () => {
    // implementer: ตั้ง mode = "live" ผ่านการ inject/เทสต์ helper ที่อ่าน mode
    // (ใช้ toStoreWritePayloadWithMode(FULL, "live") — ไม่แก้ global mode)
    const payload = toStoreWritePayloadWithMode(FULL);
    for (const key of STORE_ATTRIBUTE_KEYS) {
      expect(Object.prototype.hasOwnProperty.call(payload, key), `ขาด key ${key}`).toBe(true);
    }
  });

  it("is24Hours = true ต้องเคลียร์ openTime/closeTime", () => {
    const payload = toStoreWritePayloadWithMode({ ...FULL, is24Hours: true });
    expect(payload.openTime).toBeUndefined();
    expect(payload.closeTime).toBeUndefined();
    expect(payload.is24Hours).toBe(true);
  });

  it("ตัวเลขที่ผู้ใช้พิมพ์เป็น string ต้องถูก coerce", () => {
    const payload = toStoreWritePayloadWithMode({ ...FULL, discount: "5" as unknown as number });
    expect(payload.discount).toBe(5);
  });
});

describe("parseCoordinate", () => {
  it("แปลง 'TBC' เป็น null ไม่ใช่ 0 หรือ NaN", () => {
    expect(parseCoordinate("TBC")).toBeNull();
    expect(parseCoordinate("")).toBeNull();
    expect(parseCoordinate(null)).toBeNull();
    expect(parseCoordinate("13.6924626")).toBe(13.6924626);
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
});
```

> หมายเหตุสำหรับ implementer: `toStoreWritePayloadWithMode` เป็น **internal helper ที่ต้อง export เพื่อ test เท่านั้น** (เช่น `export const toStoreWritePayloadWithMode = (form, mode) => …`) — `toStoreWritePayload` public ยังอ่าน `STORE_WRITE_MODE` และต้องไม่ถูกแก้ในเทสต์ เพราะ test แรกต้องพิสูจน์ default ของจริง

- [ ] **Step 2: รันให้เห็นว่า fail**

Run: `pnpm test src/cms/utils/storePayload.test.ts`
Expected: FAIL — ไม่พบ module

- [ ] **Step 3: implement types + contract + builder**

`STORE_ATTRIBUTE_KEYS` = `["countryId","provId","distId","zone","storeFormat","storeCode","rmsCode","address","storeEmail","storeTel","tel2","storeManagerName","storeManagerTel","agmZone","agmCode","rdCode","gpmCode","sfcCode","goLiveDate","openTime","closeTime","is24Hours","latitude","longitude","remark"]`

`toStoreWritePayload` สร้าง object แบบ **whitelist** (ห้าม spread form), เริ่มด้วย 4 คีย์เดิมเสมอ แล้วเดิม key ใหมjก็ต่อเมื่อ `STORE_WRITE_MODE === "live"` — และเมื่อ `live` ให้สร้างจาก `STORE_ATTRIBUTE_KEYS` ไม่ใช่ list ที่พิมพ์ซ้ำ (เพื่อให้ test กับของจริงอ้าง source เดียวกัน)

- [ ] **Step 4: รัน test ให้ผ่าน**

Run: `pnpm test src/cms/utils/storePayload.test.ts && npx tsc -b`
Expected: PASS

- [ ] **Step 5: commit**

```bash
git add src/cms/types/store.ts src/cms/utils/storeAttributeContract.ts src/cms/utils/storePayload.ts src/cms/utils/storePayload.test.ts
git commit -m "feat(store): add attribute types and gated write payload builder" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 4: `StoreFormModal` แบบ independent (ยังไม่ต่อกับ StoreView)

**Files:**
- Create: `src/cms/components/crm/stores/form/StoreFormModal.tsx`
- Create: `src/cms/components/crm/stores/form/storeFormFields.ts`
- Create: `src/cms/components/crm/stores/form/StoreDistrictSelect.tsx`
- Create: `src/cms/components/crm/stores/form/StoreOpeningHoursField.tsx`
- Test: `src/cms/components/crm/stores/form/StoreFormModal.test.tsx`

**Interfaces:**
- Consumes: `StoreFormValues`/`toStoreFormValues` (Task 3), `StoreDistrictOption`/`findStoreDistrictOption` (Task 2), `StoreLookups`/`PersonLookupOption` (Task 1)
- Produces:
  ```ts
  export interface StoreFormModalProps {
    open: boolean;
    store: Store | null;                 // null = create
    loading?: boolean;
    title: string; submitLabel: string; cancelLabel: string;
    districtOptions: StoreDistrictOption[];
    lookups: StoreLookups;
    onSubmit: (values: StoreFormValues) => void | Promise<void>;
    onCancel: () => void;
  }
  export const StoreFormModal: (props: StoreFormModalProps) => React.ReactElement | null;
  ```
  **ห้าม** ให้ modal เรียก hook ที่อ่าน store/context ใดๆ (ยกเว้น `useTranslation`) — ข้อมูลทุกอย่างเข้ามาทาง props

- [ ] **Step 1: เขียน test ที่ fail ก่อน** (ใช้ pattern `createRoot` + `act` + mock `useTranslation` เหมือน test DOM ที่มีอยู่)

Test ต้องครอบ 5 ข้อนี้:
1. render ได้โดยไม่มี Provider ใดๆ (พิสูจน์ความเป็น independent ตาม D4)
2. `store` ที่ยังไม่มี attribute → ช่อง `en`/`th` มีค่าเดิม, ไม่ crash
3. เลือก district แล้ว `en`/`th` ถูกเติมจาก district และเป็น **read-only** (`input.readOnly === true` หรือไม่มี input ให้พิมพ์)
4. district ที่ไม่พบใน options → แสดงข้อความ "ไม่พบใน Area" ไม่ใช่ช่องว่าง
5. `pending-backend` → เห็นข้อความแจ้งว่ายังบันทึกไม่ได้ และ input กลุ่มใหม่ถูก `disabled`
6. กด submit ด้วย `en` ว่าง → ไม่เรียก `onSubmit`

- [ ] **Step 2: รันให้เห็นว่า fail**

Run: `pnpm test src/cms/components/crm/stores/form/StoreFormModal.test.tsx`
Expected: FAIL — ไม่พบ module

- [ ] **Step 3: implement**

- `storeFormFields.ts`: descriptor type ของตัวเอง (`{ key, label, type, section, span, options? }`) — **ห้าม** import `FieldConfig` จาก `types/product.ts`
- 5 section: Identity (`storeCode`, `rmsCode`, `storeFormat`, `active`), Location (`district`, `zone`, `address`), Operation (`openTime`/`closeTime`/`is24Hours`, `goLiveDate`, `discount`), People (`rdCode`, `agmZone`, `agmCode`, `gpmCode`, `sfcCode`, `storeManagerName`, `storeManagerTel`), Contact (`storeEmail`, `storeTel`, `tel2`, `latitude`, `longitude`, `remark`)
- input type ตามที่ตกลง: format/zone/rd = `Select`; agmZone/agmCode/gpmCode/sfcCode/district = `CustomizableSelect multiple={false}`; `is24Hours` = `Checkbox`; address/remark = textarea; lat/long/goLiveDate/openTime/closeTime = `Input` ด้วย `type` ที่ถูกต้อง
- `StoreDistrictSelect`: `CustomizableSelect` + `findStoreDistrictOption` เพื่อแสดง label ตาม `language`, และ fallback "ไม่พบใน Area"
- Validation: required = `en`, `storeFormat`, `distId`
  - `en`/`th` เป็น **read-only** ที่ถูกเติมจาก district ที่เลือก — **แต่** ถ้า `district.th` ว่าง (Area ยังไม่มีชื่อไทย ซึ่งเป็นสถานะจริงของข้อมูลชุดนี้) ให้ `th` **กลับมาแก้ไขได้** พร้อม hint `crud.store.form.district_autofilled_hint` และ **ห้าม** เติม `th` ด้วยภาษาอังกฤษหรือ `?` เด็ดขาด
  - `th` **ไม่ใช่** required (เพราะ derive จาก Area ที่อาจไม่มีค่า) — ถ้าปล่อยว่างต้องบันทึกได้
  - lat/long ยอมว่าง; `parseCoordinate` เป็นตัวแปลงเดียว

- [ ] **Step 4: รัน test ให้ผ่าน**

Run: `pnpm test src/cms/components/crm/stores/form/StoreFormModal.test.tsx && npx tsc -b`
Expected: PASS ทั้ง 6 case

- [ ] **Step 5: commit** (ยังไม่แตะ StoreView)

```bash
git add src/cms/components/crm/stores/form
git commit -m "feat(store): add independent store form modal with new attributes" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 5: ต่อ `StoreFormModal` เข้า `StoreView` (บล็อกเดียว, revert ได้)

**Files:**
- Modify: `src/cms/components/crm/stores/StoreView.tsx` (เฉพาะบล็อก `{showForm && <Form … />}` และ `handleSubmit`)

**Interfaces:**
- Consumes: `StoreFormModal` (Task 4), `toStoreWritePayload` (Task 3), `useStoreLookups` (Task 1), `useStoreDistrictOptions` (Task 2)
- Produces: `StoreView` ที่ยังเก็บ `View`, `columns`, `filters`, `handleDelete`, `StoreStockModal` เดิมไว้ครบ

- [ ] **Step 1: แก้ `handleSubmit` ให้เรียก builder**

```ts
const handleSubmit = async (values: StoreFormValues) => {
  const payload = toStoreWritePayload(values);   // คุมด้วย STORE_WRITE_MODE
  // …ส่วนที่เหลือของ try/catch เดิมไม่แก้
};
```

- [ ] **Step 2: เปลี่ยนเฉพาะ JSX ของ modal**

ลบ `{showForm && <Form … />}` ออก ใส่ `{showForm && <StoreFormModal … />}` โดยส่ง `store={editingStore}`, `districtOptions`, `lookups`, `onSubmit={handleSubmit}` — และ **ลบ `formFields` ที่ไม่ใช้แล้ว** ออก (ถ้าเหลือ unused จะทำให้ `tsc -b` fail ด้วย `noUnusedLocals`)

- [ ] **Step 3: ตรวจว่า payload ยังเหมือนเดิม (หลักฐาน ไม่ใช่ความเชื่อ)**

Run: `pnpm test` (ทั้ง suite) + `npx tsc -b` + `pnpm lint`
Expected: ผ่านทั้งหมด; และ `pnpm test src/cms/utils/storePayload.test.ts` ยังยืนยัน `pending-backend → { active, discount, en, th }`

- [ ] **Step 4: smoke test บน dev server**

`pnpm dev` → เปิดหน้า Stores → สร้าง store ใหม่ 1 รายการ แล้วดู request body ใน Network ว่าเป็น `{ active, discount, en, th }` เท่านั้น (ถ้า GraphQL ให้ดู `variables.input`) แล้วแก้ไขและลบรายการนั้น
Expected: ทั้ง 3 operation สำเร็จเหมือนก่อนแก้; ช่อง attribute ใหม่แสดงแต่ disabled พร้อมข้อความแจ้ง

- [ ] **Step 5: commit**

```bash
git add src/cms/components/crm/stores/StoreView.tsx
git commit -m "feat(store): wire store form modal into store view" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 6: คอลัมน์ + filter ฝั่ง client

**Files:**
- Create: `src/cms/utils/storeListFilters.ts`
- Test: `src/cms/utils/storeListFilters.test.ts`
- Modify: `src/cms/components/crm/stores/StoreView.tsx` (`columns`, `filters`, และ `useMemo` ที่กรอง `allStores`)

**Interfaces:**
- Produces:
  ```ts
  export interface StoreListFilterState { zone?: string; storeFormat?: string; districtValue?: string; active?: boolean }
  export const filterStores: (stores: Store[], filters: StoreListFilterState) => Store[];
  export const storeDistrictLabel: (
    store: Store, options: StoreDistrictOption[], language: string,
  ) => { label: string; missing: boolean };
  ```

- [ ] **Step 1: เขียน test ที่ fail ก่อน**

ต้องมี case เหล่านี้: กรอง `zone` ตรง/ไม่ตรง; `storeFormat`; `districtValue` เทียบแบบ composite; `active` (bool ต้องแยก `undefined` = ไม่กรอง ออกจาก `false`); `storeDistrictLabel` คืน `missing: true` เมื่อ store มี `distId` ที่ไม่มีใน options และ `label` ต้อง **ไม่ใช่ string ว่าง**

- [ ] **Step 2: รันให้เห็นว่า fail**

Run: `pnpm test src/cms/utils/storeListFilters.test.ts`
Expected: FAIL — ไม่พบ module

- [ ] **Step 3: implement**

`filterStores` รับ `Store[]` และกรองแบบ AND; ค่า `undefined` = ไม่กรอง (ห้ามใช้ `!filters.active` เพราะจะกลายเป็นกรอง `false`)

- [ ] **Step 4: รัน test ให้ผ่าน**

Run: `pnpm test src/cms/utils/storeListFilters.test.ts`
Expected: PASS

- [ ] **Step 5: เพิ่มลง `StoreView`**

- `columns`: เพิ่ม `storeFormat`, `zone`, `district` (ใช้ `storeDistrictLabel`; ถ้า `missing` ให้แสดง `-` พร้อม tooltip "ไม่พบใน Area")
- `filters`: เพิ่ม filter แบบ `select` สำหรับ `zone`, `storeFormat`, `district` **ผ่าน `filters` ของ `View` ตามปกติ** — `View` เขียนค่าลง `query` ผ่าน `onQueryChange` เสมอ แยกไม่ได้
- **เพราะฉะนั้นต้องตัด key ที่ API ไม่รู้จักออกตอนยิง request** (ถ้าไม่ทำ จะได้ `BAD_USER_INPUT` ทั้ง query):
  ```ts
  // query ที่ View ใช้ กับ params ที่ยิง API ต้องเป็นคนละชุด
  const API_SAFE_KEYS = ["start", "length", "search", "active", "orderBy", "direction"] as const;
  const apiQuery = useMemo(
    () => Object.fromEntries(
      Object.entries(query).filter(([key]) => (API_SAFE_KEYS as readonly string[]).includes(key))
    ) as unknown as StoreQueryParams,
    [query]
  );
  useReadStoreQuery({ ...apiQuery, start: 0, length: ALL_RECORDS_LENGTH });
  ```
  (`API_SAFE_KEYS` = intersection ของ `StoreQueryParams` กับ GraphQL `ListDataInput` — ห้ามขยายโดยไม่ introspect ก่อน)
- กรอง `allStores` ด้วย `filterStores(allStores, { zone: query.zone, storeFormat: query.storeFormat, districtValue: query.districtValue })` **ก่อน** slice หน้า
- คง `active` ไว้ที่ server filter เดิม (ทำงานอยู่แล้ว) และห้ามใส่ `zone`/`storeFormat`/`districtValue` ลง type `StoreQueryParams`

- [ ] **Step 6: ตรวจ + commit**

Run: `pnpm test && npx tsc -b && pnpm lint`
Expected: ผ่าน

```bash
git add src/cms/utils/storeListFilters.ts src/cms/utils/storeListFilters.test.ts src/cms/components/crm/stores/StoreView.tsx
git commit -m "feat(store): show new store attributes in list with client-side filters" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 7: i18n ครบ 3 catalog

**Files:**
- Modify: `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json` (ใต้ `crud.store.form.*` และ `crud.store.list.header.*`)

- [ ] **Step 1: เพิ่ม key ให้ครบทั้ง 3 ไฟล์ในชุดเดียวกัน**

ต้องมีอย่างน้อย: `storeCode`, `rmsCode`, `storeFormat`, `zone`, `district`, `address`, `storeEmail`, `storeTel`, `tel2`, `storeManagerName`, `storeManagerTel`, `agmZone`, `rdCode`, `agmCode`, `gpmCode`, `sfcCode`, `goLiveDate`, `openTime`, `closeTime`, `is24Hours`, `latitude`, `longitude`, `remark`, และข้อความ `district_missing`, `district_autofilled_hint`, `pending_backend_notice`

th ต้องเป็นภาษาไทยจริง (ห้ามลอกจาก en) และ cn ต้องมีค่าจริงเช่นกัน

- [ ] **Step 2: ตรวจด้วย node (ห้ามใช้ `ConvertFrom-Json` — มันยุบ key ที่ต่างแค่ตัวพิมพ์และ error)**

Run:
```bash
node -e "for (const f of ['en','th','cn']) { const j = JSON.parse(require('fs').readFileSync('public/i18n/'+f+'.json','utf8')); const need = ['storeCode','rmsCode','storeFormat','zone','district','address','pending_backend_notice','district_missing']; for (const k of need) if (!j.crud.store.form[k] && !j.crud.store.list.header[k]) throw new Error(f+' ขาด '+k); } console.log('i18n ok')"
```
Expected: `i18n ok`

- [ ] **Step 3: commit**

```bash
git add public/i18n/en.json public/i18n/th.json public/i18n/cn.json
git commit -m "feat(store): add i18n keys for store attributes" -m "Co-authored-by: Monarch <sky-ai@skyai.co.th>" -m "AI-Assisted: Monarch (org-default)"
```

---

### Task 8: Final verification

- [ ] **Step 1:** `pnpm test` → ทุก test ผ่าน (รวม test เดิมของ area/organization settings ที่อาจได้รับผลจาก hook ที่เพิ่มใน barrel)
- [ ] **Step 2:** `npx tsc -b` → ผ่าน; ยืนยันว่า 6 จอที่อ่าน store ไม่พัง
- [ ] **Step 3:** `pnpm lint` → ไม่มี error ใหม่
- [ ] **Step 4:** ตรวจ `git diff --stat` ว่า **ไม่มี** `src/cms/components/crm/Form.tsx`, `View.tsx`, `src/cms/types/product.ts`, `src/cms/store/api/storeApi.ts`, `src/cms/store/api/graphql/storeQueries.ts` อยู่ในรายการ (ตาม D4 และเพื่อยืนยันว่า contract ยังไม่ถูกส่ง)
- [ ] **Step 5:** smoke test หน้า Stores: สร้าง/แก้/ลบ 1 รายการ + ตรวจ request body ว่ายังเป็น 4 คีย์เดิม → บันทึกผลใน PR description
- [ ] **Step 6:** เปิด BDR ถึง Backend แนบ payload ที่ FE design ไว้ (`STORE_ATTRIBUTE_KEYS` + ตัวอย่าง JSON จาก `toStoreWritePayload` ด้วย `mode="live"`) เพื่อให้เขาขยาย `StoreInput` ให้ตรง แล้วเมื่อ Backend พร้อมจึงเปลี่ยน `STORE_WRITE_MODE` เป็น `"live"` ในการเปลี่ยนแปลงครั้งถัดไป (คนละ PR)
