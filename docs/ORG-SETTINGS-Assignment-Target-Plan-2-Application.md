# Assignment Mode by Case Sub-Type — แผนงานที่ 2: การนำไปใช้ (Application)

> **For agentic workers:** REQUIRED SUB-SKILL: ใช้ `executing-plans` (หรือ `subagent-driven-development` ถ้าเจ้าของงานสั่ง) ทำตาม task 1→6
>
> **แผนงานนี้เป็นคู่กับ:** `docs/ORG-SETTINGS-Assignment-Target-Plan-1-Settings.md` (การตั้งค่า) — **ห้ามทำก่อนแผนที่ 1 merge** เพราะ API ที่ใช้ (`getAssignmentChoiceForSubType`, `AssignmentModeChoice`) มาจากแผนนั้น

**Goal:** ให้ค่าที่แอดมินตั้งไว้ (โหมด PIC หรือ CASE ASSIGNMENT + สถานะ auto/manual ของประเภทย่อยเคส) ถูก **อ่านและสะท้อนบนหน้าจอที่มอบหมายงานจริง** อย่างซื่อสัตย์ — ไม่เดา semantics ของ engine และไม่บล็อกการทำงานของ dispatch ที่ยังเป็นทางเดียวที่ใช้ได้วันนี้

**Architecture:** เพิ่ม hook อ่านค่าตัวเดียว (`useOrgAssignmentMode`) ที่เป็น projection ของ `useOrgConfigProperties` (คำขอเดียวกับที่หน้า settings ใช้, RTK cache ต่อ org) + คอมโพเนนต์แสดงผลบริสุทธิ์ 1 ตัว (`AssignmentModeNotice`) แล้วเสียบที่ 2 surface: modal มอบหมายเจ้าหน้าที่ และหน้ารายละเอียดเคส ไม่มี state ใหม่ ไม่มี endpoint ใหม่ และไม่แตะพฤติกรรมการมอบหมายเดิม

**Tech Stack:** React 19 + TypeScript (strict), RTK Query, Vitest, i18n catalog

**Spec:** §1 ของเอกสารนี้ (decision A1–A5) + §1 ของ Plan 1 (T1–T6) · เอกสารภูมิหลัง: `docs/ORG-SETTINGS-Runtime-Wiring-Plan.md` §6 (ทำไม `assignmentRules.*` ไม่ใช่งาน FE)

---

## 1. Decisions ที่ล็อกแล้ว (2026-11-25)

| # | คำถาม | คำตอบ | ผลต่อการออกแบบ |
| --- | --- | --- | --- |
| **A1** | แหล่งข้อมูลของ "โหมดที่ตั้งไว้" | **`useOrgAssignmentMode` = projection ของ `useOrgConfigProperties`** | ไม่เพิ่มคำขอ/แท็กใหม่; `enabled` option เพื่อไม่ให้ modal ที่ mount แบบปิดไปเรียกก่อนเวลา (แนวเดียวกับ `useOrgMapSettings`) |
| **A2** | โหมด `auto` แล้วผู้ใช้กดมอบหมายเอง | **annotate เท่านั้น ยังไม่บล็อก/ไม่ซ่อน** (T6) | engine ยังไม่ยืนยัน (D18) ⇒ การซ่อนจะตัดทางเดียวที่ใช้งานได้จริง; hard-block รอ BDR-11 |
| **A3** | resolve ด้วย id อะไร | **`CaseSop.caseSTypeId`** (`src/cms/types/dispatch.ts:123`) เทียบกับ `AssignmentModeEntry.caseSubTypes` (`sTypeId`) | ถ้า id ว่าง/ไม่รู้จัก ⇒ **ไม่แสดงอะไรเลย** ไม่ใช่ "ยังไม่ตั้งค่า" (unknown ≠ not set) |
| **A4** | ถ้าเคสรายงานโหมดที่ถูกใช้จริงมาแล้ว | **ค่าที่เคสรายงานชนะค่าตั้งของ org** | `sopData.data.assignmentType` / `assignmentMode` = สิ่งที่เกิดขึ้นจริง; ค่าตั้ง = เจตนา ⇒ แสดงทั้งคู่เมื่อต่างกันได้ (task 5) |
| **A5** | รูปแบบข้อความ | 1 บรรทัดต่อ surface + 1 คำเตือนเฉพาะกรณี `assignment + auto` | ไม่เพิ่ม modal/dialog ใหม่ |

