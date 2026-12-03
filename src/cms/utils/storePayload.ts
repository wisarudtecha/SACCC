// src/cms/utils/storePayload.ts
/**
 * The Store form's shape, and the only gate between that form and the BFF.
 *
 * Two builders live here, because the two write endpoints are at different stages of the
 * integration:
 *
 * - `toStoreCreateInput` - the CREATE body, in the BFF's own vocabulary (`format`, `email`,
 *   `goDate`, `latLong`, ...). The backend confirmed CreateStore accepts it on 2026-12-03
 *   (GraphQL introspection of `StoreInput`, and the customer's own sample in
 *   `src/cms/mocks/storeCURL.sh`). It sends what the form actually holds and OMITS every field the
 *   screen has no source for.
 * - `toStoreWritePayload` - the UPDATE body, still the four legacy keys while UpdateStore is
 *   unconfirmed. It stays gated by `STORE_WRITE_MODE` for exactly that reason.
 *
 * Pure and React-free on purpose: the form calls these, and the tests read them directly.
 */
import type {
  Store,
  StoreAttributeFields,
  StoreCreateInput,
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
): StoreUpdateData => {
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
export const toStoreWritePayload = (form: StoreFormValues): StoreUpdateData =>
  toStoreWritePayloadWithMode(form, STORE_WRITE_MODE);

/* ------------------------------------------------------------------------------------------------
 * CreateStore's own vocabulary
 *
 * The BFF's `StoreInput` does not use the form's field names, and three of its fields fold TWO of
 * ours into one string. Everything below is the translation, kept here so the form and the view
 * never learn the backend's vocabulary.
 * ---------------------------------------------------------------------------------------------- */

/** The month abbreviations the roster's dates use ("28-Oct-94"). */
const ROSTER_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The date shapes this screen can meet, or `null` when the value is something else entirely.
 *
 * Three, in order of confidence - the date picker's `YYYY-MM-DD`, the roster's own
 * `28-Oct-94` (all 2,492 source rows), and the backend's stored `Friday, October 28, 1994` (what
 * the customer's import sends, so a value that round-trips through here must survive).
 */
const parseStoreDate = (value: string): Date | null => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

    return Number.isNaN(date.getTime()) ? null : date;
  }

  const roster = /^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/.exec(value);

  if (roster) {
    const month = ROSTER_MONTHS.indexOf(roster[2].toLowerCase());

    if (month < 0) {
      return null;
    }

    const rawYear = Number(roster[3]);
    // Two-digit years: the same pivot `Date.parse` uses (<= 68 is 20xx, above it 19xx), so a
    // roster row from 1994 and one from 2024 both land in the right century.
    const year = roster[3].length === 4 ? rawYear : rawYear <= 68 ? 2000 + rawYear : 1900 + rawYear;
    const date = new Date(year, month, Number(roster[1]));

    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (/^[A-Za-z]+,\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}$/.test(value)) {
    // Drop the weekday before parsing: `Date` either ignores it or refuses the whole string
    // depending on the engine, and the weekday is not what decides the date.
    const date = new Date(value.replace(/^[A-Za-z]+,\s+/, ""));

    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
};

/** The backend's stored date format: `Friday, October 28, 1994`. */
const STORE_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric"
});

/**
 * `goDate`, in the format the backend already holds.
 *
 * A value that parses is formatted; one that does not is passed through UNCHANGED, because
 * overwriting an unrecognised date with nothing (or with today) would destroy a real record's
 * data to satisfy a format rule.
 */
export const formatStoreGoDate = (raw: unknown): string | undefined => {
  if (typeof raw !== "string") {
    return undefined;
  }

  const value = raw.trim();

  if (value === "") {
    return undefined;
  }

  const date = parseStoreDate(value);

  return date === null ? value : STORE_DATE_FORMAT.format(date);
};

