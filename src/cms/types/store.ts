// src/cms/types/store.ts
import type { BaseEntity } from "@/core/types";

/**
 * The four values `STORE_FORMATS` offers in `@/cms/mocks/storeLookups`. Written out
 * rather than derived because that list is typed `LookupOption[]` (`value: string`),
 * so deriving would collapse the union back to `string`.
 */
export type StoreFormat = "Hypermarket" | "Supermarket" | "Mini Supermarket" | "CPFM";

/**
 * The Lotus's store attributes the CRM Store screen knows beyond the four legacy
 * fields. Every one is optional, for two separate reasons:
 *
 * 1. `useReadStoreQuery` is shared with six other screens that build or read a
 *    `Store` (ProductView, ProductStock, InventoryView, InventoryStock, StockModal,
 *    StockInBarcodeForm, __InventoryRequestView), so a required field fails `tsc -b`
 *    at every one of them.
 * 2. A record saved before this feature exists has none of them, and the BFF does
 *    not serve them yet - see `STORE_WRITE_MODE` in `@/cms/utils/storeAttributeContract`.
 *
 * `countryId`/`provId`/`distId` are the raw Area ids, not the packed
 * `${countryId}|${provId}|${distId}` key `StoreDistrictOption.value` carries - the
 * form unpacks an option and writes the three ids here.
 */
export interface StoreAttributeFields {
  countryId?: string;
  provId?: string;
  distId?: string;
  storeFormat?: StoreFormat;
  storeCode?: string;
  rmsCode?: string;
  /**
   * The customer's own location code (the roster's "Location Code" column, e.g. "TH15000001").
   *
   * Distinct from `storeCode` (the 4-digit store number) and from the three Area ids: the source
   * roster keeps all three apart, so this is its own field rather than a rename of one of them.
   * Added when CreateStore began accepting the new payload - see `StoreCreateInput`.
   */
  locationCode?: string;
  address?: string;
  /** Loop Email, TO half: the store's own mailbox. One address, not a list. */
  storeEmail?: string;
  /**
   * Loop Email, CC half. Every CC field follows the customer's own format: a `;`-separated
   * list of addresses ("a@x.co.th; b@x.co.th"), kept as ONE string on purpose - see
   * `@/cms/utils/storeEmailList`. Storing it as `string[]` would need array support in the
   * write-payload whitelist and in the district/payload round trip for no gain, because the
   * transport format is what the business reads and writes anyway.
   */
  agmEmails?: string;
  gpmEmails?: string;
  sfcEmails?: string;
  operationHoEmails?: string;
  storeTel?: string;
  tel2?: string;
  storeManagerName?: string;
  storeManagerTel?: string;
  goLiveDate?: string;
  openTime?: string;
  closeTime?: string;
  is24Hours?: boolean;
  /** `null`, never `0`/`NaN`, when the source row says "TBC" - see `parseCoordinate`. */
  latitude?: number | null;
  /** `null`, never `0`/`NaN`, when the source row says "TBC" - see `parseCoordinate`. */
  longitude?: number | null;
  remark?: string;
}

/**
 * Store attribution fields that the Store list returns for the Case form's
 * Service Center preview. Read-only by design: these are on `Store` only, NOT
 * on `StoreAttributeFields`, because they are not part of the store write
 * payload contract (`STORE_ATTRIBUTE_KEYS` joins to `StoreAttributeFields` in
 * both directions).
 */
export interface StorePreviewReadFields {
  agmZone?: string;
  agmNo?: string;
  agmName?: string;
  agmMail?: string;
  sfcAssignment?: string;
  sfc?: string;
  sfcMail?: string;
  sfcTel?: string;
}

export interface Store extends BaseEntity, StoreAttributeFields, StorePreviewReadFields {
  active: boolean;
  discount: number;
  en: string;
  id: string;
  orgId: string;
  storeId: string;
  th: string;
}

/**
 * The body both write endpoints accept. Create and update send the identical shape -
 * the GraphQL mapping types both as `StoreInput!` - so the two names below are kept
 * only because call sites import them separately.
 *
 * NOTE (2026-12-03): this is now the UPDATE shape only. CreateStore's `StoreInput` gained the
 * customer's own field names (`format`, `email`, `goDate`, ...), so a create is built by
 * `toStoreCreateInput` instead - see `StoreCreateInput`. UpdateStore has not been confirmed by the
 * backend yet, so its body deliberately stays exactly what it is here.
 */
