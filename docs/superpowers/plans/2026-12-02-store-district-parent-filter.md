# Store District Picker — Country/Province Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ให้ช่องเลือก "Store List" (ระดับ District ของ Area) ค้นหาได้โดยมี Dropdown ระดับ Country และ Province เป็นตัวกรอง, label ในแต่ละระดับแยกจากกัน, เลือก District แล้วเติม Parent ให้, และ Payload ส่งเฉพาะ District

**Architecture:** Country/Province/District กลายเป็น state เดียวกันสามตัวใน draft ของ `StoreFormModal` (`countryValue` / `provValue` / `districtValue`) โดย `districtValue` ยังเป็น composite key `${countryId}|${provId}|${distId}` ที่มีอยู่แล้ว — Country/Province ทำหน้าที่เป็นทั้งตัวกรองและการแสดง Parent ที่เลือกอยู่ ไม่มีสำเนาข้อมูลชุดที่สอง ตรรกะการกรอง/label เป็น pure function ใน `@/cms/utils/storeDistrictOptions` ตาม pattern เดิมของ repo (ไม่มี React ในไฟล์ utils)

**Tech Stack:** React 19 + TypeScript, `pnpm test` (Vitest), RTK Query (`useOrgAreaTrees` เดิม), `CustomizableSelect` / `Select` จาก `@/core/components/form`

**Spec:** คำร้องของผู้ใช้ 5 ข้อ (2026-12-02) — ดู §"Requirement → สถานะปัจจุบัน" ด้านล่าง ซึ่งตรวจจากโค้ดจริงแล้ว

## Requirement → สถานะปัจจุบัน (ผลสำรวจ 2026-12-02)

| # | Requirement | สถานะในโค้ด |
|---|---|---|
| 1 | เพิ่ม Dropdown Province/Country ในช่องเลือก Store List | **ไม่มี** — `StoreDistrictSelect` เป็น dropdown เดียวจาก `buildStoreDistrictOptions`; Country/Province picker มีเฉพาะใน `StoreAreaCreateModal` (dialog สร้าง Area) |
| 2 | label แต่ละระดับแยกกัน ไม่ต่อชื่อ Province/Country ในระดับ District | **ตรงกันข้าม** — `labelEn/labelTh` = `${district}-${province}-${country}` และมี test ยืนยันอยู่ |
| 3 | ค้นหา Child เดี่ยว ๆ หรือ Parent → Filter Child | **ไม่มี** — `buildStoreDistrictOptions(trees)` คืนทุก district แบนราบ ไม่มี scope ตาม provId/countryId |
| 4 | เลือก Child แล้วเลือก Parent ให้ด้วย | **ไม่มี Parent control** — แต่ composite value มี countryId/provId อยู่แล้ว จึงได้มาฟรี |
| 5 | Payload ส่งเฉพาะ Store List (District) | **ตรงกันข้าม** — `STORE_ATTRIBUTE_KEYS` มี `countryId`,`provId`,`distId` และ `fromStoreFormDraft` เขียนทั้งสามค่า (วันนี้ยังไม่ถึง server เพราะ `STORE_WRITE_MODE = "pending-backend"` ส่งแค่ 4 คีย์เดิม) |

ชื่อในโค้ด: ฟิลด์นี้ชื่อ **`district`** (`crud.store.form.district.label` = "อำเภอ / พื้นที่") ไม่มีคำว่า "Store List" ในโค้ด — ในเทนแนนต์นี้ ระดับ district ของ Area เก็บชื่อสาขา (เช่น `HYPERMARKET_SEACON`) ตาม decision D1

## Global Constraints

