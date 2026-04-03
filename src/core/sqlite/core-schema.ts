/**
 * Core database schema and migrations
 */

import Database from 'better-sqlite3';
import { runMigrations, Migration } from './migrations.js';

export const CORE_DB_VERSION = 1;

/**
 * Core database migrations
 */
const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_core_schema',
    up: (db: Database.Database) => {
      // Profile runtime state
      db.exec(`
        CREATE TABLE profile_runtime_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),  -- Singleton row
          agent_id TEXT,
          environment TEXT NOT NULL DEFAULT 'production',
          base_url TEXT,
          last_token_refresh TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Environment state (API endpoints, feature flags, etc.)
      db.exec(`
        CREATE TABLE environment_state (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);

      // Index for faster lookups
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_environment_state_key 
        ON environment_state(key);
      `);
    },
  },
];

/**
 * Run core database migrations
 */
export function runCoreMigrations(db: Database.Database): void {
  runMigrations(db, migrations);
}

/**
 * Initialize core database with schema
 */
export function initializeCoreDb(db: Database.Database): void {
  runCoreMigrations(db);
}
