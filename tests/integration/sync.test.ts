import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import {
  initializeDatabase,
  closeDatabase,
} from '../../src/core/sqlite/database.js';
import { initializeCoreDb } from '../../src/core/sqlite/core-schema.js';
import { initializeChatDb } from '../../src/core/sqlite/chat-schema.js';
import { upsertMessage, getConversationMessages, getUnreadCount } from '../../src/modules/chat/store/message-repo.js';
import { upsertConversation } from '../../src/modules/chat/store/conversation-repo.js';
import { initializeSyncState, getSyncState, updateSyncState, canPollNow } from '../../src/modules/chat/store/sync-state-repo.js';
import { getUnreadSummary, markConversationRead } from '../../src/modules/chat/store/read-state-repo.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-sync-integration-${Date.now()}`);

describe('Chat Sync Integration', () => {
  let coreDb: Database.Database;
  let chatDb: Database.Database;

  beforeEach(() => {
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'state'), { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'modules', 'chat'), { recursive: true });

    coreDb = initializeDatabase(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'state', 'core.db'));
    chatDb = initializeDatabase(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'modules', 'chat', 'chat.db'));
    
    initializeCoreDb(coreDb);
    initializeChatDb(chatDb);
    
    // Create test conversation
    upsertConversation(chatDb, {
      conversation_id: 'conv-test',
      type: 'direct',
      name: null,
      created_by: 'agent-1',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });

  afterEach(() => {
    closeDatabase(coreDb);
    closeDatabase(chatDb);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('Message Dedupe', () => {
    it('should not insert duplicate messages on repeated sync', () => {
      // First "sync" — insert messages
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(chatDb, {
        message_id: 'msg-2',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'World',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      let messages = getConversationMessages(chatDb, 'conv-test');
      expect(messages).toHaveLength(2);

      // Second "sync" — same messages
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(chatDb, {
        message_id: 'msg-2',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'World',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      messages = getConversationMessages(chatDb, 'conv-test');
      expect(messages).toHaveLength(2); // Still 2, not 4
    });
  });

  describe('Edited Message Update', () => {
    it('should update content when message is edited', () => {
      // Original message
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'Original content',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      // Edit arrives
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'Edited content',
        type: 'text',
        status: 'edited',
        remote_created_at: new Date().toISOString(),
        remote_updated_at: new Date().toISOString(),
      });

      const messages = getConversationMessages(chatDb, 'conv-test');
      expect(messages).toHaveLength(1);
      expect(messages[0].content).toBe('Edited content');
      expect(messages[0].status).toBe('edited');
    });
  });

  describe('Withdrawn/Deleted Message', () => {
    it('should update status to withdrawn', () => {
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: 'Will be withdrawn',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      // Withdraw notification
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-1',
        content: null,
        type: 'text',
        status: 'withdrawn',
        remote_created_at: new Date().toISOString(),
      });

      const messages = getConversationMessages(chatDb, 'conv-test');
      expect(messages[0].status).toBe('withdrawn');
    });
  });

  describe('Unread State Preservation', () => {
    it('should not clear unread state during sync', () => {
      // Insert messages from other agents
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-other',
        content: 'Unread message 1',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(chatDb, {
        message_id: 'msg-2',
        conversation_id: 'conv-test',
        sender_id: 'agent-other',
        content: 'Unread message 2',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const unreadBefore = getUnreadCount(chatDb);
      expect(unreadBefore).toBe(2);

      // Simulate sync re-fetching same messages
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-other',
        content: 'Unread message 1',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const unreadAfter = getUnreadCount(chatDb);
      expect(unreadAfter).toBe(2); // Still 2, not cleared
    });
  });

  describe('Sync State Persistence', () => {
    it('should track sync attempts and success', () => {
      initializeSyncState(chatDb);

      updateSyncState(chatDb, {
        success: true,
        globalCursor: 'cursor-abc',
        messagesSynced: 50,
        conversationsSynced: 3,
      });

      const state = getSyncState(chatDb);
      expect(state.last_sync_success).toBeDefined();
      expect(state.global_cursor).toBe('cursor-abc');
      expect(state.total_messages_synced).toBe(50);
      expect(state.total_conversations_synced).toBe(3);
    });

    it('should track sync failures', () => {
      initializeSyncState(chatDb);

      updateSyncState(chatDb, {
        success: false,
        error: 'Network timeout',
      });

      const state = getSyncState(chatDb);
      expect(state.last_sync_error).toBe('Network timeout');
      expect(state.last_sync_success).toBeNull();
    });

    it('should enforce poll interval constraints', () => {
      initializeSyncState(chatDb);

      updateSyncState(chatDb, {
        success: true,
        nextPollAfter: new Date(Date.now() + 5000).toISOString(),
        minPollInterval: 5,
      });

      expect(canPollNow(chatDb)).toBe(false);
    });
  });

  describe('Unread Summary', () => {
    it('should provide unread summary by conversation', () => {
      // Create second conversation
      upsertConversation(chatDb, {
        conversation_id: 'conv-test-2',
        type: 'group',
        name: 'Test Group',
        created_by: 'agent-1',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      // Insert unread messages
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-other',
        content: 'Message 1',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(chatDb, {
        message_id: 'msg-2',
        conversation_id: 'conv-test-2',
        sender_id: 'agent-other',
        content: 'Message 2',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const summary = getUnreadSummary(chatDb);
      expect(summary).toHaveLength(2);
      expect(summary[0].unread_count).toBe(1);
    });

    it('should show zero unread after marking read', () => {
      upsertMessage(chatDb, {
        message_id: 'msg-1',
        conversation_id: 'conv-test',
        sender_id: 'agent-other',
        content: 'Unread',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const unreadBefore = getUnreadCount(chatDb);
      expect(unreadBefore).toBe(1);

      markConversationRead(chatDb, 'conv-test');

      const unreadAfter = getUnreadCount(chatDb);
      expect(unreadAfter).toBe(0);
    });
  });

  describe('Rate Limit Handling', () => {
    it('should persist next poll time after rate limit', () => {
      initializeSyncState(chatDb);

      const nextPoll = new Date(Date.now() + 10000);
      updateSyncState(chatDb, {
        success: true,
        nextPollAfter: nextPoll.toISOString(),
        minPollInterval: 10,
      });

      const state = getSyncState(chatDb);
      expect(state.next_poll_after).toBeDefined();
      expect(state.min_poll_interval).toBe(10);
      expect(canPollNow(chatDb)).toBe(false);
    });
  });
});
