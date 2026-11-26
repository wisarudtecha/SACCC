# CC SuperApp : To-Do List — Action Items (สถานะตรวจสอบ)

> **ไฟล์นี้แก้จาก** `CC SuperApp _ To-Do List  discussion Meeting Notes (1).md`
> โดยตรวจทุก Action Item กับ codebase จริง แล้วแก้เครื่องหมายให้ตรงกับสิ่งที่โค้ดทำได้
> — เครื่องหมายที่เคยถูกติ๊กไว้แต่ยังทำไม่เสร็จถูก **ถอดออก** และอธิบายไว้ใน Appendix

| รายการ | ค่า |
|---|---|
| ตรวจสอบเมื่อ | 26 พ.ย. 2026 |
| Branch / commit | `dev` @ `d93476f` |
| Baseline requirement | `docs/BRD-Contact-Center-Super-Apps-v1.4.md`, survey 12 พ.ย. 2026 |
| ขอบเขตที่ตรวจได้จาก repo นี้ | **frontend** (`src/`) — งานที่เป็น backend/engine ตรวจได้แค่ว่า "ยังไม่มีสัญญา/ยังไม่มี engine ที่ฝั่งเราเรียกใช้" |

**วิธีตรวจ:** อ่านโค้ดจริงตาม identifier ของแต่ละฟีเจอร์ + ไล่ commit 2–26 พ.ย. 2026 (59 commit)
ว่าไม่มีงานใดปิดรายการที่ยังค้าง + รัน `pnpm test` (103 ไฟล์ / 1,097 tests ผ่าน) เพื่อยืนยันว่าสถานะ
"ทำแล้ว" ไม่ได้พังอยู่

**สรุปผล:** ปิดได้จริง **2 รายการ** (ทั้งคู่เป็นงาน backend integration ที่ลงเดือนนี้)
ส่วนอีก **10 รายการ** ที่เคยถูกติ๊กไว้ ยังไม่ปิด — รายละเอียดใน Appendix

---

# Action items

## P1\. First priority

* [ ] CAD

    * [ ] Auto Assign using Case Type

        * [ ] Engine consumes the setting @Apiwat Rodchuajeen

    * [ ] Auto Assign Round Robin

        * [ ] Queue/rotation state @Apiwat Rodchuajeen

        * [ ] Audit of who is next @Apiwat Rodchuajeen

    * [ ] Auto Assign Load Balance

        * [ ] Engine that picks the least\-loaded officer automatically @Apiwat Rodchuajeen

    * [ ] Auto Assign by Availability

        * [ ] Officer availability is not read by any assignment flow @Apiwat Rodchuajeen

    * [ ] Auto Assign by Department @Apiwat Rodchuajeen

    * [x] GIS/MAP Configuration – Backend Integration

        * [x] ~~GET/PATCH map\-settings endpoint~~ @Apiwat Rodchuajeen
            — ปิดผ่าน `org.config.properties` (GET/SET ตาม key) ไม่ใช่ route `/map-settings` โดยตรง

    * [x] Assignment Rules – Backend Integration

        * [x] ~~GET/PATCH assignment\-rules\-settings endpoint~~ @Apiwat Rodchuajeen
            — เก็บในเอกสาร config property เดียวกับ map settings (เขียนทีเดียวแทนที่ทั้งก้อน)

    * [ ] On\-Call Shift \& Roster Management

    * [ ] Route Optimization \& Drive\-Time Analysis

        * [ ] Multi\-stop optimization and isochrone / drive\-time polygon analysis @Apiwat Rodchuajeen

    * [ ] Street View \(360° Panorama\) @Wisarud Techa

    * [ ] Google Maps Provider @Wisarud Techa

    * [ ] Queue Distribution Strategy Selector @Apiwat Rodchuajeen
        — มี picker (round_robin / load_balance) และบันทึกได้แล้ว แต่ยังไม่มีคิวให้กระจายและไม่มี engine อ่านค่า

    * [ ] Batch Dispatch \(Server\-side\) @Apiwat Rodchuajeen@Wisarud Techa
        — มีแค่การเลือกหลายหน่วยบนแผนที่แล้วมอบทีละครั้ง ยังไม่มี bulk endpoint / job ฝั่ง server

## P2\. Second priority

* [ ] 3CX Call Control Adapter @Apiwat Rodchuajeen

