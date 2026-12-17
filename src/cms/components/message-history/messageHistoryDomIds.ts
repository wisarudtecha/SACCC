// src/cms/components/message-history/messageHistoryDomIds.ts
//
// The DOM ids that tie each folder tab to its panel (`aria-controls` / `aria-labelledby`).
//
// Lives in its own module because `react-refresh/only-export-components` forbids exporting
// non-components from a file that exports a component — and these two strings must be shared by
// the tab list and the workspace.
import type { MessageFolder } from "@/cms/types/caseMessage";

export const folderTabId = (folder: MessageFolder): string => `message-history-tab-${folder}`;
export const folderPanelId = (folder: MessageFolder): string => `message-history-panel-${folder}`;
