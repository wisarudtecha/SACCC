import { Attachment } from "@/cms/types/case";
import { deleteFileInput } from "@/core/types/file";

/**
 * The storage folder used when an attachment carries no `type`.
 *
 * `Attachment.type` is not a MIME type here - it is the folder the upload was written under
 * (`uploadFileToServer` sends `path: "case"`, the close/cancel result picker sends `path: "close"`),
 * and `DELETE /delete/` locates the object by `path` + `filename`. "case" is the default every
 * case-scoped upload uses, so it is the least surprising guess for a legacy row that predates the
 * column being populated.
 */
const DEFAULT_ATTACHMENT_PATH = "case";

/**
 * Builds the body for `DELETE /delete/` (`Attachment.DeleteFileCMS`).
 *
 * `path` MUST come from the attachment itself, never from the screen that renders it. The
 * close/cancel result section lists attachments whose `type` is `"close"`; hardcoding `"case"`
 * there (the previous behaviour in `CaseDetailView.handleRemoveCaseFile`) asks the BFF to delete
 * a key in a different folder than the one the file was written to.
 *
 * Kept as a pure function - no hook, no context - so the mapping from an `Attachment` to the
 * wire shape can be tested without a renderer.
 */
export const buildAttachmentDeleteBody = (
    attachment: Attachment,
    caseId: string
): deleteFileInput => ({
    attId: attachment.attId,
    filename: attachment.attName,
    // An empty caseId is stripped by gqlMapper's input cleaning; the BFF declares it optional.
    caseId,
    path: attachment.type || DEFAULT_ATTACHMENT_PATH,
});
