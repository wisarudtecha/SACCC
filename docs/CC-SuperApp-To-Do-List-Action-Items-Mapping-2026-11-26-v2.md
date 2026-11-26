# CC SuperApp : To-Do List — Action Items (Mapping สถานะ + คำอธิบาย)

> **ที่มา:** แปลงจาก `CC SuperApp _ To-Do List  discussion Meeting Notes (2).md`
> ทุกข้อยังคงโครงสร้าง/ลำดับ/ผู้รับผิดชอบเดิม และเพิ่ม **คำอธิบายภาษาไทยสั้น ๆ** กำกับทุกบรรทัด
> พร้อมแก้เครื่องหมายให้ตรงกับสิ่งที่ตรวจได้จาก codebase

| รายการ | ค่า |
|---|---|
| ตรวจเมื่อ | 26 พ.ย. 2026 |
| Branch / commit | `dev` @ `d93476f` (ไม่มี commit ใหม่หลังการตรวจรอบก่อน) |
| ชุดทดสอบ | `pnpm test` = 103 ไฟล์ / 1,097 tests ผ่าน |
| ขอบเขตที่ยืนยันได้ | **frontend** (`src/`) เท่านั้น |

## กติกาการอ่านสถานะ

| สัญลักษณ์ | ความหมาย |
|---|---|
| `[x]` + ✅ | **ปิดแล้วและพิสูจน์ได้จากโค้ดใน repo นี้** |
| `[x]` + ⚠️ | เอกสารทีมระบุว่าปิดแล้ว แต่ **repo นี้ยืนยันไม่ได้** (งานฝั่ง backend / Genesys / แพลตฟอร์มอื่น) — ต้องให้เจ้าของงานยืนยัน |
| `[ ]` + ⛔ | **พิสูจน์ได้ว่ายังไม่มี** ในส่วนที่ผู้รับผิดชอบรายนั้นดูแล |
| `[ ]` (ไม่มีสัญลักษณ์) | ยังไม่เริ่ม / ยังไม่มีข้อมูลใหม่ |

**ผลรวม (184 บรรทัด):** `[x]` 16 บรรทัด แบ่งเป็น **✅ ยืนยันได้ 9 บรรทัด** (4 กลุ่มงาน: Assignment Rules,
GIS/MAP Configuration, Batch Dispatch, Tenant Feature Enforcement) และ **⚠️ ยืนยันไม่ได้ 7 บรรทัด**
(Auto Assign 4 + Genesys 3) · **ถอดเครื่องหมายออก 1 รายการ** (Order Approval Workflow) ·
ที่เหลือ `[ ]` ยังไม่เสร็จ

---

# Action items

## P1\. First priority

