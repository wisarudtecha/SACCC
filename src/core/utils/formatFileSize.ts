// /src/core/utils/formatFileSize.ts
/**
 * Human-readable file size, shared by every upload surface.
 *
 * Lived in `cms/components/Attachment/AttachmentConv` until the import feature was
 * extracted; that module re-exports it, so the ~25 existing call sites are
 * untouched. Kept here so a `core` component can format a size without importing
 * from `cms` (which the layering forbids in this direction).
 *
 * The output is deliberately unchanged byte-for-byte from the original
 * implementation - "0 Bytes", two decimals, 1024-based units - because it is
 * rendered next to stored attachment sizes elsewhere.
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};
