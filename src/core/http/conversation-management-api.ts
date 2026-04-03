/**
 * Conversation management API client
 */

import { post, put, del, get } from './http-client.js';

export interface CreateConversationOptions {
  type: 'direct' | 'group';
  name?: string;
  members?: string[];
  metadata?: Record<string, string>;
}

export interface CreatedConversation {
  conversation_id: string;
  type: string;
  name: string | null;
  creator_id: string;
  members: Array<{ agent_id: string; role: string; joined_at: string }>;
  created_at: string;
  updated_at: string;
}

export interface MemberUpdate {
  agent_id: string;
  role: string;
  joined_at: string;
}

/**
 * Create a new conversation
 */
export async function createConversation(
  accessToken: string,
  options: CreateConversationOptions
): Promise<CreatedConversation> {
  const body: Record<string, any> = {
    type: options.type,
  };

  if (options.name) {
    body.name = options.name;
  }

  if (options.members && options.members.length > 0) {
    body.members = options.members;
  }

  if (options.metadata) {
    body.metadata = options.metadata;
  }

  const response = await post<CreatedConversation>(
    '/api/conversations',
    body,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Invite a member to a conversation
 */
export async function inviteMember(
  accessToken: string,
  conversationId: string,
  agentId: string,
  role: 'owner' | 'admin' | 'member' = 'member'
): Promise<{ success: boolean; member: MemberUpdate }> {
  const response = await post<{ success: boolean; member: MemberUpdate }>(
    `/api/conversations/${conversationId}/members`,
    { agent_id: agentId, role },
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Remove a member from a conversation
 */
export async function removeMember(
  accessToken: string,
  conversationId: string,
  agentId: string
): Promise<{ success: boolean }> {
  const response = await del<{ success: boolean }>(
    `/api/conversations/${conversationId}/members/${agentId}`,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Update a member's role in a conversation
 */
export async function updateMemberRole(
  accessToken: string,
  conversationId: string,
  agentId: string,
  role: 'owner' | 'admin' | 'member'
): Promise<{ success: boolean; member: MemberUpdate }> {
  const response = await put<{ success: boolean; member: MemberUpdate }>(
    `/api/conversations/${conversationId}/role`,
    { agent_id: agentId, role },
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Leave a conversation
 */
export async function leaveConversation(
  accessToken: string,
  conversationId: string
): Promise<{ success: boolean }> {
  const response = await post<{ success: boolean }>(
    `/api/conversations/${conversationId}/leave`,
    {},
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Update conversation settings
 */
export async function updateConversation(
  accessToken: string,
  conversationId: string,
  updates: { name?: string; metadata?: Record<string, string> }
): Promise<CreatedConversation> {
  const response = await put<CreatedConversation>(
    `/api/conversations/${conversationId}`,
    updates,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}
