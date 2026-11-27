# Street View (360° Panorama) — Feasibility ของผู้ให้บริการแผนที่ 3 เจ้า

**วันที่ตรวจสอบ:** 2026-11-27
**สถานะ:** งานวิจัย (ยังไม่มีการ implement)
**คำถามที่ตอบ:** ArcGIS, MapTiler และ LongdoMap ซึ่งเป็นผู้ให้บริการแผนที่ที่โปรเจกต์นี้สลับใช้ได้
(`VITE_MAP_PROVIDER`) สามารถทำ Street View / 360° Panorama ได้หรือไม่

---

## สรุปผู้บริหาร (TL;DR)

| ผู้ให้บริการ | มี Street View พร้อมใช้ไหม | ความสามารถจริง |
| --- | --- | --- |
| **ArcGIS (Esri)** | ❌ ไม่มี "ภาพ" ให้ / ✅ มี "กลไก" ครบ | SDK รองรับ 360° panorama โดยตรงผ่าน `OrientedImageryLayer` + oriented imagery viewer (รองรับชนิดภาพ `"360"`, `"terrestrial-360-video"`) แต่ภาพต้องเป็นชุดข้อมูลของเราเองหรือของพาร์ทเนอร์ที่ host บน ArcGIS |
| **MapTiler** | ❌ ไม่มี | ไม่มีทั้งบริการภาพถ่ายระดับถนนและตัวแสดงผล 360° — เป็น tile/style/geocoding/routing/3D terrain เท่านั้น ต้องเอา viewer 360° จากไลบรารีอื่นมาวางทับ |
| **LongdoMap** | ❌ ไม่มี | API มีแค่ map tiles (raster/vector), place, route, traffic, DaaS — ใน API reference ไม่มี class ใดเกี่ยวกับ panorama เลย ต้องทำ viewer เองเช่นกัน |

**ข้อสรุป:** ทั้ง 3 เจ้าไม่มี Street View แบบ Google ให้ใช้สำเร็จรูป — แต่ทั้ง 3 **ทำได้** ถ้าเราเป็นคน
เอาภาพ 360° มาใส่เอง โดย **ArcGIS เป็นเจ้าเดียวที่ SDK มีตัวแสดงผล oriented imagery อยู่ในตัว**
ส่วน MapTiler และ LongdoMap มีสถานะเท่ากัน คือ "เป็นแผนที่ฐาน + ตัวส่ง event" แล้วเราเอา viewer
360° ของตัวเองไปวางซ้อน

---

## กรอบการวิเคราะห์: "Street View" = ข้อมูล + ตัวแสดงผล

ข้อสับสนที่พบบ่อยคือคิดว่า Street View เป็น "ฟีเจอร์ของแผนที่" ซึ่งจะเปิดใช้ได้เหมือนชั้นซ้อนทับ
(overlay layer) ความจริงมันคือส่วนประกอบ 2 อย่างที่แยกจากกัน:

1. **ข้อมูลภาพ 360° (equirectangular)** พร้อม metadata: พิกัด, heading (ทิศกล้อง), pitch/roll,
   ความสูงกล้อง, field of view, ลำดับการเก็บภาพตามเส้นทาง — เป็นต้นทุนก้อนใหญ่ที่สุด
2. **ตัวแสดงผล (viewer)** ที่ฉายภาพ equirectangular เป็นทรงกลม ให้ผู้ใช้ลาก/หมุน/ซูมได้ และ
   (ถ้าอยากได้ประสบการณ์แบบ Google) ให้กระโดดไปยังจุดภาพถัดไปตามถนน

ผู้ให้บริการแผนที่ทั้ง 3 เจ้าให้บริการในชั้นที่ 2 ได้ไม่เท่ากัน และ **ไม่มีเจ้าใดให้บริการชั้นที่ 1**
การประเมินด้านล่างจึงแยกสองชั้นนี้ตลอด

---

## 1) ArcGIS (Esri) — ทำได้ และมีของในตัวมากที่สุด

### สิ่งที่ตรวจสอบ