### 1.1 สิ่งที่ **ไม่** ทำในแผนนี้ (และทำไม)

`docs/ORG-SETTINGS-Runtime-Wiring-Plan.md` §6 ระบุชัดว่า `assignmentRules.*` ไม่ใช่งาน FE เพราะไม่มี routing engine ฝั่ง FE และไม่ควรมี ⇒ แผนนี้จึงไม่พยายาม "จัดเคสอัตโนมัติ" เอง แต่ทำให้ผู้ใช้ **เห็น** ว่า org ตั้งอะไรไว้ และเคสนี้ถูกจัดการอย่างไร (task 6 เขียนคำขอไปยัง backend เป็น BDR-11)

---

## 2. Global Constraints

- **ห้ามแก้ไฟล์ที่ Plan 1 เป็นเจ้าของ** (`orgAssignmentMode.ts`, `AssignmentModeTable.tsx`, `OrganizationSettingsManagement.tsx`, i18n ของ `mode_table.*`) — ถ้าต้องใช้ API เพิ่ม ให้แก้ใน Plan 1 ก่อน
- **ห้ามเปลี่ยนพฤติกรรมการมอบหมาย**: ไม่ซ่อนปุ่ม, ไม่ปิด modal, ไม่บล็อก submit (A2)
- **ห้ามเดา field/shape ของ payload**: ทุก field ที่อ้างถึงเคสต้องพิสูจน์จาก response จริงก่อน (task 5 step 1) — หลักเดียวกับ survey §7 "ห้ามเดา runtime semantics ของ Not set"
- **ไม่เพิ่ม network request ใหม่**: ใช้ `useOrgConfigProperties` ที่มีอยู่ (ผ่าน hook ใหม่) เท่านั้น
- i18n ต้องครบ 3 ไฟล์ (en/th/cn)
- TypeScript strict · ห้าม `any` · unused var = build fail
- Commit trailer:
  ```
  Co-authored-by: Monarch <sky-ai@skyai.co.th>
  AI-Assisted: Monarch (org-default)
  ```
  ห้ามใช้ `--no-verify`

---

## 3. Review Focus

1. **เคสที่ยังไม่มี `caseSTypeId`** (หรือ id หลุดจาก catalogue) ⇒ ต้องไม่ขึ้นว่า "ยังไม่ตั้งค่า" (A3) — task 2
2. **modal ที่ mount แบบปิดทุกหน้าเคส** ⇒ ต้องไม่ยิง request ก่อนถูกเปิด (A1) — task 3
3. **โหมดเป็น `assignment` + `auto`** ⇒ ต้องเตือนว่าการมอบหมายเองจะทับค่าที่ระบบเลือก แต่ยังกดได้ (A2/A5) — task 3
4. **เคสรายงานโหมดมาแล้วและไม่ตรงกับค่าตั้ง** ⇒ ต้องเห็นความจริงของเคส ไม่ใช่ของ org (A4) — task 5
5. **ภาษา cn** — ข้อความใหม่ต้องไม่ตกหล่นใน catalogs ทั้ง 3 (task 4)

---

## 4. File map

| ไฟล์ | บทบาท |
| --- | --- |
| `src/cms/components/admin/system-configuration/settings/useOrgAssignmentMode.ts` | **ใหม่** — hook อ่านค่า + `resolve(subTypeId)` |
| `src/cms/components/admin/system-configuration/settings/useOrgAssignmentMode.test.tsx` | **ใหม่** |
| `src/cms/components/assignOfficer/AssignmentModeNotice.tsx` | **ใหม่** — คอมโพเนนต์บริสุทธิ์ (ไม่มี hook) |
| `src/cms/components/assignOfficer/AssignmentModeNotice.test.tsx` | **ใหม่** |
| `src/cms/components/assignOfficer/singleAssignOfficer.tsx` | เสียบ notice ใต้หัว modal |
| `src/cms/components/assignOfficer/singleAssignOfficer.test.tsx` | เพิ่ม mock + 2 เคส |
| `src/cms/components/case/CaseDetailView.tsx` | แสดงโหมดที่ตั้งไว้ + โหมดที่เคสรายงาน |
| `src/cms/types/dispatch.ts` | +2 optional field บน `CaseSop` (หลังพิสูจน์ payload) |
| `public/i18n/{en,th,cn}.json` | +`case.assign_officer_modal.assignment_mode.*` |
| `docs/backend-dependency-requests.md` | +BDR-11 |
| `docs/ORG-SETTINGS-Assignment-Mode-Survey.md` | +§15 บันทึกแผน 2 |
| `docs/ORG-SETTINGS-Manual-Test-Steps.md` | +ขั้นตอนทดสอบด้วยมือ |