/** Minutes since midnight from a time control's `09:00` (or the roster's `09.00`). */
const parseClock = (raw: unknown): number | null => {
  if (typeof raw !== "string") {
    return null;
  }

  const match = /^(\d{1,2})[:.](\d{2})$/.exec(raw.trim());

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  // 24:00 is the roster's own way of saying "end of day" (its closing time, not its opening one),
  // so it is a real value here rather than an invalid hour.
  if (hours === 24 && minutes === 0) {
    return 24 * 60;
  }

  if (hours > 23 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
};

const formatClock = (minutesSinceMidnight: number): string => {
  if (minutesSinceMidnight === 24 * 60) {
    return "24.00";
  }

  const hours = Math.floor(minutesSinceMidnight / 60) % 24;
  const minutes = minutesSinceMidnight % 60;

  return `${String(hours).padStart(2, "0")}.${String(minutes).padStart(2, "0")}`;
};

/**
 * `openTime`, as the ONE range string `StoreInput` stores.
 *
 * The backend keeps what the roster has - `09.00-21.00 (12Hrs)` - and a 24-hour store is the
 * `24 Hrs` variant (513 of the source rows say exactly that). An overnight range counts through
 * midnight instead of going negative.
 */
export const composeStoreOpenTime = (
  form: Pick<StoreFormValues, "is24Hours" | "openTime" | "closeTime">
): string | undefined => {
  if (form.is24Hours === true) {
    return "24 Hrs";
  }

  const open = parseClock(form.openTime);

  if (open === null) {
    return undefined;
  }

  const close = parseClock(form.closeTime);

  if (close === null) {
    return formatClock(open);
  }

  const spanMinutes = close >= open ? close - open : 24 * 60 - open + close;
  const hours = spanMinutes / 60;
  // `12Hrs`, or `12.5Hrs` for a half-hour span - the roster has both shapes.
  const hoursText = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);

  return `${formatClock(open)}-${formatClock(close)} (${hoursText}Hrs)`;
};

/**
 * `latLong`, as `"13.6924626,100.6485545"`.
 *
 * Both coordinates or neither: half a pair would place the store on the equator or the meridian,
 * and `null` is what the form holds for "not captured".
 */
export const composeStoreLatLong = (
  latitude: number | null | undefined,
  longitude: number | null | undefined
): string | undefined => {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return undefined;
  }

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return undefined;
  }

  return `${latitude},${longitude}`;
};

/**
 * The CREATE body, in the BFF's vocabulary - see `StoreCreateInput` for the full mapping table.
 *
 * It is a whitelist, never a spread: a key the schema does not define fails the whole save with
 * `BAD_USER_INPUT` (there is no REST fallback in GraphQL mode), and `storeCode`/`rmsCode` have no
 * `StoreInput` field at all (the backend generates the store code itself).
 *
 * An empty or absent value is OMITTED rather than sent as `""`: a create has nothing to clear, and
 * the mapper would strip the empty string anyway.
 */
export const toStoreCreateInput = (form: StoreFormValues): StoreCreateInput => {
  const input: StoreCreateInput = {
    active: Boolean(form.active),
    discount: coerceDiscount(form.discount),
    en: form.en,
    th: form.th
  };

  const put = <K extends keyof StoreCreateInput>(key: K, value: StoreCreateInput[K]): void => {
    if (value === undefined || value === null) {
      return;
    }

    if (typeof value === "string" && value.trim() === "") {
      return;
    }

    input[key] = value;
  };

  // The three Area levels, as the form holds them (the customer's own decision, 2026-12-03: the
  // app's Area codes travel under the backend's names rather than being converted to Area names).
  put("countryId", form.countryId);
  put("provId", form.provId);
  put("distId", form.distId);

  put("format", form.storeFormat);
  put("locationCode", form.locationCode);
  put("email", form.storeEmail);

  // The four Loop Email halves are stored as `;`-separated lists; the backend keeps them in
  // single-string fields, and the team's decision is to send the list as it is stored rather than
  // silently keep only the first address. `ohoMail` is the fourth: agreed with the backend on
  // 2026-12-03 and being added to `StoreInput` on their side, so it travels now.
  put("agmMail", form.agmEmails);
  put("gpmMail", form.gpmEmails);
  put("sfcMail", form.sfcEmails);
  put("ohoMail", form.operationHoEmails);

  put("storeMgrName", form.storeManagerName);
  put("storeMgrTel", form.storeManagerTel);

  put("goDate", formatStoreGoDate(form.goLiveDate));
  put("openTime", composeStoreOpenTime(form));

  put("address", form.address);
  put("storeTel", form.storeTel);
  put("tel2", form.tel2);
  put("latLong", composeStoreLatLong(form.latitude, form.longitude));
  put("remark", form.remark);

  return input;
};