* [ ] CAD — กลุ่มงานจัดสรรงานภาคสนาม (Computer-Aided Dispatch) ที่ผูกกับแผนที่

    * [x] Assignment Rules — กติกาการมอบหมายงาน (เงื่อนไข + วิธีจัดสรร) ✅
        ✅ เก็บฝั่ง server ได้จริงแล้ว

        * [x] ~~Backend Integration@Wisarud Techa~~ ✅ — ฟอร์มบันทึกลงเอกสาร config ขององค์กรผ่าน API จริง
        * [x] ~~GET/PATCH assignment\-rules\-settings endpoint@Apiwat Rodchuajeen~~ ✅ — ใช้ endpoint config property (GET/SET ตาม key) ไม่ใช่ route เฉพาะชื่อนี้

    * [ ] Auto Assign — การมอบหมายงานอัตโนมัติ (ยังมี Department ค้าง)

        * [x] ~~Availability@Apiwat Rodchuajeen~~ ⚠️ — ให้ระบบเลือกคนที่ว่างอยู่; repo นี้เห็นแค่ "สถานะว่าง" บนแผนที่ ไม่เห็นตัวสั่งงาน
        * [x] ~~Case Type@Apiwat Rodchuajeen~~ ⚠️ — เลือกผู้รับผิดชอบตามประเภทเคส; ฝั่ง FE มีแค่หน้าตั้งค่า ยังไม่มี engine ที่อ่านค่า
        * [ ] Department @Apiwat Rodchuajeen ⛔ — มอบหมายตามหน่วยงาน/แผนก; ยังไม่มีทั้งการตั้งค่าและการทำงาน
        * [x] ~~Load Balance@Apiwat Rodchuajeen~~ ⚠️ — กระจายงานให้คนที่รับงานน้อยที่สุด; ฝั่ง FE มีแค่การแสดงภาระงาน
        * [x] ~~Round Robin@Apiwat Rodchuajeen~~ ⚠️ — วนคิวตามลำดับ; ไม่มีสถานะคิว/ผู้ถัดไปในโค้ดฝั่งนี้

    * [x] ~~Batch Dispatch@Wisarud Techa~~ ✅ — มอบเคสให้เจ้าหน้าที่หลายคนพร้อมกันในครั้งเดียว (สูงสุด 5 คน)
        มีจริงทั้งในตารางเลือกเจ้าหน้าที่และแผงกลุ่มบนแผนที่ ใช้ endpoint เดิมยิงทีละคนตามลำดับ

    * [x] GIS/MAP — ชั้นแผนที่และรูปแปลงเขต ✅
        ตั้งค่าและบันทึกได้จริง

        * [x] Configuration — หน้าตั้งค่าแผนที่ (basemap, ชั้นข้อมูล, สถานที่, เจ้าหน้าที่) ✅
            ใช้งานได้

            * [x] ~~Backend Integration@Wisarud Techa~~ ✅ — บันทึกลง server ผ่าน config property
            * [x] ~~GET/PATCH map\-settings endpoint@Apiwat Rodchuajeen~~ ✅ — ใช้ config property key เดียวกับ assignment rules
        * [ ] Route Optimization ⛔ — หาเส้นทางที่ดีที่สุดหลายจุดจอด; มีแค่เส้นทางเดียวต้นทาง→ปลายทาง
        * [ ] Street View \(360° Panorama\) @Wisarud Techa ⛔ — ภาพถ่ายพาโนรามาระดับถนน; ยังไม่มีโค้ดใด ๆ

    * [ ] ON HOLD — พักไว้ก่อน (รอข้อสรุป scope)

        * [ ] On\-Call Shift \& Roster Management? — ตารางเวร/กะเข้าเวร; ยังไม่มีหน้าจอจัดการ
        * [ ] Queue Distribution Strategy Selector? — ตัวเลือกกลยุทธ์กระจายคิว; ยังไม่มีคิวในระบบ

    * [ ] BLOCKER — ติดปัจจัยภายนอก

        * [ ] Google Maps Provider \(Billing Payment\)@Wisarud Techa ⛔ — ใช้ Google Maps เป็นผู้ให้บริการแผนที่; ยังมีแค่ ArcGIS / MapTiler / Longdo

* [ ] Tenant Feature Access — การให้สิทธิ์ฟีเจอร์ตามแพ็กเกจที่ลูกค้าซื้อ

    * [ ] Tenant Feature Provisioning@Apiwat Rodchuajeen ⛔ — การกำหนด/เปิดสิทธิ์ให้แต่ละ tenant; หน้าจอฝั่งเรายังเป็น read\-only (เขียนโดย platform console ที่ยังไม่มี)
    * [x] Tenant Feature Enforcement@Wisarud Techa ✅ — การบังคับใช้สิทธิ์จริงในหน้าจอ; ทำเสร็จเดือนนี้ ครบทุกจุด (route / เมนู / วิดเจ็ต / บริการแผนที่) พร้อม test บังคับว่าฟีเจอร์ใหม่ต้องประกาศจุดบังคับใช้

## P2\. Second priority

* [ ] Agent Workspace — โต๊ะทำงานเจ้าหน้าที่ (รวม voice + chat)

    * [ ] Linked Assets / Services / Appointments @Apiwat Rodchuajeen@Wisarud Techa — แสดงทรัพย์สิน/บริการ/นัดหมายของลูกค้าในหน้าเจ้าหน้าที่
    * [ ] Unified Chat @Kittipong Muengrod — รวมแชททุกช่องทางไว้ในหน้าจอเดียว
    * [ ] Voice Desktop @Wisarud Techa — หน้าจอรับสาย/โทรออกแบบฝังในหน้าทำงาน

* [ ] 3CX Adapter — ตัวเชื่อมต่อระบบโทรศัพท์ 3CX

    * [ ] API Call Control@Wisarud Techa ⛔ — สั่งรับ/วาง/โอนสายผ่าน API; ฝั่งเราประกาศ endpoint ครบแต่ยังเป็น mock (BDR\-10)

