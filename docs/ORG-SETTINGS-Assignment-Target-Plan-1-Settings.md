# Assignment Mode by Case Sub-Type — แผนงานที่ 1: การตั้งค่า (Settings)

> **For agentic workers:** REQUIRED SUB-SKILL: ใช้ `executing-plans` (หรือ `subagent-driven-development` ถ้าเจ้าของงานสั่ง) ทำตาม task 1→7 ตามลำดับ ทุก step มี checkbox ให้ติ๊ก และทุก task จบด้วย test ที่ผ่านจริง
>
> **แผนงานนี้เป็นคู่กับ:** `docs/ORG-SETTINGS-Assignment-Target-Plan-2-Application.md` (การนำไปใช้) — **ห้ามทำรวมกัน** ตาม decision T4

**Goal:** ทำให้แต่ละ case sub-type เลือกได้ **อย่างเดียว** ระหว่าง `PIC` กับ `CASE ASSIGNMENT` แล้วจึงเลือก `Not Set / Auto / Manual` ภายในโหมดที่เลือก

**Architecture:** คงรูป `assignmentMode[]` เดิมบน wire (`{ type, mode, caseSubTypes[] }`) แต่เปลี่ยนความหมาย: `type` = "โหมดที่เลือก" และบังคับ invariant *1 sub-type อยู่ใน type เดียวเท่านั้น* ที่ชั้น decode/encode ฝั่ง client — ไม่แตะ contract ของ backend, ไม่ย้าย key, ไม่เพิ่ม token ใหม่

**Tech Stack:** React 19 + TypeScript (strict), RTK Query, Tailwind, i18n catalog (`public/i18n/{en,th,cn}.json`), Vitest (`pnpm test`)

**Spec:** §1 ของเอกสารนี้ (decision T1–T6) + ข้อความ requirement ของเจ้าของงาน 2026-11-25 · เอกสารภูมิหลัง: `docs/ORG-SETTINGS-Assignment-Mode-Survey.md`

---

## 1. Decisions ที่ล็อกแล้ว (2026-11-25)

| # | คำถาม | คำตอบ | ผลต่อการออกแบบ |
| --- | --- | --- | --- |
| **T1** | จะบังคับ exclusivity ที่ชั้นไหน | **คงรูป `assignmentMode[]` เดิม + บังคับ invariant ฝั่ง client** | ไม่มี contract change: sub-type อยู่ได้ใน `type` เดียว, "ไม่ตั้งค่า" = ไม่มี entry เลย |
| **T2** | ข้อมูลเก่าที่ sub-type เดียวถูกเก็บทั้ง `pic` และ `assignment` | **`pic` ชนะ** และ entry ฝั่ง `assignment` ถูกตัดออกตอน save | decode อ่าน `pic` ก่อนแล้วข้าม id ที่ถูกจอง; encode สร้าง array จาก model ที่ normalize แล้ว ⇒ ข้อมูลซ้ำหายไปเองเมื่อกด Save |
| **T3** | "เลือกโหมดแล้วแต่ยัง Not Set" ต้องอยู่รอดหลัง reload | **ไม่ต้อง** — Not Set = ไม่มี entry, ตัวเลือกโหมดกลับเป็น "ยังไม่เลือก" | ตัวเลือกโหมดที่ยังไม่ตั้งค่าเป็น **UI state ล้วน** (`pendingTargets`) ไม่อยู่ใน document |
| **T4** | แยกงานตั้งค่า vs นำไปใช้ | **แยกเป็น 2 แผน** (เอกสารนี้ = ตั้งค่า) | ห้าม plan 2 แก้ไฟล์ใน §2 ของเอกสารนี้ และห้าม plan นี้แตะ surface runtime |
| **T5** | ขอบเขตแผน 2 | FE: hook อ่านค่า + ผูกกับหน้าจอ manual dispatch + เอกสารขอ backend | ดูแผน 2 |
| **T6** | จะซ่อน/บล็อกการมอบหมายเองเมื่อโหมดเป็น auto ไหม | **ยังไม่บล็อก** — annotate อย่างเดียวจนกว่า backend ยืนยัน engine | บันทึกไว้ในแผน 2 (BDR-11) |

### 1.1 สิ่งที่ decision นี้ **แทนที่** ของเดิม

`docs/ORG-SETTINGS-Assignment-Mode-Survey.md` §3 **U1** ล็อกไว้ว่า "`pic` และ `assignment` เป็นสองขั้นแยกกัน ⇒ ตาราง UI ต้องมี 2 คอลัมน์อิสระ" — **requirement ใหม่ (2026-11-25) ยกเลิก U1** เพราะการตั้งค่าพร้อมกันทั้งสองขั้นคือความกำกวมที่งานนี้ต้องกำจัด

> ตามกติกา "ห้ามลบประวัติ" ของ repo: **ห้ามลบ §3/U1 และ §4 ของ survey เดิม** ให้เติมหมายเหตุ `SUPERSEDED 2026-11-25 → T1` ต่อท้ายแทน (task 7)