ตรวจจาก SDK ที่ติดตั้งจริงในโปรเจกต์ (`@arcgis/core` **5.1.14**, `node_modules/@arcgis/core`)
ไม่ใช่จากบล็อกหรือหน้า marketing:

| โมดูล | มีในโปรเจกต์ | ความหมาย |
| --- | --- | --- |
| `layers/OrientedImageryLayer` (+ `.d.ts`) | ✅ | layer เก็บจุดภาพ oriented imagery พร้อม metadata กล้อง |
| `views/layers/OrientedImageryLayerView` | ✅ | รองรับการแสดงใน `MapView` (2D) |
| `widgets/OrientedImageryViewer` | ✅ | widget เปิดภาพ + footprint บนแผนที่ |
| `layers/IntegratedMeshLayer` | ✅ | ทางเลือก 3D mesh (ต้องใช้ `SceneView`) |
| `layers/MediaLayer` | ✅ | ภาพ/วิดีโอ geo-reference ทั่วไป (ไม่ใช่ 360° viewer) |

ชนิดภาพที่ layer รองรับ (`layers/orientedImagery/types.d.ts`):

```ts
export type OrientedImageryType =
  | "horizontal" | "nadir" | "oblique" | "360" | "inspection"
  | "terrestrial-frame-video" | "aerial-frame-video"
  | "terrestrial-360-video" | "aerial-360-video";
```

แปลว่า panorama 360° และวิดีโอ 360° ระดับพื้นดิน/ถนนอยู่ในสเปกตั้งแต่ต้น ไม่ใช่ของแปลกปลอม
นอกจากนี้ layer ยังมี property ที่จำเป็นต่อประสบการณ์แบบ "เดินไปตามถนน":
`cameraHeading`, `cameraPitch`, `cameraRoll`, `cameraHeight`, `horizontalFieldOfView`,
`verticalFieldOfView`, `nearDistance`/`farDistance`, `elevationSource`/`demPathPrefix`
และ **`sequenceOrderFields` + `timeIntervalUnit`** สำหรับเรียงภาพตามลำดับการเก็บ

### ข้อจำกัดที่ต้องรู้ก่อนตัดสินใจ

- **ไม่มี basemap street view** — `OrientedImageryLayer` สร้างจาก `url` ของ Feature Service
  หรือ `portalItem` เท่านั้น (คือ dataset ของเรา) ไม่ใช่ basemap ที่ Esri ให้มา
  จึงต้อง **ถ่ายเองหรือซื้อ dataset** และมีค่าใช้จ่าย ArcGIS org + storage เพิ่ม
- **widget ถูก deprecate ตั้งแต่ 5.0** — ตาม `.d.ts` ของ `OrientedImageryViewer`:
  *"@deprecated since version 5.0. Use the Oriented Imagery Viewer component instead"*
  ตัวที่ Esri แนะนำคือ web component `arcgis-oriented-imagery-viewer` ซึ่งอยู่ในแพ็กเกจ
  `@arcgis/map-components` (**ยังไม่ได้ติดตั้งในโปรเจกต์นี้** — present มีแค่ `@arcgis/core`)
- **ประสบการณ์ไม่เหมือน Google** — คลิกจุด → ได้ "ภาพที่ดีที่สุด" สำหรับจุดนั้น + footprint
  บนแผนที่ ไม่ใช่การเดินหน้า/ถอยหลังตามถนนอัตโนมัติ; การเลื่อนต่อเนื่องต้องพึ่ง
  `sequenceOrderFields` และ UI ที่เราเขียนเอง
- **ผูกกับ ArcGIS เจ้าเดียว** — ถ้าใช้ทางนี้ ฟีเจอร์จะหายทันทีเมื่อสลับ `VITE_MAP_PROVIDER`
  ไป MapTiler/Longdo (ดูหัวข้อ "ผลต่อสถาปัตยกรรม" ด้านล่าง)
- ทางเลือกเสริม: `SceneView` + `IntegratedMeshLayer` (3D mesh จากโดรน) ให้ภาพระดับถนนแบบ 3D
  แต่ต้องมีข้อมูล mesh และหนักกว่าในทุกด้าน

