/**
 * Unread service - orchestrate unread summary operations
 */

import Database from 'better-sqlite3';
import {
  getUnreadSummary,
  getUnreadMentions,
  getUnreadCountByMention,
  getUnreadWithHistory,
} from '../store/read-state-repo.js';
import { getUnreadMessages } from '../store/message-repo.js';

export interface UnreadSummaryResult {
  totalUnread: number;
  totalMentions: number;
  byConversation: Array<{
    conversationId: string;
    conversationType: string;
    conversationName: string | null;
    unreadCount: number;
    hasMention: boolean;
    lastUnreadAt: string;
  }>;
}

export interface UnreadPreviewResult {
  messages: Array<any>;
  hasHistory: boolean;
  totalUnread: number;
}

/**
 * Get comprehensive unread summary
 */
export function getUnreadSummaryData(
  db: Database.Database,
  options: { mentionsOnly?: boolean; conversationId?: string } = {}
): UnreadSummaryResult {
  const summary = getUnreadSummary(db);
  const totalMentions = getUnreadCountByMention(db, options.conversationId);
  
  const filtered = options.conversationId
    ? summary.filter(s => s.conversation_id === options.conversationId)
    : summary;

  return {
    totalUnread: filtered.reduce((sum, s) => sum + s.unread_count, 0),
    totalMentions,
    byConversation: filtered.map(s => ({
      conversationId: s.conversation_id,
      conversationType: s.conversation_type,
      conversationName: s.conversation_name,
      unreadCount: s.unread_count,
      hasMention: s.has_mention,
      lastUnreadAt: s.last_unread_at,
    })),
  };
}

/**
 * Get unread messages preview with history context
 */
export function getUnreadPreview(
  db: Database.Database,
  options: {
    conversationId?: string;
    limit?: number;
    mentionsOnly?: boolean;
    historyBefore?: number;
  } = {}
): UnreadPreviewResult {
  if (options.mentionsOnly) {
    const mentions = getUnreadMentions(db, {
      conversationId: options.conversationId,
      limit: options.limit,
    });

    return {
      messages: mentions,
      hasHistory: false,
      totalUnread: mentions.length,
    };
  }

  if (options.historyBefore) {
    const withHistory = getUnreadWithHistory(db, {
      conversationId: options.conversationId,
      historyBefore: options.historyBefore,
      limit: options.limit,
    });

    return {
      messages: withHistory,
      hasHistory: true,
      totalUnread: withHistory.filter(m => m.is_read === 0).length,
    };
  }

  const messages = getUnreadMessages(db, {
    conversationId: options.conversationId,
    limit: options.limit,
  });

  return {
    messages,
    hasHistory: false,
    totalUnread: messages.length,
  };
}
