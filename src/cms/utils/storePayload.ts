// src/cms/utils/storePayload.ts
/**
 * The Store form's shape, and the only gate between that form and the BFF.
 *
 * `Store` holds far more than the write endpoints accept, and `StoreFormValues` is what
 * the form edits. Neither shape is sent as-is: `toStoreWritePayload` builds a whitelist
 * from `STORE_ATTRIBUTE_KEYS` and adds the new keys only when `STORE_WRITE_MODE` says
 * the backend is ready for them (see `./storeAttributeContract`). While that constant
 * says "pending-backend" the outgoing body is exactly the four keys the app sent before
 * this feature existed.
 *
 * Pure and React-free on purpose: the form calls these, and the tests read them directly.
 */
import type {
  Store,
  StoreAttributeFields,
  StoreCreateData,
  StoreUpdateData,
  StoreWriteData
} from "@/cms/types/store";
import { STORE_ATTRIBUTE_KEYS, STORE_WRITE_MODE, type StoreWriteMode } from "./storeAttributeContract";

export interface StoreFormValues extends StoreAttributeFields {
  en: string;
  th: string;
  discount: number;
  active: boolean;
}

/**
 * A number from something a form field may hand over. `discount` arrives from an
 * `<input type="number">` as a string, and an untouched field is `""` - both must become
 * a number, and never `NaN` (the BFF would reject the whole save).
 */
const coerceDiscount = (raw: unknown): number => {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * A coordinate string as a number, or `null` when there is no coordinate.
 *
 * `null` - never `0`, never `NaN`. Two rows of the source roster carry the literal
 * "TBC", and everything that reads a coordinate treats `null` as "not captured"; a
 * required numeric field would instead make those two real stores uneditable, and a
 * `0`/`NaN` would put a store in the Gulf of Guinea.
 */
export const parseCoordinate = (raw: unknown): number | null => {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Every declared attribute whose value is actually present, keyed by name.
 *
 * A key whose value is `undefined` is left out rather than assigned as `undefined`:
 * the payload must not carry a key the caller never filled in.
 *
 * Deliberately untyped values: the key set is a runtime list, and a map whose value
 * types matched each key would have to retype that list - exactly the copy
 * `STORE_ATTRIBUTE_KEYS` exists to prevent. Callers merge the result into a typed object.
 */
const presentAttributes = (source: StoreAttributeFields | null | undefined): Record<string, unknown> => {
  const attributes: Record<string, unknown> = {};

  for (const key of STORE_ATTRIBUTE_KEYS) {
    const value = source?.[key];
    if (value !== undefined) {
      attributes[key] = value;
    }
  }

  return attributes;
};

/**
 * The form's starting values - the edit case from a record, the create case from `null`.
 *
 * A store saved before this feature exists carries none of the new attributes, and the
 * values it produces must still save back cleanly: `is24Hours` false, and `null`
 * coordinates rather than 0 (which would place the store in the Gulf of Guinea). With no
 * record at all, the four legacy fields keep their create-case defaults: empty names,
 * 0% and active.
 */
export const toStoreFormValues = (store: Store | null): StoreFormValues => {
  const values: StoreFormValues = {
    en: store?.en ?? "",
    th: store?.th ?? "",
    discount: coerceDiscount(store?.discount ?? 0),
    active: store?.active ?? true,
    is24Hours: store?.is24Hours ?? false,
    latitude: store?.latitude ?? null,
    longitude: store?.longitude ?? null
  };

  Object.assign(values, presentAttributes(store));

  return values;
};

/**
 * The write body for a given mode. `mode` is a parameter only so tests can prove both
 * branches without touching the module constant; call sites use `toStoreWritePayload`.
 */
export const toStoreWritePayloadWithMode = (
  form: StoreFormValues,
  mode: StoreWriteMode
): StoreCreateData | StoreUpdateData => {
  // A whitelist, never a spread of `form`: `id`, `storeId`, `orgId` and the audit
  // columns live on `Store` and must never travel back, and an attribute must not travel
  // before the backend accepts it.
  const payload: StoreWriteData = {
    active: Boolean(form.active),
    discount: coerceDiscount(form.discount),
    en: form.en,
    th: form.th
  };

  // Anything that is not an explicit "live" fails closed: a typo can then never be the
  // reason a save starts failing with BAD_USER_INPUT.
  if (mode !== "live") {
    return payload;
  }

  const attributes = presentAttributes(form);

  // A 24-hour store has no opening hours. Sending "" would store an empty string that
  // reads back as a real (broken) time, so the two keys are dropped entirely and the flag
  // is the whole statement.
  if (form.is24Hours === true) {
    delete attributes.openTime;
    delete attributes.closeTime;
  }

  Object.assign(payload, attributes);

  return payload;
};

/** The write body the app actually sends, for the mode the contract currently declares. */
export const toStoreWritePayload = (form: StoreFormValues): StoreCreateData | StoreUpdateData =>
  toStoreWritePayloadWithMode(form, STORE_WRITE_MODE);
