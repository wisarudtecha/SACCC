// src/cms/store/api/graphql/attachmentQueries.ts
// Maps REST-style keys to GraphQL operation configs for the Attachment domain
// Source: curl example - Attachment.UploadFileCRM (multipart file upload)

const UPLOAD_FILE_MUTATION = {
  operationName: "UploadFileCRM",
  root: "Attachment",
  inputType: "UploadFileInput!",
  fields: `status msg data`,
  mutation: true,
  upload: {
    enabled: true,
    fileField: "file"
  },
  // CMS-domain upload paths route to UploadFileCMS; everything else (e.g. "customer",
  // "sparepart", "product", "service") falls back to the default UploadFileCRM operation above.
  // CRM paths are listed explicitly only to suppress the DEV "no mapping" warning in gqlMapper.
  operationNameByPathParam: {
    param: "path",
    map: {
      case: "UploadFileCMS",
      close: "UploadFileCMS",
      profile: "UploadFileCMS",
      dynamicForm: "UploadFileCMS",
      service: "UploadFileCRM"
    }
  }
};

/**
 * Deleting a stored attachment (`DELETE /delete/`, sent as a body `{ attId, filename, caseId, path }`).
 *
 * Verified against the BFF schema by introspection (staging):
 *   AttachmentMutation.DeleteFileCMS(input: DeleteFileCMSInput!)
 *   DeleteFileCMSInput { path: String!, filename: String!, caseId: String, attId: String }
 * which matches the frontend's `deleteFileInput` field-for-field, so no alias and no
 * `omitInputFields` are needed.
 *
 * Two details are load-bearing and neither is caught by the compiler:
 *
 *  1. `mutation: true` is REQUIRED even though the endpoint issues HTTP DELETE. `gqlMapper`
 *     derives `isMutation` from `config.mutation === true || ["PATCH","POST","PUT"].includes(method)`,
 *     and DELETE is not in that list. Without the flag the document is emitted as a QUERY
 *     (`Query.Attachment.DeleteFileCMS`, which does not exist) AND the request body is dropped,
 *     so the input arrives empty.
 *
 *  2. `operationNameByPathParam` cannot be used here. That mechanism resolves the operation name
 *     from a URL placeholder, and `/delete/` has none - `path` ("case" / "close") travels in the
 *     body, not the path. Only the CMS operation is mapped because every delete call site in this
 *     app targets case-domain files; a CRM-domain delete would need its own REST URL.
 */
const DELETE_FILE_MUTATION = {
  operationName: "DeleteFileCMS",
  root: "Attachment",
  inputType: "DeleteFileCMSInput!",
  fields: `status msg data`,
  mutation: true,
};

// ─── Registration Map ─────────────────────────────────────────────────────────

export const GQL_ATTACHMENT = {
  "/upload/:path": UPLOAD_FILE_MUTATION,
  // Trailing slash matters: `matchUrl` builds its regex straight from the key (`^/delete/$`),
  // and `/delete/` is exactly what `deleteFileMutation` in core/store/api/file.ts requests.
  "/delete/": DELETE_FILE_MUTATION,
};
