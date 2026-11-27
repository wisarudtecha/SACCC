# Tenant Entitlements — จาก Fixture สู่ Config Property จริง (Provisioning Contract v1)

สถานะ: **Phase 1–5 เสร็จ + Phase 6 ทดสอบกับ BMA staging จริงแล้ว (2026-11-27) — ยังไม่ commit; งานที่เหลือคือช่องทางเขียนของ Provisioning (§11) เท่านั้น**
วันที่: 2026-11-27
ขอบเขต enforcement: repo นี้ (`cloud-contact-center`)
ขอบเขต provisioning: **ระบบแยก** — ทีม cloud-contact-center เป็นผู้กำหนด contract, ฝั่ง Provisioning ปรับ UI ตาม
ที่มาของสัญญา: `src/core/mocks/organizationSettings.sh` (ชุดล่าสุด), `src/core/store/api/configPropertyApi.ts`,
`src/core/store/api/graphql/configPropertyQueries.ts`, `src/core/mocks/config_property.go`,
`docs/ORG-SETTINGS-Config-Property-Plan.md`
JSON Schema: `docs/contracts/entitlement.v1.schema.json`

---

## 1. เป้าหมาย

1. Entitlement ของ tenant มาจาก **การตั้งค่าจริง** (config property ต่อ tenant) ไม่ใช่ JSON ใน repo
2. **Provisioning เขียน / repo นี้บังคับใช้เท่านั้น** — ไม่มี write path ฝั่งแอป
3. เอกสารที่ Provisioning เขียน = เอกสารที่ FE ใช้อ่านและบังคับใช้ (ไม่แปลงร่าง) เพื่อให้สองทีมเห็นของเดียวกัน
4. เปลี่ยนแล้วไม่เกิด impact ระยะยาว: version, additive-only, fail-closed, ไม่มี logic ต่อ tenant

---

## 2. ข้อเท็จจริงที่ยืนยันจากโค้ดแล้ว

| # | ข้อเท็จจริง | ที่มา |
|---|---|---|
| F1 | มี endpoint พร้อมใช้แล้ว: `GET /config_properties/key/{propKey}` และ `POST .../key/{propKey}` (upsert) | `src/core/store/api/configPropertyApi.ts` |
| F2 | GraphQL map ครบแล้ว (`GetConfigPropertyByKey` / `SetConfigPropertyByKey`, `propVal` เป็น JSON scalar) และ path ถูก compile เป็น `([^/]+)` → **ไม่ต้องเพิ่ม `GQL_MAP` entry ใหม่** | `src/core/store/api/graphql/configPropertyQueries.ts` |
| F3 | `SetConfigPropertyByKey` **เขียนทับ `propVal` ทั้งก้อน** (input มีแค่ `propVal`; key มาจาก path) | `src/core/mocks/config_property.go` (`ConfigPropertySetRequest`) |
| F4 | แถวมี `orgId`, `propKey`, `propVal`, `createdAt/By`, `updatedAt/By`; **List ตัด `propVal` ออก** → อ่านค่าต้องใช้ ByKey เท่านั้น | `src/core/mocks/config_property.go` (`ConfigPropertyListItem`) |
| F5 | ไม่มี `orgId` ใน input ใด ๆ → row ถูก scope ด้วย token ของผู้เรียก; `(orgId, propKey)` เป็น unique | `docs/ORG-SETTINGS-Config-Property-Plan.md` §2.3 |
| F6 | key ที่ยังไม่มี → `status: "-1"` + `data: null` → hybridBaseQuery แปลงเป็น **RTK error** | `configPropertyApi.ts` (comment), `src/core/utils/apiResponseStatus.ts` |
| F7 | envelope `status: "401"/"403"/"500"` เป็น **inconclusive** → resolve ด้วย `data: null` ไม่เป็น `isError` | `src/core/utils/apiResponseStatus.ts`, `useOrgConfigProperties.ts` (comment ก่อน `loadState`) |
| F8 | `propVal` ตอบกลับเป็น object/array เมื่อเก็บเป็น JSON; ถ้าเก็บเป็น string จะได้ string | `ConfigPropVal.MarshalJSON` |
| F9 | enforcement วันนี้: `entitlementSlice` ← fixture คีย์ด้วย `user.organization`; consumer ใช้ `useEntitlements()` เป็นจุดเดียว (~15 จุด) | `src/core/store/slices/entitlementSlice.ts`, `src/core/hooks/useEntitlements.ts` |
| F10 | **gate เป็น fail-OPEN ตอนยังไม่ ready** (`isLocked` คืน `false` เมื่อ `status !== "ready"`) | `useEntitlements.ts:56`, `EntitlementGate.tsx:52`, `ProtectedRoute.tsx:381` |
| F11 | `user.orgId` (UUID) มีจริงตอน login และถูกใช้เป็น cache salt อยู่แล้วในหน้าตั้งค่า org | `useOrgConfigProperties.ts:116` |
| F12 | **"ยังไม่มี key" มาถึงเป็น rejection ไม่ใช่ resolved-empty** — `hybridBaseQuery` แปลง `status:"-1"` เป็น RTK error ⇒ การแยก "ยังไม่ provision" ต้องอาศัย *ข้อความ* (`not found`) ใน catch path ด้วย ไม่ใช่ดูแค่ envelope | `configPropertyApi.ts`, PR-B (`entitlementSlice` catch) |

---

## 3. การตัดสินใจที่ล็อกแล้ว (2026-11-27)

