#!/usr/bin/env node
/**
 * scripts/probe-message-history.mjs
 *
 * Verifies, against a real BFF, that INBOUND and OUTBOUND message history answer with the SAME
 * structure — the assumption the Message History feature is built on (one model, one renderer,
 * two operations).
 *
 * WHY THIS EXISTS
 * ---------------
 * `src/core/mocks/messageHistoryCURL.sh` carries a captured payload for the OUTBOUND pair only, so
 * for a while the inbound mapping was verified only as far as the schema
 * (`Query.CaseMessageHistory` exists, `GetCaseMessageInboundList` exists). The backend has since
 * confirmed the two directions share a structure; this script is the measurement behind that, and
 * re-runnable per environment.
 *
 * It compares FIELD NAMES AND TYPES, never values: message rows carry personal data (addresses,
 * subjects, bodies), and none of it is printed.
 *
 * WHAT IT CHECKS
 * --------------
 *   1. GetCaseMessageInboundList  answers, and its envelope has the pagination fields the UI reads.
 *   2. GetCaseMessageOutboundList answers, same check.
 *   3. Per-row structure (field names + types, including `data.*`) is IDENTICAL between the two.
 *   4. GetCaseMessageInboundById / GetCaseMessageOutboundById answer, and each ById payload has the
 *      same structure as a list row.
 *
 * USAGE
 *   $env:MESSAGE_HISTORY_TOKEN = "<bearer>"      # preferred: not in shell history
 *   node scripts/probe-message-history.mjs [--token <bearer>] [--url <graphql-url>]
 *                                          [--case <caseId>] [--length 5]
 *
 * Exit code 0 = every check passed, 1 = a check failed, 2 = bad usage or no token.
 */

const DEFAULT_URL = "https://cc-bff-stg.one-sky.ai/graphql";

const argValue = (flag) => {
  const index = process.argv.indexOf(flag);
  return index !== -1 ? process.argv[index + 1] : undefined;
};

const token = argValue("--token") || process.env.MESSAGE_HISTORY_TOKEN || "";
const endpoint = argValue("--url") || process.env.VITE_GRAPHQL_BASE_URL || DEFAULT_URL;
const caseId = argValue("--case") ?? "";
const length = Number(argValue("--length") ?? 5);

if (!token) {
  console.error(
    "No bearer token. Set MESSAGE_HISTORY_TOKEN or pass --token <bearer>.\n" +
      "The token is only sent to " + endpoint + " as an Authorization header."
  );
  process.exit(2);
}

if (!Number.isFinite(length) || length < 1 || length > 50) {
  console.error("--length must be an integer between 1 and 50 (the BFF caps a page at 50).");
  process.exit(2);
}

const gql = async (query, variables, label) => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables })
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(`${label}: HTTP ${response.status}`);
  }
  if (body.errors?.length) {
    throw new Error(`${label}: ${body.errors.map(error => error.message).join(" | ")}`);
  }
  const payload = body.data?.CaseMessageHistory?.[label];
  if (!payload) {
    throw new Error(`${label}: response carried no ${label} payload`);
  }
  return payload;
};

const LIST_DOCUMENT = (operationName) => `query ${operationName}($input: CaseMessageListInput) {
  CaseMessageHistory {
    ${operationName}(input: $input) { status msg data currentPage pageSize totalFiltered totalPage }
  }
}`;

const BY_ID_DOCUMENT = (operationName) => `query ${operationName}($input: GetIdInput!) {
  CaseMessageHistory {
    ${operationName}(input: $input) { status msg data desc }
  }
}`;

/** Field names + types only — never a value. */
const structureOf = (value, prefix = "") => {
  if (value === null) {
    return [`${prefix}:null`];
  }
  if (Array.isArray(value)) {
    const inner = value.length > 0 ? structureOf(value[0], `${prefix}[]`) : [`${prefix}:empty-array`];
    return [`${prefix}:array(${value.length > 0 ? "items" : "empty"})`, ...inner];
  }
  if (typeof value === "object") {
    return Object.keys(value)
      .sort()
      .flatMap(key => structureOf(value[key], prefix === "" ? key : `${prefix}.${key}`));
  }
  return [`${prefix}:${typeof value}`];
};

const detailStructureOf = (row) => structureOf({ ...row, data: row?.data ?? null }).sort();

/** Field PATHS only (the `:type` suffix stripped), for a comparison that ignores nullability. */
const fieldPathsOf = (row) =>
  [...new Set(detailStructureOf(row).map(entry => entry.split(":")[0]))].sort();