export interface StoreWriteData extends StoreAttributeFields {
  active: boolean;
  discount: number;
  en: string;
  th: string;
}

export type StoreCreateData = StoreWriteData;

export type StoreUpdateData = StoreWriteData;

/**
 * The CREATE body, in the BFF's own vocabulary.
 *
 * Verified against the live schema (GraphQL introspection of `StoreInput`,
 * `cc-bff-stg.one-sky.ai`, 2026-12-03) and against the customer's sample request in
 * `src/cms/mocks/storeCURL.sh`. The names differ from `StoreAttributeFields` on purpose - the
 * backend is the contract here, and the form's own model is not:
 *
 * | form field        | wire field    | note                                        |
 * |-------------------|---------------|---------------------------------------------|
 * | `storeFormat`     | `format`      |                                             |
 * | `storeEmail`      | `email`       |                                             |
 * | `agmEmails`       | `agmMail`     | sent as the stored `;`-separated list        |
 * | `gpmEmails`       | `gpmMail`     |                                             |
 * | `sfcEmails`       | `sfcMail`     |                                             |
 * | `operationHoEmails` | `ohoMail`   | agreed with the backend 2026-12-03, who are ADDING it to `StoreInput` |
 * | `storeManagerName`| `storeMgrName`|                                             |
 * | `storeManagerTel` | `storeMgrTel` |                                             |
 * | `goLiveDate`      | `goDate`      | formatted `Friday, October 28, 1994`         |
 * | `openTime`+`closeTime`+`is24Hours` | `openTime` | one range string          |
 * | `latitude`+`longitude` | `latLong` | one `"lat,lng"` string                    |
 * | `countryId`/`provId`/`distId` | same names | the Area codes, as the form holds them |
 * | `locationCode`    | `locationCode`|                                             |
 *
 * Deliberately ABSENT, because `StoreInput` has no field for them: `storeCode` (the backend
 * GENERATES it, confirmed 2026-12-03 - the form only displays it), `rmsCode`, `is24Hours`, and the
 * separate `openTime`/`closeTime`/`latitude`/`longitude` (the last two travel folded into
 * `openTime`/`latLong`).
 *
 * Also absent: the optional `StoreInput` fields the form does not collect (`agmZone`, `rd`, `agmNo`,
 * `agmName`, `gpm`, `sfcAssignment`, `sfc`, `sfcTel`, `zone`). They are sent by the customer's
 * import from their roster CSV; this screen has no source for them, and inventing one would write
 * a value nobody entered.
 */
export interface StoreCreateInput {
  active: boolean;
  en: string;
  th: string;
  discount: number;
  locationCode?: string;
  countryId?: string;
  provId?: string;
  distId?: string;
  format?: string;
  email?: string;
  agmMail?: string;
  gpmMail?: string;
  sfcMail?: string;
  /**
   * The Loop Email operation-HO CC list.
   *
   * NOT on the live `StoreInput` yet: the backend agreed to add `ohoMail` on 2026-12-03, and the
   * team's decision is that the frontend sends it already. Until their deploy lands, a create
   * carrying a non-empty value is rejected with
   * `Field "ohoMail" is not defined by type "StoreInput"` - the payload is correct, the schema is
   * behind. It is omitted entirely while the form's field is empty, so a create without that CC
   * list keeps working in the meantime.
   */
  ohoMail?: string;
  storeMgrName?: string;
  storeMgrTel?: string;
  goDate?: string;
  openTime?: string;
  address?: string;
  storeTel?: string;
  tel2?: string;
  latLong?: string;
  remark?: string;
}

export interface StoreQueryParams {
  start: number;
  length: number;
  // View's search box writes `search` straight into the query object it hands back, and the
  // shared ListDataInput! already carries the field (/brand filters through it the same way).
  search?: string;
  active?: boolean;
  orderBy?: string;
  direction?: string;
  /** Area triad filters exposed by the BFF's ListDataInput (verified via introspection 2026-12-24). */
  countryId?: string;
  provId?: string;
  distId?: string;
}

/**
 * What the bulk-import mutation sends.
 *
 * A `File` rather than a form-encoded string: the transport is multipart on both
 * paths, and the field name (`file`, per `ImportStoreInput`) is owned by
 * @/cms/utils/storeImportContract, not by this type.
 */
export interface StoreImportFilePayload {
  file: File;
}
