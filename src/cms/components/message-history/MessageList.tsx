// src/cms/components/message-history/MessageList.tsx
import React from "react";
import type { CaseMessageHistoryItem, MessageFolder } from "@/cms/types/caseMessage";
import MessageListItem from "./MessageListItem";

export interface MessageListProps {
  items: CaseMessageHistoryItem[];
  folder: MessageFolder;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const MessageList: React.FC<MessageListProps> = ({ items, folder, selectedId, onSelect }) => (
  <ul role="list" className="divide-y divide-gray-200 dark:divide-gray-800">
    {items.map(item => (
      <MessageListItem
        key={item.id}
        item={item}
        folder={folder}
        selected={item.id === selectedId}
        onSelect={onSelect}
      />
    ))}
  </ul>
);

export default MessageList;
