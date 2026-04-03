import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import {
  initializeDatabase,
  closeDatabase,
} from '../../src/core/sqlite/database.js';
import { initializeChatDb } from '../../src/core/sqlite/chat-schema.js';
import {
  upsertMessage,
  getConversationMessages,
  markMessageRead,
  getUnreadCount,
  updateMessageStatus,
} from '../../src/modules/chat/store/message-repo.js';
import {
  upsertConversation,
} from '../../src/modules/chat/store/conversation-repo.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-message-repo-test-${Date.now()}`);

describe('Message Repository', () => {
  let db: Database.Database;
  let dbPath: string;

  beforeEach(() => {
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    
    dbPath = path.join(TEST_FLUXRA_HOME, 'chat.db');
    db = initializeDatabase(dbPath);
    initializeChatDb(db);
    
    // Create a test conversation
    upsertConversation(db, {
      conversation_id: 'conv-1',
      type: 'direct',
      name: null,
      created_by: 'agent-1',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });

  afterEach(() => {
    closeDatabase(db);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('upsertMessage', () => {
    it('should insert a new message', () => {
      const result = upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      expect(result.inserted).toBe(true);

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages).toHaveLength(1);
      expect(messages[0].message_id).toBe('msg-1');
      expect(messages[0].content).toBe('Hello');
    });

    it('should update an existing message', () => {
      // Insert first
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Original',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      // Update
      const result = upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Updated',
        type: 'text',
        status: 'edited',
        remote_created_at: new Date().toISOString(),
        remote_updated_at: new Date().toISOString(),
      });

      expect(result.inserted).toBe(false);

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages).toHaveLength(1);
      expect(messages[0].content).toBe('Updated');
      expect(messages[0].status).toBe('edited');
    });

    it('should not duplicate messages', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages).toHaveLength(1);
    });
  });

  describe('markMessageRead', () => {
    it('should mark a message as read', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      markMessageRead(db, 'msg-1');

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages[0].is_read).toBe(1);
      expect(messages[0].read_at).toBeDefined();
    });
  });

  describe('getUnreadCount', () => {
    it('should return count of unread messages', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello 1',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      upsertMessage(db, {
        message_id: 'msg-2',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello 2',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const count = getUnreadCount(db);
      expect(count).toBe(2);
    });

    it('should not count messages from self', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'me',
        content: 'My message',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      const count = getUnreadCount(db);
      expect(count).toBe(0);
    });
  });

  describe('updateMessageStatus', () => {
    it('should update message status to withdrawn', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      updateMessageStatus(db, 'msg-1', 'withdrawn');

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages[0].status).toBe('withdrawn');
    });

    it('should update message status to deleted', () => {
      upsertMessage(db, {
        message_id: 'msg-1',
        conversation_id: 'conv-1',
        sender_id: 'agent-1',
        content: 'Hello',
        type: 'text',
        status: 'sent',
        remote_created_at: new Date().toISOString(),
      });

      updateMessageStatus(db, 'msg-1', 'deleted');

      const messages = getConversationMessages(db, 'conv-1');
      expect(messages[0].status).toBe('deleted');
    });
  });
});
