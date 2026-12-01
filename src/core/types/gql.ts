// src/core/types/gql.ts
export type ExtractedFile = {
  key: string;
  file: File | Blob;
  path: string;
};

export type GqlMapConfig = {
  operationName: string;
  root: string;
  inputType?: string;
  fields: string;
  mutation?: boolean;
  upload?: {
    enabled: boolean;
    // default: "file"
    fileField?: string;
    // support nested field path
    variablePath?: string;
  };
  // Pick a different operationName based on a resolved :param value
  // e.g. "/upload/:path" with path="case" -> UploadFileCMS, otherwise the default operationName
  operationNameByPathParam?: {
    param: string;
    map: Record<string, string>;
  };
  // Keys removed from the mutation input before it is sent. GraphQL input types are
  // curated server-side subsets of the record, and callers build bodies from read-model
  // spreads that can carry fields the input type does not define (e.g. customerId on
  // CaseUpdateInput - customer linking goes through its own mutation). REST bodies are
  // untouched; this only applies to the GraphQL mapping layer.
  //
  // Dotted paths reach into nested objects/arrays (e.g. "attachments.orgId" removes
  // orgId from every item of input.attachments) for nested input types that are
  // stricter than the record's read model (AttachmentInput accepts only
  // id/type/attId/attName/attUrl).
  omitInputFields?: string[];
  // Renames caller-side body/param keys to the names the target GraphQL input type defines.
  //
  // `omitInputFields` can drop a mismatched field, but some call sites send the *same value*
  // under a different name: formApi sends `{ formId, active }` to PATCH /forms/active while the
  // BFF's UpdateFormsActive takes `GetIdInput { id, active }`; orderItem sends the item id as
  // `itemId` while GetOrderItemInput calls it `requestId`. Renaming here fixes every caller of
  // the endpoint at once and leaves the REST body exactly as the REST BFF expects it - the same
  // division of labour `omitInputFields` already follows. Applied before the empty-value strip
  // and before omitInputFields, so a rename and an omit can be combined on one endpoint.
  inputFieldAliases?: Record<string, string>;
  // Keys whose EMPTY value is meaningful and must survive the empty-value strip: `""` for a
  // field the caller deliberately cleared, `null` for a value that is genuinely absent (an
  // unset coordinate). Without this, a PATCH that clears a field sends nothing and the server
  // keeps the old value - the request looks successful and the change is silently lost.
  //
  // Per endpoint on purpose: on every other mapping `""` still means "not supplied", which is
  // what keeps a record spread carrying empty optional fields (see the AttachmentInput case
  // in gqlMapper.test.ts) from writing blanks over stored values. `undefined`/absent is still
  // dropped here - "no key" and "an empty value" are different statements.
  preserveInputFields?: string[];
};
