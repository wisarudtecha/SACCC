# Store Import (adopt the shared import layer) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **This is an adoption task, not a new feature.** The shared import flow already exists in `core` (built 2026-12-03/04 for Area Management). Stores must consume it; do not re-implement it, and do not modify `core/components/import` without a reason that applies to every module.

**Goal:** ทำให้ปุ่ม "Import Store" ใน `src/cms/components/crm/stores/` ทำงานได้จริง โดยใช้ shared import layer (`@/core/components/import` + `@/core/types/import`) และเก็บ config ของ Stores ไว้ในโมดูล Stores

**Architecture:** module เติม `ImportDialogDefinition` ผ่าน hook (`useStoreImportDefinition()`) แล้วส่งเข้า `ImportDialog` — flow, file checks, upload state machine, progress, failure block และ generic copy ทั้งหมดอยู่ที่ `core` แล้ว module เหลือเฉพาะ `upload` (RTK mutation), `mapResult` (แปลง response), ถ้อยคำของ module และ result panel (ถ้ามี)

**Tech Stack:** React 19 + TypeScript (strict, `noUnusedLocals`/`noUnusedParameters`), RTK Query + hybrid REST/GraphQL base query, Vitest (`vitest run`; DOM test ต้องมี `// @vitest-environment jsdom` + `createRoot`/`act` — **ไม่มี** `@testing-library/react`), Tailwind v4, i18n catalog loader (`public/i18n/{en,th,cn}.json`)

**Spec / reference:** Area's implementation ที่ผ่านการตรวจแล้ว — `src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts`

---

## Step 0 — อ่านก่อนลงมือ (ตามลำดับ)

- [ ] `src/core/types/import.ts` — `ImportDefinition` (สัญญาที่ module ต้องเติม; อะไร optional)
- [ ] `src/core/components/import/types.ts` — `ImportDialogDefinition` + `ImportResultRenderProps`
- [ ] `src/core/components/import/ImportDialog.tsx` — dialog จริง: props, i18n key ที่ใช้, default success block
- [ ] `src/core/components/import/useFileImport.ts` — state machine (อ่านเพื่อเข้าใจ `canUpload`, การกันกดซ้ำ, การอ่าน error)
- [ ] `src/cms/components/admin/system-configuration/area/import/areaImportConfig.ts` — **pattern ที่ต้องคัดลอกโครง** (`useAreaImportDefinition`)
- [ ] `src/cms/components/admin/system-configuration/area/import/AreaImportModal.tsx` — adapter ~40 บรรทัด
- [ ] `src/cms/components/crm/stores/StoreView.tsx` — ปุ่มมีอยู่แล้วแต่ inert (`importActions` บรรทัด ~578, ใช้ที่ `headerActions` ~609)
- [ ] `src/cms/mocks/storeCURL.sh` — contract ของ import (บรรทัด ~114)
- [ ] `public/import/templates/StoreListTemplate.csv` — template 25 คอลัมน์ 2,493 บรรทัด
- [ ] `src/cms/store/api/storeApi.ts`, `src/cms/store/api/graphql/storeQueries.ts`, `src/core/utils/gqlMapper.ts`
- [ ] `src/cms/types/store.ts` (`StoreCreateInput`, `StoreAttributeFields`)
- [ ] `src/cms/components/admin/system-configuration/area/import/areaImportI18n.test.ts` — รูปแบบ guard test ของ i18n key ที่สร้างจาก template literal

## Verified facts (ตรวจจาก repo เมื่อ 2026-12-04 — อย่าเดาซ้ำ)