* [ ] Supervisor Call Monitoring Backend \(Listen / Whisper / Barge\-in\)

    * [ ] Listen @Apiwat Rodchuajeen

    * [ ] Whisper @Apiwat Rodchuajeen

    * [ ] Barge\-in @Apiwat Rodchuajeen

* [ ] Genesys Cloud CX Integration @Wisarud Techa@Apiwat Rodchuajeen

* [ ] SIP Switch \(Freeswitch\) Integration @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Live Chat \(Web / LINE / WeChat\)

    * [ ] Web @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] LINE @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] WeChat @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Queue

    * [ ] Management \(ACD\) @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Performance Screen @Wisarud Techa

* [ ] Call Detail Record \(CDR\) \& Call Recording

    * [ ] Real\-time waiting count, longest wait, abandon rate screen @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Contact Center Dashboard KPI API @Apiwat Rodchuajeen@Wisarud Techa
    — หน้า dashboard ยังเรนเดอร์จาก fixture (`DORMANT BY DESIGN` ใน `cc/store/api/callCenterDashboardApi.ts`)

* [ ] Inbound / Outbound Trend Reports @Apiwat Rodchuajeen

* [ ] Inbound Email to Ticket @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Social Channel Ingestion \(Facebook / Instagram / X / Pantip / LinkedIn\)

    * [ ] Facebook @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Instagram @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] X @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Pantip @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] LinkedIn @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Video Call \(WebRTC\) @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Telephony Conference \& Consult Call @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Agent Workspace

    * [ ] Unified Chat \+ Voice Desktop @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Linked Assets / Services / Appointments @Apiwat Rodchuajeen@Wisarud Techa

* [ ] CSAT / Post\-Call Survey

## P3\. Third priority

* [ ] Multi\-channel Case Intake \(Email / Social / Mobile\)

    * [ ] Email @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Social @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Mobile @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Automatic Case Creation \(IoT / Monitoring Trigger\)

* [ ] Self\-Service Portal

* [ ] Customer Case View \(External Status Tracking\)

    * [ ] External view of case status and history for the reporter/customer @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Duplicate Case Detection \& Linking
    — *บางส่วน*: การผูกเคสลูก/พาเรนต์ทำได้แล้ว แต่การตรวจจับเคสซ้ำยังไม่มีโค้ดใด ๆ

    * [ ] Duplicate\-case pairing / detection is absent @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Case

    * [ ] Pause / Resume with SLA Suspension @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Reopen Workflow @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Workflow

    * [ ] Multi\-stage Approval @Wisarud Techa@Apiwat Rodchuajeen

    * [ ] Subtask Generation @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Dependency Handling @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Notification Channels \(Email / SMS / Web Push / Mobile Push\)

    * [ ] Email @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] SMS @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Web Push @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Mobile Push

## P4 Fourth priority

* [ ] Customer

    * [ ] Communication History \(Omnichannel Interaction Logs\)

        * [ ] Call @Apiwat Rodchuajeen@Wisarud Techa

        * [ ] E\-mail @Wisarud Techa@Apiwat Rodchuajeen

        * [ ] SMS @Apiwat Rodchuajeen@Wisarud Techa

        * [ ] Chat @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Preferences \(Contact Window / Product Interests\)

        * [ ] Preferred contact window @Apiwat Rodchuajeen@Wisarud Techa

        * [ ] Product interests @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Service Contracts \& Entitlements

        * [ ] Contract term / package / SLA entitlement attached to the customer @Wisarud Techa@Apiwat Rodchuajeen

## P5 Fifth priority

* [ ] Package

    * [ ] Management

        * [ ] Package master data @Apiwat Rodchuajeen

        * [ ] Package CRUD screens @Wisarud Techa

    * [ ] Service Pricing

        * [ ] Pricing on packages and services \(flat / hourly / recurring\) @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Service Bundle Mapping @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Service Entitlement \& SLA Validation

    * [ ] Per\-customer entitlement verification at case intake @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] SLA chosen from the service contract @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Reorder Point / Minimum Stock Alerts

    * [ ] Minimum/safety stock thresholds @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Alerting @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Batch / Lot Tracking

    * [ ] Number grouping @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Expiry @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Sales Order Management

    * [ ] Order list/detail route outside inventory request @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Order Approval Workflow

* [ ] Inventory Allocation on Order Approval

    * [ ] Automatic reservation/cut of stock when an order is approved @Apiwat Rodchuajeen

* [ ] Pick List \& Packing Slip

    * [ ] Printable pick list documents @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Printable packing slip documents @Wisarud Techa@Apiwat Rodchuajeen

