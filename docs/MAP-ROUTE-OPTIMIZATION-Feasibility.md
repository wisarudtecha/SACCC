# Route Optimization (หาเส้นทางที่ดีที่สุดหลายจุด) — Feasibility ของผู้ให้บริการแผนที่ 3 เจ้า

**วันที่ตรวจสอบ:** 2026-11-27
**สถานะ:** งานวิจัย (ยังไม่มีการ implement)
**คำถามที่ตอบ:** ArcGIS, MapTiler และ LongdoMap ซึ่งเป็นผู้ให้บริการแผนที่ที่โปรเจกต์นี้สลับใช้ได้
(`VITE_MAP_PROVIDER`) สามารถทำ **Route Optimization** คือการ "จัดลำดับจุดแวะหลายจุดให้ได้เส้นทางที่ดีที่สุด"
ได้หรือไม่

---

## สรุปผู้บริหาร (TL;DR)

| ผู้ให้บริการ | Route Optimization | ความสามารถจริง |
| --- | --- | --- |
| **ArcGIS (Esri)** | ✅ **ทำได้ครบ** | `/Route_World/solve` เปิด `findBestSequence=true` → จัดลำดับ stop ให้ (TSP) พร้อม `preserveFirstStop`/`preserveLastStop`/`useTimeWindows` และมี VRP service แยกสำหรับหลายคัน/หลายเงื่อนไขบังคับ |
| **MapTiler** | ⚠️ **ได้แค่หลายจุดแบบลำดับตายตัว** | Routing API v1 (`/routing/v1/directions`) รับ intermediate waypoints แต่ **ไม่มีพารามิเตอร์จัดลำดับจุดเลย** — เรียงตามที่ส่งไปเท่านั้น |
| **LongdoMap** | ❌ **ไม่มี** | Route Web Service เป็น point-to-point (`flon/flat` → `tlon/tlat`, `maxresult` ≤ 8 คือทางเลือกหลายเส้น ไม่ใช่หลายจุด) ส่วน SDK v3 ใส่จุดแวะหลายจุดได้ผ่าน `map.Route.add()` แต่ **ลำดับตายตัวตามที่เพิ่มเข้าไป** |

**ข้อสรุป:** ถ้าต้องการ "หาเส้นทางที่ดีที่สุดสำหรับหลายจุด" จริง ๆ **ArcGIS เป็นเจ้าเดียวที่ให้บริการสำเร็จรูป**
ส่วน MapTiler และ LongdoMap ทำได้แค่ "ลากเส้นผ่านหลายจุดตามลำดับที่เรากำหนด" ซึ่งย้ายภาระ
การจัดลำดับ (TSP/VRP) มาเป็นของเราทั้งก้อน

---

## กรอบการวิเคราะห์: "Route Optimization" มี 3 ระดับที่ต่างกันมาก

คำว่า "หาเส้นทางหลายจุด" ในโจทย์ธุรกิจมักปนกัน 3 ระดับ ซึ่งผู้ให้บริการแต่ละรายให้บริการไม่เท่ากัน:

1. **Fixed multi-stop routing** — รู้ลำดับจุดแล้ว (A → B → C → D) แค่ต้องการระยะทาง/เวลา/เส้นทาง
   ทั้งหมด ระดับนี้ทุกเจ้าในโปรเจกต์ทำได้ (Longdo ผ่าน SDK, MapTiler ผ่าน waypoints, ArcGIS ผ่าน `stops` หลายจุด)
2. **Stop optimization / TSP** — ยังไม่รู้ลำดับ ต้องการให้ engine จัดลำดับ **จุดแวะ** ให้สั้น/เร็วที่สุด
   โดยที่จุดเริ่ม–จุดจบมักถูกล็อกไว้ (ออกจากคลัง → กลับคลัง)
3. **Fleet routing / VRP** — หลายคัน หลายเงื่อนไข: capacity, time window, พักเที่ยง, pickup-delivery pairing,
   เขตพื้นที่รับผิดชอบ ฯลฯ

ผลการประเมินด้านล่างแยกสามระดับนี้ตลอด เพราะ "ทำได้" ของแต่ละเจ้าอยู่คนละชั้น

---

## 1) ArcGIS (Esri) — ทำได้ครบทั้ง TSP และ VRP

### 1.1 Stop optimization อยู่บน Route service ปกติ ไม่ต้องใช้บริการเพิ่ม

