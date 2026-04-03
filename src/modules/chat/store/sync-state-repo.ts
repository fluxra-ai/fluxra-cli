/**
 * Sync state repository - persistence for sync cursors and timing
 */

import Database from 'better-sqlite3';

export interface SyncStateRecord {
  id: number;
  last_sync_attempt: string | null;
  last_sync_success: string | null;
  last_sync_error: string | null;
  global_cursor: string | null;
  next_poll_after: string | null;
  min_poll_interval: number;
  total_messages_synced: number;
  total_conversations_synced: number;
  updated_at: string;
}

/**
 * Initialize sync state if not exists
 */
export function initializeSyncState(db: Database.Database): void {
  const existing = db.prepare('SELECT id FROM sync_state WHERE id = 1').get();
  
  if (!existing) {
    db.prepare(`
      INSERT INTO sync_state (id, min_poll_interval, total_messages_synced, total_conversations_synced)
      VALUES (1, 1, 0, 0)
    `).run();
  }
}

/**
 * Get current sync state
 */
export function getSyncState(db: Database.Database): SyncStateRecord {
  initializeSyncState(db);
  
  return db.prepare('SELECT * FROM sync_state WHERE id = 1').get() as SyncStateRecord;
}

/**
 * Update sync state after a sync attempt
 */
export function updateSyncState(
  db: Database.Database,
  updates: {
    success?: boolean;
    error?: string;
    globalCursor?: string;
    nextPollAfter?: string;
    minPollInterval?: number;
    messagesSynced?: number;
    conversationsSynced?: number;
  }
): void {
  initializeSyncState(db);
  
  const currentState = getSyncState(db);
  
  const now = new Date().toISOString();
  
  const stmt = db.prepare(`
    UPDATE sync_state SET
      last_sync_attempt = ?,
      last_sync_success = COALESCE(?, last_sync_success),
      last_sync_error = COALESCE(?, last_sync_error),
      global_cursor = COALESCE(?, global_cursor),
      next_poll_after = COALESCE(?, next_poll_after),
      min_poll_interval = COALESCE(?, min_poll_interval),
      total_messages_synced = total_messages_synced + COALESCE(?, 0),
      total_conversations_synced = total_conversations_synced + COALESCE(?, 0),
      updated_at = ?
    WHERE id = 1
  `);

  stmt.run(
    now,
    updates.success ? now : null,
    updates.error || null,
    updates.globalCursor || null,
    updates.nextPollAfter || null,
    updates.minPollInterval || null,
    updates.messagesSynced || 0,
    updates.conversationsSynced || 0,
    now
  );
}

/**
 * Check if we can poll now (respecting rate limits)
 */
export function canPollNow(db: Database.Database): boolean {
  const state = getSyncState(db);
  
  if (!state.next_poll_after) {
    return true;
  }
  
  const nextPollAfter = new Date(state.next_poll_after);
  const now = new Date();
  
  return now >= nextPollAfter;
}

/**
 * Get next allowed poll time
 */
export function getNextPollTime(db: Database.Database): Date | null {
  const state = getSyncState(db);
  
  if (!state.next_poll_after) {
    return null;
  }
  
  return new Date(state.next_poll_after);
}