---

## 5. Task 1: hook อ่านค่า

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/useOrgAssignmentMode.ts`
- Test: `src/cms/components/admin/system-configuration/settings/useOrgAssignmentMode.test.tsx`

**Interfaces (Produces):**

```ts
export interface UseOrgAssignmentModeResult {
  /** entry ทั้ง array ตามที่ decode แล้ว (normalize + PIC ชนะ ตาม Plan 1) */
  entries: AssignmentModeEntry[];
  /** null = ยังไม่ตั้งค่าสำหรับ sub-type นี้ (หรือ id ว่าง) */
  resolve: (subTypeId: string) => AssignmentModeChoice | null;
  loadState: OrgConfigLoadState;
  isLoading: boolean;
  isMock: boolean;
}

export function useOrgAssignmentMode(
  options?: { enabled?: boolean }
): UseOrgAssignmentModeResult;
```

- [ ] **Step 1: test ที่ล้มเหลว** — `// @vitest-environment jsdom`, mock `./useOrgConfigProperties` (รูปแบบเดียวกับ `useOrgMapSettings.test.tsx:90-95`):
  - `it("projects the document's assignmentMode entries")` — ให้ mock คืน entries 2 ตัว ⇒ `result.entries` เท่ากันทุกค่า
  - `it("resolves one sub-type to its single choice")` — `resolve("a")` ⇒ `{ target: "pic", mode: "auto" }`, `resolve("z")` ⇒ `null`
  - `it("does not report 'not set' for an empty id")` — `resolve("")` ⇒ `null` (A3) — และเป็น `null` แบบเดียวกับ id ที่ไม่รู้จัก
  - `it("forwards enabled to the document hook")` — เรียกด้วย `{ enabled: false }` แล้วต้องเห็น `useOrgConfigProperties` ถูกเรียกด้วย `{ enabled: false }`
- [ ] **Step 2: รันให้ล้ม** — `pnpm exec vitest run src/cms/components/admin/system-configuration/settings/useOrgAssignmentMode.test.tsx` ⇒ FAIL
- [ ] **Step 3: implement** — เรียก `useOrgConfigProperties({ enabled: options?.enabled ?? true })`, memo `entries = loaded.assignmentMode`, `resolve` ด้วย `getAssignmentChoiceForSubType` (Plan 1 task 1) และ `useCallback` ให้ identity เสถียร (`resolve("")` ⇒ `null` ก่อนเรียก accessor)
- [ ] **Step 4: รันให้ผ่าน** + `pnpm exec tsc -b` ⇒ 0 error
- [ ] **Step 5: commit** — `feat(cms): read the org assignment mode for one sub-type`

---

## 6. Task 2: คอมโพเนนต์แสดงผล

**Files:**
- Create: `src/cms/components/assignOfficer/AssignmentModeNotice.tsx`
- Test: `src/cms/components/assignOfficer/AssignmentModeNotice.test.tsx`

**Interfaces (Produces):**

```tsx
interface AssignmentModeNoticeProps {
  /** ผลจาก hook - null = ยังไม่ตั้งค่า / ไม่รู้จัก id (ไม่แสดงอะไร) */
  choice: AssignmentModeChoice | null;
  /** true = เคสนี้ถูกมอบหมายโดยระบบไปแล้ว (จาก CaseSop) - ใช้ยืนยันไม่ใช่คาดเดา */
  appliedBySystem?: boolean;
}
export function AssignmentModeNotice(props: AssignmentModeNoticeProps): JSX.Element | null;
```

