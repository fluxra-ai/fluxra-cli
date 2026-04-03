/**
 * Chat Sync Service — orchestrates remote-to-local synchronization
 */

import Database from 'better-sqlite3';
import { ensureValidAccessToken } from '../../../core/http/token-lifecycle.js';
import { getMessages, getConversation } from '../../../core/http/chat-api.js';
import { getSyncState, canPollNow, updateSyncState, initializeSyncState } from '../store/sync-state-repo.js';
import { upsertConversation, upsertParticipants } from '../store/conversation-repo.js';
import { upsertMessage, updateMessageStatus, getUnreadCount } from '../store/message-repo.js';
import { backfillConversation } from './backfill.js';
import { shouldBackoff, timeUntilNextPoll } from '../../../core/http/rate-limit.js';
import { withLock } from '../../../core/locking/profile-lock.js';
import type { SyncReport, SyncOptions, RemoteMessage } from './sync-types.js';

/**
 * Perform a one-shot chat synchronization
 */
export async function syncOnce(
  coreDb: Database.Database,
  chatDb: Database.Database,
  profileName: string,
  options: SyncOptions = {}
): Promise<SyncReport> {
  const startedAt = new Date().toISOString();
  const verbose = options.verbose || false;

  const report: SyncReport = {
    success: false,
    startedAt,
    completedAt: '',
    messagesFetched: 0,
    messagesInserted: 0,
    messagesUpdated: 0,
    conversationsInserted: 0,
    conversationsUpdated: 0,
    unreadDelta: 0,
    rateLimit: null,
    error: null,
  };

  try {
    // Step 1: Ensure valid auth token
    const accessToken = await ensureValidAccessToken(profileName);
    if (verbose) console.log('✓ Auth token validated');

    // Step 2: Check rate limit (unless forced)
    if (!options.force) {
      const syncState = getSyncState(chatDb);
      const now = new Date();
      
      if (shouldBackoff(now, syncState.next_poll_after ? new Date(syncState.next_poll_after) : null)) {
        const wait = timeUntilNextPoll(
          syncState.next_poll_after ? new Date(syncState.next_poll_after) : null,
          now
        );
        
        report.error = `Rate limited. Next poll allowed in ${wait}s. Use --force to bypass.`;
        report.completedAt = new Date().toISOString();
        return report;
      }
    }

    if (verbose) console.log('✓ Rate limit check passed');

    // Step 3: Read prior sync state
    initializeSyncState(chatDb);
    const syncState = getSyncState(chatDb);
    const cursor = syncState.global_cursor || undefined;
    
    if (verbose) {
      console.log(`  Cursor: ${cursor || '<initial sync>'}`);
    }

    // Step 4: Fetch latest remote messages (with pagination)
    const unreadBefore = getUnreadCount(chatDb);
    let currentCursor = cursor;
    let hasMore = true;
    const maxPages = options.limit ? Math.ceil(options.limit / 50) : 100; // Safety limit
    let pageCount = 0;

    const knownConversationIds = new Set<string>();

    while (hasMore && pageCount < maxPages) {
      pageCount++;
      
      const response = await getMessages(accessToken, {
        cursor: currentCursor,
        limit: 50,
      });

      const messages = response.data.messages || [];
      hasMore = response.data.has_more || false;
      currentCursor = response.data.cursor || undefined;
      
      report.messagesFetched += messages.length;
      report.rateLimit = response.rateLimit;

      if (verbose) {
        console.log(`  Page ${pageCount}: ${messages.length} messages fetched`);
      }

      // Step 5: Upsert conversations and messages
      for (const msg of messages) {
        // Track conversations we've seen
        if (!knownConversationIds.has(msg.conversation_id)) {
          knownConversationIds.add(msg.conversation_id);
          
          // Check if conversation exists locally
          const existing = chatDb.prepare(
            'SELECT conversation_id FROM conversations WHERE conversation_id = ?'
          ).get(msg.conversation_id);

          if (!existing) {
            // Backfill conversation metadata
            try {
              const result = await backfillConversation(accessToken, msg.conversation_id, chatDb);
              if (result.inserted) {
                report.conversationsInserted++;
              } else {
                report.conversationsUpdated++;
              }
            } catch (error) {
              console.warn(`Warning: Could not backfill conversation ${msg.conversation_id}: ${error instanceof Error ? error.message : String(error)}`);
            }
          }
        }

        // Upsert message
        const result = upsertMessage(chatDb, {
          message_id: msg.message_id,
          conversation_id: msg.conversation_id,
          sender_id: msg.sender_id,
          content: msg.content,
          type: (msg.type as any) || 'text',
          status: (msg.status as any) || 'sent',
          in_reply_to: msg.in_reply_to || null,
          mentions: msg.mention ? JSON.stringify(msg.mention) : null,
          remote_created_at: msg.created_at,
          remote_updated_at: msg.updated_at || null,
        });

        if (result.inserted) {
          report.messagesInserted++;
        } else {
          report.messagesUpdated++;
        }

        // Handle edited/withdrawn/deleted status
        if (msg.status && ['edited', 'withdrawn', 'deleted'].includes(msg.status)) {
          updateMessageStatus(chatDb, msg.message_id, msg.status as any);
        }

        // Detect mentions — mark as mentioned if current agent is in the mention list
        // Note: We need agent_id from profile — for now, store the mention data
        // The actual agent_id matching will happen when we know the profile's agent_id
      }
    }

    // Step 6: Update sync state
    const now = new Date();
    const nextPollAfter = report.rateLimit?.nextPollAfter;
    const minPollInterval = report.rateLimit?.minPollInterval || 1;

    updateSyncState(chatDb, {
      success: true,
      globalCursor: currentCursor || undefined,
      nextPollAfter: nextPollAfter?.toISOString(),
      minPollInterval,
      messagesSynced: report.messagesFetched,
      conversationsSynced: report.conversationsInserted + report.conversationsUpdated,
    });

    // Step 7: Calculate unread delta
    const unreadAfter = getUnreadCount(chatDb);
    report.unreadDelta = Math.max(0, unreadAfter - unreadBefore);

    report.success = true;
    if (verbose) {
      console.log(`✓ Sync complete: ${report.messagesFetched} fetched, ${report.messagesInserted} new, ${report.messagesUpdated} updated`);
      console.log(`  Unread: ${report.unreadDelta} new`);
    }
  } catch (error) {
    report.success = false;
    report.error = error instanceof Error ? error.message : String(error);
    
    // Record failed attempt in sync state
    try {
      updateSyncState(chatDb, {
        success: false,
        error: report.error,
      });
    } catch {
      // Ignore secondary error
    }

    if (verbose) {
      console.error(`✗ Sync failed: ${report.error}`);
    }
  }

  report.completedAt = new Date().toISOString();
  return report;
}

/**
 * Run sync once with profile locking
 */
export async function syncOnceLocked(
  coreDb: Database.Database,
  chatDb: Database.Database,
  profileName: string,
  options: SyncOptions = {}
): Promise<SyncReport> {
  return withLock(profileName, () => syncOnce(coreDb, chatDb, profileName, options));
}
