import { isAttachment } from "@/cms/components/Attachment/AttachmentConv";
import { FileItem } from "@/cms/types/case";
import { ApiResponse } from "@/core/types";
import { UploadFileInput, UploadFileRes, deleteFileInput } from "@/core/types/file";
import { readMutationError } from "@/core/utils/apiResponseStatus";

/**
 * The callable half of an RTK Query mutation trigger - enough to invoke it and await `.unwrap()`.
 * Typing the ARGUMENT (rather than `any`) is what makes the two triggers in
 * `HandleFileChangesArgs` non-interchangeable: they take different inputs, so one can no longer
 * be passed where the other is expected.
 */
type MutationTrigger<TArg> = (arg: TArg) => { unwrap: () => Promise<ApiResponse<UploadFileRes>> };


export const uploadFileToServer = async (
    files: File[],
    postUploadFile: MutationTrigger<UploadFileInput>,
    caseId?: string,
): Promise<UploadFileRes[]> => {
    const results: UploadFileRes[] = [];
    for (const file of files) {
        try {
            const result = await postUploadFile({
                path: "case",
                file,
                caseId: caseId ?? "",
            }).unwrap();

            if (result.data) {
                results.push(result.data);
                console.log(`✅ Uploaded: ${file.name} -> attId: ${result.data.attId}`);
            } else {
                console.error(`⚠️ Failed to upload ${file.name}`);
            }
        } catch (error) {
            console.error(`❌ Upload failed for ${file.name}:`, error);
        }
    }

    return results;
};

/**
 * Reconciles the attachments on screen against what the server already has: deletes the ones the
 * user removed, uploads the local `File` objects that were added.
 *
 * Takes an options object rather than positional arguments on purpose. It previously took
 * `(currentFiles, originalFiles, caseId, delFileApi)` and then called
 * `uploadFileToServer(newLocalFiles, caseId)` - passing the case id into the upload-mutation slot.
 * Every new file therefore failed with "postUploadFile is not a function", caught per file and
 * surfaced only as a vague "Only uploaded 0/N" warning. Named fields make that mix-up impossible.
 */
export interface HandleFileChangesArgs {
    /** What the form currently holds: server attachments plus any not-yet-uploaded `File`s. */
    currentFiles: FileItem[];
    /** Attachments as last fetched from the server - the baseline used to detect removals. */
    originalFiles: FileItem[];
    caseId: string;
    delFileApi: MutationTrigger<deleteFileInput>;
    postUploadFile: MutationTrigger<UploadFileInput>;
}

export const handleFileChanges = async ({
    currentFiles,
    originalFiles,
    caseId,
    delFileApi,
    postUploadFile,
}: HandleFileChangesArgs): Promise<{ uploaded: UploadFileRes[]; deleted: string[]; errors: string[]; remainingAttachments: FileItem[] }> => {
    const uploaded: UploadFileRes[] = [];
    const deleted: string[] = [];
    const errors: string[] = [];
    // Separate attachments (from server) and local File objects (new)
    const originalAttachments = originalFiles.filter(isAttachment);
    const currentAttachments = currentFiles.filter(isAttachment);
    const newLocalFiles = currentFiles.filter((file): file is File => !isAttachment(file));

    console.log(`📊 File changes - Original: ${originalAttachments.length}, Current: ${currentAttachments.length}, New: ${newLocalFiles.length}`);

    // 🗑 Identify attachments that were removed
    const attachmentsToDelete = originalAttachments.filter(
        (oldFile) => !currentAttachments.some((newFile) => newFile.attId === oldFile.attId)
    );

    // Delete removed attachments from server
    if (attachmentsToDelete.length > 0) {
        console.log(`🗑 Deleting ${attachmentsToDelete.length} file(s) from server...`);

        for (const file of attachmentsToDelete) {
            try {
                console.log(`Deleting: ${file.attName} (${file.attId})`);

                const result = await delFileApi({
                    attId: file.attId,
                    caseId: caseId,
                    filename: file.attName,
                    path: "case",
                }).unwrap(); // Using .unwrap() for proper error handling

                console.log('Delete API response:', result);

                if (result?.data || result?.msg?.toLowerCase() === 'success') {
                    deleted.push(file.attId);
                    console.log(`✅ Successfully deleted ${file.attName}`);
                } else {
                    errors.push(`Failed to delete ${file.attName}`);
                    console.error(`❌ Failed to delete ${file.attName}:`, result);
                }
            } catch (error: unknown) {
                console.error(`❌ Delete API error for ${file.attName}:`, error);
                errors.push(`Error deleting: ${file.attName} - ${readMutationError(error)}`);
            }
        }
    }

    // 📤 Upload only new local files
    if (newLocalFiles.length > 0) {
        console.log(`📤 Uploading ${newLocalFiles.length} new file(s)...`);
        try {
            const uploadResults = await uploadFileToServer(newLocalFiles, postUploadFile, caseId);
            uploaded.push(...uploadResults);
            console.log(`✅ Uploaded ${uploadResults.length}/${newLocalFiles.length} file(s)`);

            if (uploadResults.length !== newLocalFiles.length) {
                errors.push(`Only uploaded ${uploadResults.length}/${newLocalFiles.length} files`);
            }
        } catch (error: unknown) {
            console.error(`❌ Upload error:`, error);
            errors.push(`Upload failed: ${readMutationError(error)}`);
        }
    }

    // Return remaining attachments (ones that weren't deleted)
    const remainingAttachments = currentAttachments;

    console.log(`📊 Summary - Deleted: ${deleted.length}, Uploaded: ${uploaded.length}, Remaining: ${remainingAttachments.length}, Errors: ${errors.length}`);

    return { uploaded, deleted, errors, remainingAttachments };
};