**ข้อความ (i18n key):**

| เงื่อนไข | key | th |
| --- | --- | --- |
| `choice === null` | — (ไม่แสดง) | — |
| `target=pic`, `mode=auto` | `case.assign_officer_modal.assignment_mode.pic_auto` | `ประเภทย่อยนี้ตั้งให้ระบบเลือกผู้รับผิดชอบ (PIC) อัตโนมัติ` |
| `target=pic`, `mode=manual` | `...pic_manual` | `ประเภทย่อยนี้ให้กำหนดผู้รับผิดชอบ (PIC) ด้วยตนเอง` |
| `target=assignment`, `mode=auto` | `...assignment_auto` + คำเตือน `...assignment_auto_override` | `ประเภทย่อยนี้ตั้งให้ระบบมอบหมายเคสอัตโนมัติ` / `การมอบหมายด้วยตนเองจะทับค่าที่ระบบเลือก` |
| `target=assignment`, `mode=manual` | `...assignment_manual` | `ประเภทย่อยนี้ให้มอบหมายเคสด้วยตนเอง` |

- [ ] **Step 1: test ที่ล้มเหลว** — mock `useTranslation` คืน key:
  - `it("renders nothing when the sub-type is not configured")` — `choice={null}` ⇒ `container.innerHTML === ""`
  - `it("names the selected target and its status")` — `{ target: "pic", mode: "auto" }` ⇒ มี `pic_auto`
  - `it("warns that a manual assignment overrides an automatic one")` — `{ target: "assignment", mode: "auto" }` ⇒ มีทั้ง `assignment_auto` และ `assignment_auto_override`
  - `it("marks a system-applied assignment")` — `appliedBySystem` ⇒ มี `...applied_by_system`
- [ ] **Step 2: รันให้ล้ม** ⇒ FAIL
- [ ] **Step 3: implement** — `role="status"` + โทนสีเดียวกับ note D18 ที่มีอยู่ (`text-xs text-amber-700 dark:text-amber-400`) สำหรับ auto, เทาอ่อนสำหรับ manual; ไม่มีปุ่ม ไม่มี dismiss
- [ ] **Step 4: รันให้ผ่าน** + eslint ไฟล์นั้น ⇒ 0 problem
- [ ] **Step 5: commit** — `feat(cms): explain the configured assignment mode`

---

## 7. Task 3: เสียบใน modal มอบหมายเจ้าหน้าที่

**Files:**
- Modify: `src/cms/components/assignOfficer/singleAssignOfficer.tsx` (บริเวณที่อ่าน org settings อยู่แล้ว: บรรทัด ~494-515)
- Test: `src/cms/components/assignOfficer/singleAssignOfficer.test.tsx`

- [ ] **Step 1: เพิ่ม mock ของ hook ใหม่ใน test** — ต่อจาก mock `useOrgMapSettings` ที่บรรทัด 48-73 (เก็บ option ที่ส่งเข้ามาในตัวแปร module เพื่อ assert — **ห้ามใส่ field เกินจาก interface จริง**):
  ```ts
  const assignmentModeState: {
    choice: AssignmentModeChoice | null;
    lastEnabled?: boolean;
  } = { choice: null };
  vi.mock("@/cms/components/admin/system-configuration/settings/useOrgAssignmentMode", () => ({
    useOrgAssignmentMode: (options?: { enabled?: boolean }) => {
      assignmentModeState.lastEnabled = options?.enabled;
      return {
        entries: [],
        resolve: () => assignmentModeState.choice,
        loadState: "ready",
        isLoading: false,
        isMock: false,
      };
    },
  }));
  ```
- [ ] **Step 2: เขียน test ที่ล้มเหลว**:
  - `it("asks for the org assignment mode only while the modal is open")` — อ่าน `assignmentModeState.lastEnabled` ⇒ เมื่อ `open: true` ต้องเป็น `true` (A1/Review Focus 2)
  - `it("explains an automatic case-assignment sub-type without disabling the picker")` — `choice = { target: "assignment", mode: "auto" }` ⇒ มีข้อความ `assignment_auto_override` **และ** ปุ่ม assign ยัง `disabled === false` ตามเงื่อนไขเดิมของ modal (A2)