- `STORE_WRITE_MODE` ยังเป็น `"pending-backend"` — งานนี้ **ห้าม** เปลี่ยนเป็น `"live"` จนกว่า `StoreInput` ของ BFF จะรับคีย์ใหม่ (ตรวจด้วย `node scripts/validate-gql-map.mjs <url>` / introspection ก่อน)
- ห้ามแตะ `src/cms/components/crm/Form.tsx`, `View.tsx`, `src/cms/types/product.ts`
- Area tree (ถึง ~20,000 districts) ต้องยังถูกดึงเฉพาะตอนฟอร์มเปิด (ruling R20) — ห้าม mount `useStoreDistrictOptions` ที่ระดับ `StoreView`
- array `options` ที่ส่งให้ `CustomizableSelect` ต้องมี identity คงที่ (useMemo) — component เขียน state จาก effect ที่ key ด้วย `options`; array ใหม่ทุก render = render loop
- label ที่มาจาก Area ต้องแสดงตามที่จัดเก็บไว้ (ไม่ trim/escape/แปลง)
- i18n: ถ้าเพิ่ม key ต้องเพิ่มครบ `public/i18n/{en,th,cn}.json` และตรวจด้วย `node -e "JSON.parse(...)"` (ห้าม `ConvertFrom-Json`)
- ไม่แตะ behavior เดิม: loading / error / "ไม่พบใน Area" ของ picker ต้องคงอยู่

## Decisions log