| เรื่อง | ข้อเท็จจริง |
|---|---|
| Contract | `src/cms/mocks/storeCURL.sh` มี `ImportStoreInput` + `REST: POST /api/v1/store/bulk_import` + `mutation ImportStore($input: ImportStoreInput!) { Store { ImportStore(input: $input) { status msg desc data } } }` + multipart field `file` |
| สถานะไฟล์ | `storeCURL.sh` เป็น **untracked file** — ถ้า session ถัดไปไม่มีไฟล์นี้ **ให้ถามผู้ใช้ ห้ามเดา endpoint** |
| Template | `public/import/templates/StoreListTemplate.csv` — **วัดจริง 2026-12-04:** HTTP 200 `text/csv`, header 26 คอลัมน์ (District ID, Location Code, Store Name EN/TH, Email-Store, AGM ZONE, RD, AGM No./Name/Mail, GPM, GPM Mail, Store Mgr Name, Store manager Tel., SFC Assignment, SFC, SFC Mail, SFC Tel., GO Date, Open, Address, Store_Tel., Tel.2, Lat/Long, ZONE, Remark) — ตัวเลข "25 คอลัมน์" ที่จดไว้ตอนแรกคลาดไป 1 คอลัมน์. **ไฟล์ที่ handed over เป็น roster จริง 2,491 แถว (ชื่อ/อีเมล/เบอร์ผู้จัดการร้าน = PII) ⇒ ไม่ commit**: ไฟล์ที่ commit เหลือ header + 1 แถวตัวอย่างที่แต่งขึ้น, สำเนา roster เดิมเก็บที่ `.tmp/import-source/StoreListTemplate.full.csv` (untracked) |
| ปุ่มใน UI | `StoreView.tsx` มี 2 ปุ่มที่ **เจตนาให้กดไม่ทำงาน** (`importLoopEmail`, `importStore`) พร้อม comment กำกับ |
| i18n ที่มีอยู่ | `crud.store.importStore` = "Import Store" / "นำเข้าร้านค้า" / "导入门店" ครบ 3 ภาษา |
| API layer | `storeApi` มี `createStore`/`readStore`/`updateStore`/`deleteStore` tag `"Store"`; GQL map ใช้ `/store` (GET/POST) และ `/store/:id` (PATCH/DELETE) |
| Permissions | **ไม่พบ permission gate ของ stores** ในโค้ดปัจจุบัน (StoreView gate เฉพาะ `area.create`/`area.update` สำหรับการสร้าง Area) |
| Response `data` | **ไม่รู้**ว่า `ImportStore` คืนอะไรใน `data` (ของ Area คืน 9 counters) — ยังไม่มีใครยืนยัน |

## Global Constraints

- **ห้ามแตะ** `src/cms/components/workflow/editor/ImportModal.tsx` — เป็น import workflow JSON คนละฟีเจอร์โดยสิ้นเชิง
- **ห้ามแตะปุ่ม "Import Loop Email"** — คนละ process และอยู่นอก scope ของงานนี้ (ปล่อย inert ไว้ตามเดิม)
- **ห้าม import จาก** `src/cms/components/admin/system-configuration/area/import/*` — ใช้ได้เฉพาะ `@/core/components/import/*`, `@/core/types/import`, `@/core/utils/import*`
- **ห้ามใช้ `isApiSuccess()`** ตัดสินผล upload — ฝั่ง REST response ไม่มี `status` และจะถูกอ่านเป็น failure; hook จัดการเรื่องนี้แล้ว
- **`renderResult` ต้องเป็น `ComponentType`** (ไม่ใช่ฟังก์ชันคืน `ReactNode`) เพื่อให้ panel ใช้ hook ได้
- **ห้ามเดาตัวเลข summary** — ถ้ายังไม่รู้ field ใน `data` ให้เว้น `renderResult` ไว้ (dialog จะแสดง default success block) แล้วถามเจ้าของงาน
- **ห้ามก๊อปข้อความ generic** (`browse`/`replace`/`remove`/`upload`/`status`/`error`/`validate`) — มีอยู่ใน `common.file_import.*` ครบ 3 ภาษาแล้ว; เพิ่มเฉพาะ copy ของ Stores ใต้ `crud.store.import.*`
- **ห้ามตั้ง `Content-Type`** เองใน multipart request (browser ใส่ boundary ให้)
- **GraphQL ต้องมี mapping** — ทุก `.env` ตั้ง `VITE_USE_GRAPHQL="true"` และไม่มี REST fallback: ถ้าไม่ลงทะเบียนใน `GQL_MAP` จะ error `No GraphQL mapping found`
- **ห้ามยิง import จริงบน staging** (เป็นการเขียนข้อมูล) จนกว่าจะได้อนุญาตชัดเจน; ถ้าต้องยืนยัน schema ให้ใช้ introspection แบบ read-only และ **ห้ามพิมพ์ token ที่ไหน**
- **`StoreView.tsx` ไฟล์ใหญ่ (~27 KB)** — แก้เฉพาะจุดที่เกี่ยวกับปุ่ม อย่ารีแฟกเตอร์ทั้งไฟล์
- **ระวัง circular import** — ค่าคงที่ที่ component อ่านตอน module scope ต้องไม่มาจากไฟล์ที่ import component นั้น (`tsc`/test ไม่จับ แต่ browser พัง)
- i18n: เพิ่ม key ครบ `en`/`th`/`cn`; ใช้ `t(key)` เดี่ยว ๆ ห้าม `t(key) || "..."` (fallback ไม่มีวันทำงาน)
- repo ไม่มี CI และไม่มี git hook → ต้องรัน `npx tsc -b`, `npx eslint`, `pnpm build`, `pnpm test` เองทุกรอบ
- ทุก commit message ลงท้ายด้วย trailer สองบรรทัดนี้เสมอ และห้ามใช้ `--no-verify`:
  ```
  Co-authored-by: Monarch <sky-ai@skyai.co.th>
  AI-Assisted: Monarch (org-default)
  ```

