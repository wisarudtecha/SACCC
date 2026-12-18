// src/cms/components/message-history/MessageFolderTabs.tsx
//
// Inbox / Sent. The tab decides which API answers, so it is a real tablist: one tab is selected at
// a time, assistive tech announces which, and the keyboard works the way a tablist is expected to
// (WAI-ARIA APG): Left/Right/Home/End move between the two tabs, and only the selected tab is in
// the Tab order (roving tabindex) so Tab moves on to the list rather than through every tab.
//
// `aria-controls` is set on the SELECTED tab only. The workspace renders exactly one tabpanel, so
// pointing the inactive tab at an id that is not in the document would be a dangling reference —
// worse for assistive tech than omitting it (it is optional in the pattern).
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { MessageFolder } from "@/cms/types/caseMessage";
import { folderPanelId, folderTabId } from "./messageHistoryDomIds";

export interface MessageFolderTabsProps {
  value: MessageFolder;
  onChange: (folder: MessageFolder) => void;
}

const FOLDERS: MessageFolder[] = ["inbox", "sent"];

const MessageFolderTabs: React.FC<MessageFolderTabsProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  const moveFocusTo = (folder: MessageFolder): void => {
    onChange(folder);
    // Same element identity after the re-render (the key is the folder name), so focusing the
    // node that is already in the document keeps the focus where the key press put it.
    document.getElementById(folderTabId(folder))?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const lastIndex = FOLDERS.length - 1;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        moveFocusTo(FOLDERS[index === lastIndex ? 0 : index + 1]);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        moveFocusTo(FOLDERS[index === 0 ? lastIndex : index - 1]);
        break;
      case "Home":
        event.preventDefault();
        moveFocusTo(FOLDERS[0]);
        break;
      case "End":
        event.preventDefault();
        moveFocusTo(FOLDERS[lastIndex]);
        break;
      default:
        break;
    }
  };

  return (
    <div
      role="tablist"
      aria-label={t("message_history.title")}
      className="flex gap-1 border-b border-gray-200 dark:border-gray-800"
    >
      {FOLDERS.map((folder, index) => {
        const isSelected = value === folder;
        return (
          <button
            key={folder}
            type="button"
            role="tab"
            id={folderTabId(folder)}
            aria-selected={isSelected}
            aria-controls={isSelected ? folderPanelId(folder) : undefined}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(folder)}
            onKeyDown={event => handleKeyDown(event, index)}
            className={`min-h-6 rounded-t-md px-4 py-2 text-sm font-medium transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
              isSelected
                ? "border-b-2 border-brand-500 text-brand-600 dark:text-brand-400"
                : "border-b-2 border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            {/* A template key on purpose: the folder name is the only variable. The concrete
                keys are listed in messageHistoryI18n.test.ts so the scan can see them. */}
            {t(`message_history.folder.${folder}`)}
          </button>
        );
      })}
    </div>
  );
};

export default MessageFolderTabs;