| # | ประเด็น | ข้อสรุป |
|---|---|---|
| **D1** | ที่เก็บ | **`propKey = "org.entitlement.properties"` แถวแยกจาก `org.config.properties`** |
| **D2** | ตัวตัดสินสิทธิ์ | **`features[]` ในเอกสารเป็น authority** — Provisioning ต้องส่งมา; FE ห้าม derive จาก `plan`/`skus` ตอน runtime |
| **D3** | `seats` | **ไม่เก็บในเอกสาร** — `max` มาจาก `limits.maxAgents`, `used = null` จนกว่าจะมี API นับ user จริง |
| **D4** | ไม่มีแถว / อ่านไม่สำเร็จ | ไม่มีแถว → `BASELINE` (essential) + ป้าย "ยังไม่ provision"; อ่านไม่สำเร็จ/invalid → **deny** |
| **D5** | `expiresAt` | **แสดงผลเท่านั้น** ไม่บังคับใช้ |
| **D6** | ช่องทางเขียนของ Provisioning | ยังไม่ทราบ → ต้องยืนยันกับ backend (ดู §11) |
| **D7** | Refresh | โหลดครั้งเดียวต่อ session + ปุ่ม refresh ในหน้า Subscription (ไม่ polling) |
| **D8** | โมเดล FE | เอกสารบน wire = โมเดลที่ใช้ตัดสิน (ผ่าน decoder บาง ๆ); **ไม่เก็บ `orgId` ในเอกสาร** และไม่ trust ค่าที่อยู่ในเอกสาร |
| **D9** | Write path | **ไม่มี** ในแอปนี้ — Provisioning เป็นเจ้าของเอกสารคนเดียว |

### ทำไม D1 ต้องแยกแถว

- F3: `Set` เขียนทับทั้งก้อน ⇒ ถ้าอยู่ key เดียวกับ `org.config.properties` การ Save หน้าตั้งค่าองค์กรกับการ provision จะเป็น read-merge-write ทับกัน (lost update) — แยกแถวตัดปัญหาที่ต้นเหตุ
- แยกสิทธิ์เขียน/audit ได้ (`updatedBy` ของแถว entitlements = ระบบ Provisioning เสมอ)
- cache tag แยก ⇒ Save หน้าตั้งค่าองค์กรไม่ทำให้สิทธิ์ถูก refetch โดยไม่จำเป็น

---

## 4. Contract v1

### 4.1 ที่เก็บ

| รายการ | ค่า |
|---|---|
| Resource | `public.config_properties` (generic key/value) |
| `propKey` | `org.entitlement.properties` |
| ขอบเขต | unique ต่อ `(orgId, propKey)`; server ผูก org จาก token (F5) |
| `propVal` | JSON object ตาม §4.2 (เก็บเป็น TEXT, อ่านกลับเป็น object) |
| Provenance | ใช้คอลัมน์ของแถว (`updatedAt`, `updatedBy`) — **ไม่ซ้ำในเอกสาร** |

### 4.2 เอกสาร (schema v1)

```json
{
  "schemaVersion": 1,
  "plan": "professional",
  "skus": ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT", "CC-CHANNEL"],
  "features": [
    "entitlement.core",
    "entitlement.agent.desktop",
    "entitlement.kb",
    "entitlement.chat",
    "entitlement.channel.social"
  ],
  "limits": {
    "maxAgents": 120,
    "maxStorageGB": 50,
    "maxCasesPerMonth": 20000,
    "maxAPICallsPerDay": 50000
  },
  "renewedAt": "2026-11-01T00:00:00Z",
  "expiresAt": "2027-11-01T00:00:00Z"
}
```

| field | ชนิด | จำเป็น | ใช้ทำอะไร | ถ้าผิด/หาย |
|---|---|---|---|---|
| `schemaVersion` | integer = `1` | ✔ | เลือก decoder | ไม่ใช่ 1 → `invalid` (deny) |
| `plan` | `essential` \| `professional` \| `enterprise` | ✔ | display | ค่าที่ไม่รู้จัก → แสดงตามจริง ไม่มีผลกับสิทธิ์ |
| `skus` | `SkuCode[]` (9 รหัส) | ✔ | display | รหัสที่ไม่รู้จัก → ข้าม |
| `features` | `EntitlementFeature[]` (11 คีย์) | ✔ | **ตัดสินสิทธิ์ — ฟิลด์เดียว** | ไม่ใช่ array → `invalid`; คีย์ที่ไม่รู้จัก → ข้าม |
| `limits` | object (§4.2.1) | ✔ | display + เพดานที่นั่ง | `maxAgents` ไม่ใช่ integer > 0 → เติม `null` |
| `renewedAt` | ISO-8601 UTC | – | display | ไม่แสดง |
| `expiresAt` | ISO-8601 UTC | – | display only (D5) | ไม่แสดง |
| `providerConfig` | object | – | สงวนให้ platform console (ยังไม่ใช้) | ข้าม |

#### 4.2.1 `limits`

| field | จำเป็น | หมายเหตุ |
|---|---|---|
| `maxAgents` | ✔ | integer ≥ 1; เป็นทั้งเพดานที่นั่งและ `seats.max` |
| `maxStorageGB` | – | integer ≥ 0 |
| `maxCasesPerMonth` | – | integer ≥ 0 |
| `maxAPICallsPerDay` | – | integer ≥ 0 |

**หลักการ:** มีฟิลด์เดียวที่ใช้ตัดสินสิทธิ์คือ `features` — payload พังเฉพาะ `schemaVersion`/`features`
เท่านั้นที่ทำให้ deny; `limits` เพี้ยนแค่ทำให้ตัวเลขบนหน้าจอผิด ไม่ล็อกฟีเจอร์

### 4.3 สิ่งที่ **ไม่** อยู่ในเอกสาร