## Open questions — ถามเจ้าของงานก่อนลงมือ (ห้ามเดา)

1. **Response shape ของ `ImportStore`**: `data` มี field อะไร (rowsParsed / storesCreated / skipped / failed …)? ถ้าไม่มี ให้ใช้ default success block
2. **Permission**: import ต้อง gate ด้วย permission อะไร? ตอนนี้ stores ไม่มี permission ของตัวเอง (Area ใช้ `area.create`) — จะสร้างใหม่ หรือปล่อยให้ทุกคนที่เข้าเมนูนี้ได้ใช้
3. **Template path**: ยืนยันว่าใช้ `public/import/templates/StoreListTemplate.csv` ไฟล์นี้
4. **File rules**: ใช้ default ของ core (`.xlsx`/`.csv`, 10 MB) หรือ Stores มี spec ต่าง

### คำตอบจากเจ้าของงาน (2026-12-04) — ปิดทั้ง 4 ข้อ

| ข้อ | คำตอบ | ผลในโค้ด |
|---|---|---|
| 1 | ใช้ default success block ไปก่อน → **ต่อมาส่ง response จริงมา** | มี `StoreImportResultPanel` แล้ว — ดูหัวข้อ "Response จริง" ด้านล่าง |
| 2 | ไม่เพิ่ม permission gate | ปุ่มเปิดได้สำหรับคนที่เข้าเมนูนี้ได้ (หน้าจอเดิม gate ด้วย `product.view` อยู่แล้ว) |
| 3 | ใช่ `StoreListTemplate.csv` | commit แบบ header + 1 แถวตัวอย่าง (roster จริงเป็น PII) |
| 4 | ใช้ default ของ core | ไม่ประกาศ `rules` ใน definition |

### Response จริงของ `ImportStore` (2026-12-04) — ยืนยันโดยเจ้าของงาน

```json
{ "data": { "Store": { "ImportStore": {
  "status": "0", "msg": "Success", "desc": "",
  "data": { "total": 1, "created": 0, "updated": 1, "skipped": 0,
            "failed": 0, "areaMatched": 1, "dryRun": false, "issues": [] }
} } } }
```

ตัดสินใจจาก payload นี้:
- **6 counters + `dryRun` + `issues[]`** — ต่างจาก Area (9 counters per level) ตรงที่ทุกตัวเป็นตัวเลขระดับแถวอยู่แล้ว จึงไม่ต้อง derive อะไร
- **`issues` แสดงเป็นจำนวนเท่านั้น** — ตัวอย่างส่งมาเป็น array ว่าง รูปร่าง element ยังไม่ยืนยัน จึงไม่เดา field ข้างใน (เพิ่มข้อความ "ยังไม่แสดงรายละเอียด" เมื่อมีของ)
- **`total` เป็นตัวตั้ง, `areaMatched` แยกไว้ท้าย** เพราะตอบคำถามคนละเรื่องกับอีก 5 ตัว
- ไม่มี "updated" แบบ Area (Area ไม่มี write path; Stores มี `updated` จริงจาก server)