---

## 2. Global Constraints

- **ห้ามแตะ wire shape**: `{ type, mode, caseSubTypes }` ยังเป็นสัญญากับ backend — ห้าม rename `type` เป็น `target` ใน payload (rename ได้เฉพาะชื่อ type/ฟังก์ชันฝั่ง client)
- **ห้ามเพิ่ม token**: `mode` ยังมีแค่ `"auto" | "manual"`; "not set" คือการไม่มี entry
- **`public/i18n/{en,th,cn}.json` ต้องแก้ครบทั้ง 3 ไฟล์** เสมอ (คีย์เดียวกัน)
- **ห้ามลบ i18n key เดิมทิ้ง** ถ้าเลิกใช้ — ให้คงไว้เป็นบันทึก แล้วจดไว้ในเอกสาร (แนวเดียวกับ criterion ที่เลิกใช้ใน survey §9.3)
- **ห้ามแตะ** `src/core/mocks/organizationSettings.sh` (เจ้าของไฟล์ดูแลเอง — survey §11)
- **ห้ามเปลี่ยน** `src/core/mocks/orgConfigProperties.payload.json` (canonical fixture ต้องสะท้อน backend ไม่ใช่ความชอบของ UI)
- TypeScript strict + `noUnusedLocals`/`noUnusedParameters`: ตัวแปรที่เลิกใช้ต้องลบ ไม่ใช่คอมเมนต์
- ห้ามใช้ `any` (ใช้ `unknown` + narrowing เหมือน `orgAssignmentMode.ts` เดิม)
- Commit message ต้องลงท้ายด้วย trailer:
  ```
  Co-authored-by: Monarch <sky-ai@skyai.co.th>
  AI-Assisted: Monarch (org-default)
  ```
  และห้ามใช้ `--no-verify`

---

## 3. Review Focus

จุดที่ spec ไม่ได้พูดถึงแต่จะเจอแน่ ๆ เรียงตามความน่าจะเป็น — ทุกข้อมี test ประจำ task ตามที่ระบุ:

1. **แอดมินตั้งโหมดแล้วเปลี่ยนใจเป็นโหมดอื่น** ⇒ โหมด (`auto`/`manual`) ต้องตามไปด้วย ไม่ใช่รีเซ็ตเป็น Not Set เงียบ ๆ (task 3)
2. **สลับแท็บระหว่างตั้งค่า** ⇒ ตัวเลือกโหมดที่ยังไม่ตั้งค่าต้องไม่หาย (state อยู่ที่ shell ไม่ใช่ที่ section — task 4)
3. **เอกสารเก่าที่ id เดียวอยู่ทั้ง 2 โหมด** ⇒ ต้องอ่านได้ ไม่พัง และ save แล้วเหลืออันเดียว (task 1 + 6)
4. **id ที่หลุดจาก catalogue** ⇒ ยังต้องเห็นและเคลียร์ได้ (พฤติกรรมเดิม ห้ามทำหาย — task 3)
5. **ไม่มี criterion เลยแต่มี auto** ⇒ Save ต้องถูกบล็อกเหมือนเดิม (task 4)

---

## 4. File map

| ไฟล์ | บทบาทหลังงานนี้ |
| --- | --- |
| `src/core/types/organization.ts` | ความหมายใหม่ของ `AssignmentModeEntry.type` + type `AssignmentModeChoice` |
| `src/cms/utils/orgAssignmentMode.ts` | decode แบบ PIC ชนะ · accessor ระดับ sub-type · setter ตัวเดียวที่ย้ายโหมดได้ |
| `src/cms/utils/orgAssignmentMode.test.ts` | test ของ model ใหม่ |
| `src/cms/utils/orgConfigProperties.ts` | **ไม่แก้โค้ด** (encode ใช้ `decodeOrgAssignmentMode` อยู่แล้ว) — แก้แค่ comment |
| `src/cms/utils/orgConfigProperties.test.ts` | เพิ่ม guard ว่า save ตัด entry ซ้ำทิ้ง |
| `src/cms/utils/orgConfigProperties.fixture.test.ts` | เพิ่ม guard ว่า fixture ไม่มี id ซ้ำข้ามโหมด |
| `.../settings/assignment/AssignmentTargetControl.tsx` | **ใหม่** — radiogroup 2 ตัวเลือก (PIC / CASE ASSIGNMENT) |
| `.../settings/assignment/StageModeControl.tsx` | เพิ่ม `disabled` |
| `.../settings/assignment/AssignmentModeTable.tsx` | 3 คอลัมน์: sub-type · โหมด · สถานะ (สถานะขึ้นกับโหมด) |
| `.../settings/assignment/AssignmentModeTable.test.tsx` | เขียนใหม่ทั้งไฟล์ |
| `.../settings/assignment/AssignmentRulesSection.tsx` | ส่ง `pendingTargets` ต่อ |
| `.../settings/OrganizationSettingsManagement.tsx` | ถือ `pendingTargets` + นับเป็น dirty + เคลียร์ตอน load/save/cancel |
| `.../settings/OrganizationSettingsManagement.test.tsx` | เพิ่มเคส pending target |
| `public/i18n/{en,th,cn}.json` | +4 คีย์, แก้ `help` |
| `scripts/smoke-org-settings.mjs` | เพิ่ม check "ไม่มี sub-type อยู่ 2 โหมด" |
| `docs/ORG-SETTINGS-Assignment-Mode-Survey.md` | เติม §14: supersede U1 + บันทึกการลงมือ |