* [ ] Genesys Cloud CX Integration @Wisarud Techa@Apiwat Rodchuajeen — เชื่อมต่อแพลตฟอร์ม Genesys
    ⚠️ ไม่มีโค้ด Genesys ใน repo นี้ (มีแต่เอกสารประกอบ)

* [ ] CTI Toolbar — แถบเครื่องมือโทรศัพท์ฝังในหน้าจอ

    * [ ] 3CX for Lotus's@Wisarud Techa ⛔ — CTI toolbar สำหรับลูกค้า Lotus's
    * [ ] 3CX for SIH@Wisarud Techa ⛔ — CTI toolbar สำหรับลูกค้า SIH
    * [x] ~~Genesys for CIMB@Apiwat Rodchuajeen~~ ⚠️ — CTI toolbar สำหรับลูกค้า CIMB; ไม่มีโค้ดใน repo นี้

* [ ] Supervisor Call Monitoring Backend — ให้หัวหน้าทีมฟัง/แทรกสาย

    * [ ] Listen @Apiwat Rodchuajeen ⛔ — ฟังสายแบบเงียบ; endpoint มีแต่ backend ยังไม่มี adapter
    * [ ] Whisper @Apiwat Rodchuajeen ⛔ — กระซิบให้เจ้าหน้าที่ฟังคนเดียว
    * [ ] Barge\-in @Apiwat Rodchuajeen ⛔ — เข้าร่วมสายพูดคุยกับลูกค้าโดยตรง

* [ ] Telephony Conference \& Consult Call @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ประชุมสายหลายคน / ปรึกษาผู้เชี่ยวชาญก่อนโอนสาย

* [ ] Call Detail Record \(CDR\) \& Call Recording \(Real\-time waiting count, longest wait, abandon rate screen\) — บันทึกและเล่นซ้ำสาย + หน้าจอคิวแบบเรียลไทม์

    * [ ] 3CX @Wisarud Techa ⛔ — ดึง CDR/ไฟล์บันทึกเสียงจาก 3CX
    * [x] ~~Genesys@Apiwat Rodchuajeen~~ ⚠️ — ดึง CDR จาก Genesys; ไม่อยู่ใน repo นี้

* [ ] Contact Center Dashboard KPI API — API ให้ค่าดัชนีวัดผลคอนแทคเซ็นเตอร์

    * [ ] 3CX@Wisarud Techa ⛔ — KPI จาก 3CX; หน้า dashboard ปัจจุบันยังใช้ fixture (`DORMANT BY DESIGN`)
    * [x] ~~Genesys \(Analytic Workspace\)@Apiwat Rodchuajeen~~ ⚠️ — KPI จาก Genesys Analytics; ไม่อยู่ใน repo นี้

* [ ] Live Cha — ห้องสนทนาสด (ตัวสะกดในเอกสารเดิม: Live Chat)

    * [ ] Web @Kittipong Muengrod ⛔ — แชทบนเว็บ; route มีแต่ยังเป็นหน้า placeholder
    * [ ] LINE @Kittipong Muengrod ⛔ — แชทผ่าน LINE
    * [ ] WeChat @Kittipong Muengrod ⛔ — แชทผ่าน WeChat

* [ ] Inbound Email to Ticket @Apiwat Rodchuajeen@Wisarud Techa ⛔ — รับอีเมลเข้าแล้วสร้างเป็นเคสอัตโนมัติ; หน้าจออีเมลยังเป็น fixture

* [ ] Inbound / Outbound Trend Reports — รายงานแนวโน้มสายเข้า/ออก

    * [ ] 3CX@Wisarud Techa ⛔ — แนวโน้มจากข้อมูล 3CX
    * [ ] Genesys@Apiwat Rodchuajeen ⛔ — แนวโน้มจากข้อมูล Genesys

* [ ] Queue — ระบบคิว

    * [ ] Management \(ACD\) — การจัดการคิว/กระจายสาย

        * [ ] 3CX@Wisarud Techa ⛔ — คิวจาก 3CX
        * [ ] Genesys@Apiwat Rodchuajeen ⛔ — คิวจาก Genesys
    * [ ] Performance Screen@Wisarud Techa ⛔ — หน้าจอวัดผลคิว (รอนานสุด, อัตราสายหลุด)

