/**
 * History service - local history browsing without altering unread state
 */

import Database from 'better-sqlite3';
import { getMessagesByConversation, getHistoryBefore } from '../store/message-repo.js';

export interface HistoryResult {
  messages: Array<any>;
  hasMore: boolean;
  nextCursor: string | null;
}

/**
 * Get paginated message history for a conversation
 */
export function getHistory(
  db: Database.Database,
  conversationId: string,
  options: {
    limit?: number;
    before?: string;
    after?: string;
  } = {}
): HistoryResult {
  const limit = options.limit || 50;
  const messages = getMessagesByConversation(db, conversationId, {
    limit: limit + 1, // Fetch one extra to check hasMore
    before: options.before,
    after: options.after,
  });

  const hasMore = messages.length > limit;
  if (hasMore) {
    messages.pop(); // Remove the extra message
  }

  const nextCursor = hasMore && messages.length > 0
    ? messages[messages.length - 1].remote_created_at
    : null;

  return {
    messages,
    hasMore,
    nextCursor,
  };
}

/**
 * Get message with surrounding context
 */
export function getHistoryWithContext(
  db: Database.Database,
  conversationId: string,
  messageId: string,
  options: {
    beforeCount?: number;
    afterCount?: number;
  } = {}
): Array<any> {
  const beforeCount = options.beforeCount || 10;
  const afterCount = options.afterCount || 10;

  // Get the target message timestamp
  const target = db.prepare(
    'SELECT remote_created_at FROM messages WHERE message_id = ?'
  ).get(messageId) as { remote_created_at: string } | undefined;

  if (!target) {
    return [];
  }

  // Get messages before
  const before = getHistoryBefore(db, conversationId, target.remote_created_at, beforeCount);

  // Get messages after
  const after = getMessagesByConversation(db, conversationId, {
    limit: afterCount,
    after: target.remote_created_at,
  });

  // Get target message
  const targetMsg = db.prepare(`
    SELECT m.*, ml.is_read, ml.is_mentioned
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    WHERE m.message_id = ?
  `).get(messageId);

  // Combine and sort
  const all = [...before.reverse(), targetMsg, ...after];
  
  return all.filter(Boolean);
}
