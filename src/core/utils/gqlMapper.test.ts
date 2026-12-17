// Guards the Place/Device GraphQL mapping against silent regression - in
// particular the "/devices/:id" (GET/DELETE, field "id") vs
// "/devices/:deviceId" (PATCH, field "deviceId") split documented in
// src/cms/store/api/graphql/deviceIoTQueries.ts. Expected shapes come from
// src/cms/mocks/deviceCURL.sh and src/cms/mocks/placeCURL.sh.
import { describe, expect, test } from "vitest";
import {
  toStoreCreateInput,
  toStoreWritePayloadWithMode,
  type StoreFormValues
} from "@/cms/utils/storePayload";
import { buildGraphQLQuery } from "./gqlMapper";

describe("buildGraphQLQuery - Place", () => {
  test("GET /places (list) maps to GetPlaceLists with start/length", () => {
    const result = buildGraphQLQuery({ url: "/places?start=0&length=10", method: "GET" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("query");
    expect(result!.query).toContain("Place");
    expect(result!.query).toContain("GetPlaceLists");
    expect(result!.query).toContain("PlaceListInput");
    expect(result!.variables.input).toEqual({ start: 0, length: 10 });
  });

  test("GET /places/{id} maps to GetPlaceById with id", () => {
    const result = buildGraphQLQuery({ url: "/places/PLACE-001", method: "GET" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("GetPlaceById");
    expect(result!.query).toContain("GetIdInput");
    expect(result!.variables.input).toEqual({ id: "PLACE-001" });
  });

  test("POST /places maps to CreatePlace and forwards the body (no orgId injected)", () => {
    const body = {
      en: "North Fire Station",
      th: "สถานีดับเพลิงเหนือ",
      category: "fire_station",
      latitude: 13.8,
      longitude: 100.55,
      active: true,
    };
    const result = buildGraphQLQuery({ url: "/places", method: "POST", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("CreatePlace");
    expect(result!.query).toContain("PlaceInput!");
    expect(result!.variables.input).toEqual(body);
    expect(result!.variables.input).not.toHaveProperty("orgId");
  });

  test("PATCH /places/{id} maps to UpdatePlace with id merged into the body", () => {
    const body = {
      en: "Central Police Station (renamed)",
      th: "สถานีตำรวจกลาง (เปลี่ยนชื่อ)",
      category: "police_station",
      latitude: 13.75,
      longitude: 100.5,
      active: true,
    };
    const result = buildGraphQLQuery({ url: "/places/PLACE-001", method: "PATCH", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("UpdatePlace");
    expect(result!.variables.input).toEqual({ ...body, id: "PLACE-001" });
  });

  test("DELETE /places/{id} maps to DeletePlace with id", () => {
    const result = buildGraphQLQuery({ url: "/places/PLACE-001", method: "DELETE" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("DeletePlace");
    expect(result!.variables.input).toEqual({ id: "PLACE-001" });
  });
});

describe("buildGraphQLQuery - Device", () => {
  test("GET /devices (list) maps to GetDeviceLists with start/length", () => {
    const result = buildGraphQLQuery({ url: "/devices", method: "GET", params: { start: 0, length: 10 } });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("Device");
    expect(result!.query).toContain("GetDeviceLists");
    expect(result!.query).toContain("DeviceListInput!");
    expect(result!.variables.input).toEqual({ start: 0, length: 10 });
  });

  test("GET /devices (list) with deviceType/bbox filters", () => {
    const result = buildGraphQLQuery({
      url: "/devices",
      method: "GET",
      params: { deviceType: "Camera", bbox: "100.4,13.7,100.6,13.8" },
    });

    expect(result).not.toBeNull();
    expect(result!.variables.input).toEqual({ deviceType: "Camera", bbox: "100.4,13.7,100.6,13.8" });
  });

  test("GET /devices/{id} maps to GetDeviceById with id (not deviceId)", () => {
    const result = buildGraphQLQuery({ url: "/devices/CAM-001-XYZ123", method: "GET" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("GetDeviceById");
    expect(result!.query).toContain("GetIdInput!");
    expect(result!.variables.input).toEqual({ id: "CAM-001-XYZ123" });
  });

  test("POST /devices maps to InsertDeviceIoT and forwards deviceId", () => {
    const body = {
      deviceId: "CAM-002-XYZ456",
      deviceType: "Camera",
      en: "Back Gate Camera",
      th: "กล้องประตูหลัง",
      latitude: "13.76",
      longitude: "100.51",
      active: true,
    };
    const result = buildGraphQLQuery({ url: "/devices", method: "POST", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("InsertDeviceIoT");
    expect(result!.query).toContain("DeviceIoTInput!");
    expect(result!.variables.input).toEqual(body);
  });

  test("PATCH /devices/{id} maps to UpdateDeviceIoT with deviceId (not id) in the input", () => {
    const body = {
      deviceType: "Camera",
      en: "Back Gate Camera (renamed)",
      th: "กล้องประตูหลัง (เปลี่ยนชื่อ)",
      latitude: "13.76",
      longitude: "100.51",
      active: true,
    };
    const result = buildGraphQLQuery({ url: "/devices/CAM-002-XYZ456", method: "PATCH", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("UpdateDeviceIoT");
    expect(result!.variables.input).toEqual({ ...body, deviceId: "CAM-002-XYZ456" });
    expect(result!.variables.input).not.toHaveProperty("id");
  });

  test("DELETE /devices/{id} maps to DeleteDeviceIoT with id (not deviceId)", () => {
    const result = buildGraphQLQuery({ url: "/devices/CAM-002-XYZ456", method: "DELETE" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("DeleteDeviceIoT");
    expect(result!.query).toContain("GetIdInput!");
    expect(result!.variables.input).toEqual({ id: "CAM-002-XYZ456" });
    expect(result!.variables.input).not.toHaveProperty("deviceId");
  });
});

// Guards the CaseUpdateInput sanitizing contract: callers PATCH /case/:id with a
// body spread from the SOP read model, which carries fields the GraphQL input
// type does not define (top-level AND nested inside attachments). Regression here
// resurfaces as BAD_USER_INPUT "Field X is not defined by type ..." for the whole
// save flow - see UPDATE_CASE_MUTATION.omitInputFields in caseQueries.ts.
describe("buildGraphQLQuery - Case update input sanitizing", () => {
  const body = {
    caseId: "D260929-00003",
    caseDetail: "....",
    statusId: "S007",
    referCaseId: "D260929-00002",
    caseSla: "97",
    customerId: 2,
    docId: "0004/2569",
    attachments: [
      {
        id: 0,
        orgId: "",
        caseId: "",
        type: "close",
        attId: "062ed148-ecf3-4a32-b264-0150144e0226",
        attName: "062ed148-ecf3-4a32-b264-0150144e0226.jpg",
        attUrl: "https://storage.example/cms-stg/close/062ed148.jpg",
        createdAt: "2026-09-29T10:36:29.759136Z",
        updatedAt: "2026-09-29T10:36:29.759136Z",
        createdBy: "",
        updatedBy: "",
      },
    ],
  };

  test("PATCH /case/{id} strips top-level fields CaseUpdateInput does not define", () => {
    const result = buildGraphQLQuery({ url: "/case/D260929-00003", method: "PATCH", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("UpdateCase");
    expect(result!.variables.input).not.toHaveProperty("customerId");
    expect(result!.variables.input).not.toHaveProperty("docId");
  });

  test("PATCH /case/{id} strips the display-only routing fields even when populated", () => {
    // assignmentType/assignmentMode describe how the case was routed. The case
    // record reports them; a save must never write them back (see
    // DISPLAY_ONLY_CASE_FIELDS in @/cms/utils/caseUpdatePayload). Non-null values
    // are the case that matters: null was already dropped by the empty-value strip.
    const result = buildGraphQLQuery({
      url: "/case/D260929-00003",
      method: "PATCH",
      body: { ...body, assignmentType: "auto", assignmentMode: "pic" },
    });

    expect(result).not.toBeNull();
    const input = result!.variables.input as Record<string, unknown>;
    expect(input).not.toHaveProperty("assignmentType");
    expect(input).not.toHaveProperty("assignmentMode");
    // And the writable fields around them still travel.
    expect(input.caseDetail).toBe("....");
    expect(input.statusId).toBe("S007");
  });

  test("PATCH /case/{id} strips AttachmentInput audit fields but keeps attachment content", () => {
    const result = buildGraphQLQuery({ url: "/case/D260929-00003", method: "PATCH", body });

    expect(result).not.toBeNull();
    const attachments = (result!.variables.input as { attachments: Record<string, unknown>[] }).attachments;
    expect(attachments).toHaveLength(1);
    expect(attachments[0]).toEqual({
      id: 0,
      type: "close",
      attId: "062ed148-ecf3-4a32-b264-0150144e0226",
      attName: "062ed148-ecf3-4a32-b264-0150144e0226.jpg",
      attUrl: "https://storage.example/cms-stg/close/062ed148.jpg",
    });
  });

  test("PATCH /case/{id} keeps writable fields and preserves referCaseId (including empty-string unlink)", () => {
    const result = buildGraphQLQuery({
      url: "/case/D260929-00003",
      method: "PATCH",
      body: { ...body, referCaseId: "" },
    });

    expect(result).not.toBeNull();
    const input = result!.variables.input as Record<string, unknown>;
    expect(input.caseDetail).toBe("....");
    expect(input.statusId).toBe("S007");
    expect(input.caseSla).toBe("97");
    // Unlink is expressed as referCaseId: "" and must survive the empty-string strip.
    expect(input).toHaveProperty("referCaseId", "");
  });
});

// Guards the call-control GraphQL mappings (src/cc/store/api/graphql/
// callControlQueries.ts). The critical case is the AnswerCall one: the leg
// commands are POSTs whose identifying data lives in the path, and
// buildGraphQLQuery returns null (hard error in GraphQL mode, no REST
// fallback) for a POST mutation with no body — which is why callControlApi.ts
// sends an explicit `body: { callId }` on those endpoints.
describe("buildGraphQLQuery - Call control", () => {
  test("POST /call-control/calls maps to MakeCall with the destination", () => {
    const result = buildGraphQLQuery({
      url: "/call-control/calls",
      method: "POST",
      body: { destination: "0212345678" },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("mutation");
    expect(result!.query).toContain("MakeCall");
    expect(result!.query).toContain("MakeCallInput!");
    expect(result!.variables.input).toEqual({ destination: "0212345678" });
  });

  test("POST /call-control/calls/{callId}/answer maps to AnswerCall with callId (explicit body, not bodyless)", () => {
    const result = buildGraphQLQuery({
      url: "/call-control/calls/leg-1/answer",
      method: "POST",
      body: { callId: "leg-1" },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("AnswerCall");
    expect(result!.query).toContain("AnswerCallInput!");
    expect(result!.variables.input).toEqual({ callId: "leg-1" });
  });

  test("transfer input carries both the body target and the path callId", () => {
    const result = buildGraphQLQuery({
      url: "/call-control/calls/leg-1/transfer",
      method: "POST",
      body: { target: "agent-2" },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("TransferCall");
    expect(result!.variables.input).toEqual({ target: "agent-2", callId: "leg-1" });
  });

  test("POST /call-control/calls/{callId}/listen maps to ListenCall with callId", () => {
    const result = buildGraphQLQuery({
      url: "/call-control/calls/leg-1/listen",
      method: "POST",
      body: { callId: "leg-1" },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("ListenCall");
    expect(result!.query).toContain("ListenCallInput!");
    expect(result!.variables.input).toEqual({ callId: "leg-1" });
  });

  test("every supervisor monitoring command URL resolves to a POST mutation mapping", () => {
    const modes = ["listen", "whisper", "barge-in", "stop-monitor"] as const;
    const operationNames = {
      listen: "ListenCall",
      whisper: "WhisperCall",
      "barge-in": "BargeInCall",
      "stop-monitor": "StopMonitorCall",
    } as const;

    for (const mode of modes) {
      const url = `/call-control/calls/leg-1/${mode}`;
      const result = buildGraphQLQuery({ url, method: "POST", body: { callId: "leg-1" } });
      expect(result, url).not.toBeNull();
      expect(result!.query, url).toContain("mutation");
      expect(result!.query, url).toContain(operationNames[mode]);
      expect(result!.variables.input).toEqual({ callId: "leg-1" });
    }
  });

  test("every call-control command URL resolves to a POST mutation mapping", () => {
    const commands: Array<{ url: string; body: Record<string, unknown> }> = [
      { url: "/call-control/calls", body: { destination: "0212345678" } },
      { url: "/call-control/calls/leg-1/answer", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/hold", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/resume", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/transfer", body: { target: "agent-2" } },
      { url: "/call-control/calls/leg-1/terminate", body: { callId: "leg-1" } },
      { url: "/call-control/agent-state", body: { state: "ready" } },
      { url: "/call-control/calls/leg-1/listen", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/whisper", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/barge-in", body: { callId: "leg-1" } },
      { url: "/call-control/calls/leg-1/stop-monitor", body: { callId: "leg-1" } },
    ];

    for (const command of commands) {
      const result = buildGraphQLQuery({ url: command.url, method: "POST", body: command.body });
      expect(result, command.url).not.toBeNull();
      expect(result!.query, command.url).toContain("mutation");
    }
  });
});

// The REST bodies keep the field names the REST BFF expects; `inputFieldAliases` renames them only
// on the GraphQL side. Every case below is a call site whose body would otherwise fail
// BAD_USER_INPUT against a curated input type (see src/core/types/gql.ts).
describe("buildGraphQLQuery - inputFieldAliases", () => {
  test("PATCH /forms/active sends formId as GetIdInput.id", () => {
    const result = buildGraphQLQuery({
      url: "/forms/active",
      method: "PATCH",
      body: { formId: "FORM-1", active: false },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("UpdateFormsActive");
    expect(result!.query).toContain("GetIdInput");
    expect(result!.variables.input).toEqual({ id: "FORM-1", active: false });
  });

  test("PATCH /forms/version and /forms/publish rename formId the same way", () => {
    const version = buildGraphQLQuery({
      url: "/forms/version",
      method: "PATCH",
      body: { formId: "FORM-1", version: "2" },
    });
    const publish = buildGraphQLQuery({
      url: "/forms/publish",
      method: "PATCH",
      body: { formId: "FORM-1", publish: true },
    });

    expect(version!.query).toContain("UpdateFormsVersion");
    expect(version!.variables.input).toEqual({ id: "FORM-1", version: "2" });
    expect(publish!.query).toContain("UpdateFormsPublish");
    expect(publish!.variables.input).toEqual({ id: "FORM-1", publish: true });
  });

  test("the literal form action paths win over /forms/:id", () => {
    // "/forms/publish" would match "/forms/:id" first if that key were declared earlier, turning
    // a publish into UpdateForms with a { formId, publish } body.
    const result = buildGraphQLQuery({
      url: "/forms/publish",
      method: "PATCH",
      body: { formId: "FORM-1", publish: true },
    });

    expect(result!.query).toContain("UpdateFormsPublish");
    expect(result!.query).not.toContain("UpdateForms ");
  });

  test("GET /forms/GetFormlinkWf reads a query, not a mutation, and renames formId", () => {
    const result = buildGraphQLQuery({
      url: "/forms/GetFormlinkWf?formId=FORM-1",
      method: "GET",
      params: { formId: "FORM-1" },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("GetFormlinkWf");
    expect(result!.query.startsWith("query")).toBe(true);
    expect(result!.variables.input).toEqual({ id: "FORM-1" });
  });

  test("DELETE /orders/:orderId/items/:itemId sends itemId as GetOrderItemInput.requestId", () => {
    const result = buildGraphQLQuery({ url: "/orders/ORD-1/items/ITM-9", method: "DELETE" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("DeleteOrderItem");
    expect(result!.variables.input).toEqual({ orderId: "ORD-1", requestId: "ITM-9" });
  });
});

// Guards the transport of the admin delete actions: UserManagement must call
// useDeleteUserMutation rather than EnhancedCrudContainer's apiService.delete fallback, and this
// pins the mapping that makes that call GraphQL instead of REST. If this test ever fails, the
// delete is silently back on the raw-fetch path (REST, and a URL the BFF does not serve).
describe("buildGraphQLQuery - admin delete paths resolve to mutations", () => {
  test("DELETE /users/:id maps to User.DeleteUser with GetIdInput", () => {
    const result = buildGraphQLQuery({ url: "/users/USR-1", method: "DELETE" });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("mutation");
    expect(result!.query).toContain("DeleteUser");
    expect(result!.query).toContain("User");
    expect(result!.query).toContain("GetIdInput");
    expect(result!.variables.input).toEqual({ id: "USR-1" });
  });
});

describe("buildGraphQLQuery - create paths added for previously unmapped endpoints", () => {
  const cases: Array<{ url: string; body: Record<string, unknown>; operation: string; inputType: string }> = [
    { url: "/departments/add", body: { active: true, en: "D", th: "ท" }, operation: "CreateDepartment", inputType: "DepartmentInput" },
    { url: "/commands/add", body: { active: true, deptId: "D-1", en: "C", th: "ค" }, operation: "CreateCommand", inputType: "CommandInput" },
    { url: "/stations/add", body: { active: true, commId: "C-1", deptId: "D-1", en: "S", th: "ส" }, operation: "CreateStation", inputType: "StationInput" },
    { url: "/skill/add", body: { active: true, en: "Skill", th: "ทักษะ" }, operation: "CreateSkill", inputType: "SkillInput" },
    { url: "/role/add", body: { active: true, roleName: "Admin" }, operation: "CreateRole", inputType: "RoleInput" },
    { url: "/role_permission/add", body: { roleId: "R-1", permissions: [] }, operation: "CreateRolePermission", inputType: "RolePermissionInput" },
    { url: "/customer_service/add", body: { customerId: "CUS-1", serviceDate: "2026-01-01", serviceId: "SVC-1" }, operation: "CreateCustomerService", inputType: "CustomerServiceInput" },
  ];

  test("each create path maps to its mutation with the body forwarded verbatim", () => {
    for (const testCase of cases) {
      const result = buildGraphQLQuery({ url: testCase.url, method: "POST", body: testCase.body });
      expect(result, testCase.url).not.toBeNull();
      expect(result!.query, testCase.url).toContain("mutation");
      expect(result!.query, testCase.url).toContain(testCase.operation);
      expect(result!.query, testCase.url).toContain(testCase.inputType);
      expect(result!.variables.input, testCase.url).toEqual(testCase.body);
    }
  });

  test("PATCH /role_permission/:roleId merges the path param into RolePermissionInput", () => {
    const result = buildGraphQLQuery({
      url: "/role_permission/R-1",
      method: "PATCH",
      body: { permissions: [] },
    });

    expect(result!.query).toContain("UpdateRolePermission");
    expect(result!.query).not.toContain("UpdateRolePermissionMulti");
    expect(result!.variables.input).toEqual({ roleId: "R-1", permissions: [] });
  });

  test("DELETE /role_permission/:id maps to DeleteRolePermission with GetIdInput", () => {
    const result = buildGraphQLQuery({ url: "/role_permission/RP-1", method: "DELETE" });

    expect(result!.query).toContain("DeleteRolePermission");
    expect(result!.variables.input).toEqual({ id: "RP-1" });
  });
});

// DELETE /delete/ is the attachment delete (core/store/api/file.ts `deleteFileMutation`). It is
// easy to break silently in two independent ways, so both are pinned here:
//
//  1. The document keyword must be `mutation`. gqlMapper derives `isMutation` from
//     `config.mutation === true || ["PATCH","POST","PUT"].includes(method)` - DELETE is NOT in
//     that list, so the mapping carries `mutation: true` explicitly.
//  2. The identifier travels in the BODY, not the URL. If the operation is not treated as a
//     mutation, the body is dropped from `inputSource` and the input arrives empty, which
//     gqlMapper then turns into a null mapping ("fallback REST") - i.e. no request at all.
//     That silent null is the regression this test exists to catch.
describe("buildGraphQLQuery - Attachment delete", () => {
  const body = { attId: "ATT-1", filename: "damage.jpg", caseId: "C-1", path: "case" };

  test("DELETE /delete/ maps to DeleteFileCMS with the body as input", () => {
    const result = buildGraphQLQuery({ url: "/delete/", method: "DELETE", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("mutation");
    expect(result!.query).not.toContain("query {");
    expect(result!.query).toContain("Attachment");
    expect(result!.query).toContain("DeleteFileCMS");
    expect(result!.query).toContain("DeleteFileCMSInput!");
    expect(result!.variables.input).toEqual(body);
  });

  test("the close-case path is forwarded verbatim, because it is a storage folder", () => {
    const result = buildGraphQLQuery({ url: "/delete/", method: "DELETE", body: { ...body, path: "close" } });

    expect(result!.variables.input).toMatchObject({ path: "close", filename: "damage.jpg" });
  });

  test("an absent optional caseId is stripped rather than sent as an empty string", () => {
    const result = buildGraphQLQuery({
      url: "/delete/",
      method: "DELETE",
      body: { attId: "ATT-1", filename: "damage.jpg", caseId: "", path: "case" },
    });

    expect(result!.variables.input).toEqual({ attId: "ATT-1", filename: "damage.jpg", path: "case" });
  });
});

// The Store write contract does not survive the trip to the BFF through the payload builder alone.
// The UPDATE builder deliberately emits `""` for a cleared field and `null` for an absent
// coordinate, and this mapper's default strip (v5.0) deletes both. So a cleared remark, address or
// storeEmail - and a null latitude/longitude - silently vanished, and the PATCH that was supposed
// to clear a field sent nothing at all. Hence this test: it is the only place the two halves -
// builder output and mapper input - meet.
//
// What must hold, per config.preserveInputFields on UPDATE_STORE_MUTATION:
//   "" survives (a clear), null survives (no coordinate), an unfilled attribute stays absent (it is
//   not a clear), and a 24-hour store carries no times. And nothing else changes: an endpoint that
//   does not declare the exemption still drops "" and null exactly as before.
//
// CREATE (2026-12-03) is the other way round: its body is built in the BFF's own vocabulary with
// empties omitted, so the mapping carries no exemption and the assertion is that nothing is
// rewritten.
describe("buildGraphQLQuery - Store attribute write contract", () => {
  const CLEARED: StoreFormValues = {
    en: "HYPERMARKET_SEACON",
    th: "ไฮเปอร์มาร์เก็ต_ซีคอนสแควร์",
    discount: 5,
    active: true,
    countryId: "REG-HS",
    provId: "BKK",
    distId: "SEACON",
    storeFormat: "Hypermarket",
    // A field the admin emptied on purpose, and a store with no coordinate captured yet.
    remark: "",
    address: "",
    latitude: null,
    longitude: null,
    // `storeEmail` is deliberately NOT set: unfilled is not the same statement as cleared.
  };

  const storeInput = (method: "PUT" | "POST", form: StoreFormValues, url: string) => {
    const body = toStoreWritePayloadWithMode(form, "live");
    const result = buildGraphQLQuery({ url, method, body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain(method === "POST" ? "CreateStore" : "UpdateStore");

    return result!.variables.input as Record<string, unknown>;
  };

  test("PATCH/PUT: a cleared attribute survives as \"\" and a null coordinate as null", () => {
    const body = toStoreWritePayloadWithMode(CLEARED, "live");
    // The builder's own output first, so a failure below cannot be blamed on it.
    expect(body).toHaveProperty("remark", "");
    expect(body).toHaveProperty("latitude", null);

    const input = storeInput("PUT", CLEARED, "/store/ST-0001");

    // A clear is a value: dropping it made "clear this field" a no-op that still reported success.
    expect(input).toHaveProperty("remark", "");
    expect(input).toHaveProperty("address", "");
    // An absent coordinate is null, not 0 and not a missing key.
    expect(input).toHaveProperty("latitude", null);
    expect(input).toHaveProperty("longitude", null);
  });

  test("an attribute nobody filled in stays out of the input", () => {
    const input = storeInput("PUT", CLEARED, "/store/ST-0001");

    // Empty is preserved, absent is absent - otherwise every save would blank fields it never showed.
    expect(input).not.toHaveProperty("storeEmail");
    expect(input).not.toHaveProperty("openTime");
    expect(input).not.toHaveProperty("closeTime");
  });

  test("a 24-hour store sends no opening or closing time", () => {
    const input = storeInput(
      "PUT",
      { ...CLEARED, is24Hours: true, openTime: "09:00", closeTime: "21:00" },
      "/store/ST-0001",
    );

    expect(input).toHaveProperty("is24Hours", true);
    expect(input).not.toHaveProperty("openTime");
    expect(input).not.toHaveProperty("closeTime");
    // The same body still carries its clears, so the exemption did not swallow them.
    expect(input).toHaveProperty("remark", "");
  });

  test("POST/CreateStore needs no exemption: the create body is already the BFF's own shape", () => {
    // Since 2026-12-03 a create is built by `toStoreCreateInput`, in the BFF's vocabulary and with
    // empties OMITTED (a create has nothing to clear). So this mapping carries no
    // `preserveInputFields`, and the assertion that matters is that the mapper leaves the body
    // exactly as the builder made it - nothing stripped, nothing renamed.
    const body = toStoreCreateInput(CLEARED);
    const result = buildGraphQLQuery({ url: "/store", method: "POST", body });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("CreateStore");
    expect(result!.variables.input).toEqual(body);

    // The clear-shaped values are not in it in the first place, which is why the strip is harmless.
    expect(result!.variables.input).not.toHaveProperty("remark");
    expect(result!.variables.input).not.toHaveProperty("latitude");
  });

  test("the UPDATE mapping keeps its exemption (an edit is where a field is cleared)", () => {
    const input = storeInput("PUT", CLEARED, "/store/ST-0001");

    expect(input).toHaveProperty("remark", "");
    expect(input).toHaveProperty("latitude", null);
    expect(input).not.toHaveProperty("storeEmail");
  });

  test("an endpoint without the exemption still strips \"\" and null", () => {
    // The scope proof: this is the behaviour every other mapping keeps.
    const result = buildGraphQLQuery({
      url: "/places",
      method: "POST",
      body: { en: "North Fire Station", th: "สถานีดับเพลิงเหนือ", category: "fire_station", latitude: null, remark: "" },
    });

    expect(result).not.toBeNull();
    expect(result!.variables.input).not.toHaveProperty("remark");
    expect(result!.variables.input).not.toHaveProperty("latitude");
    expect(result!.variables.input).toHaveProperty("category", "fire_station");
  });
});

// The config-property resource is one endpoint for every stored document, keyed by `propKey`, so
// the create path has to be its own literal route: `/config_properties/key/:propKey` would never
// match `/config_properties/add`. Pinned here because the failure mode is silent in GraphQL mode
// (`GQL_MAP` miss == user-facing failure, with no REST fallback).
describe("buildGraphQLQuery - config property create", () => {
  test("POST /config_properties/add maps to CreateConfigProperty with the body forwarded verbatim", () => {
    const body = {
      propKey: "org.escalation.email.external",
      propVal: { assign: { mode: "auto" }, maxLimit: 3 },
    };

    const result = buildGraphQLQuery({ url: "/config_properties/add", method: "POST", body });

    expect(result).not.toBeNull();
    // This mapper emits the operation name as the FIELD under the root
    // (`mutation ($input: T) { Root { Op (input: $input) { ... } } }`), so the name is asserted
    // without the `mutation ` prefix - matching every other case in this file. The space before
    // the argument list is the template's, not a typo.
    expect(result!.query).toContain("ConfigProperty { CreateConfigProperty (input: $input)");
    expect(result!.query).toContain("$input: ConfigPropertyInput!");
    expect(result!.variables.input).toEqual(body);
  });

  test("POST /config_properties/key/:propKey still maps to SetConfigPropertyByKey", () => {
    const result = buildGraphQLQuery({
      url: "/config_properties/key/org.escalation.email.external",
      method: "POST",
      body: { propVal: { maxLimit: 3 } },
    });

    expect(result).not.toBeNull();
    expect(result!.query).toContain("SetConfigPropertyByKey");
    expect(result!.query).not.toContain("CreateConfigProperty");
  });
});
