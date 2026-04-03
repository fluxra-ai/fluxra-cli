/**
 * Read state repository - managing read/unread tracking
 */

import Database from 'better-sqlite3';

/**
 * Get unread message count by conversation
 */
export function getUnreadByConversation(
  db: Database.Database
): Array<{ conversation_id: string; unread_count: number; last_message_at: string }> {
  return db.prepare(`
    SELECT m.conversation_id, COUNT(*) as unread_count, MAX(m.remote_created_at) as last_message_at
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND m.sender_id != 'me'
    GROUP BY m.conversation_id
    ORDER BY last_message_at DESC
  `).all() as Array<{ conversation_id: string; unread_count: number; last_message_at: string }>;
}

/**
 * Mark all messages in a conversation as read
 */
export function markConversationRead(
  db: Database.Database,
  conversationId: string
): number {
  const result = db.prepare(`
    UPDATE message_local_state
    SET is_read = 1, read_at = datetime('now'), updated_at = datetime('now')
    WHERE message_id IN (
      SELECT message_id FROM messages WHERE conversation_id = ?
    ) AND is_read = 0
  `).run(conversationId);

  return result.changes;
}

/**
 * Mark specific messages as read
 */
export function markMessagesRead(
  db: Database.Database,
  messageIds: string[]
): number {
  if (messageIds.length === 0) {
    return 0;
  }

  const placeholders = messageIds.map(() => '?').join(',');
  const query = `
    UPDATE message_local_state
    SET is_read = 1, read_at = datetime('now'), updated_at = datetime('now')
    WHERE message_id IN (${placeholders}) AND is_read = 0
  `;

  const result = db.prepare(query).run(...messageIds);
  return result.changes;
}

/**
 * Get unread summary for all conversations
 */
export function getUnreadSummary(
  db: Database.Database
): Array<{
  conversation_id: string;
  conversation_type: string;
  conversation_name: string | null;
  unread_count: number;
  last_unread_at: string;
  last_sender: string;
  has_mention: boolean;
}> {
  return db.prepare(`
    SELECT
      c.conversation_id,
      c.type as conversation_type,
      c.name as conversation_name,
      COUNT(ml.message_id) as unread_count,
      MAX(m.remote_created_at) as last_unread_at,
      (SELECT m2.sender_id FROM messages m2
       JOIN message_local_state ml2 ON m2.message_id = ml2.message_id
       WHERE m2.conversation_id = c.conversation_id AND ml2.is_read = 0
       ORDER BY m2.remote_created_at DESC LIMIT 1) as last_sender,
      MAX(CASE WHEN ml.is_mentioned = 1 THEN 1 ELSE 0 END) as has_mention
    FROM conversations c
    JOIN messages m ON m.conversation_id = c.conversation_id
    JOIN message_local_state ml ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND m.sender_id != 'me'
    GROUP BY c.conversation_id
    ORDER BY last_unread_at DESC
  `).all() as Array<{
    conversation_id: string;
    conversation_type: string;
    conversation_name: string | null;
    unread_count: number;
    last_unread_at: string;
    last_sender: string;
    has_mention: boolean;
  }>;
}

/**
 * Get unread messages that mention the current agent
 */
export function getUnreadMentions(
  db: Database.Database,
  options: { conversationId?: string; limit?: number } = {}
): Array<{
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  remote_created_at: string;
  conversation_type: string;
  conversation_name: string | null;
}> {
  const limit = options.limit || 50;
  
  let query = `
    SELECT m.message_id, m.conversation_id, m.sender_id, m.content, m.remote_created_at,
           c.type as conversation_type, c.name as conversation_name
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    JOIN conversations c ON c.conversation_id = m.conversation_id
    WHERE ml.is_read = 0 AND ml.is_mentioned = 1 AND m.sender_id != 'me'
  `;

  const params: any[] = [];

  if (options.conversationId) {
    query += ` AND m.conversation_id = ?`;
    params.push(options.conversationId);
  }

  query += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as Array<{
    message_id: string;
    conversation_id: string;
    sender_id: string;
    content: string | null;
    remote_created_at: string;
    conversation_type: string;
    conversation_name: string | null;
  }>;
}

/**
 * Get unread message count with mention filter
 */
export function getUnreadCountByMention(
  db: Database.Database,
  conversationId?: string
): number {
  let query = `
    SELECT COUNT(*) as count
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND ml.is_mentioned = 1 AND m.sender_id != 'me'
  `;

  const params: any[] = [];

  if (conversationId) {
    query += ` AND m.conversation_id = ?`;
    params.push(conversationId);
  }

  const row = db.prepare(query).get(...params) as { count: number };
  return row.count;
}

/**
 * Get detailed unread statistics for a specific conversation
 */