* [ ] Social Channel Ingestion — รับข้อความจากโซเชียลเข้ามาเป็นเคส

    * [ ] Facebook @Kittipong Muengrod ⛔ — รับข้อความ/คอมเมนต์จาก Facebook

* [ ] BACKLOGS \(NEXT PHASE\) — งานที่เลื่อนไปรอบถัดไป

    * [ ] SIP Switch \(Freeswitch\) Integration — เชื่อมต่อชุมสาย SIP

        * [ ] Call Detail Record \(CDR\) \& Call Recording \(Real\-time waiting count, longest wait, abandon rate screen\) — CDR/บันทึกเสียงจาก SIP
        * [ ] Contact Center Dashboard KPI API — KPI จาก SIP
        * [ ] CTI Toolbar — CTI toolbar บน SIP
        * [ ] Inbound / Outbound Trend Reports — รายงานแนวโน้มบน SIP
        * [ ] Queue Management \(ACD\) — คิวบน SIP

    * [ ] CSAT / Post\-Call Survey ⛔ — แบบสอบถามความพึงพอใจหลังวางสาย; contract จองฟิลด์ไว้แต่ยังไม่มีกลไกเก็บ
    * [ ] Social Channel Ingestion — ช่องทางโซเชียลที่เหลือ

        * [ ] Instagram @Apiwat Rodchuajeen@Wisarud Techa — รับข้อความจาก Instagram
        * [ ] LinkedIn @Apiwat Rodchuajeen@Wisarud Techa — รับข้อความจาก LinkedIn
        * [ ] Pantip @Apiwat Rodchuajeen@Wisarud Techa — รับข้อความจาก Pantip
        * [ ] X @Apiwat Rodchuajeen@Wisarud Techa — รับข้อความจาก X (Twitter)

    * [ ] Video Call \(WebRTC\) @Apiwat Rodchuajeen@Wisarud Techa ⛔ — วิดีโอคอลผ่านเบราว์เซอร์; ไม่มีโค้ดในระบบ

## P3\. Third priority

* [ ] Case — งานด้านเคส

    * [ ] Automatic Case Creation \(IoT / Monitoring Trigger\) @Wisarud Techa@Apiwat Rodchuajeen ⛔ — สร้างเคสอัตโนมัติเมื่ออุปกรณ์ IoT แจ้งเหตุ
    * [ ] Duplicate Case Detection \& Linking @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ตรวจจับเคสซ้ำแล้วเชื่อมกัน; ทำได้แค่การผูกเคสลูก ไม่มีตัวตรวจจับ
    * [ ] Pause / Resume with SLA Suspension @Apiwat Rodchuajeen@Wisarud Techa ⛔ — พักเคสชั่วคราวโดยหยุดนาฬิกา SLA
    * [ ] Reopen Workflow @Apiwat Rodchuajeen@Wisarud Techa ⛔ — เปิดเคสที่ปิดแล้วกลับมาทำใหม่

* [ ] Notification Channels — ช่องทางแจ้งเตือน

    * [ ] Email @Apiwat Rodchuajeen@Wisarud Techa ⛔ — แจ้งเตือนทางอีเมล; ปัจจุบันมีแค่ in\-app + websocket

* [ ] Workflow — ตัวสร้างขั้นตอนการทำงาน

    * [ ] Dependency Handling @Apiwat Rodchuajeen@Wisarud Techa ⛔ — กำหนดว่างานถัดไปเปิดได้เมื่อขั้นก่อนหน้าอนุมัติแล้ว
    * [ ] Multi\-stage Approval @Wisarud Techa@Apiwat Rodchuajeen ⛔ — ขั้นอนุมัติหลายลำดับ; โมเดล node ยังไม่มี approval
    * [ ] Subtask Generation @Apiwat Rodchuajeen@Wisarud Techa ⛔ — แยกเคสเดียวเป็นงานย่อยทำพร้อมกัน