| ฟิลด์ | เหตุผล |
|---|---|
| `orgId` | เป็นคอลัมน์ของแถว ไม่ใช่เนื้อหาเอกสาร; ถ้าใส่มาจะเกิดคำถามว่า "เชื่ออันไหน" (บทเรียนเดียวกับ `isOrgMapSettings` ที่บังคับ `orgId` แล้ว payload จริงตก guard ทั้งหมด) |
| `seats.used` | ค่าเปลี่ยนแปลงตลอด; เก็บใน config = stale ตลอดกาล (D3) |
| `seats` (ทั้งก้อน) | ซ้ำกับ `limits.maxAgents` — หนึ่งข้อเท็จจริง หนึ่งฟิลด์. ถ้าส่งมาก็ไม่ error แต่ **ถูกเมิน** |
| `updatedAt` / `updatedBy` | มีที่คอลัมน์แถวแล้ว |
| feature ที่ derive จาก sku | D2 — ไม่มีที่ให้ตีความสองทาง |

### 4.4 Versioning (กติกาเปลี่ยนสัญญา)

| การเปลี่ยน | ต้อง bump `schemaVersion`? | ผลกับ FE |
|---|---|---|
| เพิ่มฟิลด์ optional | ไม่ต้อง | FE เมิน (tolerant) — ไม่กระทบ |
| เพิ่ม feature key / sku ใหม่ | ไม่ต้อง (แก้ schema + FE release ก่อน) | FE เวอร์ชันเก่าเมินคีย์ใหม่ (forward-compat) |
| เปลี่ยนชนิด field ที่มีอยู่ / ลบ / rename | **ต้อง bump** | FE รุ่นเก่าเห็น version แปลก → `invalid` (deny) ไม่เดา |
| เปลี่ยนความหมายของ `features` | **ต้อง bump** | เหมือนข้างบน |

FE รองรับเฉพาะ `schemaVersion = 1` ในรุ่นนี้ — เพิ่มรุ่นใหม่ต้องมี FE รองรับก่อนเสมอ (fail-closed)

### 4.5 กติกาฝั่ง Provisioning (writer)

1. ส่ง **เอกสารทั้งก้อน** ทุกครั้ง (`Set` เขียนทับ ไม่ merge)
2. ต้องมี `schemaVersion` และ `features[]` เสมอ
3. **ห้ามใส่ `orgId`** ในเอกสาร (ระบบเลือก tenant ด้วย token/channel — ดู §11)
4. วันที่เป็น ISO-8601 UTC (`...Z`)
5. `features[]` ต้องสะกดจากรายการที่ประกาศใน schema เท่านั้น (พิมพ์ผิด = tenant เสียสิทธิ์เงียบ ๆ)
6. Idempotent: เขียนซ้ำด้วยค่าเดิมต้องได้ผลเท่าเดิม
7. หลังเขียน ให้อ่านกลับด้วย `GetConfigPropertyByKey` และ validate ด้วย `docs/contracts/entitlement.v1.schema.json`
8. อย่าเขียน `seats` — ถูกเมิน และทำให้เข้าใจผิดว่ามีผล

### 4.6 ตัวอย่างต่อ tier

**Essential**
```json
{
  "schemaVersion": 1,
  "plan": "essential",
  "skus": ["CC-CORE", "CC-AGENT", "CC-KB"],
  "features": ["entitlement.core", "entitlement.agent.desktop", "entitlement.kb"],
  "limits": { "maxAgents": 20, "maxStorageGB": 10, "maxCasesPerMonth": 5000, "maxAPICallsPerDay": 10000 },
  "renewedAt": "2026-11-01T00:00:00Z",
  "expiresAt": "2027-11-01T00:00:00Z"
}
```

**Professional** (`+ CC-CHAT`, `+ CC-CHANNEL`)
```json
{
  "schemaVersion": 1,
  "plan": "professional",
  "skus": ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT", "CC-CHANNEL"],
  "features": [
    "entitlement.core", "entitlement.agent.desktop", "entitlement.kb",
    "entitlement.chat", "entitlement.channel.social"
  ],
  "limits": { "maxAgents": 120, "maxStorageGB": 50, "maxCasesPerMonth": 20000, "maxAPICallsPerDay": 50000 }
}
```

**Enterprise** (`+ CC-GIS`, `+ CC-CAD`, `+ CC-BOT` และ enterprise extras)
```json
{
  "schemaVersion": 1,
  "plan": "enterprise",
  "skus": ["CC-CORE", "CC-AGENT", "CC-KB", "CC-CHAT", "CC-CHANNEL", "CC-GIS", "CC-CAD", "CC-BOT"],
  "features": [
    "entitlement.core", "entitlement.agent.desktop", "entitlement.kb",
    "entitlement.kb.semantic_search", "entitlement.chat", "entitlement.bot",
    "entitlement.gis", "entitlement.cad", "entitlement.channel.social",
    "entitlement.audit", "entitlement.rbac.advanced"
  ],
  "limits": { "maxAgents": 500, "maxStorageGB": 500, "maxCasesPerMonth": 250000, "maxAPICallsPerDay": 1000000 }
}
```

### 4.7 Schema + validator

- Schema: `docs/contracts/entitlement.v1.schema.json` (draft 2020-12)
- Validator: **`scripts/validate-entitlement-doc.mjs`** (สร้างแล้ว 2026-11-27) — read-only, ไม่เขียน/ลบ config property

```bash
# ตรวจไฟล์ (ใช้ได้กับ response body / เอกสารที่เตรียมไว้)
node scripts/validate-entitlement-doc.mjs --file entitlement.json

# อ่านของจริงจาก BFF แล้วตรวจ (token เป็นของ tenant เป้าหมาย)
$env:ENTITLEMENT_TOKEN = "<bearer>"
node scripts/validate-entitlement-doc.mjs --org <orgId>
```

