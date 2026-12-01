// src/cms/mocks/storeLookups.ts
/**
 * GENERATED FILE - do not edit by hand.
 *
 *   node scripts/generate-store-lookups.mjs
 *
 * Placeholder store-attribute lookup lists for the CRM Store screen, derived
 * from the source roster "loop Email Update (Mar 25).csv".
 *
 * That roster is a real staff list and is NOT committed - only this module is.
 * Regenerate it when the roster moves on, and delete this file once the backend
 * serves these lists (they are read through `useStoreLookups`, the single
 * place call sites touch them).
 *
 * Normalisation applied - the complete list, nothing beyond it. This block is
 * the ONLY copy of these rules; the generator that writes this file points here
 * rather than restating them, so edit them here and nowhere else.
 * 1. Every value is trimmed and runs of whitespace collapse to one space.
 * 2. Values equal case-insensitively keep their first occurrence, which is what
 *    merges the "Not in scope" / "Not In Scope" spelling pair.
 * 3. An out-of-scope SFC row describes nobody: its SFC / SFC Mail / SFC Tel.
 *    columns repeat the status word "Not in scope" (403 rows in this snapshot).
 *    Of the 208 distinct "SFC Assignment" strings, 206 are real assignments and
 *    2 are the two spellings of that status, which merge into ONE value. That
 *    merged value is exported as `PERSON_NOT_IN_SCOPE` and is NOT listed in
 *    `SFC_PERSONS` - it is not a person, so it must not appear as a blank
 *    option; the form appends it itself. Hence 206 entries from 208 raw.
 * 4. GPM slots filled by "Vacancy" stay separate entries - they are unfilled
 *    positions, not duplicates - so nothing is deduplicated by mail.
 * 5. A GPM code shared by more than one person ("GPM 46") cannot be stored as
 *    an identifier, so its `value` falls back to the full GPM cell; `code`
 *    still carries "GPM 46". See the `value` vs `code` note below.
 *
 * `value` vs `code` on every person entry:
 * - `value` is the UNIQUE key a store record stores. It is never parsed for a
 *   pattern - no consumer may assume it looks like "GPM <n>" or "SFC - ...".
 * - `code` is the business code with no uniqueness promise. It is present on
 *   every entry here (RD has no code in the CSV, so its own name is used), and
 *   it is the field to group or report by.
 * - They differ only for the GPM pair above: "GPM 46" names two different
 *   people (Narumon Kantajan and Sudjitr Choosri), so those two entries share
 *   `code: "GPM 46"` and differ in `value` (the full cell). 69 GPM entries,
 *   68 distinct codes - by design, not a bug.
 *
 * Personal data deliberately NOT in this file:
 * - The roster's work email (`AGM Mail`, `GPM Mail`, `SFC Mail`) and personal
 *   mobile (`SFC Tel.`) columns are not emitted. Nothing in this app reads
 *   either one, and a committed module is the wrong home for a staff roster's
 *   mobile numbers and mail addresses. The generator still reads both, because
 *   they are what proves a code belongs to exactly one person.
 * - `mail`/`tel` arrive from the API instead. When the backend serves these
 *   lists it serves them together with those two fields, at which point
 *   `PersonLookupOption` gains them back as optional and this file is deleted -
 *   no call site changes, because every list is read through `useStoreLookups`.
 * - `code` and `name` stay. `name` is the display half of decision D2 (the
 *   store records the code, the UI shows the person) and already appears inside
 *   `label`; `code` is what a store record actually stores.
 *
 * Provenance and traps worth knowing before "fixing" a value here:
 * - The CSV is a Windows-1252 export whose Thai text was already destroyed to
 *   "?" upstream, so every string below is the Latin text only. That is why the
 *   generator refuses to publish a "?" in any field, not just `label`.
 * - Values are the CSV's own strings, trimmed and whitespace-collapsed. They
 *   are what a stored store record has to match, so they are not re-cased or
 *   prettified.
 * - `STORE_FORMATS`, `STORE_ZONES`, `AGM_ZONES`: `value === label`.
 * - `RD_PERSONS`: the CSV has no RD code, so `value`/`label`/`name` and
 *   `code` are the person's name.
 * - `AGM_PERSONS`: `value`/`code` are the AGM code ("Hyper AGM-11"),
 *   `label` is the full CSV cell, `name` is the part after the code.
 * - `GPM_PERSONS`: `value` is "GPM <n>" except for the shared-code pair,
 *   where it is the full cell; `code` is always "GPM <n>". Unfilled slots
 *   ("Vacancy") are separate entries.
 * - `SFC_PERSONS`: `value`/`code` are the SFC assignment. Out-of-scope rows
 *   are NOT listed (they describe nobody); the form appends the exported
 *   `PERSON_NOT_IN_SCOPE` option instead, which is also why this list holds 206
 *   entries against 208 distinct assignments.
 */

export interface LookupOption {
  value: string;
  label: string;
}

export interface PersonLookupOption extends LookupOption {
  /** The person's display name. Empty only on the form's own sentinel option. */
  name: string;
  /**
   * Business code ("Hyper AGM-11", "GPM 37", the SFC assignment). Optional so a
   * future API-sourced option may omit it; every entry generated here has one.
   * `code` is NOT unique - see the header note.
   */
  code?: string;
}

/**
 * Sentinel for "this store has no person assigned to the SFC role". The CSV
 * spells it as "Not in scope" (two casings); that status is not a person, so it
 * is exported here and deliberately excluded from `SFC_PERSONS`. The form
 * appends it as an option itself when the sentinel must be selectable.
 */
export const PERSON_NOT_IN_SCOPE = "not-in-scope";

export const STORE_FORMATS: LookupOption[] = [
  { value: "Hypermarket", label: "Hypermarket" },
  { value: "Mini Supermarket", label: "Mini Supermarket" },
  { value: "Supermarket", label: "Supermarket" },
  { value: "CPFM", label: "CPFM" },
];

export const STORE_ZONES: LookupOption[] = [
  { value: "Hyper_BKK/Vicinities", label: "Hyper_BKK/Vicinities" },
  { value: "Hyper_Northeast", label: "Hyper_Northeast" },
  { value: "Hyper_East", label: "Hyper_East" },
  { value: "Hyper_Central", label: "Hyper_Central" },
  { value: "Hyper_North", label: "Hyper_North" },
  { value: "Hyper_West", label: "Hyper_West" },
  { value: "Hyper_South", label: "Hyper_South" },
  { value: "Region: BKK & Vicinities", label: "Region: BKK & Vicinities" },
  { value: "Region: North", label: "Region: North" },
  { value: "Region: Central", label: "Region: Central" },
  { value: "Region: Northeast", label: "Region: Northeast" },
  { value: "Region: South", label: "Region: South" },
];

