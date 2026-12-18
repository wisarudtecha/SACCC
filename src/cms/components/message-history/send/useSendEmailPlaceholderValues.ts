// src/cms/components/message-history/send/useSendEmailPlaceholderValues.ts
//
// What the send screen can show as a data field's VALUE, as opposed to its label.
//
// THE RULE: only values the frontend actually holds. The frontend does not resolve placeholders (the
// backend does that at send time), so every value here comes from the CASE RECORD the screen already
// loads — `GET /dispatch/{caseId}/SOP` — keyed by the LAST SEGMENT of the backend's placeholder key
// (`cms.case.id` -> `id`). A field with no counterpart on the record keeps its label; nothing is
// estimated, formatted to look nicer than it is, or invented.
//
// WHAT IS DELIBERATELY NOT MAPPED: anything the record only stores as an ID (`statusId`,
// `caseTypeId`, `countryId`, …) and anything that lives on another record (customer name, store name,
// area names). Printing `8f2c…` where a status name belongs would look like a real value and be
// worse than the label.
import { useMemo } from "react";
import { useGetCaseSopQuery } from "@/cms/store/api/dispatch";
import type { CaseSop } from "@/cms/types/dispatch";

/** One SOP record -> the values this screen may display, keyed by the placeholder's last segment. */
export const buildCasePlaceholderValues = (
  sop: CaseSop | undefined,
  caseId: string
): Record<string, string> => {
  const values: Record<string, string> = {};
  const put = (key: string, value: unknown) => {
    if (typeof value === "string" && value.trim() !== "") {
      values[key] = value.trim();
      return;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      values[key] = String(value);
    }
  };

  put("id", caseId || sop?.caseId);
  if (!sop) {
    return values;
  }

  put("caseid", sop.caseId);
  put("priority", sop.priority);
  put("source", sop.source);
  put("origin", sop.source);
  put("phone", sop.phoneNo);
  put("detail", sop.caseDetail);
  put("casedetail", sop.caseDetail);
  put("locationdesc", sop.caseLocAddrDecs);
  // `caseLocAddr` is a string OR a parsed object; only the string form is displayable as-is.
  put("locationaddr", typeof sop.caseLocAddr === "string" ? sop.caseLocAddr : undefined);
  put("createdat", sop.createdAt ?? sop.createdDate);
  put("openedat", sop.createdDate ?? sop.createdAt);
  put("startedat", sop.startedDate);
  put("closedat", sop.closedDate);
  put("receivedat", sop.receivedDate);
  put("createdby", sop.createdBy);
  put("updatedby", sop.updatedBy);
  put("resultdetail", sop.resDetail);
  put("deviceid", sop.deviceId);
  put("caseversion", sop.caseVersion);
  put("refercaseid", sop.referCaseId);
  put("sla", sop.caseDuration > 0 ? String(sop.caseDuration) : undefined);

  return values;
};

/**
 * The values for one case, from the SOP read the rest of the case screens already use.
 *
 * `skip`ped without a case id, so a global context never asks for one.
 */
export const useSendEmailPlaceholderValues = (caseId: string): Record<string, string> => {
  const { data } = useGetCaseSopQuery({ caseId }, { skip: caseId.trim() === "" });
  const sop = data?.data as CaseSop | undefined;

  return useMemo(() => buildCasePlaceholderValues(sop, caseId), [caseId, sop]);
};