ตรวจ 3 ชั้น:
1. **HARD — schema** (required/enum/type/integer minimum/ISO date/unknown field ใต้ `limits`) ⇒ fail = exit 1
   และ FE จะ decode เอกสารนั้นเป็น `invalid` (ล็อกทุก paid feature) — validator พิมพ์คำเตือนนี้ให้ด้วย
2. **WARN — consistency**: `features` เทียบกับ union ที่ `plan`+`skus` บอก (ทั้งขาดและเกิน) + SKU ที่ควรมีตาม tier
3. **WARN — field ที่ client เมิน** (`orgId`, `seats`, `updatedAt`, `updatedBy`)

`provisioningContract.test.ts` ผูก validator กับโค้ดจริงสองทาง: ตาราง SKU/plan ที่ script เก็บไว้
ต้องเท่ากับ `skuCatalog.ts`/`packages.ts` เสมอ และเอกสารที่ FE ตัดสินว่า `invalid` ต้องเป็น HARD failure
ของ validator ด้วย (ไม่ใช่แค่ warning)

### 4.8 ค่าคงที่ฝั่ง FE

`BASELINE_ENTITLEMENTS` = essential (plan/skus/features/limits ตามตัวอย่าง §4.6) เป็น **ค่าคงที่ในโค้ด**
ไม่ใช่ fixture ต่อ tenant ใช้เฉพาะกรณี "ไม่มีแถว" (D4) และต้องติดป้าย `source: "fallback"` ให้ UI แสดง

---

## 5. Enforcement read path (ฝั่ง repo นี้)

### 5.1 สถานะของ slice

```
status: "idle" | "loading" | "ready" | "not_provisioned" | "invalid" | "error"
source: "api" | "fixture" | "fallback" | null
issues: string[]          // เหตุผลเมื่อ invalid (เช่น "schemaVersion=2 not supported")
documentVersion?: number
loadedForOrg: string | null
data: TenantEntitlements | null
```

`TenantEntitlements` (โมเดลที่ consumer เห็น) เปลี่ยนเล็กน้อย:
`limits.* → number | null`, `seats: { used: number | null; max: number | null }` (มาจาก `limits.maxAgents`)
— `getLimit()` คืน `number | null` อยู่แล้ว จึงกระทบน้อย; `SeatUsageCard` ต้องแสดง `—` เมื่อ `used = null`

### 5.2 ตารางตัดสิน response → state

| # | ผลจาก backend | ตัวตรวจ | `status` | `data` | gate |
|---|---|---|---|---|---|
| 1 | อ่านแถวได้, `propVal` decode ได้, guard ผ่าน, `row.orgId` ตรง session | envelope success + guard | `ready` | จากเอกสาร | ตาม `features` |
| 2 | อ่านได้แต่ `schemaVersion` ไม่รองรับ หรือ `features` ผิดชนิด | guard | `invalid` | `null` | **deny** |
| 3 | key ไม่มี (`status:"-1"` + desc ~ not found) | `NOT_STORED_PATTERN` | `not_provisioned` | `BASELINE` | baseline essential |
| 4 | 401/403/500 หรือ envelope ที่อ่านไม่ได้ | `readEnvelopeStatus` | `error` | `null` | **deny** |
| 5 | transport error / timeout | `isError` + `readMutationError` | `error` | `null` | **deny** |
| 6 | `row.orgId` ≠ session `orgId` | เทียบค่า | `error` | `null` | **deny** (+ log) |
| 7 | mock mode (`VITE_MOCK_API="true"`) | `DEV_CONFIG.MOCK_API` | `ready` | fixture | ตาม fixture |

> ข้อ 3 กับ 4 ต้องแยกจากกันเด็ดขาด: ทั้งคู่ "ไม่มีข้อมูล" แต่ข้อ 3 = ยังไม่ provision (ปล่อย baseline ได้)
> ส่วนข้อ 4 = เราไม่รู้สิทธิ์จริง ⇒ deny. ห้ามยุบรวมเป็นเงื่อนไขเดียว

### 5.3 ไฟล์ที่เพิ่ม/แก้