export const AGM_ZONES: LookupOption[] = [
  { value: "Hyper Area General Manager 11_Eastern (Upper)", label: "Hyper Area General Manager 11_Eastern (Upper)" },
  { value: "Hyper Area General Manager 06_Northeastern (Middle)", label: "Hyper Area General Manager 06_Northeastern (Middle)" },
  { value: "Hyper Area General Manager 12_Eastern (Lower)", label: "Hyper Area General Manager 12_Eastern (Lower)" },
  { value: "Hyper Area General Manager 04_Central (Upper)", label: "Hyper Area General Manager 04_Central (Upper)" },
  { value: "Hyper Area General Manager 03_Northern (Lower)", label: "Hyper Area General Manager 03_Northern (Lower)" },
  { value: "Hyper Area General Manager 15_Southern (Lower)", label: "Hyper Area General Manager 15_Southern (Lower)" },
  { value: "Hyper Area General Manager 13_Western", label: "Hyper Area General Manager 13_Western" },
  { value: "Hyper Area General Manager 01_Bangkok (Upper)", label: "Hyper Area General Manager 01_Bangkok (Upper)" },
  { value: "Hyper Area General Manager 02_Northern (Upper)", label: "Hyper Area General Manager 02_Northern (Upper)" },
  { value: "Hyper Area General Manager 14_Southern (Upper)", label: "Hyper Area General Manager 14_Southern (Upper)" },
  { value: "Hyper Area General Manager 16_Central", label: "Hyper Area General Manager 16_Central" },
  { value: "Hyper Area General Manager 10_Central (Lower)", label: "Hyper Area General Manager 10_Central (Lower)" },
  { value: "Hyper Area General Manager 08_Northeastern (Lower 2)", label: "Hyper Area General Manager 08_Northeastern (Lower 2)" },
  { value: "Hyper Area General Manager 07_Northeastern (Lower 1)", label: "Hyper Area General Manager 07_Northeastern (Lower 1)" },
  { value: "Hyper Area General Manager 05_Northeastern (Upper)", label: "Hyper Area General Manager 05_Northeastern (Upper)" },
  { value: "Hyper Area General Manager 09_Bangkok (Lower)", label: "Hyper Area General Manager 09_Bangkok (Lower)" },
  { value: "Go Fresh Area General Manager 15_Bangkok 1", label: "Go Fresh Area General Manager 15_Bangkok 1" },
  { value: "Go Fresh Area General Manager 18_Nonthaburi 2", label: "Go Fresh Area General Manager 18_Nonthaburi 2" },
  { value: "Go Fresh Area General Manager 16_Bangkok 2", label: "Go Fresh Area General Manager 16_Bangkok 2" },
  { value: "Go Fresh Area General Manager 20_Bangkok 4", label: "Go Fresh Area General Manager 20_Bangkok 4" },
  { value: "Go Fresh Area General Manager 21_Bangkok 5", label: "Go Fresh Area General Manager 21_Bangkok 5" },
  { value: "Go Fresh Area General Manager 30_Samut Prakan 1", label: "Go Fresh Area General Manager 30_Samut Prakan 1" },
  { value: "Go Fresh Area General Manager 22_Bangkok 6", label: "Go Fresh Area General Manager 22_Bangkok 6" },
  { value: "Go Fresh Area General Manager 19_Bangkok 3", label: "Go Fresh Area General Manager 19_Bangkok 3" },
  { value: "Go Fresh Area General Manager 17_Nonthaburi 1", label: "Go Fresh Area General Manager 17_Nonthaburi 1" },
  { value: "Go Fresh Area General Manager 24_Pathum Thani", label: "Go Fresh Area General Manager 24_Pathum Thani" },
  { value: "Go Fresh Area General Manager 31_Samut Prakan 2", label: "Go Fresh Area General Manager 31_Samut Prakan 2" },
  { value: "Go Fresh Area General Manager 01_Chiang Mai", label: "Go Fresh Area General Manager 01_Chiang Mai" },
  { value: "Go Fresh Area General Manager 02_Chiang Mai, Lamphun, Mae Hong Son", label: "Go Fresh Area General Manager 02_Chiang Mai, Lamphun, Mae Hong Son" },
  { value: "Go Fresh Area General Manager 26_Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram", label: "Go Fresh Area General Manager 26_Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram" },
  { value: "Go Fresh Area General Manager 06_Angthong, Chainat, Ayutthaya, Singburi, Uthai", label: "Go Fresh Area General Manager 06_Angthong, Chainat, Ayutthaya, Singburi, Uthai" },
  { value: "Go Fresh Area General Manager 32_Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo", label: "Go Fresh Area General Manager 32_Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo" },
  { value: "Go Fresh Area General Manager 25_Kanchanaburi, Nakhon Pathom, Suphan Buri", label: "Go Fresh Area General Manager 25_Kanchanaburi, Nakhon Pathom, Suphan Buri" },
  { value: "Go Fresh Area General Manager 34_Chonburi 1", label: "Go Fresh Area General Manager 34_Chonburi 1" },
  { value: "Go Fresh Area General Manager 14_Kalasin, Maha Sarakham, Mukdahan", label: "Go Fresh Area General Manager 14_Kalasin, Maha Sarakham, Mukdahan" },
  { value: "Go Fresh Area General Manager 09_Khon Kaen", label: "Go Fresh Area General Manager 09_Khon Kaen" },
  { value: "Go Fresh Area General Manager 11_Buriram, Roi Et, Surin", label: "Go Fresh Area General Manager 11_Buriram, Roi Et, Surin" },
  { value: "Go Fresh Area General Manager 05_Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak", label: "Go Fresh Area General Manager 05_Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak" },
  { value: "Go Fresh Area General Manager 28_Nakhon Si Thammarat, Surat Thani", label: "Go Fresh Area General Manager 28_Nakhon Si Thammarat, Surat Thani" },
  { value: "Go Fresh Area General Manager 03_Chiang Rai, Lampang, Phayao", label: "Go Fresh Area General Manager 03_Chiang Rai, Lampang, Phayao" },
  { value: "Go Fresh Area General Manager 33_Chanthaburi, Rayong, Trat", label: "Go Fresh Area General Manager 33_Chanthaburi, Rayong, Trat" },
  { value: "Go Fresh Area General Manager 10_Nakhon Ratchasima", label: "Go Fresh Area General Manager 10_Nakhon Ratchasima" },
  { value: "Go Fresh Area General Manager 27_Chumphon, Krabi, Phangnga, Phuket, Ranong", label: "Go Fresh Area General Manager 27_Chumphon, Krabi, Phangnga, Phuket, Ranong" },
  { value: "Go Fresh Area General Manager 08_Loei, Nong Bua Lam Phu, Udon Thani", label: "Go Fresh Area General Manager 08_Loei, Nong Bua Lam Phu, Udon Thani" },
  { value: "Go Fresh Area General Manager 07_Chaiyaphum, Phetchabun,Phichit", label: "Go Fresh Area General Manager 07_Chaiyaphum, Phetchabun,Phichit" },
  { value: "Go Fresh Area General Manager 29_Pattani, Phatthalung, Satun, Songkhla, Trang", label: "Go Fresh Area General Manager 29_Pattani, Phatthalung, Satun, Songkhla, Trang" },
  { value: "Go Fresh Area General Manager 23_Lop Buri, Saraburi", label: "Go Fresh Area General Manager 23_Lop Buri, Saraburi" },
  { value: "Go Fresh Area General Manager 13_Bueng Kan, Nakhon Phanom, Nongkhai, Sakon Nakhon", label: "Go Fresh Area General Manager 13_Bueng Kan, Nakhon Phanom, Nongkhai, Sakon Nakhon" },
  { value: "Go Fresh Area General Manager 04_Nan, Phitsanulok, Phrae, Uttaradit", label: "Go Fresh Area General Manager 04_Nan, Phitsanulok, Phrae, Uttaradit" },
  { value: "Go Fresh Area General Manager 12_Amnatcharoen, Sisaket, Ubonratchathani, Yasothon", label: "Go Fresh Area General Manager 12_Amnatcharoen, Sisaket, Ubonratchathani, Yasothon" },
  { value: "Go Fresh Area General Manager 35_Chonburi 2", label: "Go Fresh Area General Manager 35_Chonburi 2" },
];

/** Region Director - the CSV lists a name only. */
export const RD_PERSONS: PersonLookupOption[] = [
  { value: "Panreuthai Julmaneechoti", code: "Panreuthai Julmaneechoti", label: "Panreuthai Julmaneechoti", name: "Panreuthai Julmaneechoti" },
  { value: "Maytee Inthajak", code: "Maytee Inthajak", label: "Maytee Inthajak", name: "Maytee Inthajak" },
  { value: "Athithep Thongchan", code: "Athithep Thongchan", label: "Athithep Thongchan", name: "Athithep Thongchan" },
  { value: "Suebsakul Attachai", code: "Suebsakul Attachai", label: "Suebsakul Attachai", name: "Suebsakul Attachai" },
];