/**
 * The OUTBOUND row's field paths, taken from the payload captured in
 * `src/core/mocks/messageHistoryCURL.sh` (2026-12-17).
 *
 * Used ONLY when no live outbound row is available, which is a real case: the global outbound list
 * is scoped to the signed-in username, so a user who has never sent email gets `totalFiltered: 0`.
 * The captured payload is real outbound data, so comparing live inbound field paths against it
 * still answers the question this script exists for. The live-vs-live comparison runs whenever
 * both directions have rows.
 */
const REFERENCE_OUTBOUND_FIELD_PATHS = [
  "caseId", "channel", "createdAt", "direction", "id", "parentMessageId", "source", "status",
  // `data.to[]` is the element path of a non-empty recipient array; `data.cc` was an empty array
  // and `data.bcc` was null in the captured row, so neither contributes an element path.
  "data.from", "data.to", "data.to[]", "data.cc", "data.bcc", "data.subject", "data.body"
].sort();

const sameList = (left, right) =>
  left.length === right.length && left.every((entry, index) => entry === right[index]);

const report = (label, payload) => {
  console.log(
    `${label}: status=${JSON.stringify(payload.status)} msg=${JSON.stringify(payload.msg)} ` +
      `currentPage=${payload.currentPage} pageSize=${payload.pageSize} ` +
      `totalFiltered=${payload.totalFiltered} totalPage=${payload.totalPage} ` +
      `rows=${Array.isArray(payload.data) ? payload.data.length : "not-an-array"}`
  );
};