เอกสาร [`/solve` ของ ArcGIS Routing service](https://developers.arcgis.com/rest/routing/route-service-direct/) ระบุไว้ชัดว่า:

> "If you have more than two stops to visit, the best route can be determined for the fixed order of
> locations you specify. This is called a **simple route**. Alternatively, the Route request can determine
> the best sequence in which to visit the locations (**the traveling salesman problem**). This is called an
> **optimized route**."

พารามิเตอร์ที่เกี่ยวข้อง (คัดจากตาราง parameter reference เดียวกัน):

| พารามิเตอร์ | ค่า default | หน้าที่ |
| --- | --- | --- |
| `findBestSequence` | `false` | **สลับลำดับ stop** เพื่อหา route ที่ optimize แล้ว |
| `preserveFirstStop` | `true` | ล็อกจุดแรกไว้ (ใช้เมื่อ `findBestSequence=true`) |
| `preserveLastStop` | `true` | ล็อกจุดสุดท้ายไว้ (เช่น กลับเข้าคลัง) |
| `useTimeWindows` | `false` | ให้ engine เคารพหน้าต่างเวลาของแต่ละ stop |
| `startTime` + `startTimeIsUTC` | — | คิด traffic ตามเวลาออกเดินทาง |
| `returnStops` | `false` | คืน stop ที่ถูกจัดลำดับใหม่ (จำเป็นถ้า UI ต้องแสดงลำดับใหม่) |

### 1.2 ยืนยันจาก SDK ที่ติดตั้งจริงในโปรเจกต์ (ไม่ใช่จากบล็อก)

`@arcgis/core` **5.1.14** มี property พวกนี้อยู่ใน `RouteParameters` ครบแล้ว:

```
node_modules/.pnpm/@arcgis+core@5.1.14/node_modules/@arcgis/core/rest/support/RouteParameters.d.ts
  → findBestSequence, preserveFirstStop, preserveLastStop, useTimeWindows
```

นัยสำคัญ: **การทำ TSP บน provider นี้ไม่ต้องเพิ่ม dependency ใหม่เลย** — โค้ดปัจจุบันที่
`src/cms/components/case/createCase/map/services/arcgisRoute.ts` สร้าง `RouteParameters` อยู่แล้ว
เพียงส่ง `stops` มากกว่า 2 จุด + เปิด `findBestSequence`

### 1.3 Fleet routing (VRP) เป็นบริการคนละตัว

endpoint: `https://logistics.arcgis.com/arcgis/rest/services/World/VehicleRoutingProblemSync/GPServer/EditVehicleRoutingProblem/execute`
— ดู [`/EditVehicleRoutingProblem`](https://developers.arcgis.com/rest/routing/vrp-service-direct/)

รองรับ: หลาย route (หลายคัน), `orders`, `depots`, capacity ของรถ, time windows, `breaks` (พักคนขับ),
`order_pairs` (pickup–delivery ต้องคันเดียวกัน), `route_zones` (เขตพื้นที่), `route_renewals` (จุดเติมของกลางทาง)

ข้อจำกัดที่เอกสารระบุ: **การจัดลำดับ orders ใช้ static travel time เสมอ** แม้ travel mode จะเป็นแบบ dynamic traffic
(แต่ตอน generate directions ใช้ dynamic speed) — สำคัญถ้าธุรกิจคาดหวัง ETA ที่แม่นตาม traffic

### 1.4 ต้นทุน — จุดที่ต้องของอนุมัติก่อน

จาก[ตาราง pricing ของ ArcGIS Routing service](https://developers.arcgis.com/rest/routing/) Esri แยก price category ไว้ต่างหาก:

| Price category | ArcGIS Location Platform | ArcGIS Online |
| --- | --- | --- |
| Routes | 20K ฟรี แล้ว $0.5 / 1,000 | 5 credits / 1,000 |
| **Routes (stop-optimized)** | **$50 / 1,000** | **500 credits / 1,000** |
| Fleet routes (VRP) | $100 / 1,000 | 1,000 credits / 1,000 |
| Travel cost matrix | $0.05 / 1,000 OD pairs | 0.5 credits / 1,000 |

ตัวเลขที่ต้องสื่อสารให้ชัด: **การเปิด `findBestSequence` แพงกว่าการเรียก route ปกติ ~100 เท่า**
ไม่ใช่ของแถม และการเรียกซ้ำบ่อย ๆ (เช่น re-optimize ทุกครั้งที่ผู้ใช้ลากหมุด) จะกิน quota เร็วมาก

---

## 2) MapTiler — มี Routing API แล้ว แต่ไม่มี optimization

> หมายเหตุสำคัญ: คอมเมนต์ในโค้ดปัจจุบันระบุว่า *"MapTiler has no routing API of its own"*
> ซึ่ง **ล้าสมัยแล้ว** — ปัจจุบัน MapTiler มี Routing API ของตัวเอง (ดูหัวข้อ 2.2)

### 2.1 สิ่งที่ MapTiler Routing API ทำได้

อ้างจาก [MapTiler Routing and directions API](https://docs.maptiler.com/cloud/api/routing/) (`POST/GET /routing/v1/directions`):

- ✅ **Multi-point routing** — "Add intermediate waypoints to define complex routes"
- ✅ Time-aware routing (`departureTime` / `arrivalTime`), dynamic avoidances (toll/highway/ferry/polygon),
  truck restrictions (น้ำหนัก/สูง/ยาว/axle load/hazmat), alternates ≤ 3, ภาษาคำบรรยาย 25+ ภาษา
- ❌ **ไม่มีพารามิเตอร์จัดลำดับจุด** — รายการ feature ทั้งหมดของ API ไม่มีคำว่า optimize/sequence/reorder
  ลำดับ waypoint คือลำดับที่ผู้เรียกส่งเข้าไป
- ข้อจำกัดปลีกย่อย: `alternates` **ไม่ถูกสร้างเมื่อ request มีมากกว่า 2 locations**; GET endpoint
  ไม่รองรับ `avoidLocations`, `heading`, `waypoint` (ต้องใช้ POST)

### 2.2 แต่โปรเจกต์นี้ยิง ORS ไม่ใช่ MapTiler — และ ORS **มี** optimization

โหมด `maptiler` ในโปรเจกต์นี้เรียก **OpenRouteService** ตรง ๆ
(ดู `src/cms/components/case/createCase/map/services/maptilerRoute.ts` → `api.openrouteservice.org/v2/directions/...`)

ORS มี endpoint สำหรับ VRP โดยเฉพาะ:

```
POST https://api.openrouteservice.org/v2/optimization
```

เป็น instance ของ **VROOM** (open-source VRP engine เขียน C++20) รับ `vehicles[]` + `jobs[]`
พร้อม capacity, time windows, skills แล้วคืนลำดับจุดที่ optimize ให้ —
ดู [ORS Optimization Service](https://giscience.github.io/openrouteservice/api-reference/endpoints/optimization/)

**ข้อควรระวังที่เอกสาร ORS ระบุชัด:**

> "This endpoint is not part of openrouteservice, but of our public API. It is **not** available when
> running an own instance of openrouteservice."

แปลว่า: ถ้าอนาคตตัดสินใจ self-host ORS เพื่อลดค่าใช้จ่าย **ความสามารถ optimization จะหายไปทันที**
เหลือแค่ directions/matrix/isochrones

---

## 3) LongdoMap — ไม่มี optimization และไม่มี matrix

### 3.1 Route Web Service เป็น point-to-point อย่างเดียว

อ้างจาก [เอกสาร Route Web Service](https://map.longdo.com/docs/v3/javascript/routing/routing-webservice):

- request รับเฉพาะ `flon, flat` (จุดเริ่ม) → `tlon, tlat` (จุดจบ) เท่านั้น **ไม่มีพารามิเตอร์ waypoint**
- `maxresult` (default 1, **max 8**) คือ "จำนวนเส้นทางที่เป็นไปได้ที่คืนกลับมาในครั้งเดียว" (alternatives)
  **ไม่ใช่** "จำนวนจุดแวะ" — สองอย่างนี้คนละความหมายและมักถูกอ่านผิด
- ผลลัพธ์ให้ turn-by-turn (`guide[]`) + `distance` (เมตร) + `interval` (วินาที) และมี GeoJSON endpoint
  (`/RouteService/geojson/route`) คืน `FeatureCollection` ของช่วงถนน

### 3.2 SDK v3 ใส่จุดแวะหลายจุดได้ แต่ลำดับตายตัว

[เอกสาร `map.Route`](https://map.longdo.com/docs/v3/javascript/routing/routing-api) ระบุวิธีเพิ่มจุดแวะไว้ชัด:

> "เรียก `Route.add()` มากกว่า 2 ครั้งเมื่อเส้นทางต้องผ่านจุดแวะ **ตามลำดับที่กำหนด** ... `Route.add()`
> จะเพิ่มจุดต่อท้ายรายการปลายทางเสมอ ดังนั้นเส้นทางจะ**เรียงตามลำดับที่เพิ่มเข้าไป**"

และระบุเพิ่มว่า `maxresult` ของ web service **ไม่มีเมธอดฝั่ง SDK ที่เทียบเท่า** — `Route` จะคำนวณ
เส้นทางที่ดีที่สุดเพียงเส้นเดียวเสมอ

สรุป: Longdo ทำ "fixed multi-stop" ได้ แต่ไม่จัดลำดับให้

### 3.3 ไม่มี OD cost matrix — ต้นทุนการแก้ TSP เองจึงสูง

ในชุด API ที่ Longdo ประกาศ ไม่มี endpoint ประเภท **travel cost / OD matrix** (เทียบกับ ArcGIS
`OriginDestinationCostMatrix_World` หรือ ORS `/v2/matrix`)

ผลปฏิบัติ: ถ้าจะแก้ TSP เองฝั่ง client โดยใช้ Longdo เป็นแหล่งระยะทาง ต้องยิง request แบบ pairwise
จำนวน `n(n-1)/2` ครั้ง (10 จุด = 45 ครั้ง, 20 จุด = 190 ครั้ง) ซึ่งชนโควตา
"Service transactions" รายเดือนเกือบแน่นอน — และตัวเลขระยะทางที่ได้เป็น road distance ไม่ใช่ matrix
ที่ engine ใช้จริง

---

## 4) ตารางเปรียบเทียบความสามารถ

| ความสามารถ | ArcGIS | MapTiler (Routing API) | LongdoMap |
| --- | --- | --- | --- |
| Fixed multi-stop routing | ✅ `stops` หลายจุด | ✅ `locations` หลายจุด (POST) | ✅ `map.Route.add()` หลายครั้ง |
| **Stop optimization (TSP)** | ✅ `findBestSequence` | ❌ ไม่มีพารามิเตอร์ | ❌ ไม่มี |
| ล็อกจุดเริ่ม/จุดจบตอน optimize | ✅ `preserveFirstStop` / `preserveLastStop` | — | — |
| Time windows | ✅ `useTimeWindows` | ✅ (`arrivalTime`/`departureTime` ระดับ request) | ❌ |
| Fleet / หลายคัน (VRP) | ✅ บริการแยก (`VehicleRoutingProblemSync`) | ⚠️ ผ่าน ORS `/v2/optimization` (VROOM) เท่านั้น | ❌ |
| Travel cost / OD matrix | ✅ `OriginDestinationCostMatrix_World` | ⚠️ ผ่าน ORS `/v2/matrix` | ❌ ไม่มี |
| Traffic-aware ETA | ✅ `startTime` | ✅ `departureTime` | ✅ `mode=t` |
| คืน geometry ของเส้นทาง | ✅ Polyline | ✅ (LineString GeoJSON) | ⚠️ JSON endpoint ไม่คืน geometry (ต้องใช้ `/geojson/route` หรือให้ SDK วาดเอง) |
| ต้นทุนต่อการ optimize | แพงมาก (stop-optimized = 100× route ปกติ) | ฟรี/ตามโควตา plan | ไม่มีให้ใช้ |

---

## 5) ผลกระทบกับโค้ดในโปรเจกต์นี้

### 5.1 Interface ปัจจุบัน fix ไว้ที่ 2 จุด

`RouteService` ใน `src/cms/components/case/createCase/map/services/routeService.ts` ประกาศไว้ว่า:

```ts
solve(from: MapLatLon, to: MapLatLon): Promise<RouteSolution | null>
```

เป็น provider switch ที่ผู้ใช้ปลายทางคือ `useCaseRoute.ts`, `useClusterRouteSummaries.ts`
และ `useOfficerRouteSolves.ts` — ทั้งสามเป็น provider-agnostic จึงต้องแก้ที่ interface ไม่ใช่ที่ caller

### 5.2 สิ่งที่ต้องเปลี่ยนถ้าจะรองรับ optimization

1. ขยาย interface เป็น `solve(stops: MapLatLon[])` หรือเพิ่ม method `optimize(stops, options)`
   **และให้แต่ละ provider ประกาศ capability ของตัวเอง** ไม่ใช่ให้ caller เดา
2. `arcgisRoute.ts` — ส่ง stops หลายจุด + `findBestSequence: true` และอ่าน `returnStops`
   เพื่อคืน **ลำดับใหม่** ให้ UI วาด (`useRouteGraphicsLayer` ต้องรู้ลำดับ)
3. `longdoRoute.ts` — ทำได้แค่ fixed multi-stop (หรือ metrics 2 จุดแบบเดิม) ต้อง degrade
   อย่าง诚实: แจ้งผู้ใช้ว่า "เจ้านี้ไม่จัดลำดับให้" ไม่ใช่คืนผลเงียบ ๆ เหมือนจัดให้แล้ว
4. `maptilerRoute.ts` — ย้ายจาก `/v2/directions` (GeoJSON LineString) ไป `/v2/optimization`
   ซึ่ง **response shape ต่างกันสิ้นเชิง** (`routes[].steps[]` ไม่ใช่ `features[0].geometry.coordinates`)
   และเป็น async job API ไม่ใช่ direct request
5. ผูกกับ `entitlement.gis` ตามกติกาใน `CLAUDE.md` (Route Optimization เป็น paid capability ชัด ๆ
   โดยเฉพาะฝั่ง ArcGIS) — และ **ห้ามผูก enforcement กับ `VITE_SHOW_ENTITLEMENT_UPSELL`**
6. ระวังต้นทุน: `routeService.solve()` ที่มีอยู่มีคอมเมนต์เตือนไว้แล้วว่า "Every call costs quota"
   การ re-optimize ควรเกิดจาก explicit user action เท่านั้น ไม่ใช่ effect/timer

---

## 6) ข้อจำกัดของงานวิจัยชิ้นนี้ / สิ่งที่ยังไม่ได้ยืนยัน

- **จำนวน stop สูงสุดต่อ request ของ ArcGIS Route_World** — เอกสารหน้า `/solve` ถูกตัดก่อนถึงส่วน limit
  ยังไม่ได้ยืนยันตัวเลข (ต้องเช็คก่อนออกแบบ batch ที่มีหลักสิบจุดขึ้นไป)
- **โควตา/ราคาของ ORS optimization** — เอกสาร ORS ไม่ได้ระบุตัวเลขในหน้าที่ตรวจ; ต้องดู plan/pricing
  ปัจจุบันของ ORS ก่อนประเมินต้นทุน
- **ราคา Esri** — ตัวเลข credit ที่อ้างมาจากหน้า pricing ณ วันที่ตรวจ (2026-11-27) เปลี่ยนแปลงได้
  ควรเช็คซ้ำตอนขออนุมัติงบ
- **ยังไม่มีการทดสอบยิง API จริง** — ข้อสรุปทั้งหมดมาจากเอกสารทางการ + type definition ของ SDK
  ที่ติดตั้งในโปรเจกต์

---

## 7) ข้อเสนอแนะเบื้องต้น (ยังไม่ใช่การตัดสินใจ)

- **ต้องการคุณภาพเส้นทางไทย + traffic จริง และมีงบ** → **ArcGIS** (`findBestSequence`) เป็นเจ้าเดียวที่จบในที่เดียว
  ไม่ต้องเพิ่ม dependency และคิด traffic ตาม `startTime` ได้
- **ต้องการคุมต้นทุน/ไม่ผูก vendor** → ใช้ **ORS `/v2/optimization` (VROOM)** เป็น optimization engine
  แล้วเลือก basemap แยกได้ (MapTiler หรือ Longdo) — สอดคล้องกับสถาปัตยกรรมที่โปรเจกต์แยก
  "แผนที่ที่วาด" ออกจาก "engine ที่คำนวณ" อยู่แล้วผ่าน `routeService`
- **Longdo** เหมาะเป็น basemap/geocoder สำหรับประเทศไทย มากกว่าจะเป็น optimizer — ไม่มีทั้ง
  optimization และ matrix

---

## แหล่งอ้างอิง

- ArcGIS `/solve` (Route service, parameter reference): <https://developers.arcgis.com/rest/routing/route-service-direct/>
- ArcGIS Routing service overview + pricing table: <https://developers.arcgis.com/rest/routing/>
- ArcGIS `/EditVehicleRoutingProblem` (VRP): <https://developers.arcgis.com/rest/routing/vrp-service-direct/>
- ArcGIS service request types (direct vs job): <https://developers.arcgis.com/rest/routing/service-requests/>
- MapTiler Routing and directions API: <https://docs.maptiler.com/cloud/api/routing/>
- ORS Optimization Service (VROOM): <https://giscience.github.io/openrouteservice/api-reference/endpoints/optimization/>
- Longdo Route Web Service: <https://map.longdo.com/docs/v3/javascript/routing/routing-webservice>
- Longdo `map.Route` (waypoints, mode/type/restrict): <https://map.longdo.com/docs/v3/javascript/routing/routing-api>