* [ ] BACKLOGS \(NEXT PHASE\) — เลื่อนไปรอบถัดไป

    * [ ] Customer Case View \(External view of case status and history for the reporter/customer\) @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ให้ลูกค้าดูสถานะเคสของตัวเองจากภายนอก
    * [ ] Multi\-channel Case Intake \(Email / Social / Mobile\) — รับเคสจากหลายช่องทาง

        * [ ] Email @Apiwat Rodchuajeen@Wisarud Techa ⛔ — เปิดเคสจากอีเมล
        * [ ] Mobile @Apiwat Rodchuajeen@Wisarud Techa ⛔ — เปิดเคสจากแอปมือถือ
        * [ ] Social @Apiwat Rodchuajeen@Wisarud Techa ⛔ — เปิดเคสจากโซเชียล

    * [ ] Notification Channels — ช่องทางแจ้งเตือนเพิ่มเติม

        * [ ] Mobile Push ⛔ — แจ้งเตือนเข้าบนมือถือ
        * [ ] SMS @Apiwat Rodchuajeen@Wisarud Techa ⛔ — แจ้งเตือนทาง SMS
        * [ ] Web Push @Wisarud Techa@Apiwat Rodchuajeen ⛔ — แจ้งเตือนผ่านเบราว์เซอร์

    * [ ] Self\-Service Portal ⛔ — พอร์ทัลให้ลูกค้าแจ้งเรื่อง/ติดตามเอง

## P4 Fourth priority

* [ ] Customer — ข้อมูลลูกค้า

    * [ ] Communication History \(Omnichannel Interaction Logs\) — ประวัติการติดต่อทุกช่องทาง

        * [ ] Call @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ประวัติการโทร
        * [ ] BACKLOGS \(NEXT PHASE\) — ช่องทางที่เหลือ เลื่อนไปรอบถัดไป

            * [ ] Chat@Kittipong Muengrod ⛔ — ประวัติแชท
            * [ ] E\-mail@Wisarud Techa@Apiwat Rodchuajeen ⛔ — ประวัติอีเมล
            * [ ] SMS@Apiwat Rodchuajeen@Wisarud Techa ⛔ — ประวัติ SMS

    * [ ] Service Contracts \& Entitlements \(Contract term / package / SLA entitlement attached to the customer\) @Wisarud Techa@Apiwat Rodchuajeen ⛔ — สัญญาบริการ/แพ็กเกจ/SLA ที่ผูกกับลูกค้าแต่ละราย

* [ ] ON HOLD — พักไว้

    * [ ] Preferences \(Contact Window / Product Interests\) — ความชอบของลูกค้า

        * [ ] Preferred contact window ⛔ — ช่วงเวลาที่ลูกค้าสะดวกให้ติดต่อ
        * [ ] Product interests ⛔ — สินค้าที่ลูกค้าสนใจ

## P5 Fifth priority

* [ ] Order Approval Workflow@Apiwat Rodchuajeen@Wisarud Techa ⛔ — ขั้นตอนอนุมัติคำสั่งซื้อ
    **ยังไม่เสร็จ:** endpoint อนุมัติ (`approveInventoryRequest`) ถูกคอมเมนต์ไว้ใน `inventoryRequestApi.ts:78` และไม่มีหน้าจออนุมัติใด ๆ