- **D-A (2026-12-02, ปฏิเสธ): "dropdown เดียว + label ระดับเดียว แล้วเพิ่ม `searchText` ให้ `CustomizableSelect`"**
  ทางเลือกนี้ถูกเสนอและ **ไม่เลือก** เพราะ `CustomizableSelect` ค้นด้วย `opt.label` เท่านั้น
  (`src/core/components/form/CustomizableSelect.tsx:63-65`) และ `Option` มีแค่ `{ value, label }` —
  ไม่มีการจัดกลุ่ม/หลายคอลัมน์ ดังนั้นทางเลือกนั้นได้แค่ "พิมพ์คำค้นแล้วเจอ" แต่ไม่ได้
  Country → Province → District แบบกรองเป็นลำดับชั้น (Requirement #3) และไม่ได้เลือก Parent ให้
  อัตโนมัติ (Requirement #4) ⇒ ยืนยันทำ 3 dropdown ตาม plan นี้
  **ห้ามผู้ปฏิบัติลดรูปกลับไปเป็น dropdown เดียว** หรือแก้ `CustomizableSelect` เพิ่ม prop ในงานนี้
  (ถ้าต้องการ `searchText` ในอนาคต ต้องเป็น change ของ `core` แยก พร้อมอัปเดตผู้เรียก 11 ไฟล์)

## Review Focus

1. **ฟอร์มของ record เก่า** (2,492 ร้านที่ยังไม่มี `countryId/provId/distId`) — เปิดแก้ไขแล้ว picker ต้องไม่ขึ้น "ไม่พบใน Area" และต้องบันทึกได้
2. **`distId` ซ้ำข้ามจังหวัด** — ส่งเฉพาะ `distId` แล้ว backend/FE หา Parent กลับไม่ได้; ต้องมีทางแก้ที่ไม่ต้องเดา
3. **District ที่ถูกลบ/เปลี่ยนชื่อใน Area** — ยังต้องแจ้ง "ไม่พบใน Area" พร้อมค่าที่เก็บไว้ (พฤติกรรมเดิม)
4. **รายการใหญ่** — เลือก Country แล้วรายการ Province/District ต้องกรองถูกและไม่ทำให้ dropdown กระพริบ/loop
5. **Parent ไม่สอดคล้องกับ District** — เมื่อประเทศถูกเปลี่ยนแล้ว district ยังค้างอยู่ ต้องไม่เกิดค่าที่ขัดกันเองใน payload

---

### Task 1: pure helpers — label ระดับเดียว + กรองตาม Parent + ถอด Parent จาก value

**Files:**
- Modify: `src/cms/utils/storeDistrictOptions.ts`
- Test: `src/cms/utils/storeDistrictOptions.test.ts` (แก้ test เดิมที่ยืนยัน label แบบต่อคำ)

**Interfaces:**
- Produces:
  ```ts
  export const storeDistrictLabel = (option: StoreDistrictOption, language: string): string;
  export const filterStoreDistrictOptions = (
    options: StoreDistrictOption[],
    parents: { countryId?: string; provId?: string }
  ): StoreDistrictOption[];
  export const districtParents = (value: string): { countryId: string; provId: string } | null;
  ```
- ลบ `labelEn` / `labelTh` ออกจาก `StoreDistrictOption` (ผู้ใช้เดียวคือ `StoreDistrictSelect` ซึ่งจะอ่าน `districtEn`/`districtTh` แทน) — field ซ้ำสองชุดคือสิ่งที่ทำให้ label เพี้ยนกลับมาได้

- [ ] **Step 1: เขียน test ที่ fail**

```ts
it("label ระดับ district ไม่ต่อชื่อ province/country", () => {
  const [option] = buildStoreDistrictOptions(TREES);
  expect(storeDistrictLabel(option, "en")).toBe("HYPERMARKET_SEACON");
  expect(storeDistrictLabel(option, "th")).toBe("ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์");
});

it("กรองตาม parent: ไม่ใส่ parent = ได้ทุก district, ใส่ provId = เฉพาะจังหวัดนั้น", () => {
  const options = buildStoreDistrictOptions(TWO_PROVINCES);
  expect(filterStoreDistrictOptions(options, {})).toHaveLength(2);
  expect(filterStoreDistrictOptions(options, { countryId: "REG-HS" })).toHaveLength(2);
  expect(filterStoreDistrictOptions(options, { provId: "NBI" })).toHaveLength(1);
  expect(filterStoreDistrictOptions(options, { countryId: "REG-OTHER" })).toHaveLength(0);
});

it("districtParents ถอด country/prov จาก composite value", () => {
  expect(districtParents("REG-HS|BKK|SEACON")).toEqual({ countryId: "REG-HS", provId: "BKK" });
  expect(districtParents("")).toBeNull();
  expect(districtParents("broken")).toBeNull();
});
```

- [ ] **Step 2: รันให้เห็นว่า fail** — `pnpm test src/cms/utils/storeDistrictOptions.test.ts` → FAIL (ไม่มี export)

- [ ] **Step 3: implement ใน `storeDistrictOptions.ts`** — `filterStoreDistrictOptions` ใช้ `!parents.provId || option.provId === parents.provId` และเงื่อนไขประเทศแบบเดียวกัน (ค่าว่าง = ไม่กรอง, ห้าม `=== ""` แบบ falsy trap กับค่าที่เป็น 0); `districtParents` split `|` แล้วคืน `null` เมื่อไม่ครบ 3 ส่วน

- [ ] **Step 4: รันให้ผ่าน** — `pnpm test src/cms/utils/storeDistrictOptions.test.ts` → PASS

- [ ] **Step 5: commit** (`git add` เฉพาะสองไฟล์นี้ + trailer ตามกฎ)

---

### Task 2: `StoreDistrictSelect` อ่าน label ใหม่ + รับออปชันที่ถูกกรองแล้ว

**Files:**
- Modify: `src/cms/components/crm/stores/form/StoreDistrictSelect.tsx`

**Interfaces:**
- Consumes: `storeDistrictLabel` (Task 1)
- Produces: props เดิมทั้งหมด **บวก** `emptyHint?: string` (ข้อความเมื่อไม่มีออปชันให้เลือกหลังกรอง) — component ยังไม่รู้จัก Country/Province และไม่ควรรู้

- [ ] **Step 1: เปลี่ยน `selectOptions` ให้ใช้ `storeDistrictLabel`** (แทน `option.labelTh / option.labelEn`) โดยยัง memoise ด้วย `[language, options]`
- [ ] **Step 2: คงสถานะ loading / error / missing เดิมทั้งหมดไว้** และเพิ่มกรณี "ถูกกรองจนว่าง" ให้แสดง `emptyHint` (ไม่ใช่ `district_missing` — คนละความหมาย)
- [ ] **Step 3: รัน `npx tsc -b`** — ยืนยันว่าไม่มีที่อื่นอ่าน `labelEn/labelTh` แล้ว
- [ ] **Step 4: commit**

---

### Task 3: เพิ่ม Country/Province เป็น state ใน draft + cascade rule

**Files:**
- Modify: `src/cms/components/crm/stores/form/storeFormFields.ts`
- Test: `src/cms/components/crm/stores/form/storeFormFields.test.ts` (create ถ้ายังไม่มี logic ที่ทดสอบได้ตรง ๆ — validator/cascade ต้องแยกเป็น pure function)

**Interfaces:**
- Produces (pure, ใช้ทั้งใน draft และเทสต์):
  ```ts
  export interface StoreFormAreaSelection { countryId: string; provId: string; distId: string }
  export const selectStoreCountry = (selection: StoreFormAreaSelection, countryId: string): StoreFormAreaSelection;
  export const selectStoreProvince = (selection: StoreFormAreaSelection, provId: string, countryId: string): StoreFormAreaSelection;
  export const selectStoreDistrict = (selection: StoreFormAreaSelection, countryId: string, provId: string, distId: string): StoreFormAreaSelection;
  ```
- กติกา: `selectStoreCountry` เคลียร์ `provId` + `distId`; `selectStoreProvince` เซ็ต `countryId` ของprovince นั้นและเคลียร์ `distId`; `selectStoreDistrict` เซ็ต Parent ทั้งคู่ (Requirement #4)
- **ดีไซน์ที่ล็อกไว้:** `StoreFormDraftText` เลิกมี `districtValue: string` แล้วใช้ `area: StoreFormAreaSelection` แทน (หนึ่งสำเนาเท่านั้น — บทเรียน "A copy of a server list…can never be cleared") ผลที่ตามมาและต้องทำใน task นี้ด้วย:
  - `StoreDistrictSelect` ยังรับ `value: string` เป็น packed key — ผู้เรียกส่ง `storeDistrictValue(area.countryId, area.provId, area.distId)` (ฟังก์ชันนี้มีอยู่แล้วใน `storeDistrictOptions.ts`; ลบ `packDistrictValue` ตัวใน `storeFormFields.ts` ทิ้งได้ เพราะกลายเป็นตัวที่สองที่ทำเรื่องเดียวกัน)
  - `fromStoreFormDraft(draft, district?, storedAreaIds?)` → `fromStoreFormDraft(draft, district?)` เพราะ Parent อยู่ใน draft แล้ว (`storedAreaIds` เดิมมีไว้กันกรณี option หาย; เก็บ fallback ด้วยการให้ `area` ถูก seed จาก record ตั้งแต่ `toStoreFormDraft` แทน)
  - `handleDistrictChange` ใน `StoreFormModal` เปลี่ยนไปเรียก `selectStoreDistrict` แล้วหา option จาก packed key เดิม

- [ ] **Step 1: เขียน test** ของสามฟังก์ชันข้างบน (รวมกรณีประเทศเปลี่ยนแล้ว district ต้องหาย และกรณีเลือก district แล้ว Parent ถูกเติม)
- [ ] **Step 2: รันให้ fail**
- [ ] **Step 3: implement + ปรับทุกจุดที่อ้าง `districtValue` ให้ใช้ `StoreFormAreaSelection`** — ระบุให้ครบเพื่อไม่ให้เหลือจุดที่ compile ผ่านแต่ค่าหาย:
  - `StoreFormDraftText`: `districtValue: string` → `area: StoreFormAreaSelection`; `StoreFormTextKey` ยังต้อง exclude `"area"` (เดิม exclude `"districtValue"`)
  - `toStoreFormDraft`: seed `area` จาก `values.countryId/provId/distId`
  - `validateStoreFormDraft`: `draft.text.districtValue === ""` → `draft.text.area.distId === ""` (ค่านี้คือ required ของ district ใน `mode === "live"` + `isCreate`)
  - `fromStoreFormDraft`: อ่าน Parent จาก `draft.text.area` (ไม่ใช่จาก `district?` option อีกต่อไป) — option ยังใช้เฉพาะตอนเติม `en`/`th`
  - ลบ `packDistrictValue` ใน `storeFormFields.ts` แล้วเรียก `storeDistrictValue(...)` จาก `storeDistrictOptions.ts` แทน
- [ ] **Step 4: รันให้ผ่าน + `npx tsc -b`**
- [ ] **Step 5: commit**

---

### Task 4: render สอง dropdown ใน section Location

**Files:**
- Modify: `src/cms/components/crm/stores/form/storeFormFields.ts` (เพิ่ม descriptor `areaCountry` / `areaProvince` ตาม union ด้านล่าง), `StoreFormModal.tsx` (state + render)

**Interfaces:**
- Consumes: `buildStoreCountryOptions` / `buildStoreProvinceOptions` จาก `@/cms/utils/storeAreaOptions` (มีอยู่แล้ว — **ห้ามเขียนใหม่**), `filterStoreDistrictOptions` (Task 1)
- Produces: props ใหม่ของ `StoreFormModal`: `areaTrees: AreaCountryTree[]` (ผู้เรียกส่ง `trees` จาก `useStoreDistrictOptions` ที่มีอยู่แล้วใน `StoreFormContainer`) — modal ยัง query-free ตาม D4
- `StoreFormFieldDescriptor` ได้สมาชิกใหม่ 2 ตัวที่ key ไม่ใช่ text key (แบบเดียวกับ `district`/`openingHours` ที่มีอยู่):
  ```ts
  | (StoreFormFieldBase & { key: "areaCountry"; type: "area-country" })
  | (StoreFormFieldBase & { key: "areaProvince"; type: "area-province" })
  ```
  และ `STORE_FORM_FIELDS` วางสามตัวนี้ติดกันใน section `location` ตามลำดับ country → province → district (ห้ามแทรก field เดิมเข้าไปในบล็อกนี้)
- ลำดับการแสดง: Country → Province → District ใน section `location` ก่อน `address`
- i18n: ใช้ key ของ Area Management ที่มีอยู่ (`crud.area.form.province.provinceCountryId.label`, `crud.area.form.district.districtProvId.label`, `common.select`) ตามแบบ `StoreAreaCreateModal` — เพิ่ม key ใหม่เฉพาะ `emptyHint`

- [ ] **Step 1: เพิ่ม descriptor + render** — Province options = `countryId` ว่าง ? ทั้งหมด : กรองตามประเทศ; District options = `filterStoreDistrictOptions(districtOptions, { countryId, provId })` ผ่าน `useMemo`
- [ ] **Step 2: เชื่อม cascade** — `onChange` ของทั้งสามช่องเรียกฟังก์ชันจาก Task 3 และเคลียร์ `missing` ที่แก้แล้ว (pattern `withoutMissing` เดิม)
- [ ] **Step 3: รักษา R19/D1** — ตอนเลือก district ยังต้องเติม `en`/`th` จาก `districtEn/districtTh` และไม่เขียนทับค่าที่ผู้ใช้แก้ (`thEdited`)
- [ ] **Step 4: รัน `pnpm test src/cms/components/crm/stores` + `npx tsc -b`**
- [ ] **Step 5: commit**

---

### Task 5: Payload — ส่ง `distId` พร้อม Parent ทั้งสองระดับ

**คำตอบที่ได้ (2026-12-02):** ใช้ชื่อ `distId` ต่อ · **ส่ง `countryId`/`provId` ไปด้วย** · เปลี่ยน Country แล้วเคลียร์ Province+District

**Files:**
- Modify: `src/cms/utils/storeAttributeContract.ts` (บันทึก decision ในหัวไฟล์)
- Test: `src/cms/utils/storePayload.test.ts`

**ผลที่ตามมา:** ไม่ต้องมี `STORE_WRITE_EXCLUDED_KEYS` และไม่ต้องแตะ `toStoreWritePayload` เลย — `STORE_ATTRIBUTE_KEYS` มีสามคีย์นี้อยู่แล้ว และ builder ส่งทุกคีย์ที่ประกาศไว้ในโหมด `live`

- [x] **Step 1: ตรวจ schema ด้วย introspection** — 2026-12-02: `StoreInput` = `id, active, en, th, discount` เท่านั้น ⇒ `STORE_WRITE_MODE` ต้องคงเป็น `"pending-backend"`
- [x] **Step 2: เพิ่ม test** — `live` mode ต้องมี `countryId`, `provId`, `distId` ครบ (พร้อมเหตุผลเรื่อง `distId` ซ้ำข้ามจังหวัด)
- [x] **Step 3: บันทึก decision** ในหัวไฟล์ `storeAttributeContract.ts`
- [x] **Step 4: `npx vitest run src/cms/utils` + `npx tsc -b`** — ผ่าน
- [x] **Step 5: ไม่ flip `STORE_WRITE_MODE`** — รอ backend รับคีย์ก่อน (เป็นงานถัดไป คนละ PR)

---

### Task 6: ตรวจผลรวม + ตัดสินใจเรื่อง Detail view

- [ ] **Step 1:** `pnpm test` ทั้ง suite, `npx tsc -b`, `pnpm lint` — ต้องไม่มี error ใหม่
- [ ] **Step 2:** smoke บน dev server: เปิดฟอร์มสร้าง → เลือก Country → เลือก Province → ค้นหา District → ตรวจว่า Province/Country ถูกเติมเอง → ดู request body ว่าไม่มี `countryId`/`provId`
- [ ] **Step 3:** ตัดสินใจ `StoreDetailExtension` (บรรทัดที่แสดง `countryId | provId | distId`) — ถ้า payload ไม่มี Parent แล้ว แถวนี้จะเหลือ `distId` เดี่ยว ถ้าต้องการให้แสดงชื่อ ต้องขอ `areaTrees` ที่ระดับ detail ซึ่งขัด R20 ⇒ **ค่าเริ่มต้น: แสดง `distId` ตามจริง + บันทึกเป็น follow-up** ไม่แก้เงียบ ๆ
- [ ] **Step 4:** commit + เขียน work-log

## Open decisions (ต้องถามผู้ใช้/backend ก่อน Task 5)
1. ชื่อฟิลด์ใน payload: `distId` (ชื่อเดิมในโค้ด) — ผู้ใช้เรียก "Store List" ซึ่งไม่มีในโค้ด; ยืนยันว่าใช้ `distId` ต่อ
2. ส่ง Parent ไปด้วยหรือไม่ (ถ้า backend ต้องใช้เพื่อ disambiguate `distId` ที่ซ้ำ) — requirement บอก "เฉพาะ Store List" แต่ข้อมูลจริงมี `distId` ซ้ำข้ามจังหวัด
3. หลังเลือก Country แล้ว Province ค้างอยู่ของประเทศอื่น: plan นี้เลือก "เคลียร์ Province + District" — ยืนยันว่าตรงกับที่ต้องการ

**ตอบครบแล้ว 2026-12-02:** (1) ใช้ `distId` ต่อ (2) ส่ง Parent ไปด้วย (3) ใช่ — เคลียร์ Province + District

---

## ผลการดำเนินการ (2026-12-02, native)

**Task 1–5 เสร็จ, Task 6 เหลือเฉพาะ commit**

ไฟล์ที่แก้:
- `src/cms/utils/storeDistrictOptions.ts` — `storeDistrictLabel`, `filterStoreDistrictOptions`, `districtParents`, `findUniqueDistrictOption`; ลบ `labelEn`/`labelTh` ที่ต่อคำ
- `src/cms/components/crm/stores/form/StoreDistrictSelect.tsx` — label ระดับเดียว + `allDistrictOptions` + `emptyHint`
- `src/cms/components/crm/stores/form/storeFormFields.ts` — `StoreFormAreaSelection` + `selectStoreCountry/Province/District`; draft เปลี่ยน `districtValue` → `area`; validator ตัดสินจาก `area.distId`
- `src/cms/components/crm/stores/form/StoreFormModal.tsx` — descriptor `areaCountry`/`areaProvince`, cascade, ซ่อม Parent ที่ไม่ตรงกับ Area, ส่งตัวเลือกที่กรองแล้วให้ picker
- `src/cms/components/crm/stores/StoreView.tsx` — ส่ง `areaTrees={trees}`
- `public/i18n/{en,th,cn}.json` — `crud.store.form.district_filter_empty`
- `src/cms/utils/storeAttributeContract.ts` — บันทึก decision เรื่องสามระดับ Area
- tests: `storeDistrictOptions.test.ts` (17), `storeFormFields.test.ts` (14 ใหม่), `StoreFormModal.test.tsx` (55), `storePayload.test.ts`

หลักฐาน:
- `npx vitest run src/cms/utils src/cms/components/crm/stores` → **266 passed / 20 files**
- `npx tsc -b` → exit 0
- `npx eslint src/cms/components/crm/stores src/cms/utils/storeDistrictOptions.ts` → exit 0
- Introspection 2026-12-02: `StoreInput` = `id, active, en, th, discount` → ยังไม่ flip `STORE_WRITE_MODE`

Smoke บน dev server จริง (5173, session seeded จาก token ที่ผู้ใช้ให้, **ไม่มีการเขียนลง backend**):
- ฟอร์มสร้างร้านค้า → แท็บ "ข้อมูลเพิ่มเติม" → Location มี 3 ตัว: ประเทศ / จังหวัด / Store List
- เลือกจังหวัด BANGKOK → ประเทศถูกเลือกให้เอง; Store List เหลือเฉพาะอำเภอในกรุงเทพฯ และแสดงเป็นชื่ออำเภอเดี่ยว (พระนคร, ดุสิตต, …) ไม่มี "-กรุงเทพมหานคร-ประเทศไทย" ต่อท้าย
- เลือกอำเภอ พระนคร → ประเทศ = ประเทศไทย, จังหวัด = กรุงเทพมหานคร (requirement #4) และ en/th เติมเป็น PHRA NAKHON / พระนคร
- เปลี่ยนประเทศเป็น BMA → จังหวัดกลับเป็น "ทั้งหมด", Store List ถูกล้าง, ไม่มีคำเตือน "ไม่มีอยู่ในระบบพื้นที่" ผิด ๆ
- **เส้นทางแก้ไข (แก้ไข record เดิม)**: เปิดฟอร์ม "แก้ไข" ของร้านที่มีอยู่ในระบบ → ทั้งสามช่องว่าง ("ทั้งหมด" / "ทั้งหมด" / "ค้นหา...") และ **ไม่ขึ้นคำเตือน "ไม่มีอยู่ในระบบพื้นที่"** แม้ record ยังไม่มี Area ids (Review Focus ข้อ 1) — ปิดด้วย Cancel
- ยกเลิกโมดัล — ไม่มี create/update ถูกเรียก

**Task 6 Step 3 (Detail view) — ปิดคำถามแล้ว:** payload ยังส่ง `countryId`/`provId`/`distId` ครบทั้งสาม (คำตอบของผู้ใช้ 2026-12-02) แถวใน `StoreDetailExtension` ที่แสดง `[countryId, provId, distId].join(" | ")` จึงยังตรงกับข้อมูลที่บันทึกจริง ไม่ต้องแก้และไม่ต้องดึง Area tree เข้า detail view (R20 ยังคงอยู่)

สิ่งที่ยังไม่ทำและเหตุผล: **ยังไม่ commit** — working tree มีงาน store ที่ค้างอยู่ก่อนหน้าแล้ว (`git status` แสดงไฟล์ชุดเดียวกันถูกแก้ค้างไว้ทั้งชุด) การ `git add` ทั้งไฟล์จะลากงานนั้นเข้ามาด้วย ต้องเลือกวิธีก่อน (hunk staging หรือ commit รวมแบบตั้งใจ)

## Commit strategy (บันทึกไว้ 2026-12-02)

การแยก commit ต่อ task **ทำไม่ได้อย่างปลอดภัย** ในสภาพ tree ปัจจุบัน และนี่คือหลักฐาน ไม่ใช่การเลี่ยงงาน:

- `git log -1` = `d07d0d1 feat(store): add Lotus's store attributes...` แต่ไฟล์เป้าหมายถูกแก้ค้างไว้ก่อนงานนี้เริ่มแล้วทุกไฟล์ (`git status` ตอนเริ่มแสดง `M` ที่ `StoreView.tsx`, `StoreFormModal.tsx`, `storeFormFields.ts`, `StoreDistrictSelect.tsx`, `storeDistrictOptions.ts`, i18n ฯลฯ)
- diff เทียบ HEAD ของไฟล์เหล่านั้นใหญ่และปนกัน: `storeFormFields.ts` +454/−, `StoreView.tsx` +336/−, `storeDistrictOptions.ts` +143/− — งานค้างเดิม (แท็บ, dialog สร้าง Area, ฯลฯ) อยู่ใน hunk เดียวกับงานนี้ในหลายจุด เช่น interface `StoreDistrictOption` ที่ทั้ง "งานเดิมเพิ่ม" และ "งานนี้ลบ labelEn/labelTh"
- ไม่มี snapshot/commit ฐานให้ diff ว่า "ก่อนงานนี้" คืออะไร จึงแยก hunk ด้วยเครื่องมือไม่ได้ (`git add -p` ต้องอาศัยคนตัดสินทีละ hunk หลายร้อยบรรทัด)

ทางเลือกที่ปลอดภัย: (1) hunk staging โดยเจ้าของงานเดิมเป็นผู้ตัดสิน (2) commit รวมทั้งชุดด้วยข้อความที่ระบุว่ามีงานค้างเดิมปนอยู่ (3) ให้เจ้าของงานเดิม commit ก่อน แล้วงานนี้จึง commit ต่อได้สะอาด

**งานนี้จึงยังไม่ commit** จนกว่าจะเลือกข้อใดข้อหนึ่ง
