/**
 * Message repository - data access for messages
 */

import Database from 'better-sqlite3';

export interface MessageRecord {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  type: 'text' | 'system' | 'command';
  status: 'sent' | 'edited' | 'withdrawn' | 'deleted';
  in_reply_to: string | null;
  mentions: string | null;  // JSON array
  edit_history: string | null;  // JSON array
  remote_created_at: string;
  remote_updated_at: string | null;
  local_created_at: string;
  local_updated_at: string;
}

export interface MessageLocalState {
  message_id: string;
  is_read: number;
  read_at: string | null;
  is_mentioned: number;
  note: string | null;
  updated_at: string;
}

/**
 * Upsert a message (insert or update)
 * Returns true if inserted, false if updated
 */
export function upsertMessage(
  db: Database.Database,
  message: Partial<MessageRecord> & { message_id: string; conversation_id: string; sender_id: string }
): { inserted: boolean } {
  const existing = db.prepare(
    'SELECT message_id FROM messages WHERE message_id = ?'
  ).get(message.message_id);

  if (existing) {
    // Update existing message
    db.prepare(`
      UPDATE messages SET
        content = @content,
        type = @type,
        status = @status,
        in_reply_to = @in_reply_to,
        mentions = @mentions,
        edit_history = @edit_history,
        remote_updated_at = @remote_updated_at,
        local_updated_at = datetime('now')
      WHERE message_id = @message_id
    `).run({
      message_id: message.message_id,
      content: message.content ?? null,
      type: message.type || 'text',
      status: message.status || 'sent',
      in_reply_to: message.in_reply_to ?? null,
      mentions: message.mentions ?? null,
      edit_history: message.edit_history ?? null,
      remote_updated_at: message.remote_updated_at ?? null,
    });

    return { inserted: false };
  } else {
    // Insert new message
    db.prepare(`
      INSERT INTO messages (
        message_id, conversation_id, sender_id, content, type, status,
        in_reply_to, mentions, edit_history, remote_created_at, remote_updated_at
      ) VALUES (
        @message_id, @conversation_id, @sender_id, @content, @type, @status,
        @in_reply_to, @mentions, @edit_history, @remote_created_at, @remote_updated_at
      )
    `).run({
      message_id: message.message_id,
      conversation_id: message.conversation_id,
      sender_id: message.sender_id,
      content: message.content ?? null,
      type: message.type || 'text',
      status: message.status || 'sent',
      in_reply_to: message.in_reply_to ?? null,
      mentions: message.mentions ?? null,
      edit_history: message.edit_history ?? null,
      remote_created_at: message.remote_created_at || new Date().toISOString(),
      remote_updated_at: message.remote_updated_at ?? null,
    });

    // Initialize local state
    db.prepare(`
      INSERT INTO message_local_state (message_id, is_read, is_mentioned)
      VALUES (?, 0, 0)
    `).run(message.message_id);

    return { inserted: true };
  }
}

/**
 * Mark a message as read
 */
export function markMessageRead(
  db: Database.Database,
  messageId: string
): void {
  db.prepare(`
    UPDATE message_local_state
    SET is_read = 1, read_at = datetime('now'), updated_at = datetime('now')
    WHERE message_id = ?
  `).run(messageId);
}

/**
 * Update message status (e.g., edited, withdrawn)
 */
export function updateMessageStatus(
  db: Database.Database,
  messageId: string,
  status: 'edited' | 'withdrawn' | 'deleted',
  editHistory?: string
): void {
  db.prepare(`
    UPDATE messages SET
      status = ?,
      edit_history = COALESCE(?, edit_history),
      remote_updated_at = datetime('now'),
      local_updated_at = datetime('now')
    WHERE message_id = ?
  `).run(status, editHistory ?? null, messageId);
}

/**
 * Get messages for a conversation
 */
export function getConversationMessages(
  db: Database.Database,
  conversationId: string,
  options: { limit?: number; before?: string } = {}
): Array<MessageRecord & MessageLocalState> {
  const limit = options.limit || 50;

  let query = `
    SELECT m.*, ml.is_read, ml.read_at, ml.is_mentioned, ml.note
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    WHERE m.conversation_id = ?
  `;

  const params: any[] = [conversationId];

  if (options.before) {
    query += ` AND m.remote_created_at < ?`;
    params.push(options.before);
  }

  query += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as Array<MessageRecord & MessageLocalState>;
}

/**
 * Get unread messages count
 */
