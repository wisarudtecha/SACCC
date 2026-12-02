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

export interface Store extends BaseEntity, StoreAttributeFields {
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
 */
export interface StoreWriteData extends StoreAttributeFields {
  active: boolean;
  discount: number;
  en: string;
  th: string;
}

export type StoreCreateData = StoreWriteData;

export type StoreUpdateData = StoreWriteData;

export interface StoreQueryParams {
  start: number;
  length: number;
  // View's search box writes `search` straight into the query object it hands back, and the
  // shared ListDataInput! already carries the field (/brand filters through it the same way).
  search?: string;
  active?: boolean;
  orderBy?: string;
  direction?: string;
}
