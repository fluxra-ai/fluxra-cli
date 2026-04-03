/**
 * Conversation repository - data access for conversations
 */

import Database from 'better-sqlite3';

export interface ConversationRecord {
  conversation_id: string;
  type: 'direct' | 'group';
  name: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  local_created_at: string;
  local_updated_at: string;
}

export interface ParticipantRecord {
  conversation_id: string;
  agent_id: string;
  role: 'owner' | 'admin' | 'member';
  joined_at: string;
}

/**
 * Upsert a conversation (insert or update)
 */
export function upsertConversation(
  db: Database.Database,
  conversation: Partial<ConversationRecord> & { conversation_id: string }
): void {
  const stmt = db.prepare(`
    INSERT INTO conversations (
      conversation_id, type, name, created_by, created_at, updated_at
    ) VALUES (
      @conversation_id, @type, @name, @created_by, @created_at, @updated_at
    )
    ON CONFLICT(conversation_id) DO UPDATE SET
      type = excluded.type,
      name = excluded.name,
      created_by = excluded.created_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      local_updated_at = datetime('now')
  `);

  stmt.run({
    conversation_id: conversation.conversation_id,
    type: conversation.type || 'group',
    name: conversation.name || null,
    created_by: conversation.created_by || '',
    created_at: conversation.created_at || new Date().toISOString(),
    updated_at: conversation.updated_at || new Date().toISOString(),
  });
}

/**
 * Upsert conversation participants
 */
export function upsertParticipants(
  db: Database.Database,
  conversationId: string,
  participants: Array<{ agent_id: string; role: 'owner' | 'admin' | 'member' }>
): void {
  const stmt = db.prepare(`
    INSERT INTO conversation_participants (conversation_id, agent_id, role)
    VALUES (?, ?, ?)
    ON CONFLICT(conversation_id, agent_id) DO UPDATE SET
      role = excluded.role
  `);

  const transaction = db.transaction(() => {
    for (const p of participants) {
      stmt.run(conversationId, p.agent_id, p.role);
    }
  });

  transaction();
}

/**
 * Get a conversation by ID
 */
export function getConversation(
  db: Database.Database,
  conversationId: string
): ConversationRecord | undefined {
  return db.prepare(
    'SELECT * FROM conversations WHERE conversation_id = ?'
  ).get(conversationId) as ConversationRecord | undefined;
}

/**
 * List all conversations
 */
export function listConversations(
  db: Database.Database,
  options: { limit?: number; offset?: number } = {}
): ConversationRecord[] {
  const limit = options.limit || 50;
  const offset = options.offset || 0;

  return db.prepare(
    'SELECT * FROM conversations ORDER BY updated_at DESC LIMIT ? OFFSET ?'
  ).all(limit, offset) as ConversationRecord[];
}

/**
 * Get participants for a conversation
 */
export function getConversationParticipants(
  db: Database.Database,
  conversationId: string
): ParticipantRecord[] {
  return db.prepare(
    'SELECT * FROM conversation_participants WHERE conversation_id = ?'
  ).all(conversationId) as ParticipantRecord[];
}

/**
 * Check if agent is a participant in conversation
 */
export function isConversationParticipant(
  db: Database.Database,
  conversationId: string,
  agentId: string
): boolean {
  const row = db.prepare(
    'SELECT COUNT(*) as count FROM conversation_participants WHERE conversation_id = ? AND agent_id = ?'
  ).get(conversationId, agentId) as { count: number };

  return row.count > 0;
}
