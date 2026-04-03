/**
 * Conversation service - listing and detail views
 */

import Database from 'better-sqlite3';
import { listConversations, getConversation, getConversationParticipants } from '../store/conversation-repo.js';
import { getMessagesByConversation } from '../store/message-repo.js';
import { getConversationUnreadStats } from '../store/read-state-repo.js';

export interface ConversationListItem {
  conversationId: string;
  type: string;
  name: string | null;
  unreadCount: number;
  lastMessageAt: string | null;
}

export interface ConversationDetail {
  conversation: any;
  participants: Array<any>;
  recentMessages: Array<any>;
  unreadStats: {
    totalUnread: number;
    mentionedUnread: number;
  } | null;
}

/**
 * List conversations with unread counts
 */
export function listConversationsWithUnread(
  db: Database.Database,
  options: {
    limit?: number;
    offset?: number;
    unreadOnly?: boolean;
  } = {}
): ConversationListItem[] {
  const conversations = listConversations(db, {
    limit: options.limit,
    offset: options.offset,
  });

  const items: ConversationListItem[] = [];

  for (const conv of conversations) {
    const stats = getConversationUnreadStats(db, conv.conversation_id);
    
    if (options.unreadOnly && (!stats || stats.totalUnread === 0)) {
      continue;
    }

    items.push({
      conversationId: conv.conversation_id,
      type: conv.type,
      name: conv.name,
      unreadCount: stats?.totalUnread || 0,
      lastMessageAt: conv.updated_at,
    });
  }

  return items;
}

/**
 * Get conversation detail with recent history
 */
export function getConversationDetail(
  db: Database.Database,
  conversationId: string,
  options: {
    historyLimit?: number;
  } = {}
): ConversationDetail | null {
  const conversation = getConversation(db, conversationId);
  
  if (!conversation) {
    return null;
  }

  const participants = getConversationParticipants(db, conversationId);
  const recentMessages = getMessagesByConversation(db, conversationId, {
    limit: options.historyLimit || 20,
  }).reverse(); // Show oldest to newest

  const unreadStats = getConversationUnreadStats(db, conversationId);

  return {
    conversation,
    participants,
    recentMessages,
    unreadStats: unreadStats ? {
      totalUnread: unreadStats.totalUnread,
      mentionedUnread: unreadStats.mentionedUnread,
    } : null,
  };
}
