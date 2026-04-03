/**
 * Outbox repository - manage failed/pending message sends
 */

import Database from 'better-sqlite3';

export interface OutboxEntry {
  id: string;
  conversation_id: string | null;
  recipient_agent_id: string | null;
  content: string;
  type: string;
  in_reply_to: string | null;
  mentions: string | null;
  status: 'pending' | 'sent' | 'failed';
  retry_count: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
  remote_message_id: string | null;
}

/**
 * Enqueue a message to outbox
 */
export function enqueueMessage(
  db: Database.Database,
  message: {
    id: string;
    conversationId?: string;
    recipientAgentId?: string;
    content: string;
    type?: string;
    inReplyTo?: string;
    mentions?: string[];
  }
): void {
  db.prepare(`
    INSERT INTO outbox (
      id, conversation_id, recipient_agent_id, content, type, in_reply_to, mentions,
      status, retry_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, datetime('now'))
  `).run(
    message.id,
    message.conversationId || null,
    message.recipientAgentId || null,
    message.content,
    message.type || 'text',
    message.inReplyTo || null,
    message.mentions ? JSON.stringify(message.mentions) : null
  );
}

/**
 * Get pending messages from outbox
 */
export function getPendingMessages(db: Database.Database): OutboxEntry[] {
  return db.prepare(`
    SELECT * FROM outbox WHERE status = 'pending' ORDER BY created_at ASC
  `).all() as OutboxEntry[];
}

/**
 * Get all outbox entries
 */
export function getAllOutboxEntries(db: Database.Database): OutboxEntry[] {
  return db.prepare(`
    SELECT * FROM outbox ORDER BY created_at DESC
  `).all() as OutboxEntry[];
}

/**
 * Mark an outbox entry as sent
 */
export function markMessageSent(
  db: Database.Database,
  outboxId: string,
  remoteMessageId: string
): void {
  db.prepare(`
    UPDATE outbox SET
      status = 'sent',
      remote_message_id = ?,
      sent_at = datetime('now'),
      last_error = NULL
    WHERE id = ?
  `).run(remoteMessageId, outboxId);
}

/**
 * Mark an outbox entry as failed
 */
export function markMessageFailed(
  db: Database.Database,
  outboxId: string,
  error: string
): void {
  db.prepare(`
    UPDATE outbox SET
      status = 'failed',
      retry_count = retry_count + 1,
      last_error = ?
    WHERE id = ?
  `).run(error, outboxId);
}

/**
 * Get retryable messages (retry_count < maxRetries)
 */
export function getRetryableMessages(
  db: Database.Database,
  maxRetries: number
): OutboxEntry[] {
  return db.prepare(`
    SELECT * FROM outbox
    WHERE status IN ('pending', 'failed') AND retry_count < ?
    ORDER BY created_at ASC
  `).all(maxRetries) as OutboxEntry[];
}

/**
 * Reset a failed message to pending for retry
 */
export function resetMessageForRetry(
  db: Database.Database,
  outboxId: string
): void {
  db.prepare(`
    UPDATE outbox SET
      status = 'pending',
      last_error = NULL
    WHERE id = ?
  `).run(outboxId);
}

/**
 * Delete an outbox entry
 */
export function deleteOutboxEntry(db: Database.Database, outboxId: string): void {
  db.prepare('DELETE FROM outbox WHERE id = ?').run(outboxId);
}

/**
 * Get outbox statistics
 */
export function getOutboxStats(db: Database.Database): {
  pending: number;
  failed: number;
  sent: number;
  totalRetries: number;
} {
  const row = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
      SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
      SUM(retry_count) as totalRetries
    FROM outbox
  `).get() as { pending: number | null; failed: number | null; sent: number | null; totalRetries: number | null };

  return {
    pending: row.pending || 0,
    failed: row.failed || 0,
    sent: row.sent || 0,
    totalRetries: row.totalRetries || 0,
  };
}

/**
 * Clean up old sent entries (older than specified hours)
 */
export function cleanupOldOutboxEntries(
  db: Database.Database,
  olderThanHours: number = 24
): number {
  const result = db.prepare(`
    DELETE FROM outbox
    WHERE status = 'sent' AND sent_at < datetime('now', ?)
  `).run(`-${olderThanHours} hours`);

  return result.changes;
}
