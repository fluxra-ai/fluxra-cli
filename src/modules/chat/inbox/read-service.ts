/**
 * Read service - orchestrate read operations with safe mark-as-read
 */

import Database from 'better-sqlite3';
import { getUnreadMessages, markMessageRead } from '../store/message-repo.js';
import { markConversationRead, markMessagesRead, getUnreadMentions } from '../store/read-state-repo.js';

export interface ReadResult {
  messages: Array<any>;
  markedRead: number;
}

export interface MarkReadTarget {
  type: 'global' | 'conversation' | 'messages';
  id?: string;
  messageIds?: string[];
}

/**
 * Peek at unread messages WITHOUT marking as read
 */
export function peekMessages(
  db: Database.Database,
  options: {
    conversationId?: string;
    limit?: number;
    mentionsOnly?: boolean;
  } = {}
): ReadResult {
  let messages: Array<any>;

  if (options.mentionsOnly) {
    messages = getUnreadMentions(db, {
      conversationId: options.conversationId,
      limit: options.limit,
    });
  } else {
    messages = getUnreadMessages(db, {
      conversationId: options.conversationId,
      limit: options.limit,
    });
  }

  return {
    messages,
    markedRead: 0, // Peek doesn't mark as read
  };
}

/**
 * Read messages AND mark as read
 */
export function readMessages(
  db: Database.Database,
  options: {
    conversationId?: string;
    limit?: number;
    mentionsOnly?: boolean;
  } = {}
): ReadResult {
  // First, fetch unread messages
  let messages: Array<any>;

  if (options.mentionsOnly) {
    messages = getUnreadMentions(db, {
      conversationId: options.conversationId,
      limit: options.limit,
    });
  } else {
    messages = getUnreadMessages(db, {
      conversationId: options.conversationId,
      limit: options.limit,
    });
  }

  if (messages.length === 0) {
    return { messages: [], markedRead: 0 };
  }

  // Mark them as read in a transaction
  const messageIds = messages.map((m: any) => m.message_id);
  
  const transaction = db.transaction(() => {
    return markMessagesRead(db, messageIds);
  });

  const markedRead = transaction();

  return {
    messages,
    markedRead,
  };
}

/**
 * Mark messages as read by target
 */
export function markAsRead(
  db: Database.Database,
  target: MarkReadTarget,
  options: { mentionsOnly?: boolean } = {}
): number {
  switch (target.type) {
    case 'global':
      // Mark all unread as read across all conversations
      const allConversations = db.prepare(`
        SELECT DISTINCT conversation_id FROM messages m
        JOIN message_local_state ml ON m.message_id = ml.message_id
        WHERE ml.is_read = 0 AND m.sender_id != 'me'
      `).all() as Array<{ conversation_id: string }>;

      let totalGlobal = 0;
      for (const conv of allConversations) {
        totalGlobal += markConversationRead(db, conv.conversation_id);
      }
      return totalGlobal;

    case 'conversation':
      if (!target.id) {
        throw new Error('Conversation ID required for conversation-level read');
      }
      return markConversationRead(db, target.id);

    case 'messages':
      if (!target.messageIds || target.messageIds.length === 0) {
        throw new Error('Message IDs required for message-level read');
      }
      return markMessagesRead(db, target.messageIds);

    default:
      throw new Error(`Invalid target type: ${(target as any).type}`);
  }
}
