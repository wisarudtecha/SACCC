// /src/cms/components/admin/system-configuration/area/import/AreaImportModal.tsx
/**
 * Area's entry point into the shared import dialog.
 *
 * Everything below this file is generic: the picker, the checks, the upload states
 * and the failure block live in `@/core/components/import`. Area contributes its
 * definition - the mutation, the report and the result panel - and nothing else.
 *
 * Kept as a named component rather than inlining `<ImportDialog>` into
 * AreaManagement: the call site then does not have to know the generic prop shape,
 * and a second Area surface (if one ever exists) gets the same behaviour.
 */
import React from "react";
import ImportDialog from "@/core/components/import/ImportDialog";
import type { AreaImportReport } from "@/cms/types/areaImport";
import { useAreaImportDefinition } from "./areaImportConfig";

interface AreaImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the success sentence, once per successful import. */
  onSuccess?: (message: string) => void;
  /** Receives the failure sentence, once per failed import. */
  onError?: (message: string) => void;
}

const AreaImportModal: React.FC<AreaImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onError
}) => {
  const definition = useAreaImportDefinition();

  return (
    <ImportDialog<AreaImportReport | null>
      isOpen={isOpen}
      onClose={onClose}
      definition={definition}
      onSuccess={onSuccess}
      onError={onError}
    />
  );
};

export default AreaImportModal;