---

## 5. Task 1: model — exclusivity + accessors

**Files:**
- Modify: `src/cms/utils/orgAssignmentMode.ts`
- Modify: `src/core/types/organization.ts:437-474`
- Test: `src/cms/utils/orgAssignmentMode.test.ts`

**Interfaces (Produces):**

```ts
// src/core/types/organization.ts
/** ผลลัพธ์ที่ UI/ผู้ใช้ปลายทางต้องการ: โหมดที่เลือก + สถานะของโหมดนั้น */
export interface AssignmentModeChoice {
  target: AssignmentModeTarget;
  mode: AssignmentModeToken;
}

// src/cms/utils/orgAssignmentMode.ts
export function getAssignmentChoiceForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string
): AssignmentModeChoice | null;

export function getAssignmentTargetForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string
): AssignmentModeTarget | null;

/** mode = null ⇒ ลบ sub-type ออกจากทุก entry (สถานะ "ไม่ตั้งค่า") */
export function setAssignmentChoiceForSubType(
  entries: readonly AssignmentModeEntry[],
  subTypeId: string,
  target: AssignmentModeTarget,
  mode: AssignmentModeToken | null
): AssignmentModeEntry[];
```

**ลบ:** `getAssignmentModeForSubType(entries, type, subTypeId)` และ `setAssignmentModeForSubType(entries, type, subTypeId, mode)` — สองตัวนี้เข้ารหัสโมเดล "2 คอลัมน์อิสระ" ที่ T1 ยกเลิก การเก็บไว้ทั้งคู่คือความกำกวมที่งานนี้มีไว้กำจัด (ไม่ใช่โค้ดที่เราไม่เข้าใจ และไม่มี caller อื่นนอกรอบนี้ — ตรวจด้วย `grep -rn "setAssignmentModeForSubType\|getAssignmentModeForSubType" src` แล้วต้องเหลือ 0)

- [ ] **Step 1: เขียน test ที่ล้มเหลวก่อน** — เพิ่มใน `orgAssignmentMode.test.ts`:

```ts
describe("target exclusivity (T1/T2)", () => {
  it("keeps the pic entry and drops the assignment copy of the same sub-type", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["a"] },
    ]);
    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a"] }]);
  });

  it("does not depend on the order the raw array happens to have", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "assignment", mode: "manual", caseSubTypes: ["a"] },
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
    ]);
    expect(decoded).toEqual([{ type: "pic", mode: "auto", caseSubTypes: ["a"] }]);
  });

  it("leaves a sub-type that only has an assignment entry where it is", () => {
    const decoded = decodeOrgAssignmentMode([
      { type: "assignment", mode: "manual", caseSubTypes: ["b"] },
    ]);
    expect(decoded).toEqual([{ type: "assignment", mode: "manual", caseSubTypes: ["b"] }]);
  });

  it("returns the single choice per sub-type", () => {
    const entries = decodeOrgAssignmentMode([
      { type: "pic", mode: "manual", caseSubTypes: ["a"] },
    ]);
    expect(getAssignmentChoiceForSubType(entries, "a")).toEqual({ target: "pic", mode: "manual" });
    expect(getAssignmentChoiceForSubType(entries, "z")).toBeNull();
    expect(getAssignmentTargetForSubType(entries, "a")).toBe("pic");
  });

  it("moves a sub-type between targets instead of duplicating it", () => {
    const start = decodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
    ]);
    expect(setAssignmentChoiceForSubType(start, "a", "assignment", "auto")).toEqual([
      { type: "assignment", mode: "auto", caseSubTypes: ["a"] },
    ]);
  });

  it("clears the sub-type everywhere when mode is null", () => {
    const start = decodeOrgAssignmentMode([
      { type: "pic", mode: "auto", caseSubTypes: ["a", "b"] },
    ]);
    expect(setAssignmentChoiceForSubType(start, "a", "pic", null)).toEqual([
      { type: "pic", mode: "auto", caseSubTypes: ["b"] },
    ]);
  });
});
```

- [ ] **Step 2: รันให้เห็นว่าล้ม** — `pnpm exec vitest run src/cms/utils/orgAssignmentMode.test.ts` ⇒ FAIL (`getAssignmentChoiceForSubType is not a function`, และเคส dual ได้ 2 entry)

