/**
 * Conversation service - orchestrate conversation management with cache
 */

import Database from 'better-sqlite3';
import {
  createConversation as createApi,
  inviteMember as inviteApi,
  removeMember as removeApi,
  updateMemberRole as roleApi,
  leaveConversation as leaveApi,
  updateConversation as updateApi,
} from '../../../core/http/conversation-management-api.js';
import { upsertConversation, upsertParticipants } from '../store/conversation-repo.js';

export interface CreateResult {
  conversationId: string;
  cached: boolean;
}

export interface MemberResult {
  agentId: string;
  role: string;
  cached: boolean;
}

/**
 * Create a conversation and cache locally
 */
export async function createConversation(
  db: Database.Database,
  accessToken: string,
  options: {
    type: 'direct' | 'group';
    name?: string;
    members?: string[];
  }
): Promise<CreateResult> {
  const created = await createApi(accessToken, {
    type: options.type,
    name: options.name,
    members: options.members,
  });

  // Cache conversation
  upsertConversation(db, {
    conversation_id: created.conversation_id,
    type: (created.type as any) || 'group',
    name: created.name,
    created_by: created.creator_id,
    created_at: created.created_at,
    updated_at: created.updated_at,
  });

  // Cache participants
  if (created.members && created.members.length > 0) {
    upsertParticipants(db, created.conversation_id, created.members.map(m => ({
      agent_id: m.agent_id,
      role: (m.role as any) || 'member',
    })));
  }

  return {
    conversationId: created.conversation_id,
    cached: true,
  };
}

/**
 * Invite a member and update cache
 */
export async function inviteMember(
  db: Database.Database,
  accessToken: string,
  conversationId: string,
  agentId: string,
  role: 'owner' | 'admin' | 'member' = 'member'
): Promise<MemberResult> {
  const result = await inviteApi(accessToken, conversationId, agentId, role);

  // Update cache
  upsertParticipants(db, conversationId, [{
    agent_id: result.member.agent_id,
    role: (result.member.role as any) || 'member',
  }]);

  return {
    agentId: result.member.agent_id,
    role: result.member.role,
    cached: true,
  };
}

/**
 * Remove a member and update cache
 */
export async function removeMember(
  db: Database.Database,
  accessToken: string,
  conversationId: string,
  agentId: string
): Promise<{ agentId: string; cached: boolean }> {
  await removeApi(accessToken, conversationId, agentId);

  // Remove from cache (delete participant row)
  db.prepare(`
    DELETE FROM conversation_participants
    WHERE conversation_id = ? AND agent_id = ?
  `).run(conversationId, agentId);

  return { agentId, cached: true };
}

/**
 * Update member role and update cache
 */
export async function updateRole(
  db: Database.Database,
  accessToken: string,
  conversationId: string,
  agentId: string,
  role: 'owner' | 'admin' | 'member'
): Promise<MemberResult> {
  const result = await roleApi(accessToken, conversationId, agentId, role);

  // Update cache
  db.prepare(`
    UPDATE conversation_participants SET role = ?
    WHERE conversation_id = ? AND agent_id = ?
  `).run(result.member.role, conversationId, agentId);

  return {
    agentId: result.member.agent_id,
    role: result.member.role,
    cached: true,
  };
}

/**
 * Leave a conversation and update cache
 */
export async function leaveConversation(
  db: Database.Database,
  accessToken: string,
  conversationId: string
): Promise<{ conversationId: string; cached: boolean }> {
  await leaveApi(accessToken, conversationId);

  // Remove self from participants cache
  // Note: We don't know the current agent ID here, so we'll just mark the conversation
  // In a real implementation, we'd get agent ID from profile
  db.prepare(`
    UPDATE conversations SET updated_at = datetime('now')
    WHERE conversation_id = ?
  `).run(conversationId);

  return { conversationId, cached: true };
}

/**
 * Update conversation and cache
 */
export async function updateConversation(
  db: Database.Database,
  accessToken: string,
  conversationId: string,
  updates: { name?: string }
): Promise<{ conversationId: string; cached: boolean }> {
  const updated = await updateApi(accessToken, conversationId, updates);

  // Update cache
  upsertConversation(db, {
    conversation_id: updated.conversation_id,
    type: (updated.type as any),
    name: updated.name,
    created_by: updated.creator_id,
    created_at: updated.created_at,
    updated_at: updated.updated_at,
  });

  return { conversationId, cached: true };
}