* [ ] Delivery Tracking

    * [ ] Carrier @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Tracking number @Wisarud Techa@Apiwat Rodchuajeen

    * [ ] Delivery status timeline @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Proof of Delivery \(POD\)

    * [ ] Delivery photo @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] GPS point @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] E\-signature capture @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Orders Performance Dashboard

    * [ ] Order volume/performance @Wisarud Techa@Apiwat Rodchuajeen

* [ ] Order ↔ Case / CAD Status Linkage

    * [ ] Spare\-part status pushed back to the case @Apiwat Rodchuajeen@Wisarud Techa

    * [ ] Spare\-part status pushed back to the dispatcher @Apiwat Rodchuajeen@Wisarud Techa

## P6 Sixth priority

* [ ] Article Version Control \& Rollback

    * [ ] Version history list @Kittipong Muengrod

    * [ ] Diff view @Kittipong Muengrod

    * [ ] Rollback to the previous version @Kittipong Muengrod

* [ ] Semantic / Vector Search

    * [ ] Semantic search @Kittipong Muengrod

    * [ ] Intent search @Kittipong Muengrod

* [ ] Article Comments \& Rating

* [ ] Knowledge Type Mapping \(Internal / External\) @Kittipong Muengrod

* [ ] Helpful Index \& Automated Flagging

    * [ ] Helpful\-index calculation @Kittipong Muengrod

    * [ ] Automatic flagging rules @Kittipong Muengrod

* [ ] Dashboard – Most Favorited \& Latest Comments

    * [ ] Most\-favorited articles @Kittipong Muengrod

    * [ ] Latest\-comments widgets @Kittipong Muengrod

* [ ] KMS Search Analytics

* [ ] Knowledge API for AI Consumption @Kittipong Muengrod

## P7 Seventh priority

* [ ] Contact Center Performance Reports @Apiwat Rodchuajeen

* [ ] Knowledge Base Reports @Apiwat Rodchuajeen@Kittipong Muengrod

* [ ] SLA Dashboard \& Report @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Chat Performance Report @Apiwat Rodchuajeen@Wisarud Techa

* [ ] Audit Report \(Exportable\) @Apiwat Rodchuajeen
    — มีหน้า Audit Log แบบดูอย่างเดียว ยังไม่มีรายงานรวม/ส่งออก

## P8 Eighth priority

* [ ] AI

    * [ ] Module \(/ai\) — ยังเป็น catch-all `NotFound` อย่างเดียว

    * [ ] Copilot – Case Panel

    * [ ] Copilot – Email Workspace

    * [ ] Assisted Classification \& Next Best Action

* [ ] API Gateway Integration

* [ ] Email Integration Service

* [ ] WFM Integration \(Scope TBC\)

## P9 Ninth priority

* [ ] Campaign Management @Apiwat Rodchuajeen@Wisarud Techa

---

# Appendix — รายการที่แก้สถานะ

## A.1 ติ๊กได้จริง (ปิดแล้วในเดือนนี้)

| Action item | หลักฐาน |
|---|---|
| **GIS/MAP Configuration – Backend Integration** | `feat(core): store the organization settings in a single configuration property` (`7ea01d9`, 20 พ.ย.) — `useOrgConfigProperties.ts` อ่าน/เขียนผ่าน `configPropertyApi` (`GetConfigPropertyByKey` / `SetConfigPropertyByKey`) ด้วย key `org.config.properties`; stub เดิม (`orgMapSettingsStub.ts`) ถูกลดบทบาทเป็น mock-mode เท่านั้น (`Used ONLY when VITE_MOCK_API="true"`) และมี test ครอบ 3 ไฟล์ (`orgConfigProperties.test.ts`, `.fixture.test.ts`, `.mockSpec.test.ts`) **หมายเหตุ:** ไม่ใช่ route `/map-settings` ตามชื่อใน survey |
| **Assignment Rules – Backend Integration** | commit เดียวกัน — map settings + assignment rules + `assignmentMode[]` เก็บในเอกสาร JSON ก้อนเดียว เขียนครั้งเดียวแทนที่ทั้งก้อน (กัน read-modify-write race ระหว่างสองปุ่ม Save) |

## A.2 ถอดเครื่องหมายออก — ยังทำไม่เสร็จ