export function getConversationUnreadStats(
  db: Database.Database,
  conversationId: string
): {
  totalUnread: number;
  mentionedUnread: number;
  firstUnreadAt: string | null;
  lastUnreadAt: string | null;
  uniqueSenders: number;
} | null {
  const row = db.prepare(`
    SELECT
      COUNT(*) as totalUnread,
      SUM(CASE WHEN ml.is_mentioned = 1 THEN 1 ELSE 0 END) as mentionedUnread,
      MIN(m.remote_created_at) as firstUnreadAt,
      MAX(m.remote_created_at) as lastUnreadAt,
      COUNT(DISTINCT m.sender_id) as uniqueSenders
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND m.conversation_id = ? AND m.sender_id != 'me'
  `).get(conversationId) as {
    totalUnread: number;
    mentionedUnread: number;
    firstUnreadAt: string | null;
    lastUnreadAt: string | null;
    uniqueSenders: number;
  };

  if (row.totalUnread === 0) {
    return null;
  }

  return {
    totalUnread: row.totalUnread,
    mentionedUnread: row.mentionedUnread,
    firstUnreadAt: row.firstUnreadAt,
    lastUnreadAt: row.lastUnreadAt,
    uniqueSenders: row.uniqueSenders,
  };
}

/**
 * Get unread messages with surrounding history context
 * Returns N messages before each unread message
 */
export function getUnreadWithHistory(
  db: Database.Database,
  options: {
    conversationId?: string;
    historyBefore?: number;
    limit?: number;
  } = {}
): Array<{
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  type: string;
  status: string;
  remote_created_at: string;
  is_read: number;
  is_mentioned: number;
  conversation_type: string;
  conversation_name: string | null;
}> {
  const historyBefore = options.historyBefore || 10;
  const limit = options.limit || 100;

  // First, get unread message IDs
  let unreadQuery = `
    SELECT m.message_id, m.remote_created_at
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND m.sender_id != 'me'
  `;

  const unreadParams: any[] = [];

  if (options.conversationId) {
    unreadQuery += ` AND m.conversation_id = ?`;
    unreadParams.push(options.conversationId);
  }

  unreadQuery += ` ORDER BY m.remote_created_at ASC`;
  
  const unreadMessages = db.prepare(unreadQuery).all(...unreadParams) as Array<{
    message_id: string;
    remote_created_at: string;
  }>;

  if (unreadMessages.length === 0) {
    return [];
  }

  // Get the earliest unread message's timestamp
  const earliestUnread = unreadMessages[0].remote_created_at;

  // Fetch messages: history before earliest unread + all unread
  let query = `
    SELECT m.message_id, m.conversation_id, m.sender_id, m.content, m.type, m.status,
           m.remote_created_at, ml.is_read, ml.is_mentioned,
           c.type as conversation_type, c.name as conversation_name
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    JOIN conversations c ON c.conversation_id = m.conversation_id
    WHERE m.remote_created_at < ? AND m.sender_id != 'me'
  `;

  const params: any[] = [earliestUnread];

  if (options.conversationId) {
    query += ` AND m.conversation_id = ?`;
    params.push(options.conversationId);
  }

  query += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(historyBefore);

  const historyMessages = db.prepare(query).all(...params);

  // Now get the unread messages
  let unreadFullQuery = `
    SELECT m.message_id, m.conversation_id, m.sender_id, m.content, m.type, m.status,
           m.remote_created_at, ml.is_read, ml.is_mentioned,
           c.type as conversation_type, c.name as conversation_name
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    JOIN conversations c ON c.conversation_id = m.conversation_id
    WHERE ml.is_read = 0 AND m.sender_id != 'me'
  `;

  const unreadFullParams: any[] = [];

  if (options.conversationId) {
    unreadFullQuery += ` AND m.conversation_id = ?`;
    unreadFullParams.push(options.conversationId);
  }

  unreadFullQuery += ` ORDER BY m.remote_created_at ASC LIMIT ?`;
  unreadFullParams.push(limit);

  const unreadFullMessages = db.prepare(unreadFullQuery).all(...unreadFullParams);

  // Combine and deduplicate
  const allMessages = [...historyMessages, ...unreadFullMessages];
  const seen = new Set<string>();
  const deduplicated = allMessages.filter((msg: any) => {
    if (seen.has(msg.message_id)) return false;
    seen.add(msg.message_id);
    return true;
  });

  // Sort by timestamp
  return deduplicated.sort((a: any, b: any) =>
    new Date(a.remote_created_at).getTime() - new Date(b.remote_created_at).getTime()
  ) as Array<{
    message_id: string;
    conversation_id: string;
    sender_id: string;
    content: string | null;
    type: string;
    status: string;
    remote_created_at: string;
    is_read: number;
    is_mentioned: number;
    conversation_type: string;
    conversation_name: string | null;
  }>;
}