* [ ] BACKLOGS \(NEXT PHASE\) — เลื่อนไปรอบถัดไป

    * [ ] Batch / Lot Tracking — ติดตามล็อต/แบตช์ของสินค้า

        * [ ] Expiry @Apiwat Rodchuajeen@Wisarud Techa ⛔ — วันหมดอายุของล็อต
        * [ ] Number grouping @Apiwat Rodchuajeen@Wisarud Techa ⛔ — จัดกลุ่มตามเลขล็อต

    * [ ] Delivery Tracking — ติดตามการส่งของ

        * [ ] Carrier @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ขนส่งที่ใช้
        * [ ] Delivery status timeline @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ไทม์ไลน์สถานะการส่ง
        * [ ] Tracking number @Wisarud Techa@Apiwat Rodchuajeen ⛔ — เลขติดตามพัสดุ

    * [ ] Inventory Allocation on Order Approval \(Automatic reservation/cut of stock when an order is approved\) @Apiwat Rodchuajeen ⛔ — ตัดสต๊อกอัตโนมัติเมื่ออนุมัติออเดอร์

    * [ ] Order ↔ Case / CAD Status Linkage — ผูกสถานะออเดอร์กับเคส/งานภาคสนาม

        * [ ] Spare\-part status pushed back to the case @Apiwat Rodchuajeen@Wisarud Techa ⛔ — อัปเดตสถานะอะไหล่กลับไปที่เคส
        * [ ] Spare\-part status pushed back to the dispatcher @Apiwat Rodchuajeen@Wisarud Techa ⛔ — แจ้งสถานะอะไหล่ให้คนจ่ายงาน

    * [ ] Order Volume/Performance Dashboard @Wisarud Techa@Apiwat Rodchuajeen ⛔ — แดชบอร์ดปริมาณ/ผลงานออเดอร์

    * [ ] Package — แพ็กเกจบริการ

        * [ ] Management — จัดการแพ็กเกจ

            * [ ] Package CRUD screens @Wisarud Techa ⛔ — หน้าจอเพิ่ม/แก้/ลบแพ็กเกจ
            * [ ] Package master data @Apiwat Rodchuajeen ⛔ — ข้อมูลหลักของแพ็กเกจ

        * [ ] Service Bundle Mapping @Apiwat Rodchuajeen@Wisarud Techa ⛔ — จับคู่แพ็กเกจกับบริการที่รวมอยู่
        * [ ] Service Pricing on packages and services \(flat / hourly / recurring\) @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ตั้งราคาแบบเหมา/รายชั่วโมง/รายเดือน

    * [ ] Pick List \& Packing Slip — เอกสารหยิบสินค้า/ใบจัดส่ง

        * [ ] Printable packing slip documents @Wisarud Techa@Apiwat Rodchuajeen ⛔ — ใบจัดส่งที่พิมพ์ได้
        * [ ] Printable pick list documents @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ใบหยิบสินค้าที่พิมพ์ได้

    * [ ] Proof of Delivery \(POD\) — หลักฐานการส่งมอบ

        * [ ] Delivery photo @Apiwat Rodchuajeen@Wisarud Techa ⛔ — รูปถ่ายตอนส่งของ
        * [ ] GPS point @Apiwat Rodchuajeen@Wisarud Techa ⛔ — พิกัดตอนส่งมอบ
        * [ ] E\-signature capture @Apiwat Rodchuajeen@Wisarud Techa ⛔ — เซ็นชื่ออิเล็กทรอนิกส์

    * [ ] Reorder Point / Minimum Stock Alerts — แจ้งเตือนสต๊อกต่ำ

        * [ ] Alerting @Apiwat Rodchuajeen@Wisarud Techa ⛔ — การแจ้งเตือนเมื่อถึงจุดสั่งซื้อซ้ำ
        * [ ] Minimum/safety stock thresholds @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ตั้งเกณฑ์สต๊อกขั้นต่ำ

    * [ ] Sales Order Management \(list/detail route outside inventory request\) @Apiwat Rodchuajeen@Wisarud Techa ⛔ — หน้าจอออเดอร์ขายแยกจากใบเบิกอะไหล่

    * [ ] Service Entitlement \& SLA Validation — ตรวจสิทธิ์และ SLA ต่อลูกค้า

        * [ ] Per\-customer entitlement verification at case intake @Apiwat Rodchuajeen@Wisarud Techa ⛔ — ตรวจสิทธิ์ลูกค้าตอนเปิดเคส
        * [ ] SLA chosen from the service contract @Apiwat Rodchuajeen ⛔ — เลือก SLA ตามสัญญาบริการ

## P6 Sixth priority

* [ ] KMS — ระบบจัดการองค์ความรู้

    * [ ] Article Comments \& Rating@Kittipong Muengrod ⛔ — คอมเมนต์และให้คะแนนบทความ; service มีแล้วแต่ UI ยังไม่ต่อ
    * [ ] Article Version Control \& Rollback — คุมเวอร์ชันบทความ

        * [ ] Diff view@Kittipong Muengrod ⛔ — เทียบความต่างระหว่างเวอร์ชัน
        * [ ] Rollback to the previous version@Kittipong Muengrod ⛔ — ย้อนกลับเวอร์ชันก่อนหน้า
        * [ ] Version history list@Kittipong Muengrod ⛔ — รายการประวัติเวอร์ชัน

    * [ ] Dashboard – Most Favorited \& Latest Comments — วิดเจ็ตบนแดชบอร์ด KB

        * [ ] Latest\-comments widgets@Kittipong Muengrod ⛔ — วิดเจ็ตคอมเมนต์ล่าสุด
        * [ ] Most\-favorited articles@Kittipong Muengrod ⛔ — บทความที่ถูกใจมากที่สุด

    * [ ] Helpful Index \& Automated Flagging — วัดว่าบทความมีประโยชน์แค่ไหน

        * [ ] Automatic flagging rules@Kittipong Muengrod ⛔ — กฎติดธงบทความที่มีปัญหา
        * [ ] Helpful\-index calculation@Kittipong Muengrod ⛔ — คำนวณดัชนีความเป็นประโยชน์

    * [ ] Knowledge API for AI Consumption@Kittipong Muengrod ⛔ — API ให้ AI ดึงองค์ความรู้ไปใช้
    * [ ] Knowledge Type Mapping \(Internal / External\)@Kittipong Muengrod ⛔ — แยกองค์ความรู้ภายใน/ภายนอก
    * [ ] Semantic / Vector Search — ค้นหาด้วยความหมาย

        * [ ] Intent search@Kittipong Muengrod ⛔ — ค้นตามเจตนาของผู้ถาม
        * [ ] Search Analytics@Kittipong Muengrod ⛔ — วิเคราะห์คำค้น; โค้ดมีแต่ถูกคอมเมนต์ออกจากแดชบอร์ด
        * [ ] Semantic search@Kittipong Muengrod ⛔ — ค้นหาเชิงความหมาย/เวกเตอร์