- [ ] **Step 3: implement** — `decodeOrgAssignmentMode`: แทน map key จาก `` `${type}|${subType}` `` เป็น `subType` เพียงอย่างเดียว และอ่านเป็น **2 รอบ**: รอบแรกวน `type === "pic"`, รอบสองวน `type === "assignment"` โดยข้าม id ที่ถูกจองแล้ว (รอบสองเป็นตัวที่ทำให้ "PIC ชนะ" โดยไม่ขึ้นกับลำดับใน array) · คง canonical order เดิม (`ASSIGNMENT_MODE_TARGETS` × `ASSIGNMENT_MODE_TOKENS`) และคงการกรอง entry ที่ `type`/`mode` ไม่รู้จักออกจาก model (ยังถูก preserve ตอน encode ทาง `readUnknownAssignmentModeEntries`) · เพิ่ม accessor/setter ตาม Interfaces · ลบสองฟังก์ชันเดิม

- [ ] **Step 4: อัปเดต type comment** — `AssignmentModeEntry` ใน `core/types/organization.ts`: ระบุว่า `type` คือ **โหมดที่เลือก (mutually exclusive ต่อ sub-type)** ไม่ใช่ "ขั้นที่แยกกัน" และอ้าง T1/T2 + วันที่ 2026-11-25 · เพิ่ม `AssignmentModeChoice`

- [ ] **Step 5: เขียน test เก่าที่อิง 2 คอลัมน์ใหม่** — เคสของ `getAssignmentModeForSubType`/`setAssignmentModeForSubType` ในไฟล์เดิมให้แปลงเป็น API ใหม่ (พฤติกรรมที่ต้องคง: เขียนโหมดหนึ่งไม่กระทบ sub-type อื่น, normalize ลำดับ pic→assignment, id ซ้ำในโหมดเดียวกันค่าสุดท้ายชนะ)

- [ ] **Step 6: รันให้ผ่าน** — `pnpm exec vitest run src/cms/utils/orgAssignmentMode.test.ts` ⇒ PASS ทุกเคส

- [ ] **Step 7: typecheck** — `pnpm exec tsc -b` ⇒ 0 error (ถ้าพังที่ `AssignmentModeTable.tsx` แปลว่า caller ยังไม่ถูกย้าย — ปล่อยไว้แล้วแก้ใน task 3 ไม่ต้องคอมเมนต์โค้ด)

- [ ] **Step 8: commit** — `git add src/core/types/organization.ts src/cms/utils/orgAssignmentMode.ts src/cms/utils/orgAssignmentMode.test.ts` แล้ว commit ด้วยข้อความ:

```
feat(cms): make a case sub-type pick one assignment target

assignmentMode[] keeps its wire shape, but a sub-type may now appear
under exactly one type: PIC or CASE ASSIGNMENT. Decoding reads the pic
pass first, so a legacy entry that held the same id under both types
resolves to PIC and disappears on the next save.

Co-authored-by: Monarch <sky-ai@skyai.co.th>
AI-Assisted: Monarch (org-default)
```

---

## 6. Task 2: UI primitives — target control + disabled mode control

**Files:**
- Create: `src/cms/components/admin/system-configuration/settings/assignment/AssignmentTargetControl.tsx`
- Modify: `src/cms/components/admin/system-configuration/settings/assignment/StageModeControl.tsx`
- Test: `src/cms/components/admin/system-configuration/settings/assignment/AssignmentTargetControl.test.tsx` (ใหม่)

**Interfaces (Produces):**

```tsx
// AssignmentTargetControl.tsx
interface AssignmentTargetControlProps {
  /** null = ยังไม่เลือกโหมด (ไม่มี entry และไม่มี pending) */
  value: AssignmentModeTarget | null;
  onChange: (target: AssignmentModeTarget) => void;
  /** เช่น "101-Alarm - โหมดการมอบหมาย" */
  ariaLabel: string;
}
export function AssignmentTargetControl(props: AssignmentTargetControlProps): JSX.Element;
```

`StageModeControl` เพิ่ม `disabled?: boolean` — เมื่อ `true`: ทุกปุ่ม `disabled`, `tabIndex={-1}`, ห่อด้วย `aria-disabled="true"`, ไม่เรียก `onChange` จากคีย์บอร์ด

- [ ] **Step 1: test ที่ล้มเหลว** — `AssignmentTargetControl.test.tsx` (`// @vitest-environment jsdom`, mock `useTranslation` ให้คืน key เหมือน `AssignmentModeTable.test.tsx:17-20`):
  - `it("offers exactly two targets and checks the selected one")` — มี `[role="radio"]` 2 ตัว, ค่า `pic` ⇒ `aria-checked="true"` เฉพาะตัวแรก
  - `it("reports the chosen target")` — คลิกตัวที่สอง ⇒ `onChange("assignment")` ถูกเรียก 1 ครั้ง
  - `it("moves the selection with the arrow keys")` — `ArrowRight` จาก `pic` ⇒ `onChange("assignment")`
  - `it("renders nothing selected when the value is null")` — ทั้งสองตัว `aria-checked="false"`