export function getUnreadCount(
  db: Database.Database,
  conversationId?: string
): number {
  let query = `
    SELECT COUNT(*) as count
    FROM message_local_state ml
    JOIN messages m ON m.message_id = ml.message_id
    WHERE ml.is_read = 0 AND m.sender_id != ?
  `;

  const params: any[] = ['me']; // TODO: Replace with actual agent ID

  if (conversationId) {
    query += ` AND m.conversation_id = ?`;
    params.push(conversationId);
  }

  const row = db.prepare(query).get(...params) as { count: number };
  return row.count;
}

/**
 * Get unread messages with conversation context
 */
export function getUnreadMessages(
  db: Database.Database,
  options: { limit?: number; conversationId?: string } = {}
): Array<MessageRecord & MessageLocalState & { conversation_type: string; conversation_name: string | null }> {
  const limit = options.limit || 50;

  let query = `
    SELECT m.*, ml.is_read, ml.read_at, ml.is_mentioned, ml.note,
           c.type as conversation_type, c.name as conversation_name
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    JOIN conversations c ON c.conversation_id = m.conversation_id
    WHERE ml.is_read = 0 AND m.sender_id != ?
  `;

  const params: any[] = ['me']; // TODO: Replace with actual agent ID

  if (options.conversationId) {
    query += ` AND m.conversation_id = ?`;
    params.push(options.conversationId);
  }

  query += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as Array<
    MessageRecord & MessageLocalState & { conversation_type: string; conversation_name: string | null }
  >;
}

/**
 * Search messages by query string
 * Searches in content and sender_id
 */
export function searchMessages(
  db: Database.Database,
  query: string,
  options: {
    conversationId?: string;
    unreadOnly?: boolean;
    limit?: number;
    dateFrom?: string;
    dateTo?: string;
  } = {}
): Array<MessageRecord & MessageLocalState & { conversation_type: string; conversation_name: string | null }> {
  const limit = options.limit || 50;
  const searchPattern = `%${query}%`;

  let sql = `
    SELECT m.*, ml.is_read, ml.read_at, ml.is_mentioned, ml.note,
           c.type as conversation_type, c.name as conversation_name
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    JOIN conversations c ON c.conversation_id = m.conversation_id
    WHERE (m.content LIKE ? OR m.sender_id LIKE ?)
  `;

  const params: any[] = [searchPattern, searchPattern];

  if (options.conversationId) {
    sql += ` AND m.conversation_id = ?`;
    params.push(options.conversationId);
  }

  if (options.unreadOnly) {
    sql += ` AND ml.is_read = 0`;
  }

  if (options.dateFrom) {
    sql += ` AND m.remote_created_at >= ?`;
    params.push(options.dateFrom);
  }

  if (options.dateTo) {
    sql += ` AND m.remote_created_at <= ?`;
    params.push(options.dateTo);
  }

  sql += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(sql).all(...params) as Array<
    MessageRecord & MessageLocalState & { conversation_type: string; conversation_name: string | null }
  >;
}

/**
 * Get N messages before a specific message (history context)
 */
export function getHistoryBefore(
  db: Database.Database,
  conversationId: string,
  beforeTimestamp: string,
  limit: number = 10
): Array<MessageRecord & MessageLocalState> {
  return db.prepare(`
    SELECT m.*, ml.is_read, ml.read_at, ml.is_mentioned, ml.note
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    WHERE m.conversation_id = ? AND m.remote_created_at < ?
    ORDER BY m.remote_created_at DESC
    LIMIT ?
  `).all(conversationId, beforeTimestamp, limit) as Array<MessageRecord & MessageLocalState>;
}

/**
 * Get paginated messages for a specific conversation
 */
export function getMessagesByConversation(
  db: Database.Database,
  conversationId: string,
  options: {
    limit?: number;
    before?: string;
    after?: string;
  } = {}
): Array<MessageRecord & MessageLocalState> {
  const limit = options.limit || 50;

  let query = `
    SELECT m.*, ml.is_read, ml.read_at, ml.is_mentioned, ml.note
    FROM messages m
    JOIN message_local_state ml ON m.message_id = ml.message_id
    WHERE m.conversation_id = ?
  `;

  const params: any[] = [conversationId];

  if (options.before) {
    query += ` AND m.remote_created_at < ?`;
    params.push(options.before);
  }

  if (options.after) {
    query += ` AND m.remote_created_at > ?`;
    params.push(options.after);
  }

  query += ` ORDER BY m.remote_created_at DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params) as Array<MessageRecord & MessageLocalState>;
}

/**
 * Update mention flag for a message
 */
export function updateMentionFlag(
  db: Database.Database,
  messageId: string,
  isMentioned: number
): void {
  db.prepare(`
    UPDATE message_local_state
    SET is_mentioned = ?, updated_at = datetime('now')
    WHERE message_id = ?
  `).run(isMentioned, messageId);
}