| ไฟล์ | การเปลี่ยน | Phase |
|---|---|---|
| `src/core/config/entitlements/entitlementDocument.ts` (ใหม่) | `isEntitlementDocument`, `decodeEntitlementDocument`, `readEntitlementPropVal`, `BASELINE_*`, `ENTITLEMENT_PROP_KEY` | 1 ✅ |
| `src/core/config/entitlements/entitlementDocument.test.ts` (ใหม่) | test matrix §9 | 1 ✅ |
| `src/core/config/entitlements/entitlementResponse.ts` (ใหม่) | ตาราง §5.2 ในรูปฟังก์ชัน pure: `classifyEntitlementResponse`, `isNotStoredMessage`, `buildNotProvisionedPayload` | 3 ✅ |
| `src/core/types/entitlement.ts` | +`EntitlementDocument`, `EntitlementSource`, `documentVersion`; `plan`/`limits`/`seats` เป็น nullable | 1 ✅ |
| `src/core/components/entitlements/EntitlementGate.tsx` | ตัดสินด้วย `hasFeature` (fail-closed) | 2 ✅ |
| `src/core/components/auth/ProtectedRoute.tsx` | เหมือนกัน (`requiredFeature`) | 2 ✅ |
| `src/core/layout/navVisibility.ts` + sidebar/topbar | **ไม่แก้** — ดู AMENDMENT 2026-11-27 ใน §6 | 2 ✅ |
| `src/core/store/slices/entitlementSlice.ts` | อ่านผ่าน `configPropertyApi.getConfigPropertyByKey`; state ใหม่; timeout 15 วิ; `markEntitlementsUnavailable`; arg = `{ orgId, orgKey, force }` | 3 ✅ |
| `src/core/hooks/useEntitlements.ts` | +`isResolved`/`isSettled`/`source`/`issues`/`updatedAt`/`error`/`documentVersion` | 3 ✅ |
| `src/core/hooks/useEntitlementsBootstrap.ts` | คีย์ด้วย `orgId` (ไม่ใช่ `organization`) + `useRefreshEntitlements` | 3 ✅ |
| `src/core/store/api/configPropertyApi.ts` | **ไม่แก้** — ดู AMENDMENT (tags) ด้านล่าง | 3 ✅ |
| `src/cms/.../subscription/EntitlementProvenanceBanner.tsx` (ใหม่) | banner 4 สถานะ + ปุ่ม refresh | 4 ✅ |
| `src/cms/.../subscription/SeatUsageCard.tsx` | `seats.used = null` แสดง "—" (ทำใน PR-A เพราะชนิดของ `seats` เปลี่ยน) | 4 ✅ |
| `public/i18n/{en,th,cn}.json` | `entitlement.subscription.provenance_*` (10 คีย์ × 3 ภาษา) | 4 ✅ |
| `src/core/mocks/entitlements/*` | คงไว้เฉพาะ mock mode + comment กำกับ; `FIXTURE_TENANT_NAMES` คงไว้เป็น suggestion ของช่อง Organization | 5 |
| `docs/*`, `CLAUDE.md` | เปลี่ยนคำอธิบาย "fixtures" → config property | 5 |

**AMENDMENT 2026-11-27 (ระหว่างทำ PR-B) — ไม่เปลี่ยน tag ของ `configPropertyApi`**

แผนเดิมระบุให้เปลี่ยน `providesTags` เป็นแบบ parameterized (`{type:"ConfigProperty", id: propKey}`)
เพื่อไม่ให้การ Save หน้าตั้งค่าองค์กรไป invalidate สิทธิ์โดยไม่จำเป็น ตอนลงมือพบว่าไม่ต้อง:
การอ่านสิทธิ์ใช้ `initiate(...)` แล้ว `unsubscribe()` ทันที (คัดค่าลง Redux) จึง**ไม่มี subscription
ค้าง** ให้ invalidation ไปกระตุ้น refetch และ `"OrgSettings"` เดิมก็ไม่ทำให้เกิด request เพิ่ม
ถ้าอนาคตเปลี่ยนไปอ่านผ่าน hook ที่ subscribe ค้าง ค่อยทำ tag แบบ parameterized พร้อมตอนนั้น

### 5.4 Invariants (ห้ามละเมิด)

1. `features[]` เป็นฟิลด์เดียวที่ตัดสินสิทธิ์ — ห้าม derive จาก `plan`/`skus` ตอน runtime
2. gate ตัดสินด้วย `hasFeature` (fail-closed); `isLocked` ใช้เฉพาะ lock badge/upsell เท่านั้น
3. ไม่ persist entitlements ลง `localStorage`/`sessionStorage` (สิทธิ์ที่ถูกเพิกถอนต้องไม่รอด reload)
4. ไม่มี write path ในแอปนี้
5. ไม่มี logic ต่อ tenant ในโค้ด (`if (org === "BMA")` = ห้าม)
6. decoder ไม่ throw; คืน `issues[]` เสมอ
7. FE ไม่อ่าน/เชื่อ `orgId` จากเอกสาร — ใช้ session เท่านั้น
8. เอกสารอาจไม่ผ่าน schema (backend ไม่ validate — ข้อ 2 ของโจทย์) ⇒ ฝั่งเราต้องทนได้ทุกกรณี

---

## 6. Hardening ที่ต้องทำ **ก่อน** สลับแหล่งข้อมูล (ปิด F10)

ลำดับสำคัญ: **แก้ gate ก่อน แล้วค่อยสลับ source** — ถ้าสลับก่อน ช่วงที่ backend ล่ม/401 ระบบจะปลดล็อกทุก paid feature

| งาน | รายละเอียด |
|---|---|
| `EntitlementGate` | ใช้ `hasFeature(feature)`; neutral เฉพาะ `status === "loading"` / `"idle"`; `not_provisioned` = ใช้ baseline ตามปกติ; `invalid`/`error` = deny |
| `ProtectedRoute requiredFeature` | เหมือนกัน — redirect ไป locked page หรือ `/cms` ตาม `ENTITLEMENT_UPSELL_ENABLED` |
| test | เพิ่มเคส `invalid`/`error` ที่ต้อง deny (เดิม test ครอบแค่ loading/locked) |

**AMENDMENT 2026-11-27 (ระหว่างทำ PR-A) — เมนู sidebar/topbar ไม่แก้**

แผนเดิมระบุให้ `hideLockedNavItems` รับค่าแบบ fail-closed ด้วย แต่ตอนลงมือพบว่า:

1. เมนู **ไม่ให้สิทธิ์อะไร** — จุดบังคับใช้จริงคือ route gate ซึ่ง fail-closed แล้ว (`ProtectedRoute` + `EntitlementGate`)
2. การเปลี่ยนไปใช้ `!hasFeature` ทำให้เมนูของ tenant ที่มีสิทธิ์จริง **หายไปชั่วขณะทุกครั้งที่ login** (ระหว่าง `loading` `hasFeature` = false) ซึ่งเป็น regression ที่ผู้ใช้เห็นได้ และไม่ได้ความปลอดภัยเพิ่ม
3. `hideLockedNavItems` ที่ใช้ `isLocked` (fail-open) ให้ผลที่ยอมรับได้ใน state `error`: ถ้า upsell flag เปิด = เห็นเป็น badge "ยังไม่มีสิทธิ์", ถ้าปิด = เห็นเป็น dead link ที่ redirect ไป `/cms` ไม่ใช่หน้าจอว่าง

