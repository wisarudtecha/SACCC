// src/cms/utils/storeAttributeContract.ts
/**
 * The one switch that decides whether Lotus's store attributes travel to the BFF, and
 * the one list of the keys they travel as.
 *
 * Why a switch instead of just sending them: the BFF's `StoreInput` accepts only
 * `{active, discount, en, id, th}` (live GraphQL introspection, 2026-12-01, re-checked
 * 2026-12-02), and every
 * environment runs `VITE_USE_GRAPHQL="true"` - there is no REST fallback - so ONE
 * unknown key fails the whole save with `BAD_USER_INPUT`. The team's decision (D3) is
 * to ship the UI first and let the backend follow, so the form may collect the
 * attributes today while `toStoreWritePayload` keeps them off the wire.
 *
 * Decision 2026-12-02 (the three Area levels): `countryId`/`provId` stay in this list
 * beside `distId`. The form presents the store list with the two parents as its filter,
 * but a district code is NOT unique across provinces in this tenant, so the write body
 * carries all three - without them two stores with the same district code would be
 * indistinguishable to the backend.
 *
 * Flip `STORE_WRITE_MODE` to "live" only once `StoreInput` accepts these keys; nothing
 * else has to change, because the builder derives the outgoing key set from
 * `STORE_ATTRIBUTE_KEYS`.
 */
import type { StoreAttributeFields } from "@/cms/types/store";

export type StoreWriteMode = "pending-backend" | "live";

/** While `"pending-backend"`, `toStoreWritePayload` sends the four legacy keys only. */
export const STORE_WRITE_MODE: StoreWriteMode = "pending-backend";

/** The literal tuple `StoreAttributeKey`, `StoreAttributeKeyList` and the export derive from. */
const STORE_ATTRIBUTE_KEY_LIST = [
  "countryId",
  "provId",
  "distId",
  "storeFormat",
  "storeCode",
  "rmsCode",
  "locationCode",
  "address",
  "storeEmail",
  "agmEmails",
  "gpmEmails",
  "sfcEmails",
  "operationHoEmails",
  "storeTel",
  "tel2",
  "storeManagerName",
  "storeManagerTel",
  "goLiveDate",
  "openTime",
  "closeTime",
  "is24Hours",
  "latitude",
  "longitude",
  "remark",
] as const satisfies readonly (keyof StoreAttributeFields)[];

type StoreAttributeKey = (typeof STORE_ATTRIBUTE_KEY_LIST)[number];

/**
 * The published type of the list: the keys themselves, plus the reciprocal half of the
 * join with `StoreAttributeFields`.
 *
 * The `Record` member is `{}` - invisible, past every array - while the list is complete,
 * and becomes a required property the list cannot satisfy the moment a field is missing
 * from it. So `tsc -b` names the forgotten field instead of a shipped save silently
 * dropping it.
 */
type StoreAttributeKeyList = readonly StoreAttributeKey[] &
  Record<Exclude<keyof StoreAttributeFields, StoreAttributeKey>, unknown>;

/**
 * Every attribute `StoreFormValues`/`StoreWriteData` carry beyond the four legacy keys -
 * the one list the payload builder reads, so a key cannot travel in the form and be
 * forgotten here.
 *
 * It is joined to `StoreAttributeFields` in BOTH directions, because either half alone
 * fails silently:
 * - the `satisfies` clause on `STORE_ATTRIBUTE_KEY_LIST` rejects a key that is not a
 *   field on `StoreAttributeFields` (a typo, or a field that has since been deleted);
 * - `StoreAttributeKeyList` rejects a field that is MISSING from the list.
 *
 * The second half is the one that matters most: without it a new field compiles clean,
 * never appears in the live payload, and the form collects data that never persists -
 * which is the drift this module exists to prevent.
 *
 * The element type stays a literal union, which is what lets `toStoreWritePayload` read
 * `form[key]` type-safely.
 */
export const STORE_ATTRIBUTE_KEYS: StoreAttributeKeyList = STORE_ATTRIBUTE_KEY_LIST;
