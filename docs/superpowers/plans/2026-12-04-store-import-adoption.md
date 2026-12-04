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
| 1 | ใช้ default success block ไปก่อน | ไม่มี `renderResult`; `mapResult` ยัง unwrap `data ?? response` ไว้ให้ panel ในอนาคต |
| 2 | ไม่เพิ่ม permission gate | ปุ่มเปิดได้สำหรับคนที่เข้าเมนูนี้ได้ (พฤติกรรมเดิม) |
| 3 | ใช่ `StoreListTemplate.csv` | `STORE_IMPORT_TEMPLATE_PUBLIC_PATH` + test กันไฟล์หาย |
| 4 | ใช้ default ของ core | ไม่ประกาศ `rules` ใน definition |

**ยังค้าง:** ชื่อ counter จริงใน `data` — ต้องรอตัวอย่าง response จาก backend ก่อนทำ panel (schema บอกไม่ได้: `ApiResponse.data` เป็น scalar `JSON`)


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
  - `mapResult` — `unwrapStoreImportPayload` = `data ?? response`, คืน `null` ถ้าไม่ใช่ object
  - `getSuccessMessage` — `pickStoreImportSuccessMessage` (คำว่า "Success" เดี่ยว ๆ ถือเป็น ack ไม่ใช่ประโยค) / `successFallbackMessage` / `unknownErrorMessage`
  - `isConfigured` — จาก `isStoreImportConfigured()`
  - `templateUrl` — `resolveOptionalPublicAssetUrl`
  - `renderResult` — ยังไม่ใส่ (เหตุผลในไฟล์)
- [x] `src/cms/components/crm/stores/import/StoreImportModal.tsx` — adapter ส่ง `definition` เข้า `ImportDialog`

### Task 4 — ต่อปุ่มในหน้าจอ

- [x] `StoreView.tsx`: ปุ่ม "Import Store" เปิด modal, `onSuccess` → toast สำเร็จ (`onError` → toast error)
- [x] ปุ่ม "Import Loop Email" ยัง inert และ comment อัปเดตให้ตรงความจริง (เดิมเขียนว่าทั้งคู่ inert)

### Task 5 — i18n

- [x] `crud.store.import.title` / `.description` / `.success.message` ครบ `en`/`th`/`cn`
- [x] ไม่มี key ใหม่ที่ซ้ำกับ `common.file_import.*` (มี test กัน)

### Task 6 — Tests

- [x] `storeImportConfig.test.ts` — 14 tests: template (คงที่ + ไฟล์มีจริง + URL), GQL map wiring, contract constants, `unwrapStoreImportPayload` ทั้ง 2 transport, `pickStoreImportSuccessMessage`, i18n coverage
- [x] ยืนยันว่า test จับ regression ได้จริง: ลบ spread ของ import map และเปลี่ยนชื่อ template ชั่วคราว → 3 tests แดง แล้วคืนค่า
- [x] ไม่มี key จาก template literal ⇒ ไม่ต้องมี guard แบบ `areaImportI18n.test.ts` (ใส่ i18n coverage test ไว้ในไฟล์เดียวแทน)

### Task 7 — Verification

- [x] `npx tsc -b` — ผ่าน (ไม่มี output)
- [x] `npx eslint <ไฟล์ที่แก้>` — ผ่าน
- [x] `pnpm build` — ผ่าน (exit 0, ~1m54s)
- [x] `pnpm test` — 129 files / 1455 tests ผ่าน
- [x] เปิดเบราว์เซอร์จริง (Chromium, dev server :5173, BFF = `cc-bff-stg.one-sky.ai`) — ตรวจแล้ว:
  - ปุ่ม "นำเข้าร้านค้า" เปิด dialog ได้: heading/description ไทย, `รูปแบบที่รองรับ: .xlsx, .csv`, `ขนาดไฟล์สูงสุด: 10 MB`, ลิงก์ `ดาวน์โหลดไฟล์ต้นแบบ` → `/import/templates/StoreListTemplate.csv` (ยิงจริง 200 `text/csv`), ปุ่ม Upload disabled ตอนยังไม่เลือกไฟล์
  - `stores.txt` → `อัปโหลดไม่ได้` + `รองรับเฉพาะไฟล์ .xlsx, .csv เท่านั้น` + Upload disabled
  - `empty.csv` (0 byte) → `ไฟล์นี้ว่างเปล่า กรุณาเลือกไฟล์ที่มีข้อมูล` + Upload disabled
  - `oversized.csv` (11 MB) → `ไฟล์มีขนาดใหญ่เกินกำหนด 10 MB` + Upload disabled
  - ไฟล์ .csv ปกติ → `พร้อมอัปโหลด` + Upload enabled (ไม่ได้กด — ดูข้อถัดไป)
  - responsive 390×844: dialog box x=24 w=342 right=366 (อยู่ใน viewport), `document.scrollWidth = 390` ⇒ ไม่มี horizontal overflow, ทั้งสถานะ ready และ invalid อ่านได้ครบ (ดู screenshot)
  - ปุ่ม "นำเข้า Loop Email" ยัง inert: คลิกแล้วไม่มี dialog/file input เกิดขึ้น
- [ ] **สถานะ success / failure ของการ upload ยังไม่ทดสอบกับ staging** — ต้องเขียนข้อมูลจริง และเจ้าของงานยังไม่อนุญาต (เลือก "ไม่ยิง upload จริง") ⇒ ยืนยันได้จาก unit test (`storeImportConfig.test.ts` ครอบ mapping/document/message) + `ImportDialog` ที่ core ทดสอบไว้เท่านั้น
- [x] ไม่มี `src/core/*` ถูกแก้เลย ⇒ ไม่มี `core → cms` import เพิ่ม


## Acceptance criteria

- [ ] ปุ่ม "Import Store" เปิด dialog ได้ และ **ปุ่ม "Import Loop Email" ไม่ถูกแตะ**
- [ ] เลือก `.xlsx`/`.csv` ได้; ไฟล์ผิดนามสกุล/ว่าง/ใหญ่เกิน ถูกปฏิเสธด้วยข้อความจาก `common.file_import.error.*`
- [ ] ส่งไฟล์เป็น `multipart/form-data` ผ่าน transport ที่โปรเจกต์ใช้ (GraphQL + `apollo-require-preflight`)
- [ ] มี progress, กันกดซ้ำระหว่าง request, ปิด dialog ไม่ได้ระหว่างอัปโหลด
- [ ] สำเร็จ → แสดงผลลัพธ์ (panel ของ Stores ถ้ามี ไม่งั้น default block), ล้มเหลว → แสดงข้อความจริงจาก server และกด "ลองใหม่" ได้
- [ ] ไม่มีข้อความ generic ถูกก๊อปไว้ใต้ `crud.store.*`
- [ ] `tsc -b` / ESLint / `pnpm build` / `pnpm test` ผ่าน
- [ ] commit มี trailer ครบ 2 บรรทัด และไม่ได้ใช้ `--no-verify`

## Out of scope (ห้ามขยาย)

Drag & drop, data preview, row/column error UI, column mapping, import history, retry/resume แบบ advanced, dynamic template generation, การแก้ `core/components/import` เพื่อรองรับ Stores, และการแตะ workflow import