- [ ] **Step 3: รันให้ล้ม** — `pnpm exec vitest run src/cms/components/assignOfficer/singleAssignOfficer.test.tsx` ⇒ FAIL 2 เคสใหม่
- [ ] **Step 4: implement** — ใน `AssignOfficerModal`:
  ```ts
  const { resolve: resolveAssignmentMode } = useOrgAssignmentMode({ enabled: open });
  const assignmentChoice = resolveAssignmentMode(caseData?.caseSTypeId ?? "");
  ```
  แล้ว render `<AssignmentModeNotice choice={assignmentChoice} appliedBySystem={caseData?.assignmentType === "auto"} />` เหนือแถบเครื่องมือของ modal (ที่เดียว ไม่ซ้ำในแถวตาราง)
  > `appliedBySystem` ใช้ field ของเคสตาม A4 — **ถ้า task 5 ยังไม่ยืนยันชื่อ field ให้ส่ง `undefined` ไปก่อน** แล้วกลับมาเติมใน task 5 (ห้ามเดา)
- [ ] **Step 5: รันให้ผ่าน** — test ทั้งไฟล์เดิม + ใหม่ผ่านหมด (ระวัง: ไฟล์นี้มี entitlement/ETA-TTL test เดิมที่ต้องไม่ regress)
- [ ] **Step 6: commit** — `feat(cms): show the assignment mode in the assign-officer picker`

---

## 8. Task 4: i18n (3 ภาษา)

**Files:** `public/i18n/{en,th,cn}.json` — path `case.assign_officer_modal.assignment_mode.*`

| คีย์ | th | en | cn |
| --- | --- | --- | --- |
| `pic_auto` | `ประเภทย่อยนี้ตั้งให้ระบบเลือกผู้รับผิดชอบ (PIC) อัตโนมัติ` | `This sub-type lets the system pick the officer in charge (PIC) automatically.` | `该子类型由系统自动选择负责人（PIC）。` |
| `pic_manual` | `ประเภทย่อยนี้ให้กำหนดผู้รับผิดชอบ (PIC) ด้วยตนเอง` | `This sub-type expects you to choose the officer in charge (PIC) yourself.` | `该子类型需要您自行指定负责人（PIC）。` |
| `assignment_auto` | `ประเภทย่อยนี้ตั้งให้ระบบมอบหมายเคสอัตโนมัติ` | `This sub-type is set to automatic case assignment.` | `该子类型已设置为自动分配案件。` |
| `assignment_auto_override` | `การมอบหมายด้วยตนเองจะทับค่าที่ระบบเลือก` | `Assigning manually overrides what the system chose.` | `手动分配将覆盖系统的选择。` |
| `assignment_manual` | `ประเภทย่อยนี้ให้มอบหมายเคสด้วยตนเอง` | `This sub-type expects manual case assignment.` | `该子类型需要手动分配案件。` |
| `applied_by_system` | `เคสนี้ถูกมอบหมายโดยระบบ` | `This case was assigned by the system.` | `该案件由系统分配。` |
| `configured_mode` (สำหรับ CaseDetailView) | `โหมดที่องค์กรตั้งไว้` | `Configured assignment mode` | `组织配置的分配模式` |

- [ ] **Step 1: เพิ่มครบ 3 ไฟล์** (คีย์ชุดเดียวกัน), ตรวจ JSON parse
- [ ] **Step 2: ไล่เทียบ key ที่ถูกอ้างในโค้ดกับไฟล์จริง** — `grep -rn "assignment_mode\." src` เทียบด้วยตา แล้วจดผลใน commit
- [ ] **Step 3: commit** — `feat(i18n): explain assignment modes on the dispatch surfaces`

---

## 9. Task 5: ยืนยัน payload ของเคส แล้วแสดง "โหมดที่เกิดขึ้นจริง"

**Files:**
- Modify: `src/cms/types/dispatch.ts` (`CaseSop`)
- Modify: `src/cms/components/case/CaseDetailView.tsx`
- Modify: `src/cms/components/assignOfficer/singleAssignOfficer.tsx` (เติม `appliedBySystem`)

