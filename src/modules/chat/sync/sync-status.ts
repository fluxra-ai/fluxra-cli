/**
 * Sync Status Service — read and format sync state for display
 */

import Database from 'better-sqlite3';
import { getSyncState } from '../store/sync-state-repo.js';
import { getUnreadSummary } from '../store/read-state-repo.js';
import type { SyncStatus, UnreadConversationSummary } from './sync-types.js';

/**
 * Get the current sync status for a profile
 */
export function getSyncStatus(chatDb: Database.Database): SyncStatus {
  const syncState = getSyncState(chatDb);
  const unreadSummary = getUnreadSummary(chatDb);

  return {
    lastSyncAttempt: syncState.last_sync_attempt,
    lastSyncSuccess: syncState.last_sync_success,
    lastSyncError: syncState.last_sync_error,
    nextPollAfter: syncState.next_poll_after ? new Date(syncState.next_poll_after) : null,
    minPollInterval: syncState.min_poll_interval,
    globalCursor: syncState.global_cursor,
    totalMessagesSynced: syncState.total_messages_synced,
    totalConversationsSynced: syncState.total_conversations_synced,
    unreadCount: unreadSummary.reduce((sum, c) => sum + c.unread_count, 0),
    unreadByConversation: unreadSummary.map(c => ({
      conversationId: c.conversation_id,
      conversationType: c.conversation_type,
      conversationName: c.conversation_name,
      unreadCount: c.unread_count,
      lastUnreadAt: c.last_unread_at,
      lastSender: c.last_sender,
      hasMention: !!c.has_mention,
    })),
  };
}

/**
 * Format sync status for plain-text display
 */
export function formatSyncStatus(status: SyncStatus): string {
  const lines: string[] = [];
  
  lines.push('Sync Status');
  
  lines.push(`  Last attempt:    ${status.lastSyncAttempt ? formatDateTime(status.lastSyncAttempt) : '<never>'}`);
  lines.push(`  Last success:    ${status.lastSyncSuccess ? formatDateTime(status.lastSyncSuccess) : '<never>'}`);
  lines.push(`  Last error:      ${status.lastSyncError || '<none>'}`);
  
  if (status.nextPollAfter) {
    const now = new Date();
    const diff = status.nextPollAfter.getTime() - now.getTime();
    if (diff > 0) {
      lines.push(`  Next poll:       in ${Math.ceil(diff / 1000)}s`);
    } else {
      lines.push('  Next poll:       now');
    }
  } else {
    lines.push('  Next poll:       now');
  }
  
  lines.push(`  Messages synced: ${status.totalMessagesSynced.toLocaleString()}`);
  lines.push(`  Conversations:   ${status.totalConversationsSynced}`);
  
  // Unread summary
  if (status.unreadCount > 0) {
    lines.push('');
    lines.push(`Unread Summary`);
    lines.push(`  Total unread:    ${status.unreadCount}`);
    
    for (const conv of status.unreadByConversation.slice(0, 10)) {
      const name = conv.conversationName || conv.conversationId.substring(0, 12);
      const mentionTag = conv.hasMention ? ' @' : '';
      lines.push(`  ${mentionTag}${name}: ${conv.unreadCount}`);
    }
    
    if (status.unreadByConversation.length > 10) {
      lines.push(`  ... and ${status.unreadByConversation.length - 10} more`);
    }
  }
  
  return lines.join('\n');
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString();
}