- [ ] **Step 2: รันให้ล้ม** — `pnpm exec vitest run src/cms/components/admin/system-configuration/settings/assignment/AssignmentTargetControl.test.tsx` ⇒ FAIL (ไม่พบ module)
- [ ] **Step 3: implement** — คัดลอกโครง radiogroup/roving-tabindex จาก `StageModeControl.tsx:53-114` (shell เดียวกัน, ไอคอน `User` สำหรับ PIC และ `Route` สำหรับ CASE ASSIGNMENT) — อย่าสร้าง pattern ใหม่
- [ ] **Step 4: เพิ่ม `disabled` ให้ `StageModeControl`** — พร้อม test เพิ่มในไฟล์ test ของ table (task 3) เพราะเป็นที่ที่สถานะ disabled เกิดจริง
- [ ] **Step 5: รันให้ผ่าน** — คำสั่งเดียวกับ Step 2 ⇒ PASS
- [ ] **Step 6: commit** — trailer ตาม §2, ข้อความ: `feat(cms): add the assignment-target control`

---

## 7. Task 3: table — โหมดก่อน แล้วจึงสถานะ

**Files:**
- Modify: `src/cms/components/admin/system-configuration/settings/assignment/AssignmentModeTable.tsx`
- Test: `src/cms/components/admin/system-configuration/settings/assignment/AssignmentModeTable.test.tsx` (เขียนใหม่)

**Interfaces:**

```tsx
interface AssignmentModeTableProps {
  entries: AssignmentModeEntry[];
  onChange: (entries: AssignmentModeEntry[]) => void;
  /** โหมดที่เลือกแล้วแต่ยังไม่ตั้งสถานะ — UI state ล้วน ไม่ถูกบันทึก (T3) */
  pendingTargets: Readonly<Record<string, AssignmentModeTarget>>;
  onPendingTargetChange: (subTypeId: string, target: AssignmentModeTarget | null) => void;
  errorKey?: string;
}
```

**ตรรกะต่อแถว (ต้องเป็นแบบนี้เป๊ะ):**

```ts
const choice = getAssignmentChoiceForSubType(entries, row.id);           // { target, mode } | null
const effectiveTarget = choice?.target ?? pendingTargets[row.id] ?? null;
const modeValue = choice?.mode ?? null;
```

| ผู้ใช้ทำ | ผล |
| --- | --- |
| เลือกโหมด (ยังไม่มี entry) | `onPendingTargetChange(row.id, t)` — ไม่แตะ `entries` |
| เลือกโหมด (มี entry อยู่แล้ว) | `onChange(setAssignmentChoiceForSubType(entries, row.id, t, choice.mode))` + `onPendingTargetChange(row.id, null)` — **โหมดเดิมตามไปด้วย** (Review Focus ข้อ 1) |
| เลือก Not Set | `onChange(setAssignmentChoiceForSubType(entries, row.id, effectiveTarget ?? "pic", null))` + `onPendingTargetChange(row.id, null)` |
| เลือก auto/manual | `onChange(setAssignmentChoiceForSubType(entries, row.id, effectiveTarget, m))` + `onPendingTargetChange(row.id, null)` |
| ยังไม่เลือกโหมด | `StageModeControl` `disabled` + ข้อความ `select_target_first` |

คอลัมน์: `column_sub_types` · `column_target` · `column_status` (colSpan ของแถวกลุ่ม = 4) · หัวตารางของคอลัมน์สถานะแสดงชื่อโหมดที่เลือกแบบต่อแถวใน `aria-label` (`<row> - <ชื่อโหมด> - <column_status>`)

- [ ] **Step 1: เขียน test ใหม่ทั้งไฟล์** (คง mock ของ `useGetCaseTypesSubTypesQuery` และ `Harness` เดิม แต่เพิ่ม state ของ `pendingTargets`):
  - `it("keeps both rows' mode control disabled until a target is chosen")` — ไม่มี entry/pending ⇒ radiogroup สถานะทั้งแถว disabled
  - `it("records a chosen target as pending without writing an entry")` — คลิก PIC ⇒ `latest` ยังเป็น `[]` และ `onPendingTargetChange` ได้ `("st-alarm", "pic")`
  - `it("writes a single entry once a mode is chosen")` — pending `pic` + คลิก `auto` ⇒ `latest === [{ type: "pic", mode: "auto", caseSubTypes: ["st-alarm"] }]`
  - `it("moves the sub-type to the other target and keeps the mode")` — entry `{pic,auto}` + คลิก CASE ASSIGNMENT ⇒ `[{ assignment, auto }]`
  - `it("clears the entry when the mode goes back to not set")` — `[{pic,auto}]` ⇒ คลิก Not Set ⇒ `[]`
  - `it("never puts one sub-type under two targets")` — หลังทุก operation ในไฟล์ ให้ assert `latest.filter(e => e.caseSubTypes.includes("st-alarm")).length <= 1`
  - คงไว้: การจัดกลุ่มใต้ case type, การพับกลุ่มไม่แตะข้อมูล, orphan group, ลูกศรเลื่อน selection