## Tasks

### Task 1 — ยืนยัน contract (ห้ามข้าม)

- [x] ตรวจ `src/cms/mocks/storeCURL.sh` ว่ามี `ImportStore` block จริง (บรรทัด 112–124)
- [x] ยืนยันกับ schema จริงด้วย introspection แบบ read-only — **2026-12-04 ผลจริง:**

  | สิ่งที่ตรวจ | ผลบน `cc-bff-stg.one-sky.ai` (`.env.staging`) |
  |---|---|
  | `StoreMutation` | `CreateStore, UpdateStore, DeleteStore, ImportStore, BulkUpdateStoreEmail` |
  | `ImportStore` signature | `input: ImportStoreInput! -> ApiResponse` |
  | `ImportStoreInput` | `{ file }` |
  | `ApiResponse` | `{ status: String, msg: String, data: JSON, desc: String }` |

  **`data` เป็น scalar `JSON`** ⇒ schema ตอบไม่ได้ว่ามี counter อะไรข้างใน ⇒ ไม่มีทางเดาได้ด้วย introspection (ตรงกับข้อ 1 ของ open questions)

- [x] **พบความต่างที่ต้องรายงาน**: `.env.dev` (`cc-bff-stg.metthier.ai`) **ไม่มี** `ImportStore`/`ImportStoreInput` เลย — และก็ไม่มี `ImportArea` ด้วย ⇒ import ใช้ได้เฉพาะ env ที่ backend deploy แล้ว; dev env จะได้ `Cannot query field "ImportStore"`


### Task 2 — API layer

- [x] `src/cms/utils/storeImportContract.ts` (ใหม่): endpoint/field/root/operation/inputType + guards — leaf module ไม่ import อะไร กัน cycle `storeApi -> baseApi -> gqlMapper -> storeQueries -> storeApi`
- [x] `src/cms/store/api/storeApi.ts`: `importStoreFile` (POST `STORE_IMPORT_ENDPOINT`, `FormData` field `file`, `invalidatesTags: ["Store"]`, ไม่ตั้ง `Content-Type`)
- [x] `src/cms/store/api/graphql/storeQueries.ts`: `IMPORT_STORE_MUTATION` + key ที่ประกอบจาก `STORE_IMPORT_ENDPOINT` (spread หลัง `/store/:id`)
- [x] `src/core/utils/gqlMapper.ts`: **ไม่ต้องแก้** — `GQL_STORE` ถูก spread อยู่แล้ว จึงไม่แตะ core เลย


### Task 3 — Module definition

- [x] `src/cms/components/crm/stores/import/storeImportConfig.ts` → `useStoreImportDefinition()`
  - `title` / `description` / `success.message` — i18n ของ Stores (`crud.store.import.*`)
  - `upload` — mutation `.unwrap()`
  - `mapResult` — `buildStoreImportReport(unwrapStoreImportPayload(response))`: ชั้นแรกแก้ความต่างของ transport, ชั้นที่สองอ่าน counter (คืน `null` เมื่อไม่มีอะไรให้แสดง)
  - `getSuccessMessage` — `pickStoreImportSuccessMessage(msg, fallback)` คืน **ประโยค localized ไม่ใช่ null** เพราะ hook จะ fallback ไปที่ `msg` ของ envelope (คือคำว่า "Success" ที่ต้องการแทน)
  - `getErrorMessage` — `readStoreImportFailureMessage` อ่าน `msg` ก่อน `desc` (เพราะ `resolveApiError` ให้ `desc` มาก่อน ทำให้เหลือแค่ "row 2")
  - `isConfigured` — จาก `isStoreImportConfigured()`
  - `templateUrl` — `resolveOptionalPublicAssetUrl`
  - `renderResult` — `StoreImportResultPanel`
- [x] **สร้าง result panel** (หลังได้ response จริง): `types/storeImport.ts`, `utils/storeImportResponse.ts` (+10 tests), `StoreImportResultPanel.tsx` (+8 jsdom tests), i18n `crud.store.import.summary.*` + `report.*`
- [x] **สร้าง `StoreImportModal.tsx`** — adapter ส่ง `definition` เข้า `ImportDialog`

