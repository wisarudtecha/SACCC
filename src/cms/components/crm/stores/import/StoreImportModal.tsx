// /src/cms/components/crm/stores/import/StoreImportModal.tsx
/**
 * Stores' entry point into the shared import dialog.
 *
 * Everything below this file is generic: the picker, the checks, the upload states
 * and the failure block live in `@/core/components/import`. Stores contributes its
 * definition - the mutation and the module's wording - and nothing else.
 *
 * Kept as a named component rather than inlining `<ImportDialog>` into StoreView:
 * the call site then does not have to know the generic prop shape, and a second
 * surface (if one ever exists) gets the same behaviour.
 */
import React from "react";
import ImportDialog from "@/core/components/import/ImportDialog";
import type { StoreImportReport } from "@/cms/types/storeImport";
import { useStoreImportDefinition } from "./storeImportConfig";

interface StoreImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the success sentence, once per successful import. */
  onSuccess?: (message: string) => void;
  /** Receives the failure sentence, once per failed import. */
  onError?: (message: string) => void;
}

const StoreImportModal: React.FC<StoreImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onError
}) => {
  const definition = useStoreImportDefinition();

  return (
    <ImportDialog<StoreImportReport | null>
      isOpen={isOpen}
      onClose={onClose}
      definition={definition}
      onSuccess={onSuccess}
      onError={onError}
    />
  );
};

export default StoreImportModal;