- [ ] **Step 2: รันให้ล้ม** — `pnpm exec vitest run .../AssignmentModeTable.test.tsx` ⇒ FAIL
- [ ] **Step 3: implement ตามตรรกะข้างบน** — คง hierarchy/chevron/orphan treatment เดิมทั้งหมด (`AssignmentModeTable.tsx:86-123`), เปลี่ยนเฉพาะคอลัมน์และการ wire handler
- [ ] **Step 4: รันให้ผ่าน** + `pnpm exec eslint src/cms/components/admin/system-configuration/settings/assignment` ⇒ 0 problem
- [ ] **Step 5: commit** — `feat(cms): choose the assignment target before its mode`

---

## 8. Task 4: shell — ถือ pendingTargets ให้รอดการสลับแท็บ

**Why:** section ถูก render เฉพาะแท็บที่เปิดอยู่ (`OrganizationSettingsManagement.tsx:341`) ⇒ state ที่อยู่ในตัว table จะหายทุกครั้งที่สลับแท็บ ถ้าปล่อยไว้ แอดมินจะเสียตัวเลือกโหมดที่เพิ่งกดโดยไม่รู้ตัว

**Files:**
- Modify: `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.tsx`
- Modify: `src/cms/components/admin/system-configuration/settings/assignment/AssignmentRulesSection.tsx`
- Test: `src/cms/components/admin/system-configuration/settings/OrganizationSettingsManagement.test.tsx`

**Interfaces:**

```ts
// DocumentSectionContext (เพิ่ม 2 field)
pendingTargets: Readonly<Record<string, AssignmentModeTarget>>;
onPendingTargetChange: (subTypeId: string, target: AssignmentModeTarget | null) => void;

// AssignmentRulesSectionProps (เพิ่ม 2 field ชื่อเดียวกัน)
```

- [ ] **Step 1: test ที่ล้มเหลว** — เพิ่มใน `OrganizationSettingsManagement.test.tsx`:
  - `it("counts a chosen-but-unset target as unsaved work")` — mount, เปิดแท็บ `settings.section.assignment_rules`, คลิก PIC ของแถวแรก ⇒ ปุ่ม Save ไม่ disabled และมีข้อความ `settings.shell.dirty`
  - `it("does not send a target-only choice in the saved document")` — กด Save ⇒ `state.savedDoc.assignmentMode` ยังเป็น `[]`
  - `it("drops pending targets after a successful save")` — หลัง Save ต้องไม่มี dirty จาก pending อีก
- [ ] **Step 2: รันให้ล้ม** — `pnpm exec vitest run .../OrganizationSettingsManagement.test.tsx` ⇒ FAIL
- [ ] **Step 3: implement** — `const [pendingTargets, setPendingTargets] = useState<Record<string, AssignmentModeTarget>>({})`; เคลียร์ใน effect ที่ re-seed จาก `loaded` (บรรทัด 185-188), ใน `handleCancel` และเมื่อ `result.ok` ใน `handleSave`; `isDirty = JSON.stringify(form) !== JSON.stringify(loaded) || Object.keys(pendingTargets).length > 0`; เพิ่ม `onPendingTargetChange` แบบ immutable update
- [ ] **Step 4: รันให้ผ่าน** + `pnpm exec tsc -b` ⇒ 0 error
- [ ] **Step 5: commit** — `feat(cms): keep an unset assignment target across tab switches`

---

## 9. Task 5: i18n (3 ภาษา)

**Files:** `public/i18n/en.json`, `public/i18n/th.json`, `public/i18n/cn.json` — path `settings.assignment.mode_table.*`

| คีย์ | th | en | cn |
| --- | --- | --- | --- |
| `column_target` (ใหม่) | `โหมดการมอบหมาย` | `Assignment mode` | `分配模式` |
| `column_status` (ใหม่) | `สถานะ` | `Status` | `状态` |
| `select_target_first` (ใหม่) | `เลือกโหมดการมอบหมายก่อน` | `Choose an assignment mode first` | `请先选择分配模式` |
| `column_sub_types` (มีแล้ว) | — | — | — |
| `help` (แก้ข้อความ) | `เลือกโหมดการมอบหมายของแต่ละประเภทย่อยก่อน (PIC หรือการมอบหมายเคส) แล้วจึงกำหนดสถานะของโหมดนั้น "ไม่ตั้งค่า" หมายถึงยังไม่ได้กำหนดสำหรับประเภทย่อยนั้น` | `Choose each sub-type's assignment mode first (PIC or Case assignment), then set that mode's status. "Not set" means nothing is configured for that sub-type.` | `请先为每个子类型选择分配模式（PIC 或案件分配），然后设置该模式的状态。“未设置”表示该子类型尚未配置。` |
| `column_pic` / `column_assignment` | **คงเดิม** — ใช้เป็น label ของตัวเลือกโหมด (ข้อความเดิมอ่านถูกอยู่แล้ว) | | |
| `option_none` / `option_auto` / `option_manual` | **คงเดิม** | | |