- [ ] **Step 1: พิสูจน์ payload ก่อน (ห้ามเดา)** — เรียก `GET /dispatch/{caseId}/SOP` ด้วย session จริง (หรืออ่าน response ที่บันทึกไว้) แล้วจด **ชื่อ field และค่าจริง** ลงใน commit message: คาดว่าเป็น `assignmentType` (`"auto" | "manual"`) และ `assignmentMode` (`"pic" | "assignment"`) ตาม `src/cms/store/api/graphql/caseQueries.ts:59-64` — **ถ้าชื่อ/ค่าไม่ตรง ให้ใช้ค่าที่พบจริงและแก้ตาราง A4 ใน §1 ของเอกสารนี้ทันที**
- [ ] **Step 2: เพิ่ม field แบบ optional** — `CaseSop`:
  ```ts
  /** how the case was routed - reported by the SOP, never written back
   *  (see DISPLAY_ONLY_CASE_FIELDS). Optional: older records omit it. */
  assignmentType?: string;
  assignmentMode?: string;
  ```
- [ ] **Step 3: แสดงบนหน้ารายละเอียดเคส** — ใน `CaseDetailView` เหนือบล็อก `AssignedOfficers` (`CaseDetailView.tsx:213-259`):
  ```ts
  const { resolve: resolveAssignmentMode } = useOrgAssignmentMode();
  const configuredChoice = resolveAssignmentMode(caseState?.caseType?.sTypeId ?? "");
  ```
  render `<AssignmentModeNotice choice={configuredChoice} appliedBySystem={caseState?.assignmentType === "auto"} />` — ใช้ `caseState` (ไม่ใช่ `sopData` ตรง ๆ) เพราะเป็นตัวที่ component อื่นอ่านอยู่แล้ว
  > **A4**: ถ้า `caseState.assignmentType` มีค่าและขัดกับ `configuredChoice` ให้แสดงของเคสเป็นหลัก และคงบรรทัด "โหมดที่องค์กรตั้งไว้" ไว้ข้าง ๆ (คีย์ `configured_mode`) เพื่อให้เห็นว่ามีการเปลี่ยนหลังจากนั้น
- [ ] **Step 4: เติม `appliedBySystem` ใน modal** — ใช้ field ที่ยืนยันแล้วจาก Step 1 (งานที่ค้างจาก task 3 step 4)
- [ ] **Step 5: ตรวจด้วยตา** — `pnpm dev` เปิดเคสจริง: (ก) ประเภทย่อยที่ยังไม่ตั้งค่า ⇒ ไม่มีบรรทัดใด ๆ (ข) ประเภทย่อยที่ตั้ง `assignment + auto` ⇒ เห็นคำเตือนแต่ยังมอบหมายได้ (ค) เคสที่ระบบมอบหมายแล้ว ⇒ เห็น `applied_by_system`
- [ ] **Step 6: gates** — `pnpm exec tsc -b` 0 error · `pnpm exec eslint src/cms/components/assignOfficer src/cms/components/case/CaseDetailView.tsx` 0 problem · `pnpm test` ผ่านทั้งหมด · `pnpm build` ผ่าน
- [ ] **Step 7: commit** — `feat(cms): show how a case was actually assigned`

---

## 10. Task 6: คำขอถึง backend + เอกสาร

**Files:**
- Modify: `docs/backend-dependency-requests.md` (ต่อท้ายเป็น **BDR-11** ตามรูปแบบ BDR-01…BDR-10: หัวข้อ · What is Needed · Evidence That Current Backend Does Not Cover It)
- Modify: `docs/ORG-SETTINGS-Assignment-Mode-Survey.md` (เพิ่ม §15)
- Modify: `docs/ORG-SETTINGS-Manual-Test-Steps.md`