### Task 4 — ต่อปุ่มในหน้าจอ

- [x] `StoreView.tsx`: ปุ่ม "Import Store" เปิด modal, `onSuccess` → toast สำเร็จ (`onError` → toast error)
- [x] ปุ่ม "Import Loop Email" ยัง inert และ comment อัปเดตให้ตรงความจริง (เดิมเขียนว่าทั้งคู่ inert)

### Task 5 — i18n

- [x] `crud.store.import.title` / `.description` / `.success.message` ครบ `en`/`th`/`cn`
- [x] `crud.store.import.summary.*` 6 keys (สำหรับ `t(\`...summary.${field}\`)`) + `report.*` 5 keys ครบ 3 ภาษา
- [x] ไม่มี key ใหม่ที่ซ้ำกับ `common.file_import.*` (มี test กัน)

### Task 6 — Tests

- [x] `storeImportConfig.test.ts` — 22 tests: template (ค่าคงที่ + ไฟล์มีจริง + header 26 คอลัมน์ + จำนวนแถวข้อมูล = 1 กัน PII), GQL map wiring, contract constants, `unwrapStoreImportPayload` ทั้ง 2 transport, `pickStoreImportSuccessMessage` (fallback ไม่ใช่ null), `readStoreImportFailureMessage` (msg ก่อน desc), i18n coverage รวม key จาก template literal
- [x] `storeImportResponse.test.ts` — 10 tests จาก payload จริง: 0 ที่ server ส่งมาต้องอยู่, field ที่ไม่ส่งต้องหาย (ไม่ใช่ 0), numeric string, `dryRun`/`issues` เป็นสามสถานะ
- [x] `StoreImportResultPanel.test.tsx` — 8 jsdom tests: เลขครบ 6 ช่อง, dash ไม่ใช่ 0, dry-run notice, issues 0 vs ไม่มี array, ปุ่ม "นำเข้าไฟล์อื่น"
- [x] ยืนยันว่า test จับ regression ได้จริง (ทุกครั้งเห็นแดงก่อน แล้วคืนค่า): ลบ GQL map entry, เปลี่ยนชื่อ template, เปลี่ยน multipart field เป็น `theFile`, ใส่ roster จริงทับ template, `dryRun` ที่หายไปกลายเป็น `false`, dash กลายเป็น `0`
- [x] i18n key จาก template literal มี guard แล้ว (`summary.${field}`) — ตามแบบ `areaImportI18n.test.ts`

### Task 7 — Verification

- [x] `npx tsc -b` — ผ่าน
- [x] `npx eslint <ไฟล์ที่แก้>` — ผ่าน
- [x] `pnpm build` — ผ่าน (exit 0)
- [x] `pnpm test` — 130 ไฟล์ / 1481 tests ผ่าน
- [x] เปิดเบราว์เซอร์จริง (Chromium, dev server :5173, BFF = `cc-bff-stg.one-sky.ai`) — ตรวจแล้ว:
  - ปุ่ม "นำเข้าร้านค้า" เปิด dialog ได้: heading/description ไทย, `รูปแบบที่รองรับ: .xlsx, .csv`, `ขนาดไฟล์สูงสุด: 10 MB`, ลิงก์ `ดาวน์โหลดไฟล์ต้นแบบ` → `/import/templates/StoreListTemplate.csv` (ยิงจริง 200 `text/csv`), ปุ่ม Upload disabled ตอนยังไม่เลือกไฟล์
  - `stores.txt` → `อัปโหลดไม่ได้` + `รองรับเฉพาะไฟล์ .xlsx, .csv เท่านั้น` + Upload disabled
  - `empty.csv` (0 byte) → `ไฟล์นี้ว่างเปล่า กรุณาเลือกไฟล์ที่มีข้อมูล` + Upload disabled
  - `oversized.csv` (11 MB) → `ไฟล์มีขนาดใหญ่เกินกำหนด 10 MB` + Upload disabled
  - ไฟล์ .csv ปกติ → `พร้อมอัปโหลด` + Upload enabled
  - **success state** — mock ที่ขอบ network (Playwright route intercept คืน payload จริงที่เจ้าของงานให้มา): panel แสดง 6 tiles 1/0/1/0/0/1, `รายการที่ต้องตรวจสอบ: 0`, ประโยคไทย + toast ไทย
  - **failure state** — mock คืน envelope `status: "-1"` + `msg` + `desc`: แสดง `District ID … (row 2)` + ปุ่ม `ลองใหม่`; กด retry แล้วยิงซ้ำจริง (นับ request ได้ 2 ครั้ง) และสำเร็จในครั้งที่สอง
  - **dry run + issues** — mock `dryRun: true`, `issues: [2 รายการ]`: ขึ้นกรอบ amber "โหมดจำลอง — ยังไม่บันทึกข้อมูล" + `รายการที่ต้องตรวจสอบ: 2` + ข้อความว่าไม่แสดงรายละเอียด; tile `ไม่สำเร็จ` แดงเมื่อ > 0 และเทาเมื่อ 0
  - responsive 390×844 (ทั้งตอนว่างและตอนมี panel): dialog อยู่ใน viewport, `document.scrollWidth = 390` ⇒ ไม่มี horizontal overflow, tiles เรียงเป็นคอลัมน์เดียว
  - ปุ่ม "นำเข้า Loop Email" ยัง inert: คลิกแล้วไม่มี dialog/file input เกิดขึ้น