- [ ] **Step 1: เพิ่ม/แก้ทั้ง 3 ไฟล์** ให้คีย์ตรงกัน (ใช้ `node -e` ตรวจ JSON parse ผ่าน)
- [ ] **Step 2: ตรวจว่าไม่มีคีย์ที่ถูกอ้างแต่ไม่มีอยู่จริง** — `pnpm exec vitest run src/cms/components/admin/system-configuration` ⇒ PASS (test mock `t` เป็น key ตรง ๆ จึงไม่ช่วยจับ — ให้ไล่ `grep -rn "mode_table\." src` เทียบกับไฟล์ i18n ด้วยตา แล้วจดผลไว้ใน commit)
- [ ] **Step 3: commit** — `feat(i18n): describe the two-step assignment mode`

---

## 10. Task 6: guards — ข้อมูลซ้ำต้องหายตอน save และต้องไม่กลับมา

**Files:**
- Modify: `src/cms/utils/orgConfigProperties.test.ts`
- Modify: `src/cms/utils/orgConfigProperties.fixture.test.ts`

- [ ] **Step 1: test ที่ล้มเหลว**:

```ts
it("prunes the second target when the stored document held the same sub-type twice", () => {
  // เอกสารจริงของ staging เคยถูกเขียนแบบนี้ (survey §12.2): id เดียวกันทั้ง pic และ assignment
  const raw = {
    assignmentMode: [
      { type: "pic", mode: "auto", caseSubTypes: ["a"] },
      { type: "assignment", mode: "manual", caseSubTypes: ["a"] },
    ],
  };
  const decoded = decodeOrgConfigProperties(raw, "org-1");
  expect(encodeOrgConfigProperties(raw, decoded).assignmentMode).toEqual([
    { type: "pic", mode: "auto", caseSubTypes: ["a"] },
  ]);
});

it("keeps entries whose type this client does not understand", () => {
  // พฤติกรรมเดิม ห้าม regress: entry ที่ไม่รู้จักยังต้องรอด save
  // (เคสนี้มีอยู่แล้ว — ให้คงไว้และรันยืนยัน ไม่ต้องเขียนใหม่)
});
```

และใน `orgConfigProperties.fixture.test.ts`:

```ts
it("never stores one sub-type under two targets (T1 contract guard)", () => {
  const seen = new Map<string, string>();
  for (const entry of payload.assignmentMode) {
    for (const id of entry.caseSubTypes) {
      expect(seen.get(id) ?? entry.type).toBe(entry.type);
      seen.set(id, entry.type);
    }
  }
});
```

- [ ] **Step 2: รันให้ล้ม** (เคส prune ต้องล้มก่อน implement task 1 — ถ้ารันหลัง task 1 แล้วผ่านเลย ให้ย้อนกลับไปยืนยันว่า test จับ behaviour ได้จริง: ชั่วคราวแก้ `decode` ให้อ่าน raw รอบเดียวตามลำดับ (ไม่แยก pass pic/assignment) แล้วดูว่า test นี้ fail ก่อนคืนไฟล์)
- [ ] **Step 3: แก้ comment ใน `encodeOrgConfigProperties`** — ระบุว่า array ที่ rebuild มาจาก model ที่ normalize แล้ว ⇒ entry ซ้ำข้ามโหมดจะถูกตัดโดยเจตนา (T2) และ entry ที่ `type`/`mode` ไม่รู้จักยังถูก preserve
- [ ] **Step 4: รันให้ผ่าน** — `pnpm exec vitest run src/cms/utils/orgConfigProperties.test.ts src/cms/utils/orgConfigProperties.fixture.test.ts` ⇒ PASS
- [ ] **Step 5: commit** — `test(cms): guard the single-target invariant end to end`

---

## 11. Task 7: เอกสาร + smoke script + gates

**Files:**
- Modify: `docs/ORG-SETTINGS-Assignment-Mode-Survey.md`
- Modify: `scripts/smoke-org-settings.mjs`

