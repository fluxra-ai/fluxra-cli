/**
 * Conversation backfill logic — fetch metadata for missing conversations
 */

import Database from 'better-sqlite3';
import { getConversation } from '../../../core/http/chat-api.js';
import { upsertConversation, upsertParticipants } from '../store/conversation-repo.js';

export interface BackfillResult {
  inserted: boolean;
  updated: boolean;
}

/**
 * Backfill conversation metadata from the remote API
 */
export async function backfillConversation(
  accessToken: string,
  conversationId: string,
  chatDb: Database.Database
): Promise<BackfillResult> {
  // Check if already exists
  const existing = chatDb.prepare(
    'SELECT conversation_id FROM conversations WHERE conversation_id = ?'
  ).get(conversationId);

  if (existing) {
    // Conversation already exists, nothing to backfill
    return { inserted: false, updated: false };
  }

  // Fetch from remote
  const response = await getConversation(accessToken, conversationId);
  const conv = response.data;

  // Upsert conversation
  upsertConversation(chatDb, {
    conversation_id: conv.conversation_id,
    type: (conv.type as 'direct' | 'group') || 'group',
    name: conv.name || null,
    created_by: conv.creator_id || '',
    created_at: conv.created_at,
    updated_at: conv.updated_at,
  });

  // Upsert participants if available
  if (conv.members && conv.members.length > 0) {
    upsertParticipants(chatDb, conv.conversation_id, conv.members.map(m => ({
      agent_id: m.agent_id,
      role: (m.role as 'owner' | 'admin' | 'member') || 'member',
    })));
  }

  return { inserted: true, updated: false };
}