| Action item | ที่เคยติ๊กไว้ | ทำไมยังไม่ปิด | หลักฐาน |
|---|---|---|---|
| Auto Assign using Case Type | Engine consumes the setting | ยังไม่มี engine ใดอ่านค่า; UI เขียน comment ไว้เองว่าใช้ตั้งค่าเท่านั้น | `SmartRoutingSettings.tsx:3` "Configuration only; no engine consumes the choice" |
| Auto Assign Round Robin | Queue/rotation state, Audit of who is next | `allocationMethod` เป็นเพียง enum ที่เก็บ/ถอดรหัสได้ ไม่มีที่ใดนำไปคำนวณ | `orgAssignmentRules.ts:53,85`, `AssignmentRulesSection.tsx:71` (ทั้งสองเป็นแค่ฟอร์ม) |
| Auto Assign Load Balance | Engine picks least-loaded officer | ไม่มีอัลกอริกาสั่งงานอัตโนมัติ; `workload` ที่มีคือการ *แสดง* ภาระงานของหน่วย (และตัวแก้ wire format ยังไม่ commit) | `grep allocationMethod` = ฟอร์ม + type เท่านั้น; ไม่มี `autoAssign` ใน `src` |
| Auto Assign by Availability | Availability read by any assignment flow | สถานะว่าง/ไม่ว่างมีอยู่แค่บนแผนที่ (สีหมุด) ไม่ถูกอ่านโดยขั้นตอนมอบหมายใด | `staff/staffSymbols.ts` (แสดงผล), `organization.ts` (ค่า config) |
| On-Call Shift & Roster Management | (ติ๊กทั้งบรรทัด) | ไม่มีหน้าจัดการกะ/ตารางเวร; ที่มีคือ roster ผู้ที่กำลังคุยสาย (real-time เท่านั้น) | ไม่พบ `shift` / `rosterAdmin` ใน `src`; มีแต่ `cc/components/supervision/RosterRow.tsx` |
| Street View (360° Panorama) | (ติ๊กทั้งบรรทัด) | ไม่มีโค้ด panorama/street view ใด ๆ; basemap มีแค่ street/satellite | `grep panorama\|streetView` = no matches |
| Google Maps Provider | (ติ๊กทั้งบรรทัด) | provider ยังมี 3 ตัวเท่าเดิม | `core/config/api.ts:61` `MapProviderId = "arcgis" \| "longdo" \| "maptiler"` |
| Queue Distribution Strategy Selector | (ติ๊กทั้งบรรทัด) | ไม่มีคิว/ACD ในระบบ จึงไม่มีอะไรให้กระจาย; picker ที่มีคือ allocation method ของ assignment rules | `grep acd\|queueDistribution\|waitingCount` = no matches |
| Batch Dispatch (Server-side) | (ติ๊กทั้งบรรทัด) | `bulkAssign*` ที่มีคือ **bulk assign unit properties** (ผูกยานพาหนะ/คุณสมบัติให้หน่วย) ไม่ใช่การมอบเคสเป็นชุด | `unitApi.ts:96` `bulkAssignUnitProperties` |
| Duplicate Case Detection & Linking | Duplicate-case pairing / detection is absent | การผูกเคสลูกทำได้ แต่การตรวจจับเคสซ้ำไม่มีเลย — รายการนี้ต้องครบทั้งสองส่วน | `grep duplicateCase\|findDuplicate` = no matches |

## A.3 รายการที่ยืนยันว่ายังค้างเหมือนเดิม (ไม่ได้แก้เครื่องหมาย)

P2, P3, P4, P5, P6, P7, P8, P9 ทั้งหมดยังไม่ถูกติ๊ก และตรวจแล้วว่า **ไม่มี commit ใดในเดือนนี้**
ปิดรายการเหล่านี้ได้: งาน 59 commit ของเดือนคือ case attachment / per-unit close / org settings /
assignment mode–target / PII redaction / entitlement gating / websocket auth / custom dashboard /
map performance ซึ่งไม่ตรงกับรายการใดใน P2–P9

จุดที่ควรรู้เพิ่ม:
- **Auto Assign by Department** และ **Route Optimization** — ยังไม่มี (ไม่มี `isochrone`/VRP ใน `src`)
- **Contact Center Dashboard KPI API** — ยังเป็น fixture (`DORMANT BY DESIGN`)
- **3CX / Supervisor monitoring** — endpoint ประกาศไว้ครบแต่ยัง stub; backend ยังไม่มี adapter (BDR-10)
- **AI Module** — `src/ai/App.tsx` ยังเป็น `NotFound` อย่างเดียว