- [ ] **Step 1: เติมหมายเหตุ supersede** — ต่อท้าย §3 U1 และ §4 (ไม่ลบของเดิม): `> SUPERSEDED 2026-11-25: target exclusivity (T1) — ดู docs/ORG-SETTINGS-Assignment-Target-Plan-1-Settings.md`
- [ ] **Step 2: เพิ่ม §14 "Target exclusivity (2026-11-25)"** — decision T1–T6, ไฟล์ที่แก้, ผลตรวจรับ, สิ่งที่ตั้งใจไม่ทำ (ไม่แตะ wire shape / ไม่บล็อก manual dispatch)
- [ ] **Step 3: เพิ่ม check ใน smoke script** — หลังอ่าน `stored.assignmentMode` ให้เพิ่ม:
  ```js
  const targetsById = new Map();
  let duplicatedId = null;
  for (const entry of stored.assignmentMode ?? []) {
    for (const id of entry.caseSubTypes ?? []) {
      if (targetsById.has(id) && targetsById.get(id) !== entry.type) duplicatedId = id;
      targetsById.set(id, entry.type);
    }
  }
  check("each sub-type sits under one target", duplicatedId === null, duplicatedId ?? "");
  ```
  (ใช้ helper `check(...)` เดิมของไฟล์ — ดูรูปแบบที่บรรทัด ~290)
- [ ] **Step 4: รัน gates ทั้งชุด** — ทุกคำสั่งต้องผ่านก่อน commit:

| คำสั่ง | ต้องได้ |
| --- | --- |
| `node --check scripts/smoke-org-settings.mjs` | exit 0 |
| `pnpm exec tsc -b` | 0 error |
| `pnpm exec eslint src/cms/utils/orgAssignmentMode.ts src/cms/components/admin/system-configuration` | 0 problem |
| `pnpm test` | ทุกไฟล์ผ่าน (จดจำนวนไฟล์/เทสต์ก่อน-หลัง) |
| `pnpm build` | ผ่าน (จดขนาด bundle เทียบก่อนหน้า) |

- [ ] **Step 5: commit** — `docs: record the assignment-target exclusivity work`

---

## 12. เกณฑ์ตรวจรับ (Plan 1)

| # | ทดสอบ | ต้องได้ |
| --- | --- | --- |
| 1 | ตั้งแถวหนึ่งเป็น PIC + Auto แล้ว Save | เอกสารมี **1 entry**: `{ type: "pic", mode: "auto", caseSubTypes: [id] }` |
| 2 | เปลี่ยนแถวเดิมเป็น CASE ASSIGNMENT | มี **1 entry** ฝั่ง `assignment` (id เดียวกันไม่อยู่ทั้งสองที่) และ mode เดิมตามไปด้วย |
| 3 | เลือกโหมดแล้วยังไม่เลือกสถานะ | ไม่มี entry ในเอกสาร, ปุ่ม Save active (dirty), สลับแท็บแล้วตัวเลือกยังอยู่, reload แล้วกลับเป็น "ยังไม่เลือก" |
| 4 | Not Set | entry ของ id นั้นหายทั้ง array (ไม่ใช่ `caseSubTypes: []`) |
| 5 | เอกสารเก่าที่ id เดียวอยู่ 2 โหมด | หน้าเปิดได้ปกติ, แถวนั้นแสดง PIC, กด Save แล้วเหลือ PIC entry เดียว |
| 6 | entry ที่ `type`/`mode` ไม่รู้จัก | ยังอยู่หลัง Save |
| 7 | auto + ไม่มี routing criterion | Save ถูกบล็อก พร้อม copy เดิม `settings.assignment.validation.no_criteria_selected` |
| 8 | sub-type ที่หลุดจาก catalogue | ยังเห็นในกลุ่ม "uncatalogued" และเคลียร์ได้ |
| 9 | `tsc -b` / `eslint` / `pnpm test` / `pnpm build` | ผ่านทั้งหมด |

## 13. ไม่อยู่ในขอบเขต (ตั้งใจไม่ทำ)

- **ไม่แตะ** `assignmentMode[]` wire shape หรือเพิ่ม token — ถ้า backend ต้องการรูปใหม่ (`{ sTypeId, target, mode }`) นั่นคือ contract change แยกต่างหาก (T1)
- **ไม่แก้** `validateAssignmentMode` ให้บังคับ "ต้องเลือกโหมด" — org ที่ยังไม่ตั้งค่าอะไรเลยต้อง Save ได้ (กฎเดิม: manual-only/ไม่ตั้งค่า = ถูกต้อง)
- **ไม่แตะ** runtime/manual dispatch surfaces, `singleAssignOfficer.tsx`, `CaseDetailView.tsx` → เป็นของ **แผนงานที่ 2**
- **ไม่แตะ** `src/core/mocks/organizationSettings.sh` และ `orgConfigProperties.payload.json`
- **ไม่ลบ** §3/§4 ของ survey เดิม (เติมหมายเหตุแทน)

## 14. Execution handoff

ทำตามลำดับ task 1→7 (task 2–4 พึ่ง API จาก task 1) แล้วรัน acceptance §12 ด้วยมือบน dev server ก่อนส่งตรวจ:

1. `pnpm dev`
2. เปิด Organization Settings → แท็บ Assignment Rules → ทดสอบข้อ 1–8
3. เปิด DevTools อ่าน `propVal` ดิบยืนยันรูป array