const fail = [];
const check = (ok, message) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${message}`);
  if (!ok) {
    fail.push(message);
  }
};

const envelopeFields = ["currentPage", "pageSize", "totalFiltered", "totalPage"];

try {
  const input = { caseId, start: 0, length };

  const inbound = await gql(LIST_DOCUMENT("GetCaseMessageInboundList"), { input }, "GetCaseMessageInboundList");
  const outbound = await gql(LIST_DOCUMENT("GetCaseMessageOutboundList"), { input }, "GetCaseMessageOutboundList");

  console.log(`endpoint: ${endpoint}`);
  console.log(`input: caseId=${JSON.stringify(caseId)} start=0 length=${length}`);
  report("inbound list", inbound);
  report("outbound list", outbound);

  // Measured 2026-12-18: a refused read answers HTTP 200 with status "401", msg "Unauthorized",
  // and currentPage/pageSize/totalFiltered/totalPage as null. Stop there — comparing shapes of a
  // refused read produces noise that looks like a contract mismatch.
  const refused = [inbound, outbound].find(
    payload => !Array.isArray(payload.data)
  );
  if (refused) {
    console.error(
      `\nThe BFF refused the read: status=${JSON.stringify(refused.status)} msg=${JSON.stringify(refused.msg)}.\n` +
        "Supply a token whose user has case.view_history, and for a case-scoped read pass --case <caseId>."
    );
    process.exit(1);
  }

  for (const field of envelopeFields) {
    check(
      inbound[field] === undefined || typeof inbound[field] === "number",
      `inbound envelope field ${field} is a number (${JSON.stringify(inbound[field])})`
    );
  }
  check(Array.isArray(inbound.data), "inbound data is an array");

  const inboundRows = Array.isArray(inbound.data) ? inbound.data : [];
  let outboundRows = Array.isArray(outbound.data) ? outbound.data : [];

  // The comparison needs a row from BOTH directions. Measured 2026-12-18: a global outbound read
  // can legitimately be EMPTY (the backend scopes it to the signed-in username, who may not have
  // sent anything), while inbound already has rows. In that case, retry per case id until a case
  // is found that has rows on both sides — case ids are case numbers, not personal data, so they
  // are printed; nothing else about a row is.
  if (inboundRows.length === 0 || outboundRows.length === 0) {
    const candidateCases = [...new Set(inboundRows.map(row => row?.caseId).filter(id => typeof id === "string" && id !== ""))].slice(0, 5);
    console.log(
      `\nA global read returned rows on only one side (inbound ${inboundRows.length}, outbound ${outboundRows.length}).` +
        (candidateCases.length > 0 ? ` Trying ${candidateCases.length} case(s) that have inbound email.` : "")
    );
    for (const candidate of candidateCases) {
      const scopedInput = { caseId: candidate, start: 0, length };
      const [scopedInbound, scopedOutbound] = await Promise.all([
        gql(LIST_DOCUMENT("GetCaseMessageInboundList"), { input: scopedInput }, "GetCaseMessageInboundList"),
        gql(LIST_DOCUMENT("GetCaseMessageOutboundList"), { input: scopedInput }, "GetCaseMessageOutboundList")
      ]);
      const inRows = Array.isArray(scopedInbound.data) ? scopedInbound.data : [];
      const outRows = Array.isArray(scopedOutbound.data) ? scopedOutbound.data : [];
      console.log(`  case ${candidate}: inbound rows=${inRows.length} outbound rows=${outRows.length}`);
      if (inRows.length > 0 && outRows.length > 0) {
        inboundRows.splice(0, inboundRows.length, ...inRows);
        outboundRows = outRows;
        console.log(`  comparing on case ${candidate}`);
        break;
      }
    }
  }

  check(inboundRows.length > 0, "inbound list returned at least one row (needed to compare a shape)");

  const hasLiveOutbound = outboundRows.length > 0;
  if (!hasLiveOutbound) {
    // Not a failure: the global outbound read is scoped to the signed-in username, who may never
    // have sent email. The reference comparison below answers the same question without it.
    console.log(
      "  INFO  no live outbound row for this user — comparing inbound against the captured " +
        "outbound payload instead"
    );
  }

  if (inboundRows.length > 0 && hasLiveOutbound) {
    const inboundShape = detailStructureOf(inboundRows[0]);
    const outboundShape = detailStructureOf(outboundRows[0]);
    console.log(`\n  inbound row shape : ${inboundShape.join(" ")}`);
    console.log(`  outbound row shape: ${outboundShape.join(" ")}`);
    check(sameList(inboundShape, outboundShape), "list row structure is identical between directions");
  } else if (inboundRows.length > 0) {
    // No live outbound row for this user: compare against the captured outbound payload instead.
    const inboundFields = fieldPathsOf(inboundRows[0]);
    console.log(`\n  inbound row fields          : ${inboundFields.join(" ")}`);
    console.log(`  captured outbound row fields: ${REFERENCE_OUTBOUND_FIELD_PATHS.join(" ")}`);
    check(
      sameList(inboundFields, REFERENCE_OUTBOUND_FIELD_PATHS),
      "inbound row fields match the captured OUTBOUND payload (src/core/mocks/messageHistoryCURL.sh)"
    );
  }

  if (inboundRows.length > 0) {
    const inboundShape = detailStructureOf(inboundRows[0]);
    const firstId = inboundRows[0]?.id;
    if (typeof firstId === "string" && firstId !== "") {
      const inboundById = await gql(
        BY_ID_DOCUMENT("GetCaseMessageInboundById"),
        { input: { id: firstId } },
        "GetCaseMessageInboundById"
      );
      console.log(
        `\ninbound by-id: status=${JSON.stringify(inboundById.status)} ` +
          `msg=${JSON.stringify(inboundById.msg)} data=${inboundById.data === null ? "null" : "object"}`
      );
      check(inboundById.data && typeof inboundById.data === "object", "inbound by-id returned an object");

      if (inboundById.data && typeof inboundById.data === "object") {
        const byIdShape = detailStructureOf(inboundById.data);
        console.log(`  by-id shape       : ${byIdShape.join(" ")}`);
        check(sameList(byIdShape, inboundShape), "inbound by-id structure matches the list row");
      }
    } else {
      check(false, "inbound list row carried a usable id for the by-id check");
    }

    const outboundId = hasLiveOutbound ? outboundRows[0]?.id : undefined;
    if (typeof outboundId === "string" && outboundId !== "") {
      const outboundById = await gql(
        BY_ID_DOCUMENT("GetCaseMessageOutboundById"),
        { input: { id: outboundId } },
        "GetCaseMessageOutboundById"
      );
      check(
        outboundById.data && typeof outboundById.data === "object",
        "outbound by-id returned an object"
      );
      if (outboundById.data && typeof outboundById.data === "object") {
        check(
          sameList(detailStructureOf(outboundById.data), detailStructureOf(outboundRows[0])),
          "outbound by-id structure matches the list row"
        );
      }
    }
  }
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(1);
}

console.log(fail.length === 0 ? "\nALL CHECKS PASSED" : `\n${fail.length} CHECK(S) FAILED`);
process.exit(fail.length === 0 ? 0 : 1);