- [ ] **ยิง import จริงบน staging ยังไม่ได้ทำ** — เจ้าของงานจะทดสอบเอง (การยิงจริงเขียนข้อมูล) ⇒ mock ที่ขอบ network พิสูจน์เฉพาะ UI/การอ่าน payload ไม่ได้พิสูจน์ว่า backend รับไฟล์นี้
- [x] ไม่มี `src/core/*` ถูกแก้เลย ⇒ ไม่มี `core → cms` import เพิ่ม

### บทเรียนจากการตรวจในเบราว์เซอร์ (แก้แล้วทั้งคู่)

1. `getSuccessMessage` ที่คืน `null` **ไม่ได้** ระงับคำว่า "Success" — hook จะไปอ่าน `msg` ของ envelope ต่อ; ต้องคืนประโยค localized เป็น fallback
2. `resolveApiError` เรียง `desc` ก่อน `msg` ⇒ ข้อความล้มเหลวเหลือแค่ "row 2"; ต้องอ่าน `msg` ก่อนแล้วต่อ `desc` ในวงเล็บ


## Acceptance criteria

- [x] ปุ่ม "Import Store" เปิด dialog ได้ และ **ปุ่ม "Import Loop Email" ไม่ถูกแตะ**
- [x] เลือก `.xlsx`/`.csv` ได้; ไฟล์ผิดนามสกุล/ว่าง/ใหญ่เกิน ถูกปฏิเสธด้วยข้อความจาก `common.file_import.error.*`
- [x] ส่งไฟล์เป็น `multipart/form-data` ผ่าน transport ที่โปรเจกต์ใช้ (GraphQL) — พิสูจน์ด้วย test ที่ประกอบ document จาก FormData (`input.file`) และ `containsFile`
- [ ] มี progress, กันกดซ้ำระหว่าง request, ปิด dialog ไม่ได้ระหว่างอัปโหลด — เป็นของ `core/components/import` ซึ่งทดสอบไว้แล้ว (`useFileImport`/`ImportDialog.test.tsx`); ไม่ได้วัดซ้ำในรอบนี้
- [x] สำเร็จ → panel ของ Stores, ล้มเหลว → ข้อความจาก server + กด "ลองใหม่" ได้
- [x] ไม่มีข้อความ generic ถูกก๊อปไว้ใต้ `crud.store.*`
- [x] `tsc -b` / ESLint / `pnpm build` / `pnpm test` ผ่าน
- [x] commit มี trailer ครบ 2 บรรทัด และไม่ได้ใช้ `--no-verify`

## Out of scope (ห้ามขยาย)

Drag & drop, data preview, row/column error UI, column mapping, import history, retry/resume แบบ advanced, dynamic template generation, การแก้ `core/components/import` เพื่อรองรับ Stores, และการแตะ workflow import