⇒ **คง `isLocked` ในเมนูตามเดิม** (badge/upsell semantics) และถือว่า route gate เป็นด่านเดียวที่ตัดสิน capability
ถ้าอนาคตมีเมนูที่ *ทำ* อะไรได้โดยไม่ผ่าน route (เช่น ปุ่มสั่งงานในเมนู) ต้องใช้ `hasFeature` ที่จุดนั้น ไม่ใช่ที่รายการเมนู

---

## 7. UI ฝั่ง Subscription & Entitlements (read-only เหมือนเดิม)

แสดง provenance จากแถว: `updatedAt` + สถานะ (ไฟล์: `EntitlementProvenanceBanner.tsx`)

| สถานะ/แหล่ง | ข้อความ (i18n key) |
|---|---|
| `ready` + `source=api` | `provenance_source_api` + "อัปเดตเมื่อ: {time}" |
| `ready` + `source=fixture` | `provenance_source_fixture` (mock mode) |
| `not_provisioned` | `provenance_source_fallback` + `provenance_state_not_provisioned` |
| `invalid` | `provenance_state_invalid` (`{{version}}`) หรือ `provenance_state_invalid_unknown_version` + `issues[]` |
| `error` | `provenance_state_error` + ข้อความจาก server + ปุ่ม refresh |

ไม่มีปุ่มแก้ไขในแอปนี้ (D9) — ปุ่มเดียวคือ refresh (D7)

**ไม่แสดง `updatedBy`**: ค่ามาจากคอลัมน์ของแถวและเป็น id ของผู้เขียน (UUID/username ของ service)
การโชว์ id ดิบไม่ได้บอกอะไรกับผู้ดูแลระบบ ตัวที่ตอบคำถาม "ข้อมูลเก่าแค่ไหน" คือ `updatedAt`
— ถ้าต้องการ "ใครเขียน" ควรให้ backend แปลงเป็นชื่อที่อ่านได้ก่อน

---

## 8. แผนพัฒนา

| Phase | งาน | Acceptance | สถานะ |
|---|---|---|---|
| 0 | เอกสารนี้ + JSON Schema + คำถามถึง backend (§11) | ทีม Provisioning รับ contract ได้ | ✅ |
| 1 | adapter/guard/BASELINE/types + unit tests | test matrix ผ่าน; ไม่มี runtime change | ✅ |
| 2 | gate hardening (§6) | state `error`/`invalid` = deny ทุกจุด; fixture ยังทำงานปกติ | ✅ |
| 3 | slice → API source + state ใหม่ + mapping + refresh | tenant ที่มีแถวได้สิทธิ์ตามเอกสาร; ไม่มีแถว → baseline + ป้าย | ✅ |
| 4 | UI provenance + i18n 3 ภาษา | 4 สถานะแสดงถูก; `used = null` แสดง `—` | ✅ |
| 5 | docs/CLAUDE.md/fixture cleanup/vocabulary + validator script | ไม่มีคำว่า fixture ในบทบาท production | ✅ |
| 6 | staging smoke | §9.3 ผ่าน (REST และ `VITE_USE_GRAPHQL=true`) | ✅ (ยกเว้นการจำลอง token หมดอายุกลาง session — กลายเป็น unit test แทน) |

**PR split**
- **PR-A** = Phase 1 + 2 (pure module + hardening) — merge ได้ทันทีโดยไม่เปลี่ยนแหล่งข้อมูล → *ลงโค้ดแล้ว*
- **PR-B** = Phase 3 + 4 (สลับ source + UI) — การเปลี่ยนพฤติกรรมจริง → *ลงโค้ดแล้ว*
- **PR-C** = Phase 5 (docs/cleanup/validator)

Rollback: revert PR-B (ไม่มี flag ใหม่; mock mode ยังใช้ `VITE_MOCK_API`)

> **ก่อนเปิดใช้ใน environment ใด**: tenant ที่ยังไม่มีแถว `org.entitlement.properties` จะได้
> **baseline essential** ทันที (D4) — tenant ที่วันนี้ใช้ fixture ระดับ enterprise (เช่น BMA/SKYICT)
> จะสูญสิทธิ์ GIS/audit จนกว่า Provisioning จะเขียนเอกสารให้. ต้อง seed ก่อนเปิด หรือยอมรับว่าหน้า
> Subscription จะขึ้นป้าย "ยังไม่ provision"

---

## 9. Test matrix

### 9.1 Decoder / guard (Phase 1)

| เคส | ผลที่ต้องได้ |
|---|---|
| เอกสารปกติ v1 | `ready`, features ครบ |
| `propVal` เป็น JSON string | decode ได้เหมือน object |
| รูปแบบ fixture เก่า (มี `orgId` + `seats.used`) | `ready`, เมิน `orgId`/`seats`, `used = null` |
| ไม่มี `features` | `invalid` + issue |
| `features` เป็น string | `invalid` |
| feature key ที่ไม่รู้จัก | เมินคีย์นั้น คีย์ที่เหลือทำงาน |
| `schemaVersion: 2` / `"1"` / ไม่มี | `invalid` (ตาม D8) |
| `limits.maxAgents` เป็น string/0/หาย | `null` (ไม่ล็อกฟีเจอร์) |
| `data` เป็น row (`{propKey, propVal, orgId}`) | decode จาก `propVal` |
| `data` เป็นเอกสารตรง ๆ | decode ได้ |
| `data` เป็น `null` / `[]` | ไม่ throw |
| เอกสารที่ `orgId` ไม่ตรง session | `error` (deny) |

