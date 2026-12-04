// /src/cms/components/crm/stores/import/LoopEmailImportModal.tsx
/**
 * Stores' entry point into the shared import dialog, for the Loop Email file.
 *
 * A second adapter rather than a prop on the first one: the two uploads differ in
 * endpoint, template, counters and panel, and the repeated shape here is four lines of
 * props. Everything that varies arrives through `useLoopEmailImportDefinition`; the
 * picker, the checks and the failure block are core's.
 */
import React from "react";
import ImportDialog from "@/core/components/import/ImportDialog";
import type { StoreLoopEmailImportReport } from "@/cms/types/storeLoopEmailImport";
import { useLoopEmailImportDefinition } from "./loopEmailImportConfig";

interface LoopEmailImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the success sentence, once per successful upload. */
  onSuccess?: (message: string) => void;
  /** Receives the failure sentence, once per failed upload. */
  onError?: (message: string) => void;
}

const LoopEmailImportModal: React.FC<LoopEmailImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onError
}) => {
  const definition = useLoopEmailImportDefinition();

  return (
    <ImportDialog<StoreLoopEmailImportReport | null>
      isOpen={isOpen}
      onClose={onClose}
      definition={definition}
      onSuccess={onSuccess}
      onError={onError}
    />
  );
};

export default LoopEmailImportModal;
