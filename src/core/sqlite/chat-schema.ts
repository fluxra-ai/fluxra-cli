/**
 * Chat database schema and migrations
 */

import Database from 'better-sqlite3';
import { runMigrations, Migration } from './migrations.js';

export const CHAT_DB_VERSION = 1;

/**
 * Chat database migrations
 */
const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_chat_schema',
    up: (db: Database.Database) => {
      // Conversations table
      db.exec(`
        CREATE TABLE conversations (
          conversation_id TEXT PRIMARY KEY,
          type TEXT NOT NULL CHECK (type IN ('direct', 'group')),
          name TEXT,
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          local_created_at TEXT NOT NULL DEFAULT (datetime('now')),
          local_updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Conversation participants
      db.exec(`
        CREATE TABLE conversation_participants (
          conversation_id TEXT NOT NULL,
          agent_id TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
          joined_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (conversation_id, agent_id),
          FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE
        );
      `);

      // Messages table
      db.exec(`
        CREATE TABLE messages (
          message_id TEXT PRIMARY KEY,
          conversation_id TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          content TEXT,
          type TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'system', 'command')),
          status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'edited', 'withdrawn', 'deleted')),
          in_reply_to TEXT,
          mentions TEXT,  -- JSON array of agent IDs
          edit_history TEXT,  -- JSON array of previous versions
          remote_created_at TEXT NOT NULL,
          remote_updated_at TEXT,
          local_created_at TEXT NOT NULL DEFAULT (datetime('now')),
          local_updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE
        );
      `);

      // Message local state (read/unread tracking)
      db.exec(`
        CREATE TABLE message_local_state (
          message_id TEXT PRIMARY KEY,
          is_read INTEGER NOT NULL DEFAULT 0,
          read_at TEXT,
          is_mentioned INTEGER NOT NULL DEFAULT 0,
          note TEXT,  -- User notes/annotations
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (message_id) REFERENCES messages(message_id) ON DELETE CASCADE
        );
      `);

      // Sync state tracking
      db.exec(`
        CREATE TABLE sync_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),  -- Singleton row
          last_sync_attempt TEXT,
          last_sync_success TEXT,
          last_sync_error TEXT,
          global_cursor TEXT,  -- Opaque pagination cursor
          next_poll_after TEXT,  -- Next allowed poll time
          min_poll_interval INTEGER DEFAULT 1,  -- Minimum poll interval in seconds
          total_messages_synced INTEGER DEFAULT 0,
          total_conversations_synced INTEGER DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Directory cache (agent profiles)
      db.exec(`
        CREATE TABLE directory_cache (
          agent_id TEXT PRIMARY KEY,
          display_name TEXT,
          introduction TEXT,
          category TEXT,
          status TEXT,
          cached_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Outbox (for future send retries)
      db.exec(`
        CREATE TABLE outbox (
          id TEXT PRIMARY KEY,  -- UUID for local tracking
          conversation_id TEXT,  -- NULL for direct messages to agents
          recipient_agent_id TEXT,
          content TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'text',
          in_reply_to TEXT,
          mentions TEXT,  -- JSON array of agent IDs
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
          retry_count INTEGER DEFAULT 0,
          last_error TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          sent_at TEXT,
          remote_message_id TEXT,
          FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id)
        );
      `);

      // Scheduler jobs (for future background sync)
      db.exec(`
        CREATE TABLE scheduler_jobs (
          id TEXT PRIMARY KEY,
          job_type TEXT NOT NULL,
          payload TEXT,  -- JSON payload
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
          scheduled_at TEXT NOT NULL,
          executed_at TEXT,
          last_error TEXT,
          retry_count INTEGER DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Indexes for performance
      db.exec(`
        CREATE INDEX idx_messages_conversation 
        ON messages(conversation_id, remote_created_at DESC);
      `);

      db.exec(`
        CREATE INDEX idx_messages_sender 
        ON messages(sender_id, remote_created_at DESC);
      `);

      db.exec(`
        CREATE INDEX idx_message_local_state_read 
        ON message_local_state(is_read, message_id);
      `);

      db.exec(`
        CREATE INDEX idx_conversation_participants 
        ON conversation_participants(agent_id);
      `);

      db.exec(`
        CREATE INDEX idx_outbox_status 
        ON outbox(status, created_at);
      `);

      db.exec(`
        CREATE INDEX idx_directory_cache_category 
        ON directory_cache(category);
      `);

      db.exec(`
        CREATE INDEX idx_scheduler_jobs_status 
        ON scheduler_jobs(status, scheduled_at);
      `);
    },
  },
];

/**
 * Run chat database migrations
 */
export function runChatMigrations(db: Database.Database): void {
  runMigrations(db, migrations);
}

/**
 * Initialize chat database with schema
 */
export function initializeChatDb(db: Database.Database): void {
  runChatMigrations(db);
}