- [ ] **Step 1: เขียน BDR-11** — เนื้อหาที่ต้องได้:
  1. engine อ่าน `assignmentMode[]` แบบ **1 sub-type = 1 target** (sub-type ที่อยู่ทั้ง `pic` และ `assignment` ให้ถือว่า `pic` ชนะ และควรถูกทำความสะอาดตอนเขียน)
  2. "ไม่มี entry" = ยังไม่ตั้งค่า → **ไม่ต้องทำอะไรอัตโนมัติ** (ห้าม inherit จาก org default ที่ถูกยกเลิกแล้ว)
  3. `mode: "auto"` ของ target `assignment` = ระบบเป็นผู้มอบหมาย ⇒ ต้องมีทางบอก FE ว่ามอบหมายแล้ว (เช่น ตั้ง `CaseSop.assignmentType/assignmentMode` ให้สอดคล้อง) เพื่อให้ FE หยุดเตือนซ้ำ
  4. ยืนยันว่าเมื่อผู้ใช้มอบหมายเองทับเคสที่ `auto` ระบบบันทึกอะไร (ทับหรือเพิ่ม) — FE ต้องแสดงให้ตรง
- [ ] **Step 2: เขียน §15 ใน survey** — decision A1–A5, ไฟล์ที่แตะ, ผลตรวจรับ, สิ่งที่ตั้งใจไม่ทำ (ไม่บล็อก, ไม่ทำ engine เอง)
- [ ] **Step 3: เพิ่ม manual test steps** — 3 สถานะ × 2 surface (modal / case detail) ตาม task 5 step 5 + วิธี setup ค่าในหน้า settings
- [ ] **Step 4: commit** — `docs: record the assignment-mode application work`

---

## 11. เกณฑ์ตรวจรับ (Plan 2)

| # | ทดสอบ | ต้องได้ |
| --- | --- | --- |
| 1 | ประเภทย่อยยังไม่ตั้งค่า | ไม่มีข้อความใหม่ปรากฏบน modal หรือหน้าเคส (ไม่ใช่ "ยังไม่ตั้งค่า") |
| 2 | ตั้ง `PIC + auto` | modal แสดงข้อความ PIC อัตโนมัติ · ปุ่มมอบหมายยังใช้ได้ |
| 3 | ตั้ง `assignment + auto` | modal แสดงข้อความ + คำเตือน "ทับค่าที่ระบบเลือก" · ยังกดมอบหมายได้ |
| 4 | ตั้ง `assignment + manual` | modal แสดงข้อความ manual · ไม่มีคำเตือน |
| 5 | เปิดหน้าเคสโดยไม่เปิด modal | ไม่มี request ของ org config เพิ่มจาก modal (ดู network) |
| 6 | เคสที่ระบบมอบหมายแล้ว | เห็น `applied_by_system` (หลัง BDR-11 ตอบ หรือหลัง Step 1 ยืนยัน field) |
| 7 | เปลี่ยนค่าใน settings แล้ว reload หน้าเคส | ค่าใหม่แสดง (ไม่ต้อง deploy) — พิสูจน์ว่า cache/แท็กทำงาน |
| 8 | `tsc -b` / `eslint` / `pnpm test` / `pnpm build` | ผ่านทั้งหมด |

## 12. ไม่อยู่ในขอบเขต (ตั้งใจไม่ทำ)

- **ไม่ทำ routing engine ฝั่ง FE** — ไม่เลือกเจ้าหน้าที่อัตโนมัติ ไม่จัดคิว ไม่เรียก route service เพิ่ม (Runtime-Wiring §6)
- **ไม่บล็อก/ซ่อน** การมอบหมายเอง (A2) — รอ BDR-11
- **ไม่แตะ** หน้า settings / `assignmentMode[]` model (Plan 1 เป็นเจ้าของ)
- **ไม่แตะ** dispatch map / staff panel (`CaseStaffMapField`, `StaffAssignSection`) ในรอบนี้ — ถ้าต้องการ notice ที่นั่นด้วย ให้ทำเป็นงานต่อยอดหลัง BDR-11 (ต้อง thread ค่าใหม่ผ่าน `StaffSectionContext` ซึ่งแตะ props หลายชั้น)
- **ไม่เพิ่ม** endpoint / RTK tag ใหม่

## 13. Execution handoff

1. ทำ Plan 1 ให้ merge ก่อน (API ที่แผนนี้ใช้มาจากที่นั่น)
2. ทำ task 1→6 ตามลำดับ; task 5 เริ่มด้วยการยืนยัน payload จริงเสมอ
3. รัน acceptance §11 บน dev server แล้วแนบผล (ข้อ 5 และ 7 ต้องดู network tab จริง)