## P7 Seventh priority

* [ ] Dashboard \& Report — แดชบอร์ดและรายงาน

    * [ ] Audit Log@Apiwat Rodchuajeen@Wisarud Techa ⛔ — รายงาน audit ที่ส่งออกได้; มีแค่หน้าดู Log อย่างเดียว ยังไม่มีรายงาน/export
    * [ ] Chat Performance Report @Kittipong Muengrod ⛔ — รายงานผลงานแชท (ยังไม่มีบริการแชท)
    * [ ] Contact Center Performance Reports — รายงานผลงานคอนแทคเซ็นเตอร์

        * [ ] 3CX@Wisarud Techa ⛔ — ชุดรายงานจาก 3CX
        * [ ] Genesys@Apiwat Rodchuajeen ⛔ — ชุดรายงานจาก Genesys
    * [ ] SLA Dashboard \& Report @Apiwat Rodchuajeen@Wisarud Techa ⛔ — แดชบอร์ด/รายงาน SLA รวมทุกโมดูล
    * [ ] BACKLOGS \(NEXT PHASE\) — งานที่เลื่อนไปรอบถัดไป

        * [ ] Contact Center Performance Reports — รายงานผลงานบน SIP

            * [ ] SIP Switch \(Freeswitch\) ⛔ — ชุดรายงานจากชุมสาย SIP
    * [ ] ON HOLD — พักไว้ก่อน รอข้อสรุป

        * [ ] Knowledge Base Reports ⛔ — รายงานการใช้งานองค์ความรู้

## P8 Ninth priority

* [ ] Campaign Management @Apiwat Rodchuajeen@Wisarud Techa ⛔ — โมดูลแคมเปญ (นิยามแคมเปญ, กลุ่มเป้าหมาย, ยิงออก, รายงาน)

## P9 Eighth priority

* [ ] BACKLOGS \(NEXT PHASE\) — กลุ่มงานที่เลื่อนไปรอบถัดไป

    * [ ] AI — ฟีเจอร์ AI

        * [ ] Module \(/ai\) ⛔ — โมดูล AI; ปัจจุบันเป็นหน้า 404 อย่างเดียว
        * [ ] Copilot – Case Panel ⛔ — ผู้ช่วย AI ในแผงเคส (แท็บมีแต่เนื้อหาว่าง)
        * [ ] Copilot – Email Workspace ⛔ — ผู้ช่วย AI ในหน้าอีเมล (ข้อเสนอมาจาก fixture)
        * [ ] Assisted Classification \& Next Best Action ⛔ — จัดประเภทเคส/แนะนำขั้นถัดไปอัตโนมัติ

    * [ ] API Gateway Integration ⛔ — เชื่อมต่อ API Gateway ภายนอก
    * [ ] Email Integration Service ⛔ — บริการรับส่งอีเมลขององค์กรจริง
    * [ ] WFM Integration \(Scope TBC\) ⛔ — เชื่อมต่อระบบบริหารกำลังคน (ยังไม่สรุปขอบเขต)

---

# Appendix — สรุปการเปลี่ยนแปลงจากการตรวจ

## A.1 ติ๊กเพิ่ม / ยืนยันได้ (✅ 9 บรรทัด ใน 4 กลุ่มงาน)