### 9.2 Slice / gate (Phase 2–3)

| เคส | ผล |
|---|---|
| mock mode | fixture เหมือนเดิม (พฤติกรรมไม่เปลี่ยน) |
| key ไม่มี | `not_provisioned` + baseline |
| 401 / 403 | `error` + deny (ไม่ใช่ baseline) |
| transport error | `error` + deny |
| สลับ org (logout→login tenant อื่น) | reset + โหลดใหม่ของ org ใหม่ |
| `EntitlementGate` state `error` | ไม่ render children |
| `ProtectedRoute requiredFeature` state `error` | ไม่เข้า route |
| upsell flag off + `error` | redirect `/cms` (ไม่ blank) |

### 9.3 Staging smoke (Phase 6)

1. tenant ที่มีแถว: ตรวจทุก chokepoint ใน `featureSurfaces.ts` ตาม `features` จริง
2. tenant ที่ไม่มีแถว: baseline + ป้าย "ยังไม่ provision"
3. แก้เอกสารให้ `features` เพิ่ม/ลด 1 คีย์ → หลัง refresh สิทธิ์เปลี่ยนตาม
4. เปิด/ปิด `VITE_USE_GRAPHQL` → ผลเหมือนกัน (path GraphQL map แล้ว)
5. จำลอง 401 (token หมดอายุ) → ต้อง deny ไม่ใช่ baseline

#### ผลทดสอบจริง 2026-11-27 — BMA staging (`orgId 434c0f16-…-e2e0f859f549`, admin/BMA, `VITE_USE_GRAPHQL=true`)

| # | ผล | หลักฐาน |
|---|---|---|
| 2 | **PASS** | ไม่มีแถว → `GetConfigPropertyByKey` ตอบ `status:"-1"` /desc "Config property not found"/ และ UI ขึ้น `status` banner "ยังไม่ได้ตั้งค่าแพ็กเกจ" + Essential ฿1,500 + SKU CC-CORE/AGENT/KB + `seats` แสดง "—/20" |
| 4 | **PASS (API)** | REST `GET /api/v1/config_properties/key/org.entitlement.properties` ตอบ envelope เดียวกับ GraphQL ⇒ ทั้งสอง transport ให้ผล/knowledge เดียวกัน (UI รันด้วย GraphQL ตาม `.env`) |
| 1 | **PASS** | เขียนเอกสาร v1 (enterprise ครบ 11 features) เป็นแถว id 14 → reload หน้า: banner "ตั้งค่าโดยแพลตฟอร์ม" + "อัปเดตเมื่อ 11/27/2026 5:16:39 PM" (ตรงกับ `row.updatedAt`), Enterprise ฿4,000, ทุก feature "รวมอยู่ในแพ็กเกจ" |
| 3 | **PASS** | เขียนทับด้วยเอกสาร `schemaVersion: 2` แล้ว **กดปุ่มรีเฟรชโดยไม่ reload** → banner เปลี่ยนเป็น `role=alert` "อ่านข้อมูลแพ็กเกจไม่ได้ (เอกสารเวอร์ชัน 2)" + issue `schemaVersion 2 is not supported (this client supports 1)`, ทุก 11 feature "ถูกล็อก", `/kms` ถูก redirect ไป `/cms` (ตอน baseline เปิดได้) ⇒ `force: true` ทำงาน และ invalid = deny ทุกอย่าง |
| 5 | **PASS (unit)** | 401/403/500 → `unreadable` → `error` → `hasFeature` false (ดู `entitlementResponse.test.ts`, `useEntitlements.test.tsx`); ยังไม่ได้จำลอง token หมดอายุกลาง session บน staging (จะทำให้ session หลุด) |
| — | **PASS** | `scripts/validate-entitlement-doc.mjs --org …` กับแถวจริง: schema PASS + consistency PASS, exit 0 |

**สถานะข้อมูล staging: คืนค่าเดิมแล้ว** — แถว id 14 ถูก `DeleteConfigProperty` และอ่านกลับได้
`status:"-1" / "Config property not found"` ⇒ BMA กลับไปที่ `not_provisioned` (baseline) เหมือนก่อนทดสอบ

ข้อสังเกตจากการทดสอบ:
- เอกสาร `invalid` ล็อก **ทุกอย่างรวมถึงสิทธิ์พื้นฐาน** (เพราะ `data = null`) — เป็นไปตาม D4
  แต่หมายความว่า "provisioning ผิดรูปแบบ" = tenant ล็อกทั้งองค์กร จนกว่าจะแก้หรือลบแถว
  ⇒ ควรบังคับรัน validator ทุกครั้งก่อนจบขั้นตอน provision
- `user.organization` **ไม่มีในผลลัพธ์ login ของ BFF** (มีแต่ `orgId`) ⇒ ถ้ายังคีย์ entitlement
  ด้วย `organization` แบบเดิม ทุก tenant จริงจะตกไปที่ fixture `default` (essential) เงียบ ๆ
  การเปลี่ยนไปคีย์ด้วย `orgId` ใน PR-B จึงไม่ใช่แค่ความสะอาด แต่เป็นสิ่งที่ทำให้อ่านถูก tenant จริง

---

## 10. ความเสี่ยง / ข้อจำกัดที่ต้องยอมรับ

