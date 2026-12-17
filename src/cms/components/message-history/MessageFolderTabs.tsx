// src/cms/components/message-history/MessageFolderTabs.tsx
//
// Inbox / Sent. The tab decides which API answers, so it is a real tablist: one tab is selected
// at a time and assistive tech announces which.
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { MessageFolder } from "@/cms/types/caseMessage";

export interface MessageFolderTabsProps {
  value: MessageFolder;
  onChange: (folder: MessageFolder) => void;
}

const FOLDERS: MessageFolder[] = ["inbox", "sent"];

export const folderTabId = (folder: MessageFolder): string => `message-history-tab-${folder}`;
export const folderPanelId = (folder: MessageFolder): string => `message-history-panel-${folder}`;

const MessageFolderTabs: React.FC<MessageFolderTabsProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  return (
    <div
      role="tablist"
      aria-label={t("message_history.title")}
      className="flex gap-1 border-b border-gray-200 dark:border-gray-800"
    >
      {FOLDERS.map(folder => {
        const isSelected = value === folder;
        return (
          <button
            key={folder}
            type="button"
            role="tab"
            id={folderTabId(folder)}
            aria-selected={isSelected}
            aria-controls={folderPanelId(folder)}
            onClick={() => onChange(folder)}
            className={`min-h-6 rounded-t-md px-4 py-2 text-sm font-medium transition-colors ${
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