export const AGM_PERSONS: PersonLookupOption[] = [
  { value: "Hyper AGM-11", code: "Hyper AGM-11", label: "Hyper AGM-11 Sombat Tangkapanich", name: "Sombat Tangkapanich" },
  { value: "Hyper AGM-06", code: "Hyper AGM-06", label: "Hyper AGM-06 Pimolwan Sirikulboonyapat", name: "Pimolwan Sirikulboonyapat" },
  { value: "Hyper AGM-12", code: "Hyper AGM-12", label: "Hyper AGM-12 Wichai Luewanichkul", name: "Wichai Luewanichkul" },
  { value: "Hyper AGM-04", code: "Hyper AGM-04", label: "Hyper AGM-04 Tivaporn Hongsa", name: "Tivaporn Hongsa" },
  { value: "Hyper AGM-03", code: "Hyper AGM-03", label: "Hyper AGM-03 Nualnoi Jupairee", name: "Nualnoi Jupairee" },
  { value: "Hyper AGM-15", code: "Hyper AGM-15", label: "Hyper AGM-15 Sittikorn Jarat", name: "Sittikorn Jarat" },
  { value: "Hyper AGM-13", code: "Hyper AGM-13", label: "Hyper AGM-13 Nukkamon Tangnoi", name: "Nukkamon Tangnoi" },
  { value: "Hyper AGM-01", code: "Hyper AGM-01", label: "Hyper AGM-01 Jaturong Phongphaew", name: "Jaturong Phongphaew" },
  { value: "Hyper AGM-02", code: "Hyper AGM-02", label: "Hyper AGM-02 Saranyaphong Hanpipat", name: "Saranyaphong Hanpipat" },
  { value: "Hyper AGM-14", code: "Hyper AGM-14", label: "Hyper AGM-14 Tanakorn Sinsuwan", name: "Tanakorn Sinsuwan" },
  { value: "Hyper AGM-16", code: "Hyper AGM-16", label: "Hyper AGM-16 Nalinphat Waewjanchayakorn", name: "Nalinphat Waewjanchayakorn" },
  { value: "Hyper AGM-10", code: "Hyper AGM-10", label: "Hyper AGM-10 Warit Chutiphongjaronchai", name: "Warit Chutiphongjaronchai" },
  { value: "Hyper AGM-08", code: "Hyper AGM-08", label: "Hyper AGM-08 Jeerathep Petcharean", name: "Jeerathep Petcharean" },
  { value: "Hyper AGM-07", code: "Hyper AGM-07", label: "Hyper AGM-07 Nirun Poncharee", name: "Nirun Poncharee" },
  { value: "Hyper AGM-05", code: "Hyper AGM-05", label: "Hyper AGM-05 Pamasa Jaiboon", name: "Pamasa Jaiboon" },
  { value: "Hyper AGM-09", code: "Hyper AGM-09", label: "Hyper AGM-09 Tawatchai Unprasert", name: "Tawatchai Unprasert" },
  { value: "Go Fresh AGM 15", code: "Go Fresh AGM 15", label: "Go Fresh AGM 15-Wirot Rujisart", name: "Wirot Rujisart" },
  { value: "Go Fresh AGM 18", code: "Go Fresh AGM 18", label: "Go Fresh AGM 18-Jumnien Khamdee", name: "Jumnien Khamdee" },
  { value: "Go Fresh AGM 16", code: "Go Fresh AGM 16", label: "Go Fresh AGM 16-Anucha Supotpong", name: "Anucha Supotpong" },
  { value: "Go Fresh AGM 20", code: "Go Fresh AGM 20", label: "Go Fresh AGM 20-Nongluck Phoomas", name: "Nongluck Phoomas" },
  { value: "Go Fresh AGM 21", code: "Go Fresh AGM 21", label: "Go Fresh AGM 21-Veerachai Sirivatanapa", name: "Veerachai Sirivatanapa" },
  { value: "Go Fresh AGM 30", code: "Go Fresh AGM 30", label: "Go Fresh AGM 30-Weerawit Suwanmalai", name: "Weerawit Suwanmalai" },
  { value: "Go Fresh AGM 22", code: "Go Fresh AGM 22", label: "Go Fresh AGM 22-Monthanat Sirirug", name: "Monthanat Sirirug" },
  { value: "Go Fresh AGM 19", code: "Go Fresh AGM 19", label: "Go Fresh AGM 19-Sirichai Chaudchong", name: "Sirichai Chaudchong" },
  { value: "Go Fresh AGM 17", code: "Go Fresh AGM 17", label: "Go Fresh AGM 17-Sompong Kanjanarat", name: "Sompong Kanjanarat" },
  { value: "Go Fresh AGM 24", code: "Go Fresh AGM 24", label: "Go Fresh AGM 24-Metinee Saeoung", name: "Metinee Saeoung" },
  { value: "Go Fresh AGM 31", code: "Go Fresh AGM 31", label: "Go Fresh AGM 31-Wichit Sahakaro", name: "Wichit Sahakaro" },
  { value: "Go Fresh AGM 01", code: "Go Fresh AGM 01", label: "Go Fresh AGM 01-Patcharin Saekruay", name: "Patcharin Saekruay" },
  { value: "Go Fresh AGM 02", code: "Go Fresh AGM 02", label: "Go Fresh AGM 02-Phraiwan Tinmanee", name: "Phraiwan Tinmanee" },
  { value: "Go Fresh AGM 26", code: "Go Fresh AGM 26", label: "Go Fresh AGM 26-Yapa Panyawai", name: "Yapa Panyawai" },
  { value: "Go Fresh AGM 06", code: "Go Fresh AGM 06", label: "Go Fresh AGM 06-Nardtaya Seangrakang", name: "Nardtaya Seangrakang" },
  { value: "Go Fresh AGM 32", code: "Go Fresh AGM 32", label: "Go Fresh AGM 32-Kittiya Vichaitnetisart", name: "Kittiya Vichaitnetisart" },
  { value: "Go Fresh AGM 25", code: "Go Fresh AGM 25", label: "Go Fresh AGM 25-Rattiya Kantarak", name: "Rattiya Kantarak" },
  { value: "Go Fresh AGM 34", code: "Go Fresh AGM 34", label: "Go Fresh AGM 34-Kannika Parchana", name: "Kannika Parchana" },
  { value: "Go Fresh AGM 14", code: "Go Fresh AGM 14", label: "Go Fresh AGM 14-Kitsada Butploy", name: "Kitsada Butploy" },
  { value: "Go Fresh AGM 09", code: "Go Fresh AGM 09", label: "Go Fresh AGM 09-Anan Yodku", name: "Anan Yodku" },
  { value: "Go Fresh AGM 11", code: "Go Fresh AGM 11", label: "Go Fresh AGM 11-Orasa Kamsri", name: "Orasa Kamsri" },
  { value: "Go Fresh AGM 05", code: "Go Fresh AGM 05", label: "Go Fresh AGM 05-Kachathep Kooreun", name: "Kachathep Kooreun" },
  { value: "Go Fresh AGM 28", code: "Go Fresh AGM 28", label: "Go Fresh AGM 28-Kanpai Kliangsong", name: "Kanpai Kliangsong" },
  { value: "Go Fresh AGM 03", code: "Go Fresh AGM 03", label: "Go Fresh AGM 03-Thamin Pongrangsri", name: "Thamin Pongrangsri" },
  { value: "Go Fresh AGM 33", code: "Go Fresh AGM 33", label: "Go Fresh AGM 33-Sawanya Suandach", name: "Sawanya Suandach" },
  { value: "Go Fresh AGM 10", code: "Go Fresh AGM 10", label: "Go Fresh AGM 10-Supaporn Limpanachaipornkul", name: "Supaporn Limpanachaipornkul" },
  { value: "Go Fresh AGM 27", code: "Go Fresh AGM 27", label: "Go Fresh AGM 27-Sarawut Wongnukulphan", name: "Sarawut Wongnukulphan" },
  { value: "Go Fresh AGM 08", code: "Go Fresh AGM 08", label: "Go Fresh AGM 08-Wipawadee Paypan", name: "Wipawadee Paypan" },
  { value: "Go Fresh AGM 07", code: "Go Fresh AGM 07", label: "Go Fresh AGM 07-Kanong Keelbsamut", name: "Kanong Keelbsamut" },
  { value: "Go Fresh AGM 29", code: "Go Fresh AGM 29", label: "Go Fresh AGM 29-Kamontip Sirimongkhol", name: "Kamontip Sirimongkhol" },
  { value: "Go Fresh AGM 23", code: "Go Fresh AGM 23", label: "Go Fresh AGM 23-Jintana Phosuwanporn", name: "Jintana Phosuwanporn" },
  { value: "Go Fresh AGM 13", code: "Go Fresh AGM 13", label: "Go Fresh AGM 13-Thunyarat Tuwongsa", name: "Thunyarat Tuwongsa" },
  { value: "Go Fresh AGM 04", code: "Go Fresh AGM 04", label: "Go Fresh AGM 04-Sirikarn Chalermpiboonkit", name: "Sirikarn Chalermpiboonkit" },
  { value: "Go Fresh AGM 12", code: "Go Fresh AGM 12", label: "Go Fresh AGM 12-Ammonrat Narongrit", name: "Ammonrat Narongrit" },
  { value: "Go Fresh AGM 35", code: "Go Fresh AGM 35", label: "Go Fresh AGM 35-Suppalak Panthong", name: "Suppalak Panthong" },
];