| # | ความเสี่ยง | การจัดการ |
|---|---|---|
| K1 | backend ไม่ validate `propVal` (ข้อ 2 ของโจทย์) | schema + validator script + decoder ทน + สถานะ `invalid` ที่ deny และแจ้ง |
| K2 | สิทธิ์เปลี่ยนกลาง session ไม่มีผลจนกว่าจะ refresh/re-login (D7) | ปุ่ม refresh + ระบุใน runbook; ไม่ polling เพื่อไม่ให้เกิด load โดยไม่จำเป็น |
| K3 | FE gating ไม่ใช่ security | backend ต้องตรวจสิทธิ์ที่ endpoint ของ paid capability ด้วย — ระบุเป็น dependency (อ้าง `docs/Campaign-Outbound-Technical-Discussion.md` §8: "hiding a menu is not enforcement") |
| K4 | พิมพ์ผิดใน `features` = tenant เสียสิทธิ์เงียบ ๆ | schema enum + validator + soft consistency check (§4.7) |
| K5 | `Set` เขียนทับทั้งก้อน | Provisioning เป็นเจ้าของเอกสารเดียว (D9); ถ้าในอนาคตมี writer ที่สอง ต้องทำ read-modify-write + merge แบบ `encodeOrgConfigProperties` |
| K6 | `FIXTURE_TENANT_NAMES` ถูกใช้ใน LoginForm | คงไว้เป็น suggestion list (ไม่ใช่แหล่งสิทธิ์) + comment กำกับ |
| K7 | เอกสาร/เอกสาร gap inventory อ้างว่าเป็น fixture | อัปเดตใน Phase 5 (`CLAUDE.md`, `integration-gap-inventory.md`, `feature-level-gap-analysis.md`) |
| K8 | ~~ถ้า request อ่านสิทธิ์ **ค้าง**~~ | **ปิดแล้วใน PR-B**: timeout 15 วิ + `abort()` → สถานะ `error` (deny) และเซสชันที่ไม่มี `orgId` จะถูกบันทึกเป็น `error` ผ่าน `markEntitlementsUnavailable` ไม่ค้างที่ `idle` |
| K9 | tenant ที่ยังไม่มีแถวจะตกไปที่ baseline essential ทันทีเมื่อเปิดใช้ | ต้อง seed ก่อนเปิด environment (§8) — ไม่ใช่ bug แต่เป็นผลของ D4 ที่ต้องสื่อสาร |

---

## 11. Dependency ถึง backend (ฉบับร่าง — พร้อมส่ง)

> **เรื่อง: ช่องทางเขียน config property แทน tenant จากระบบ Provisioning**
>
> ปัจจุบัน `ConfigProperty` (`Query.GetConfigPropertyByKey`, `Mutation.SetConfigPropertyByKey`)
> ไม่มี `orgId` ใน input และแถวถูก scope ด้วย JWT ของผู้เรียก (ยืนยันเมื่อ 2026-11-18)
> ระบบ Provisioning เป็นระบบแยกที่ต้องเขียน key `org.entitlement.properties` ให้ tenant เป้าหมาย
>
> ขอคำยืนยัน/ข้อเสนอ:
> 1. ช่องทางเขียนแบบ service-to-service ที่ถูกต้องคืออะไร — (a) service account ที่ออก token ผูก org,
>    (b) header/param ใหม่ที่ระบุ `orgId` สำหรับ role provisioning, (c) admin API อื่น
> 2. ถ้าเป็น (b): ชื่อ header/param, สิทธิ์ที่ต้องมี, และพฤติกรรมเมื่อ `orgId` ไม่ตรงกับ token
> 3. Audit: `updatedBy`/`createdBy` แยกได้หรือไม่ว่าเขียนโดยระบบ Provisioning ไม่ใช่ admin ของ tenant
> 4. ขอตัวอย่าง response จริงของ `SetConfigPropertyByKey` (สำเร็จ / สร้างแถวใหม่) และของ
>    `GetConfigPropertyByKey` (มีแถว / ไม่มีแถว) เพื่อให้ script ฝั่ง Provisioning ตรวจผลได้แม่นยำ
> 5. `data` ของ `GetConfigPropertyByKey` ส่งกลับเป็น **row** (`{propKey, propVal, orgId, ...}`)
>    หรือเป็น **document** ตรง ๆ — FE รองรับทั้งสอง แต่ต้องการข้อเท็จจริงเพื่อเขียน validator

---

## 12. สิ่งที่ยังไม่ทำ (โดยเจตนา)

- ไม่มี UI แก้ไข entitlement ในแอปนี้ (D9)
- ไม่บังคับใช้ `expiresAt` (D5) — ถ้าจะเปลี่ยนต้องเป็น product decision + migration plan
- ไม่นับ `seats.used` จากจำนวน user จริง (D3) — ต้องมี API นับ seat ก่อน
- ไม่ทำ polling/websocket สำหรับการเปลี่ยนสิทธิ์ (D7)
- ไม่แตะ `entitlement.*` feature set ในรอบนี้ (เพิ่ม/ลด feature key = งาน product แยก)
- **ไม่แก้ tenant onboarding runbooks** (`docs/SKYCC-Tenant-Onboarding-Runbook.md`,
  `docs/SKYICT-Tenant-Onboarding-Runbook{,-v2}.md`, `docs/SKYCC-Pre-Config-JSON-Payloads.md`)
  ซึ่งยังอธิบายขั้นตอน entitlements แบบ fixture — ต้องอัปเดตตอนทำ onboarding จริงรอบถัดไป
  โดยเปลี่ยนเป็น "ให้ Provisioning เขียน `org.entitlement.properties` แล้วรัน validator"
