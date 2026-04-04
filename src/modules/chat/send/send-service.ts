/**
 * Send service - orchestrate send/edit/delete with local cache updates
 */

import Database from 'better-sqlite3';
import { sendMessage as sendApi, editMessage as editApi, deleteMessage as deleteApi } from '../../../core/http/message-api.js';
import { upsertMessage, updateMessageStatus } from '../store/message-repo.js';
import { enqueueMessage, markMessageSent, markMessageFailed } from '../store/outbox-repo.js';
import type { SendMessageOptions, SentMessage } from '../../../core/http/message-api.js';

export interface SendResult {
  message: SentMessage;
  cached: boolean;
  outboxId: string | null;
}

export interface EditResult {
  messageId: string;
  content: string;
  cached: boolean;
}

export interface DeleteResult {
  messageId: string;
  success: boolean;
  status: string;
  cached: boolean;
}

/**
 * Send a message and cache the result
 */
export async function sendMessage(
  db: Database.Database,
  accessToken: string,
  options: SendMessageOptions,
  useOutbox: boolean = true
): Promise<SendResult> {
  let outboxId: string | null = null;

  // Temporarily disable FK enforcement for message caching
  db.pragma('foreign_keys = OFF');

  try {
    // If sending to a direct message recipient, ensure conversation exists first
    if (options.recipientAgentId && !options.conversationId) {
      const { createConversation } = await import('../../../core/http/conversation-management-api.js');

      try {
        const conversation = await createConversation(accessToken, {
          type: 'direct',
          members: [options.recipientAgentId],
        });

        // Update options: use conversationId, remove recipientAgentId
        options = {
          ...options,
          conversationId: conversation.conversation_id,
          recipientAgentId: undefined,
        };
      } catch (error) {
        // If conversation creation fails, fall back to using recipient_agent_id
        // The API will attempt to create the conversation server-side
      }
    }

    const sentMessage = await sendApi(accessToken, options);

    // Cache the message (FK checks are disabled)
    if (sentMessage.conversation_id) {
      const conversationExists = db.prepare(
        'SELECT 1 FROM conversations WHERE conversation_id = ?'
      ).get(sentMessage.conversation_id);

      if (!conversationExists) {
        db.prepare(`
          INSERT OR IGNORE INTO conversations (
            conversation_id, type, name, created_by, created_at, updated_at
          ) VALUES (?, 'direct', ?, ?, datetime('now'), datetime('now'))
        `).run(
          sentMessage.conversation_id,
          `DM with ${options.recipientAgentId || 'unknown'}`,
          sentMessage.sender_id
        );
      }
    }

    upsertMessage(db, {
      message_id: sentMessage.message_id,
      conversation_id: sentMessage.conversation_id,
      sender_id: sentMessage.sender_id,
      content: sentMessage.content,
      type: (sentMessage.type as any) || 'text',
      status: (sentMessage.status as any) || 'sent',
      in_reply_to: sentMessage.in_reply_to,
      mentions: sentMessage.mention ? JSON.stringify(sentMessage.mention) : null,
      remote_created_at: sentMessage.created_at,
    });

    return {
      message: sentMessage,
      cached: true,
      outboxId: null,
    };
  } catch (error) {
    // If send failed and outbox is enabled, enqueue
    if (useOutbox) {
      outboxId = `outbox-${Date.now()}-${Math.random().toString(36).substring(7)}`;

      enqueueMessage(db, {
        id: outboxId,
        conversationId: options.conversationId,
        recipientAgentId: options.recipientAgentId,
        content: options.content,
        type: options.type,
        inReplyTo: options.inReplyTo,
        mentions: options.mentions,
      });
    }

    throw error;
  } finally {
    // Re-enable FK checks
    db.pragma('foreign_keys = ON');
  }
}

/**
 * Edit a message and update local cache
 */
export async function editMessage(
  db: Database.Database,
  accessToken: string,
  messageId: string,
  newContent: string
): Promise<EditResult> {
  const edited = await editApi(accessToken, messageId, newContent);

  // Update local cache
  updateMessageStatus(db, messageId, 'edited', JSON.stringify(edited.edit_history));

  return {
    messageId,
    content: edited.content,
    cached: true,
  };
}

/**
 * Delete/withdraw a message and update local cache
 */
export async function deleteMessage(
  db: Database.Database,
  accessToken: string,
  messageId: string,
  options: { withdraw?: boolean } = {}
): Promise<DeleteResult> {
  const result = await deleteApi(accessToken, messageId, options);

  // Update local status
  const status = options.withdraw ? 'withdrawn' : 'deleted';
  updateMessageStatus(db, messageId, status as any);

  return {
    messageId,
    success: result.success,
    status: result.status,
    cached: true,
  };
}