export const GPM_PERSONS: PersonLookupOption[] = [
  { value: "GPM 37", code: "GPM 37", label: "GPM 37 Rarinporn Chanthree", name: "Rarinporn Chanthree" },
  { value: "GPM 16", code: "GPM 16", label: "GPM 16 Orawan Dechsiriboon", name: "Orawan Dechsiriboon" },
  { value: "GPM 56", code: "GPM 56", label: "GPM 56 Nuttapon Sangjan", name: "Nuttapon Sangjan" },
  { value: "GPM 26", code: "GPM 26", label: "GPM 26 Panya Jantatum", name: "Panya Jantatum" },
  { value: "GPM 06", code: "GPM 06", label: "GPM 06 Parinyawan Prangjan", name: "Parinyawan Prangjan" },
  { value: "GPM 27", code: "GPM 27", label: "GPM 27 Daorung Chuaihan", name: "Daorung Chuaihan" },
  { value: "GPM 66", code: "GPM 66", label: "GPM 66 Kanruthai Nurak", name: "Kanruthai Nurak" },
  { value: "GPM 41", code: "GPM 41", label: "GPM 41 Choosak Laokittikul", name: "Choosak Laokittikul" },
  { value: "GPM 30", code: "GPM 30", label: "GPM 30 Kornwika Jaideesungsong", name: "Kornwika Jaideesungsong" },
  { value: "GPM 01", code: "GPM 01", label: "GPM 01 Salinee Wenai", name: "Salinee Wenai" },
  { value: "GPM 28", code: "GPM 28", label: "GPM 28 Narakamol Treebutr", name: "Narakamol Treebutr" },
  { value: "GPM 65", code: "GPM 65", label: "GPM 65 Phairat Chaipet", name: "Phairat Chaipet" },
  { value: "GPM 35", code: "GPM 35", label: "GPM 35 Amornrat Thongnual", name: "Amornrat Thongnual" },
  { value: "GPM 43", code: "GPM 43", label: "GPM 43 SomJai Jakkapol", name: "SomJai Jakkapol" },
  { value: "GPM 64", code: "GPM 64", label: "GPM 64 Pattira Tongphet", name: "Pattira Tongphet" },
  { value: "GPM 34", code: "GPM 34", label: "GPM 34 Sombat Hanchanlerd", name: "Sombat Hanchanlerd" },
  { value: "GPM 36", code: "GPM 36", label: "GPM 36 Areerat Sukudom", name: "Areerat Sukudom" },
  { value: "GPM 38", code: "GPM 38", label: "GPM 38 Rittapon Janrodpai", name: "Rittapon Janrodpai" },
  { value: "GPM 40", code: "GPM 40", label: "GPM 40 Virajchada Sirisongkram", name: "Virajchada Sirisongkram" },
  { value: "GPM 24", code: "GPM 24", label: "GPM 24 Runglawan Sawaiamorn", name: "Runglawan Sawaiamorn" },
  { value: "GPM 57", code: "GPM 57", label: "GPM 57 Ratchapol Kamolmarn", name: "Ratchapol Kamolmarn" },
  { value: "GPM 20", code: "GPM 20", label: "GPM 20 Yodchai Chalermsan", name: "Yodchai Chalermsan" },
  { value: "GPM 49", code: "GPM 49", label: "GPM 49 Usanee Pongsawatdiraksa", name: "Usanee Pongsawatdiraksa" },
  { value: "GPM 13", code: "GPM 13", label: "GPM 13 Pranee Ritthitham", name: "Pranee Ritthitham" },
  { value: "GPM 68", code: "GPM 68", label: "GPM 68 Kanya Inchaithong", name: "Kanya Inchaithong" },
  { value: "GPM 45", code: "GPM 45", label: "GPM 45 Rattiya Sivapiroonthep", name: "Rattiya Sivapiroonthep" },
  { value: "GPM 54", code: "GPM 54", label: "GPM 54 Chanamon Sangbunjerakul", name: "Chanamon Sangbunjerakul" },
  { value: "GPM 67", code: "GPM 67", label: "GPM 67 Sawarin Lertlai", name: "Sawarin Lertlai" },
  { value: "GPM 42", code: "GPM 42", label: "GPM 42 Vacancy", name: "Vacancy" },
  { value: "GPM 48", code: "GPM 48", label: "GPM 48 Natthapong Treepiboon", name: "Natthapong Treepiboon" },
  { value: "GPM 58", code: "GPM 58", label: "GPM 58 Pakpoom Singto", name: "Pakpoom Singto" },
  { value: "GPM 32", code: "GPM 32", label: "GPM 32 Pongthorn Moolmanee", name: "Pongthorn Moolmanee" },
  { value: "GPM 61", code: "GPM 61", label: "GPM 61 Sukanya Prakit", name: "Sukanya Prakit" },
  { value: "GPM 60", code: "GPM 60", label: "GPM 60 Kamonthip Kitwongpak", name: "Kamonthip Kitwongpak" },
  { value: "GPM 53", code: "GPM 53", label: "GPM 53 Sophit Phuengma", name: "Sophit Phuengma" },
  { value: "GPM 12", code: "GPM 12", label: "GPM 12 Sirathan Promdee", name: "Sirathan Promdee" },
  { value: "GPM 47", code: "GPM 47", label: "GPM 47 Jirayut Tanawatana", name: "Jirayut Tanawatana" },
  { value: "GPM 17", code: "GPM 17", label: "GPM 17 Krit Ritkhong", name: "Krit Ritkhong" },
  { value: "GPM 62", code: "GPM 62", label: "GPM 62 Supannida Lohakulchorn", name: "Supannida Lohakulchorn" },
  { value: "GPM 46 Narumon Kantajan", code: "GPM 46", label: "GPM 46 Narumon Kantajan", name: "Narumon Kantajan" },
  { value: "GPM 02", code: "GPM 02", label: "GPM 02 Virunpurt Junwong", name: "Virunpurt Junwong" },
  { value: "GPM 44", code: "GPM 44", label: "GPM 44 Kittayaporn Chaikorn", name: "Kittayaporn Chaikorn" },
  { value: "GPM 59", code: "GPM 59", label: "GPM 59 Patcharin Gungorm", name: "Patcharin Gungorm" },
  { value: "GPM 08", code: "GPM 08", label: "GPM 08 Vacancy - GPM 19 Thanayut Kingbuntao(Acting)", name: "Vacancy - GPM 19 Thanayut Kingbuntao(Acting)" },
  { value: "GPM 63", code: "GPM 63", label: "GPM 63 Chuleeporn Numnual", name: "Chuleeporn Numnual" },
  { value: "GPM 19", code: "GPM 19", label: "GPM 19 Thanayut Kingbuntao", name: "Thanayut Kingbuntao" },
  { value: "GPM 55", code: "GPM 55", label: "GPM 55 Noparat Charoenwuthilarp", name: "Noparat Charoenwuthilarp" },
  { value: "GPM 10", code: "GPM 10", label: "GPM 10 Haruthai Chaiyo", name: "Haruthai Chaiyo" },
  { value: "GPM 15", code: "GPM 15", label: "GPM 15 Kanjanaporn Leepurt", name: "Kanjanaporn Leepurt" },
  { value: "GPM 22", code: "GPM 22", label: "GPM 22 Anon Santawong", name: "Anon Santawong" },
  { value: "GPM 07", code: "GPM 07", label: "GPM 07 Benjawan Klungtub", name: "Benjawan Klungtub" },
  { value: "GPM 25", code: "GPM 25", label: "GPM 25 Suntipap Sangvipak", name: "Suntipap Sangvipak" },
  { value: "GPM 29", code: "GPM 29", label: "GPM 29 Soifa Limcharoenpattanakul", name: "Soifa Limcharoenpattanakul" },
  { value: "GPM 39", code: "GPM 39", label: "GPM 39 Udomsak Boonlee", name: "Udomsak Boonlee" },
  { value: "GPM 31", code: "GPM 31", label: "GPM 31 Radanat Samrit", name: "Radanat Samrit" },
  { value: "GPM 33", code: "GPM 33", label: "GPM 33 Sangchai Thangsitikun", name: "Sangchai Thangsitikun" },
  { value: "GPM 46 Sudjitr Choosri", code: "GPM 46", label: "GPM 46 Sudjitr Choosri", name: "Sudjitr Choosri" },
  { value: "GPM 52", code: "GPM 52", label: "GPM 52 Akarawat Watthanapanyawat", name: "Akarawat Watthanapanyawat" },
  { value: "GPM 21", code: "GPM 21", label: "GPM 21 Nujarin Seekhao", name: "Nujarin Seekhao" },
  { value: "GPM 23", code: "GPM 23", label: "GPM 23 Nitiwat Khanngoen", name: "Nitiwat Khanngoen" },
  { value: "GPM 03", code: "GPM 03", label: "GPM 03 Jenejira Sudee", name: "Jenejira Sudee" },
  { value: "GPM 05", code: "GPM 05", label: "GPM 05 Vacancy - GPM 04 Jatuporn Buttiya(Acting)", name: "Vacancy - GPM 04 Jatuporn Buttiya(Acting)" },
  { value: "GPM 09", code: "GPM 09", label: "GPM 09 Samrit Khanthong", name: "Samrit Khanthong" },
  { value: "GPM 51", code: "GPM 51", label: "GPM 51 Pavorn Maleehorm", name: "Pavorn Maleehorm" },
  { value: "GPM 14", code: "GPM 14", label: "GPM 14 Pathumporn Jantaphan", name: "Pathumporn Jantaphan" },
  { value: "GPM 50", code: "GPM 50", label: "GPM 50 Rungtip Ongkarak", name: "Rungtip Ongkarak" },
  { value: "GPM 04", code: "GPM 04", label: "GPM 04 Jatuporn Buttiya", name: "Jatuporn Buttiya" },
  { value: "GPM 11", code: "GPM 11", label: "GPM 11 Athitichai Sanpong", name: "Athitichai Sanpong" },
  { value: "GPM 18", code: "GPM 18", label: "GPM 18 Valaiporn Khunmat", name: "Valaiporn Khunmat" },
];