| Action item | หลักฐาน |
|---|---|
| Assignment Rules › Backend Integration | `useOrgConfigProperties.ts` เขียนผ่าน `SetConfigPropertyByKey` ด้วย key `org.config.properties` |
| Assignment Rules › GET/PATCH endpoint | ใช้ endpoint config property ทั่วไป (ไม่ใช่ route เฉพาะ) — บันทึกได้จริงและทดสอบแล้ว |
| GIS/MAP Configuration › Backend Integration | เอกสาร JSON เดียวกัน (map + rules + assignmentMode) เขียนครั้งเดียวแทนที่ทั้งก้อน |
| GIS/MAP Configuration › GET/PATCH map-settings | เหมือนข้างบน — ตั้งค่าอยู่บน server ไม่ใช่ session stub แล้ว (stub เหลือเฉพาะ mock mode) |
| Batch Dispatch | `batchAssignSelection.ts` + `StaffGroupPanel` + `singleAssignOfficer` — มอบหลายคนในครั้งเดียว สูงสุด 5 |
| **Tenant Feature Enforcement** *(ติ๊กเพิ่มใหม่)* | `featureCatalog.ts` + `featureSurfaces.ts` + `EntitlementGate` + route/menu/widget gates, มี `featureSurfaces.test.ts` บังคับว่าทุก key ต้องประกาศจุดบังคับใช้ |

## A.2 ถอดเครื่องหมายออก (1 รายการ)

| Action item | เหตุผล |
|---|---|
| **Order Approval Workflow** | `approveInventoryRequest` ยังถูกคอมเมนต์ใน `inventoryRequestApi.ts:78` และไม่มีหน้าจออนุมัติ — ไม่มีทั้ง endpoint และ UI |

> **Tenant Feature Provisioning** ไม่ได้ถูกติ๊กอยู่แล้ว และตรวจแล้วว่ายังไม่เสร็จจริง —
> `SubscriptionEntitlementsSection.tsx` เขียนไว้ชัดว่า read\-only และ
> "Writes are owned by the platform console (not built yet)"

## A.3 ทีมระบุว่าปิดแล้ว แต่ repo นี้ยืนยันไม่ได้ (⚠️ 7 รายการ)

| Action item | ที่ยืนยันไม่ได้ |
|---|---|
| Auto Assign › Availability / Case Type / Load Balance / Round Robin | เป็น engine ฝั่ง backend — ฝั่ง FE ยังไม่มีโค้ดที่อ่านค่า และ comment ใน `SmartRoutingSettings.tsx` ยังบอกว่า "no engine consumes the choice"; `docs/backend-dependency-requests.md` (BDR\-02…05, 11) ยังเปิดอยู่ |
| CTI Toolbar › Genesys for CIMB | ไม่มีโค้ด Genesys/CTI ใน repo นี้ |
| CDR › Genesys | เช่นเดียวกัน |
| Dashboard KPI › Genesys (Analytic Workspace) | เช่นเดียวกัน |

> ถ้าทีม backend ปิด engine ไปแล้ว ควรอัปเดต BDR register และลบ comment "no engine consumes the choice" ออก
> ไม่เช่นนั้นคนอ่านโค้ดรอบหน้าจะเข้าใจผิดว่ายังไม่มี

## A.4 ต่างจากรายงานรอบก่อนอย่างไร

- รอบก่อนผมถอด **Batch Dispatch** ออก เพราะเอกสารฉบับก่อนระบุว่า "(Server\-side)" และไม่มี bulk endpoint
  — ฉบับใหม่เปลี่ยนเจ้าภาพเป็นฝั่ง FE และการมอบหลายคนในครั้งเดียวมีอยู่จริง **จึงติ๊กกลับ**
- รอบก่อนผมถอด **Auto Assign 4 ตัว** เพราะเอกสารฉบับก่อนมีบรรทัดย่อย "Engine consumes the setting"
  — ฉบับใหม่ผูกกับ Apiwat (backend) ชัดเจน จึงเปลี่ยนจาก ⛔ เป็น ⚠️ (ยืนยันไม่ได้ ≠ พิสูจน์ว่าไม่มี)
- รายการที่เพิ่มใหม่ในฉบับนี้: Tenant Feature Access (Provisioning / Enforcement), CTI Toolbar, Live Chat แยกเจ้าภาพ, BACKLOGS/ON HOLD/BLOCKER