### เอกสารอ้างอิง

- [OrientedImageryLayer](https://developers.arcgis.com/javascript/latest/references/core/layers/OrientedImageryLayer/)
- [OrientedImageryViewer](https://developers.arcgis.com/javascript/latest/references/core/widgets/OrientedImageryViewer/)

---

## 2) MapTiler — ทำได้ แต่ต้องต่อ viewer เอง

### สิ่งที่ตรวจสอบ

ไล่รายการบริการทั้งหมดจาก documentation index ของ MapTiler (`docs.maptiler.com/llms.txt`):

Maps API, Static maps API, Tiles API, Data API, Images API, Geocoding API, Routing API,
Geolocation API, Coordinates API, Elevation API, Weather API, Admin/Upload API

→ **ไม่มีบริการ street-level imagery และไม่มี 360° panorama service**

ไล่รายการ examples ของ SDK JS ทั้งหมด (`docs.maptiler.com/sdk-js/examples`)
→ **ไม่มีตัวอย่าง 360/panorama เลย** ตัวที่ชื่อใกล้ที่สุดคือ:

| ฟีเจอร์ที่มี | คืออะไร | ใช้แทน Street View ได้ไหม |
| --- | --- | --- |
| `ImageViewer` (`sdk-js/api/image-viewer`) | แสดง **ภาพ tiled ที่ไม่ geo-reference** (แปลนชั้น, แผนที่ภาพวาด) | ❌ ไม่ใช่ 360° |
| AR control | AR บนมือถือผ่านกล้องผู้ใช้ | ❌ คนละ use case |
| 3D models (`3d-js`), Globe, 3D terrain | โมเดล glTF / ภูมิประเทศ 3D | ❌ ไม่ใช่ภาพถ่ายจริง |
| GeoSplats | 3D photorealistic (gaussian splat) จากภาพโดรน | ⚠️ ดู "หน้างาน" ได้ แต่ไม่ใช่ street view ต่อเนื่อง |

### วิธีทำจริงบน MapTiler (และ MapLibre)

1. ใช้ viewer 360° จากไลบรารีแยก เช่น `@photo-sphere-viewer/core` หรือ `three.js`
2. วางเป็น modal/panel ซ้อนบนแผนที่ MapLibre ที่มีอยู่ (`MapTilerAddressMap`)
3. sync พิกัด + heading ระหว่าง viewer กับแผนที่ **ต้องเขียนเอง** เพราะ plugin แผนที่ของ
   Photo Sphere Viewer (`PlanPlugin`) รองรับเฉพาะ **Leaflet**
   ([Plan plugin](https://photo-sphere-viewer.js.org/plugins/plan.html)) ไม่ใช่ MapLibre;
   ส่วน `MapPlugin` เป็นแผนที่แบบ "รูปภาพ" ไม่ใช่แผนที่ภูมิศาสตร์
4. ถ้าต้องการข้อมูล street-level ที่คนอื่นเก็บไว้ ใช้ [MapillaryJS](https://mapillary-js.github.io/mapillary-js/)
   วางคู่กับแผนที่ MapTiler ได้ — แต่ coverage ในไทยบางและมีเงื่อนไข license (CC BY-SA)

---

## 3) LongdoMap — ทำไม่ได้ในตัว และไม่มีแววจะมี

### สิ่งที่ตรวจสอบ

- **API reference** (`api.longdo.com/map/doc/ref.php`) — รายการ class ทั้งหมด: `Map`, `Layer`
  (`LayerType`, `MergeLayer`, `Layers`, `Projections`, `Filter`), `Marker`/`Popup`/`Geometry`,
  `Route`, `Search`, `Tag`, `Ui` (รวม `FloorSelector` สำหรับ indoor), `Util`
  → **ไม่มี class ใดเกี่ยวกับ panorama / street view / 360 เลย**
- **`LayerOptions.type`** รองรับ Longdo, WMS, WMTS (KVP/RESTful), TMS, Custom
  (เขียน URL รูปเองได้ผ่าน `delegate url`/`defer`) และ `ExternalOptions` (`googleQuery`,
  `mapboxKey`) → ทั้งหมดคือ **tile ภาพแผนที่** ไม่ใช่ viewer 360°
- **หน้าผลิตภัณฑ์** (`map.longdo.com/products`, `/products/api`): Map API2 (raster tiles),
  Map API3 (vector tiles + "การแสดง 3D", cluster, heatmap), Place, Route, DaaS,
  Longdo Box (on-prem map server) → **ไม่มี imagery product**
- **demo list** (`api.longdo.com/map/doc/`) — ไม่มี demo street view

### วิธีทำจริงบน Longdo

สถานะเดียวกับ MapTiler: viewer 360° เป็นของเรา แล้วใช้ event ของ Longdo เป็นตัวสั่งเปิด
(`map.click`, `overlayClick`) — ข้อควรระวังคือ Longdo ถูกโหลดเป็น global script
(`window.longdo`, key อยู่ใน script URL ตาม [longdoSetup.ts](../src/cms/components/case/createCase/map/longdo/longdoSetup.ts))
จึงควรผูก event ผ่าน wrapper ที่มีอยู่แล้ว ไม่แตะ global ตรง ๆ จาก component ใหม่

---

## 4) ประเด็นตัดสินใจที่สำคัญ

### 4.1 Google Street View ใช้ผ่าน 3 เจ้านี้ไม่ได้

Google Street View เป็นผลิตภัณฑ์แยกของ Google Maps Platform (key + billing + ข้อกำหนดการ
แสดงผลของ Google เอง) ไม่ใช่ tile layer ที่เอาไปวางบน ArcGIS/MapTiler/Longdo ได้
ถ้าอยากได้ street view ครอบคลุมกรุงเทพฯ โดยไม่ต้องถ่ายเอง ต้องแลกด้วยการมี **หน้าแผนที่ Google
แยกต่างหาก** (หรือยอมเปลี่ยน base map ทั้งหน้า) — ควรให้ legal ตรวจข้อกำหนดก่อนเสมอ

### 4.2 ภาพ 360° ที่มีให้ใช้ฟรีในไทยมีน้อย

- **Mapillary** — viewer พร้อมใช้ (MapillaryJS), license CC BY-SA, coverage ในไทยเป็นแบบ
  อาสาสมัคร (หนาแน่นเฉพาะบางพื้นที่)
- **KartaView** — แนวเดียวกัน coverage ยิ่งบางกว่า

ต้องเช็ค coverage จริงในพื้นที่ให้บริการก่อนใช้เป็น business case

### 4.3 PDPA — ต้องตัดสินก่อนไม่ใช่หลัง

ระบบนี้เป็น contact center ที่จัดการ PII อยู่แล้ว (`src/core/security/piiFields.ts`) และภาพ
street view มีใบหน้า บ้านเรือน ป้ายทะเบียน โดยธรรมชาติ ต้องมี:
- นโยบาย blur ใบหน้า/ป้ายทะเบียน (ควรทำที่ต้นทางก่อน upload ถ้าถ่ายเอง)
- ฐานทางกฎหมายและขอบเขตการเข้าถึง (ใครดูได้, เก็บนานแค่ไหน, ลบเมื่อไร)
- บันทึกใน audit log แบบเดียวกับที่ทำกับ PII ฟิลด์อื่น

### 4.4 ภาระทางเทคนิคและต้นทุน

| หัวข้อ | ผลกระทบ |
| --- | --- |
| ขนาดไฟล์ | equirect 8K ประมาณ 5–15 MB/จุด → 100 จุด = ครึ่ง GB ถึง 1.5 GB |
| การแสดงผล | ควรทำเป็น **equirectangular tiles** (Photo Sphere Viewer รองรับ) ไม่ใช่โหลดภาพเดียวก้อนใหญ่ |
| Hosting | เก็บนอก bundle (S3/MinIO + CDN) — แนวเดียวกับที่ `vite.config.ts` แยก chunk ของ ArcGIS/MapLibre ไว้แล้ว |
| ArcGIS route | เพิ่มค่า ArcGIS org + storage + ภาระเตรียม oriented imagery dataset (metadata กล้องครบทุกจุด) |
| Self-host route | จ่ายแค่ storage + CDN แต่ต้องสร้าง tooling สำหรับ ingest/metadata เอง |

### 4.5 ผลต่อสถาปัตยกรรม provider switch

โปรเจกต์นี้ออกแบบให้สลับผู้ให้บริการแผนที่ได้ผ่าน `VITE_MAP_PROVIDER` โดยแยกโฟลเดอร์
`map/{arcgis,maptiler,longdo}*` ชัดเจน

- ถ้าเลือกใช้ **ArcGIS Oriented Imagery** ฟีเจอร์จะผูกกับ ArcGIS เจ้าเดียว → สลับ provider
  แล้วฟีเจอร์หาย (ผิดเจตนาของสถาปัตยกรรมเดิม)
- ทางที่ปลอดภัยกว่า: ทำ `PanoramaViewer` เป็น **shared component นอกโฟลเดอร์ provider**
  แล้วให้แต่ละ provider ส่งเข้ามาแค่ "พิกัด/จุดที่ผู้ใช้คลิก" — ใช้ได้ทั้ง 3 เจ้าเท่ากัน

---

## 5) ทางเลือกที่แนะนำ (พร้อมต้นทุนคร่าว ๆ)

| ทางเลือก | ได้อะไร | ต้นทุน/แรงงาน | เหมาะกับ |
| --- | --- | --- | --- |
| **A. Self-hosted 360° + Photo Sphere Viewer** | ภาพหน้างาน 360° ของจุดที่เราสนใจ ใช้ได้ทุก provider | ต่ำ–กลาง (ถ่ายภาพ + viewer + storage) | เคส "ดูภาพจุดเกิดเหตุ/ทรัพย์สิน/จุดติดตั้ง" |
| **B. ArcGIS Oriented Imagery** | query ภาพตามพื้นที่, จัดการหลายพันจุดในระบบ GIS | สูง (dataset + ArcGIS org + component ใหม่) และผูกกับ ArcGIS | องค์กรที่ใช้ ArcGIS เป็นระบบหลักอยู่แล้ว |
| **C. Mapillary / KartaView** | street-level ที่คนอื่นเก็บไว้ ไม่ต้องถ่ายเอง | ต่ำ แต่ coverage ไทยบาง + license CC BY-SA | ต้องการ "ถนนสายหลักในเมือง" แบบประหยัด |
| **D. Google Street View** | coverage ดีที่สุดในไทย | ต้องมีหน้าแผนที่ Google แยก + ข้อกำหนดของ Google | ต้องการประสบการณ์เทียบเท่า Google จริง ๆ |

**ข้อเสนอแนะ:** เริ่มที่ **ทางเลือก A** — ทำ `PanoramaViewer` เป็น shared component ใช้
`@photo-sphere-viewer/core` (หรือ `three.js`) วางเป็น modal/panel ซ้อนบนแผนที่ของผู้ให้บริการ
เจ้าปัจจุบัน แล้วใช้ event ของแผนที่ (ArcGIS `view.on("click")`, MapLibre `map.on("click")`,
Longdo `map.Event.bind("click")`) เป็นตัวส่งพิกัดเข้ามา **ไม่ต้องรอ vendor** และไม่ผูกกับเจ้าใดเจ้าหนึ่ง
ถ้าภายหลังธุรกิจต้องการ GIS-grade (ทางเลือก B) ค่อยย้าย viewer ไปใช้ oriented imagery ของ ArcGIS
เป็น "โหมดเสริม" ที่เปิดเฉพาะเมื่อ provider เป็น ArcGIS

---

## 6) โครงสร้างที่เสนอ (ยังไม่ implement)

```
src/cms/components/case/createCase/map/
  panorama/                     ← ของกลาง ไม่ขึ้นกับ provider
    PanoramaViewer.tsx          ← ห่อ photo-sphere-viewer (lazy load)
    panoramaTypes.ts            ← PanoramaPoint { id, lon, lat, heading, capturedAt, url }
    usePanoramaPoints.ts        ← ดึงรายการจุดภาพ (RTK Query endpoint ใหม่)
    panoramaBlurNotice.ts       ← ข้อความ PDPA/blur ที่ต้องแสดงคู่ภาพ
  {arcgis,maptiler,longdo}*/    ← แต่ละเจ้าส่งแค่ "คลิกที่พิกัด X" เข้า PanoramaViewer
```

หมายเหตุ: `maplibre-gl` ในโปรเจกต์นี้ถูกกันไม่ให้เข้า eager bundle และ worker ถูก pin URL ไว้แล้ว
(`setWorkerUrl`) — viewer 360° ควรทำแบบเดียวกัน คือ `React.lazy` + dynamic import เพื่อไม่ให้
คนที่ใช้ ArcGIS/Longdo ต้องโหลด chunk ของ panorama

---

## 7) สิ่งที่ยังไม่ยืนยัน (ต้องถาม vendor / ทีมก่อนตัดสินใจ)

1. **ราคา ArcGIS Oriented Imagery** — ค่า storage/transaction ของ oriented imagery dataset
   ใน org ที่ใช้อยู่ (ต้องถามตัวแทน Esri หรือดู quote)
2. **Roadmap ของ Longdo** — ไม่มีข้อมูลสาธารณะว่าาจะมี street view/panorama ในอนาคต
   (API reference และหน้าผลิตภัณฑ์ปัจจุบันไม่มี) → ถ้าธุรกิจต้องการ ต้องถามทีมขายโดยตรง
3. **Coverage จริงของ Mapillary ในพื้นที่ให้บริการ** — ต้องเช็คบนแผนที่ coverage ก่อนใช้
   เป็น business case
4. **นโยบาย PDPA/blur** — ต้องอนุมัติจาก security/legal ก่อนเปิดให้ agent ดูภาพจริง
5. **ข้อกำหนดการแสดงผลของ Google Street View** — ถ้าจะพิจารณาทางเลือก D ต้องให้ legal
   ตรวจ ToS ว่าใช้ร่วมกับแผนที่ที่ไม่ใช่ Google ได้หรือไม่

---

## 8) ดัชนีหลักฐาน (ตรวจอะไร มาจากไหน)

| ข้ออ้าง | หลักฐาน | วิธีตรวจ |
| --- | --- | --- |
| ArcGIS รองรับ 360° | `OrientedImageryType` มี `"360"`, `"terrestrial-360-video"` | อ่าน `node_modules/@arcgis/core/layers/orientedImagery/types.d.ts` |
| ArcGIS มี viewer ในตัว | `widgets/OrientedImageryViewer.js` + `.d.ts` | `Test-Path` / อ่าน `.d.ts` |
| ArcGIS viewer deprecate 5.0 | ข้อความ `@deprecated since version 5.0` ใน `.d.ts` | อ่าน class doc |
| ArcGIS ต้องใช้ dataset ของเรา | `OrientedImageryLayerProperties extends FeatureLayerProperties` + สร้างจาก `url`/`portalItem` | อ่าน class doc |
| MapTiler ไม่มี street view | ไม่มีใน docs index และ examples index | ไล่ `docs.maptiler.com/llms.txt`, `sdk-js/examples` |
| Longdo ไม่มี panorama | ไม่มี class ใน `ref.php`, ไม่มีใน demo list, ไม่มีใน product page | ไล่ `api.longdo.com/map/doc/ref.php`, `map.longdo.com/products/api` |
| โปรเจกต์ยังไม่มีโค้ด panorama | grep `street.?view|panorama|equirect` ใน `src/` | เจอแต่ `360` ที่เป็น pixel/วินาที/องศา ไม่เกี่ยวกับ panorama |

**ข้อจำกัดของงานวิจัยนี้:** ไม่ได้ทดสอบด้วยการรันจริง (ไม่มี API key ของ oriented imagery
หรือภาพ 360° ตัวอย่าง), ไม่ได้ติดต่อฝ่ายขาย Longdo/Esri — ข้อสรุปทั้งหมดมาจากเอกสารสาธารณะ
และ type definition ของ SDK ที่ติดตั้งอยู่จริง