export const SFC_PERSONS: PersonLookupOption[] = [
  { value: "SFC - Bangkok 1 - 3", code: "SFC - Bangkok 1 - 3", label: "SFC - Bangkok 1 - 3", name: "Pramote Sangmuang" },
  { value: "SFC - Nonthaburi 2 - 1", code: "SFC - Nonthaburi 2 - 1", label: "SFC - Nonthaburi 2 - 1", name: "Chompoonuch Janchuer" },
  { value: "SFC - Bangkok 2 - 7", code: "SFC - Bangkok 2 - 7", label: "SFC - Bangkok 2 - 7", name: "Janjira Buakhaew" },
  { value: "SFC - Bangkok 1 - 1", code: "SFC - Bangkok 1 - 1", label: "SFC - Bangkok 1 - 1", name: "Uraiwan Kortlakpetch" },
  { value: "SFC - Bangkok 4 - 4", code: "SFC - Bangkok 4 - 4", label: "SFC - Bangkok 4 - 4", name: "Wanalee Janhom" },
  { value: "SFC - Bangkok 4 - 1", code: "SFC - Bangkok 4 - 1", label: "SFC - Bangkok 4 - 1", name: "Rattanapon Trakanjun" },
  { value: "SFC - Bangkok 5 - 2", code: "SFC - Bangkok 5 - 2", label: "SFC - Bangkok 5 - 2", name: "Rattavut Wongwieng" },
  { value: "SFC - Samut Prakan 1 - 1", code: "SFC - Samut Prakan 1 - 1", label: "SFC - Samut Prakan 1 - 1", name: "Sumalee Singyai" },
  { value: "SFC - Bangkok 4 - 5", code: "SFC - Bangkok 4 - 5", label: "SFC - Bangkok 4 - 5", name: "Somtawil Dasri" },
  { value: "SFC - Samut Prakan 1 - 6", code: "SFC - Samut Prakan 1 - 6", label: "SFC - Samut Prakan 1 - 6", name: "Wannaporn Yodkham" },
  { value: "SFC - Bangkok 6 - 4", code: "SFC - Bangkok 6 - 4", label: "SFC - Bangkok 6 - 4", name: "Sarawut Yapruek" },
  { value: "SFC - Bangkok 1 - 5", code: "SFC - Bangkok 1 - 5", label: "SFC - Bangkok 1 - 5", name: "Thitiya Arnumit" },
  { value: "SFC - Nonthaburi 2 - 2", code: "SFC - Nonthaburi 2 - 2", label: "SFC - Nonthaburi 2 - 2", name: "Sujin Chanboonrueang" },
  { value: "SFC - Bangkok 4 - 7", code: "SFC - Bangkok 4 - 7", label: "SFC - Bangkok 4 - 7", name: "Porntaya Naksawat" },
  { value: "SFC - Bangkok 3 - 4", code: "SFC - Bangkok 3 - 4", label: "SFC - Bangkok 3 - 4", name: "Sudarat Jirakajornkul" },
  { value: "SFC - Bangkok 6 - 5", code: "SFC - Bangkok 6 - 5", label: "SFC - Bangkok 6 - 5", name: "Budsara Tangket" },
  { value: "SFC - Bangkok 4 - 3", code: "SFC - Bangkok 4 - 3", label: "SFC - Bangkok 4 - 3", name: "Uraiporn Chueawong" },
  { value: "SFC - Bangkok 3 - 8", code: "SFC - Bangkok 3 - 8", label: "SFC - Bangkok 3 - 8", name: "Sanma Khamka" },
  { value: "SFC - Nonthaburi 1 - 2", code: "SFC - Nonthaburi 1 - 2", label: "SFC - Nonthaburi 1 - 2", name: "Nattaya Nima" },
  { value: "SFC - Bangkok 2 - 4", code: "SFC - Bangkok 2 - 4", label: "SFC - Bangkok 2 - 4", name: "Nattakarn Thongyai" },
  { value: "SFC - Nonthaburi 1 - 3", code: "SFC - Nonthaburi 1 - 3", label: "SFC - Nonthaburi 1 - 3", name: "Saowaphan Charuwichit" },
  { value: "SFC - Bangkok 3 - 2", code: "SFC - Bangkok 3 - 2", label: "SFC - Bangkok 3 - 2", name: "Ranjurn Thongbor" },
  { value: "SFC - Nonthaburi 1 - 1", code: "SFC - Nonthaburi 1 - 1", label: "SFC - Nonthaburi 1 - 1", name: "Aekchai Launchern" },
  { value: "SFC - Bangkok 3 - 1", code: "SFC - Bangkok 3 - 1", label: "SFC - Bangkok 3 - 1", name: "Tanisorn Inon" },
  { value: "SFC - Bangkok 2 - 6", code: "SFC - Bangkok 2 - 6", label: "SFC - Bangkok 2 - 6", name: "Marisa Chumnual" },
  { value: "SFC - Bangkok 6 - 1", code: "SFC - Bangkok 6 - 1", label: "SFC - Bangkok 6 - 1", name: "Tadsaneeya Aunnapan" },
  { value: "SFC - Pathum Thani - 3", code: "SFC - Pathum Thani - 3", label: "SFC - Pathum Thani - 3", name: "Saowaluk Sooksri" },
  { value: "SFC - Pathum Thani - 7", code: "SFC - Pathum Thani - 7", label: "SFC - Pathum Thani - 7", name: "Manita Rachanon" },
  { value: "SFC - Bangkok 3 - 3", code: "SFC - Bangkok 3 - 3", label: "SFC - Bangkok 3 - 3", name: "Manat Mankong" },
  { value: "SFC - Samut Prakan 1 - 3", code: "SFC - Samut Prakan 1 - 3", label: "SFC - Samut Prakan 1 - 3", name: "Surasing Nimduang" },
  { value: "SFC - Pathum Thani - 4", code: "SFC - Pathum Thani - 4", label: "SFC - Pathum Thani - 4", name: "Kanokaorn Supin" },
  { value: "SFC - Nonthaburi 1 - 7", code: "SFC - Nonthaburi 1 - 7", label: "SFC - Nonthaburi 1 - 7", name: "Nutdanai Ooppawattanakul" },
  { value: "SFC - Bangkok 5 - 4", code: "SFC - Bangkok 5 - 4", label: "SFC - Bangkok 5 - 4", name: "Khwanmani Thianthaworn" },
  { value: "SFC - Nonthaburi 2 - 6", code: "SFC - Nonthaburi 2 - 6", label: "SFC - Nonthaburi 2 - 6", name: "Suphamas Radsavang" },
  { value: "SFC - Samut Prakan 2 - 6", code: "SFC - Samut Prakan 2 - 6", label: "SFC - Samut Prakan 2 - 6", name: "Narin Tanhin" },
  { value: "SFC - Chiang Mai - 5", code: "SFC - Chiang Mai - 5", label: "SFC - Chiang Mai - 5", name: "Panphapa Tanukulsiri" },
  { value: "SFC - Chiang Mai - 7", code: "SFC - Chiang Mai - 7", label: "SFC - Chiang Mai - 7", name: "Siwa Serabud" },
  { value: "SFC - Chiang Mai - 4", code: "SFC - Chiang Mai - 4", label: "SFC - Chiang Mai - 4", name: "Janejira Puangapai" },
  { value: "SFC - Pathum Thani - 6", code: "SFC - Pathum Thani - 6", label: "SFC - Pathum Thani - 6", name: "Artittaya Thongprathaung" },
  { value: "SFC - Bangkok 2 - 3", code: "SFC - Bangkok 2 - 3", label: "SFC - Bangkok 2 - 3", name: "Nattapong Setkit" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 2", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 2", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 2", name: "Kanyaphak Mangtha" },
  { value: "SFC - Bangkok 6 - 2", code: "SFC - Bangkok 6 - 2", label: "SFC - Bangkok 6 - 2", name: "Songphol Anusornwongsuk" },
  { value: "SFC - Bangkok 4 - 2", code: "SFC - Bangkok 4 - 2", label: "SFC - Bangkok 4 - 2", name: "Pimonwan Littiyotin" },
  { value: "SFC - Nonthaburi 1 - 6", code: "SFC - Nonthaburi 1 - 6", label: "SFC - Nonthaburi 1 - 6", name: "Duennapa Pothirach" },
  { value: "SFC - Samut Prakan 2 - 5", code: "SFC - Samut Prakan 2 - 5", label: "SFC - Samut Prakan 2 - 5", name: "Kritha Piromsook" },
  { value: "SFC - Pathum Thani - 2", code: "SFC - Pathum Thani - 2", label: "SFC - Pathum Thani - 2", name: "Siriporn Ketpimon" },
  { value: "SFC - Pathum Thani - 8", code: "SFC - Pathum Thani - 8", label: "SFC - Pathum Thani - 8", name: "Sunisa Rosumran" },
  { value: "SFC - Pathum Thani - 5", code: "SFC - Pathum Thani - 5", label: "SFC - Pathum Thani - 5", name: "Purin Boonchuy" },
  { value: "SFC - Bangkok 3 - 6", code: "SFC - Bangkok 3 - 6", label: "SFC - Bangkok 3 - 6", name: "Seksan Thongon" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 5", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 5", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 5", name: "Choosri Kruypriang" },
  { value: "SFC - Samut Prakan 1 - 5", code: "SFC - Samut Prakan 1 - 5", label: "SFC - Samut Prakan 1 - 5", name: "Chidchanok Chumjai" },
  { value: "SFC - Bangkok 2 - 2", code: "SFC - Bangkok 2 - 2", label: "SFC - Bangkok 2 - 2", name: "Suwannun Pamulila" },
  { value: "SFC - Samut Prakan 2 - 8", code: "SFC - Samut Prakan 2 - 8", label: "SFC - Samut Prakan 2 - 8", name: "Apinya Phetpradit" },
  { value: "SFC - Bangkok 5 - 3", code: "SFC - Bangkok 5 - 3", label: "SFC - Bangkok 5 - 3", name: "Jenjira Phrompanya" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 4", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 4", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 4", name: "Jakkrit Dasuk" },
  { value: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 6", code: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 6", label: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 6", name: "Rujinda Kaewjinda" },
  { value: "SFC - Bangkok 4 - 6", code: "SFC - Bangkok 4 - 6", label: "SFC - Bangkok 4 - 6", name: "Panyarat Maneeta" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 6", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 6", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 6", name: "Mayuree Tummachat" },
  { value: "SFC - Bangkok 5 - 1", code: "SFC - Bangkok 5 - 1", label: "SFC - Bangkok 5 - 1", name: "Waltudee Weangsima" },
  { value: "SFC - Nonthaburi 2 - 3", code: "SFC - Nonthaburi 2 - 3", label: "SFC - Nonthaburi 2 - 3", name: "Anuthida Sawai" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 7", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 7", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 7", name: "Proy Romgred" },
  { value: "SFC - Samut Prakan 2 - 4", code: "SFC - Samut Prakan 2 - 4", label: "SFC - Samut Prakan 2 - 4", name: "Sirijanya Jaiyen" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 5", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 5", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 5", name: "Chairot Puraya" },
  { value: "SFC - Samut Prakan 1 - 4", code: "SFC - Samut Prakan 1 - 4", label: "SFC - Samut Prakan 1 - 4", name: "Kaewta Boonme" },
  { value: "SFC - Bangkok 6 - 6", code: "SFC - Bangkok 6 - 6", label: "SFC - Bangkok 6 - 6", name: "Noi Jaengmul" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 2", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 2", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 2", name: "Kanda Mongkolpariwat" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 6", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 6", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 6", name: "Prapassara Padpid" },
  { value: "SFC - Bangkok 5 - 6", code: "SFC - Bangkok 5 - 6", label: "SFC - Bangkok 5 - 6", name: "Taveesak Kuisawang" },
  { value: "SFC - Chiang Mai - 3", code: "SFC - Chiang Mai - 3", label: "SFC - Chiang Mai - 3", name: "Poolsawat Thanunchai" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 6", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 6", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 6", name: "Sanya Nampitak" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 3", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 3", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 3", name: "Tanit Siriprakaikun" },
  { value: "SFC - Bangkok 1 - 6", code: "SFC - Bangkok 1 - 6", label: "SFC - Bangkok 1 - 6", name: "Watcharachai Noonate" },
  { value: "SFC - Bangkok 5 - 5", code: "SFC - Bangkok 5 - 5", label: "SFC - Bangkok 5 - 5", name: "Janjira Deephicharn" },
  { value: "SFC - Bangkok 6 - 3", code: "SFC - Bangkok 6 - 3", label: "SFC - Bangkok 6 - 3", name: "Kaweewat Apainok" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 1", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 1", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 1", name: "Kasorn Keawduangtiean" },
  { value: "SFC - Chonburi 1 - 10", code: "SFC - Chonburi 1 - 10", label: "SFC - Chonburi 1 - 10", name: "Phatcharaphon Chankamloi" },
  { value: "SFC - Chonburi 1 - 8", code: "SFC - Chonburi 1 - 8", label: "SFC - Chonburi 1 - 8", name: "Artit Darasard" },
  { value: "SFC - Samut Prakan 2 - 7", code: "SFC - Samut Prakan 2 - 7", label: "SFC - Samut Prakan 2 - 7", name: "Orada Nuchna" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 3", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 3", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 3", name: "Waraporn Teprak" },
  { value: "SFC - Pathum Thani - 1", code: "SFC - Pathum Thani - 1", label: "SFC - Pathum Thani - 1", name: "Niphon Yabkay" },
  { value: "SFC - Chonburi 2 - 1", code: "SFC - Chonburi 2 - 1", label: "SFC - Chonburi 2 - 1", name: "Nipa Mipang" },
  { value: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 2", code: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 2", label: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 2", name: "Pranee Potalay" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 4", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 4", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 4", name: "Nipaporn Pakpian" },
  { value: "SFC - Chonburi 1 - 4", code: "SFC - Chonburi 1 - 4", label: "SFC - Chonburi 1 - 4", name: "Dahwan Nantakhan" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 4", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 4", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 4", name: "Jintana Preakjinda" },
  { value: "SFC - Chiang Rai, Lampang, Phayao - 7", code: "SFC - Chiang Rai, Lampang, Phayao - 7", label: "SFC - Chiang Rai, Lampang, Phayao - 7", name: "Kannika Kheunpunya" },
  { value: "SFC - Lop Buri, Saraburi - 2", code: "SFC - Lop Buri, Saraburi - 2", label: "SFC - Lop Buri, Saraburi - 2", name: "Duangmanee Chomkaew" },
  { value: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 3", code: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 3", label: "SFC - Phetburi, PKN, Ratchaburi, Samut SakhonSongkhram - 3", name: "Nittayata Jindachot" },
  { value: "SFC - Chiang Rai, Lampang, Phayao - 6", code: "SFC - Chiang Rai, Lampang, Phayao - 6", label: "SFC - Chiang Rai, Lampang, Phayao - 6", name: "Supika Tachachal" },
  { value: "SFC - Bangkok 1 - 7", code: "SFC - Bangkok 1 - 7", label: "SFC - Bangkok 1 - 7", name: "Janjira Teaymana" },
  { value: "SFC - Lop Buri, Saraburi - 6", code: "SFC - Lop Buri, Saraburi - 6", label: "SFC - Lop Buri, Saraburi - 6", name: "Nopphanut Jureemas" },
  { value: "SFC - Lop Buri, Saraburi - 3", code: "SFC - Lop Buri, Saraburi - 3", label: "SFC - Lop Buri, Saraburi - 3", name: "Wattana Charoenvanich" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 2", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 2", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 2", name: "Aekarin Wichai" },
  { value: "SFC - Lop Buri, Saraburi - 4", code: "SFC - Lop Buri, Saraburi - 4", label: "SFC - Lop Buri, Saraburi - 4", name: "Jesada Aiemsathan" },
  { value: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 1", code: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 1", label: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 1", name: "Kanokkol Sanoon" },
  { value: "SFC - Chiang Rai, Lampang, Phayao - 4", code: "SFC - Chiang Rai, Lampang, Phayao - 4", label: "SFC - Chiang Rai, Lampang, Phayao - 4", name: "Sirion Prommin" },
  { value: "SFC - Chiang Rai, Lampang, Phayao - 1", code: "SFC - Chiang Rai, Lampang, Phayao - 1", label: "SFC - Chiang Rai, Lampang, Phayao - 1", name: "Wilaiporn Khumrin" },
  { value: "SFC - Khon Kaen - 7", code: "SFC - Khon Kaen - 7", label: "SFC - Khon Kaen - 7", name: "Kulprawee Phuso" },
  { value: "SFC - Lop Buri, Saraburi - 5", code: "SFC - Lop Buri, Saraburi - 5", label: "SFC - Lop Buri, Saraburi - 5", name: "Wiladluk Sumpoatong" },
  { value: "SFC - Lop Buri, Saraburi - 1", code: "SFC - Lop Buri, Saraburi - 1", label: "SFC - Lop Buri, Saraburi - 1", name: "Khampod Panosak" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 1", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 1", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 1", name: "Thitima Udommai" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 7", code: "SFC - Chanthaburi, Rayong, Trat - 7", label: "SFC - Chanthaburi, Rayong, Trat - 7", name: "Suwena Siriphan" },
  { value: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 4", code: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 4", label: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 4", name: "Phanthira Raksangob" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 6", code: "SFC - Chanthaburi, Rayong, Trat - 6", label: "SFC - Chanthaburi, Rayong, Trat - 6", name: "Nutcha Pathummanon" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 4", code: "SFC - Nakhon Si Thammarat, Surat Thani - 4", label: "SFC - Nakhon Si Thammarat, Surat Thani - 4", name: "Arporn Lekphet" },
  { value: "SFC - Khon Kaen - 2", code: "SFC - Khon Kaen - 2", label: "SFC - Khon Kaen - 2", name: "Sukhontha Duangjumpa" },
  { value: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 4", code: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 4", label: "SFC - Chachoengsao, Nakhonnayok, Prachin Buri, Sa Kaeo - 4", name: "Khetkaew Pengkonsarn" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 1", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 1", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 1", name: "Kometh Seetararom" },
  { value: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 5", code: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 5", label: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 5", name: "Sarawut Thiangtrong" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 2", code: "SFC - Chanthaburi, Rayong, Trat - 2", label: "SFC - Chanthaburi, Rayong, Trat - 2", name: "Kamonthip Sukkasem" },
  { value: "SFC - Chiang Mai - 6", code: "SFC - Chiang Mai - 6", label: "SFC - Chiang Mai - 6", name: "Naree Jaijanta" },
  { value: "SFC - Nakhon Ratchasima - 8", code: "SFC - Nakhon Ratchasima - 8", label: "SFC - Nakhon Ratchasima - 8", name: "Papungkorn Utoksiri" },
  { value: "SFC - Nakhon Ratchasima - 1", code: "SFC - Nakhon Ratchasima - 1", label: "SFC - Nakhon Ratchasima - 1", name: "Thidarat Thitinijjaree" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 4", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 4", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 4", name: "Wadsamon Saksommon" },
  { value: "SFC - Nakhon Ratchasima - 7", code: "SFC - Nakhon Ratchasima - 7", label: "SFC - Nakhon Ratchasima - 7", name: "Thitiwit Chompupaosiri" },
  { value: "SFC - Nakhon Ratchasima - 2", code: "SFC - Nakhon Ratchasima - 2", label: "SFC - Nakhon Ratchasima - 2", name: "Suwanan Jungklang" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 8", code: "SFC - Chanthaburi, Rayong, Trat - 8", label: "SFC - Chanthaburi, Rayong, Trat - 8", name: "Kowit Prabfang" },
  { value: "SFC - Chaiyaphum, Phetchabun,Phichit - 3", code: "SFC - Chaiyaphum, Phetchabun,Phichit - 3", label: "SFC - Chaiyaphum, Phetchabun,Phichit - 3", name: "Tranthip Wanjang" },
  { value: "SFC - Khon Kaen - 1", code: "SFC - Khon Kaen - 1", label: "SFC - Khon Kaen - 1", name: "Weerasak Suton" },
  { value: "SFC - Khon Kaen - 6", code: "SFC - Khon Kaen - 6", label: "SFC - Khon Kaen - 6", name: "Tidarat Noyha" },
  { value: "SFC - Khon Kaen - 8", code: "SFC - Khon Kaen - 8", label: "SFC - Khon Kaen - 8", name: "Kanlaya Poophanee" },
  { value: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 1", code: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 1", label: "SFC - Angthong, Chainat, Ayutthaya, Singburi, Uthai - 1", name: "Nisarat Tochim" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 4", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 4", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 4", name: "Dongduan Suikin" },
  { value: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 5", code: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 5", label: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 5", name: "Wichshuta Pongsri" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 5", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 5", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 5", name: "Sriworn Nontamat" },
  { value: "SFC - Chonburi 2 - 10", code: "SFC - Chonburi 2 - 10", label: "SFC - Chonburi 2 - 10", name: "Waranya Sukawong" },
  { value: "SFC - Chaiyaphum, Phetchabun,Phichit - 5", code: "SFC - Chaiyaphum, Phetchabun,Phichit - 5", label: "SFC - Chaiyaphum, Phetchabun,Phichit - 5", name: "Panadda Phookhongna" },
  { value: "SFC - Khon Kaen - 4", code: "SFC - Khon Kaen - 4", label: "SFC - Khon Kaen - 4", name: "Veerawat Thana" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 1", code: "SFC - Nakhon Si Thammarat, Surat Thani - 1", label: "SFC - Nakhon Si Thammarat, Surat Thani - 1", name: "Somrith Inosot" },
  { value: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 4", code: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 4", label: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 4", name: "Jindawarin Sangvalprai" },
  { value: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 5", code: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 5", label: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 5", name: "Worakan Rueangsi" },
  { value: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 5", code: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 5", label: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 5", name: "Suriya Spantee" },
  { value: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 3", code: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 3", label: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 3", name: "Nattika Nuansri" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 1", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 1", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 1", name: "Arthity Phimpthaisong" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 5", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 5", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 5", name: "Rachanon Nanthaphet" },
  { value: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 6", code: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 6", label: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 6", name: "Sathaporn Chitpinitmaitri" },
  { value: "SFC - Buriram, Roi Et, Surin - 2", code: "SFC - Buriram, Roi Et, Surin - 2", label: "SFC - Buriram, Roi Et, Surin - 2", name: "Wirub Wongkaso" },
  { value: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 1", code: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 1", label: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 1", name: "Pornpong Wongpontara" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 5", code: "SFC - Nakhon Si Thammarat, Surat Thani - 5", label: "SFC - Nakhon Si Thammarat, Surat Thani - 5", name: "Wanna Injan" },
  { value: "SFC - Chaiyaphum, Phetchabun,Phichit - 4", code: "SFC - Chaiyaphum, Phetchabun,Phichit - 4", label: "SFC - Chaiyaphum, Phetchabun,Phichit - 4", name: "Pakawan Chokhom" },
  { value: "SFC - Chonburi 2 - 2", code: "SFC - Chonburi 2 - 2", label: "SFC - Chonburi 2 - 2", name: "Narumol Chooyingsagulthip" },
  { value: "SFC - Chonburi 2 - 3", code: "SFC - Chonburi 2 - 3", label: "SFC - Chonburi 2 - 3", name: "Patthama Sirasa" },
  { value: "SFC - Chonburi 2 - 8", code: "SFC - Chonburi 2 - 8", label: "SFC - Chonburi 2 - 8", name: "Suwanan Somkaney" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 3", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 3", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 3", name: "Arthitaya Rattanasiri" },
  { value: "SFC - Buriram, Roi Et, Surin - 5", code: "SFC - Buriram, Roi Et, Surin - 5", label: "SFC - Buriram, Roi Et, Surin - 5", name: "Ratchadaporn Sangsurin" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 2", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 2", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 2", name: "Mongkol Pasetago" },
  { value: "SFC - Chonburi 2 - 5", code: "SFC - Chonburi 2 - 5", label: "SFC - Chonburi 2 - 5", name: "Rachanee Tongbang" },
  { value: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 6", code: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 6", label: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 6", name: "Sunita Hamden" },
  { value: "SFC - Chaiyaphum, Phetchabun,Phichit - 7", code: "SFC - Chaiyaphum, Phetchabun,Phichit - 7", label: "SFC - Chaiyaphum, Phetchabun,Phichit - 7", name: "Khanittha Chaioelkhai" },
  { value: "SFC - Chaiyaphum, Phetchabun,Phichit - 2", code: "SFC - Chaiyaphum, Phetchabun,Phichit - 2", label: "SFC - Chaiyaphum, Phetchabun,Phichit - 2", name: "Anuthida Seechai" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 4", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 4", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 4", name: "Anunthep Chaiya" },
  { value: "SFC - Chonburi 2 - 9", code: "SFC - Chonburi 2 - 9", label: "SFC - Chonburi 2 - 9", name: "Nareerat Limbunyaprasert" },
  { value: "SFC - Buriram, Roi Et, Surin - 4", code: "SFC - Buriram, Roi Et, Surin - 4", label: "SFC - Buriram, Roi Et, Surin - 4", name: "Preeyanuch Jiamsakul" },
  { value: "SFC - Buriram, Roi Et, Surin - 1", code: "SFC - Buriram, Roi Et, Surin - 1", label: "SFC - Buriram, Roi Et, Surin - 1", name: "Kritsaraporn Chomphupit" },
  { value: "SFC - Buriram, Roi Et, Surin - 3", code: "SFC - Buriram, Roi Et, Surin - 3", label: "SFC - Buriram, Roi Et, Surin - 3", name: "Kwanruedi Pholsri" },
  { value: "SFC - Buriram, Roi Et, Surin - 7", code: "SFC - Buriram, Roi Et, Surin - 7", label: "SFC - Buriram, Roi Et, Surin - 7", name: "Ratchapon Thongsek" },
  { value: "SFC - Kalasin, Maha Sarakham, Mukdahan - 7", code: "SFC - Kalasin, Maha Sarakham, Mukdahan - 7", label: "SFC - Kalasin, Maha Sarakham, Mukdahan - 7", name: "Sattinee Amatmontree" },
  { value: "SFC - Chonburi 1 - 5", code: "SFC - Chonburi 1 - 5", label: "SFC - Chonburi 1 - 5", name: "Supattra Sakornkaew" },
  { value: "SFC - Khon Kaen - 3", code: "SFC - Khon Kaen - 3", label: "SFC - Khon Kaen - 3", name: "Samai Saenarj" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 1", code: "SFC - Chanthaburi, Rayong, Trat - 1", label: "SFC - Chanthaburi, Rayong, Trat - 1", name: "Nootchawalee Saithong" },
  { value: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 1", code: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 1", label: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 1", name: "Thanattha Klangchawiang" },
  { value: "SFC - Chiang Mai - 1", code: "SFC - Chiang Mai - 1", label: "SFC - Chiang Mai - 1", name: "Watcharaphan Panya" },
  { value: "SFC - Buriram, Roi Et, Surin - 6", code: "SFC - Buriram, Roi Et, Surin - 6", label: "SFC - Buriram, Roi Et, Surin - 6", name: "Panutda Sompong" },
  { value: "SFC - Khon Kaen - 5", code: "SFC - Khon Kaen - 5", label: "SFC - Khon Kaen - 5", name: "Sukanya Naodom" },
  { value: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 2", code: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 2", label: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 2", name: "Sudjai Klouwmerng" },
  { value: "SFC - Nonthaburi 2 - 4", code: "SFC - Nonthaburi 2 - 4", label: "SFC - Nonthaburi 2 - 4", name: "Tanandorn Kraichuay" },
  { value: "SFC - Chonburi 1 - 6", code: "SFC - Chonburi 1 - 6", label: "SFC - Chonburi 1 - 6", name: "Pairoa Wichanpong" },
  { value: "SFC - Chonburi 1 - 3", code: "SFC - Chonburi 1 - 3", label: "SFC - Chonburi 1 - 3", name: "Suwaphan Dumrongsri" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 5", code: "SFC - Chanthaburi, Rayong, Trat - 5", label: "SFC - Chanthaburi, Rayong, Trat - 5", name: "Tawin Boonglom" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 7", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 7", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 7", name: "Kwanprapa Poomarin" },
  { value: "SFC - Nakhon Ratchasima - 6", code: "SFC - Nakhon Ratchasima - 6", label: "SFC - Nakhon Ratchasima - 6", name: "Thidarat Chosoongnien" },
  { value: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 6", code: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 6", label: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 6", name: "Watchara Boonchuai" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 7", code: "SFC - Nakhon Si Thammarat, Surat Thani - 7", label: "SFC - Nakhon Si Thammarat, Surat Thani - 7", name: "Pharuedet Khumsut" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 8", code: "SFC - Nakhon Si Thammarat, Surat Thani - 8", label: "SFC - Nakhon Si Thammarat, Surat Thani - 8", name: "Wanitchaya Sahwatniam" },
  { value: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 3", code: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 3", label: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 3", name: "Thanchanok Matayakoon" },
  { value: "SFC - Nakhon Si Thammarat, Surat Thani - 3", code: "SFC - Nakhon Si Thammarat, Surat Thani - 3", label: "SFC - Nakhon Si Thammarat, Surat Thani - 3", name: "Atittiya Phuetsing" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 5", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 5", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 5", name: "Jaruwan Chaiano" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 5", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 5", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 5", name: "Thiyarat Lertchotipitak" },
  { value: "SFC - Nakhon Ratchasima - 5", code: "SFC - Nakhon Ratchasima - 5", label: "SFC - Nakhon Ratchasima - 5", name: "Malee Boonma" },
  { value: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 5", code: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 5", label: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 5", name: "Damrongchai Phaengkham" },
  { value: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 2", code: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 2", label: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 2", name: "Thammanun Sanguansri" },
  { value: "SFC - Chanthaburi, Rayong, Trat - 3", code: "SFC - Chanthaburi, Rayong, Trat - 3", label: "SFC - Chanthaburi, Rayong, Trat - 3", name: "Tutiya Sangdang" },
  { value: "SFC - Chonburi 1 - 2", code: "SFC - Chonburi 1 - 2", label: "SFC - Chonburi 1 - 2", name: "Tanich Niltes" },
  { value: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 7", code: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 7", label: "SFC - Pattani, Phatthalung, Satun, Songkhla, Trang - 7", name: "Abdulmalik Thongieen" },
  { value: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 4", code: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 4", label: "SFC - Amnatcharoen, Sisaket, Ubonratchathani, Yasothon - 4", name: "Utumporn Yangyuen" },
  { value: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 1", code: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 1", label: "SFC - Chumphon, Krabi, Phangnga, Phuket, Ranong - 1", name: "Wanchat Pongsawang" },
  { value: "SFC - Chiang Rai, Lampang, Phayao - 5", code: "SFC - Chiang Rai, Lampang, Phayao - 5", label: "SFC - Chiang Rai, Lampang, Phayao - 5", name: "Atthapol Srichana" },
  { value: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 5", code: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 5", label: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 5", name: "Soyraya Milung" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 1", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 1", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 1", name: "Junpen Nasuantassanee" },
  { value: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 1", code: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 1", label: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 1", name: "Sudarat Suanta" },
  { value: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 2", code: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 2", label: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 2", name: "Priyanuch Somsri" },
  { value: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 4", code: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 4", label: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 4", name: "Chanitsara Chooarom" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 9", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 9", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 9", name: "Saitip Tongpan" },
  { value: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 6", code: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 6", label: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 6", name: "Oatsawin Suwanmajo" },
  { value: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 2", code: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 2", label: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 2", name: "Samitanan Pangthong" },
  { value: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 3", code: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 3", label: "SFC - Bueng Kan, Nakhon Phanom, Nong Khai, Sakon Nakhon - 3", name: "Wannapha Mungthirat" },
  { value: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 3", code: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 3", label: "SFC - Nan, Phitsanulok, Phrae, Uttaradit - 3", name: "Kamonchanok Kongtongnok" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 10", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 10", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 10", name: "Anuyat Sriburin" },
  { value: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 1", code: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 1", label: "SFC - Kamphaeng Phet, Nakhon Sawan, Sukhothai, Tak - 1", name: "Bhatarawalan Jumnae" },
  { value: "SFC - Chonburi 1 - 1", code: "SFC - Chonburi 1 - 1", label: "SFC - Chonburi 1 - 1", name: "Teanchai Tudteam" },
  { value: "SFC - Chonburi 1 - 7", code: "SFC - Chonburi 1 - 7", label: "SFC - Chonburi 1 - 7", name: "Saowanee Orkaoyoy" },
  { value: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 8", code: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 8", label: "SFC - Loei, Nong Bua Lam Phu, Udon Thani - 8", name: "Khwanruean Sankaew" },
  { value: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 3", code: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 3", label: "SFC - Kanchanaburi, Nakhon Pathom, Suphan Buri - 3", name: "Piyawan Chommuangpak" },
  { value: "SFC - Nonthaburi 2 - 7", code: "SFC - Nonthaburi 2 - 7", label: "SFC - Nonthaburi 2 - 7", name: "Sunisa Poolklaiwong" },
  { value: "SFC - Chiang Mai - 2", code: "SFC - Chiang Mai - 2", label: "SFC - Chiang Mai - 2", name: "Prachan Nanthachai" },
  { value: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 6", code: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 6", label: "SFC - Chiang Mai, Lamphun, Mae Hong Son - 6", name: "Danupon Promkankaew" },
];
