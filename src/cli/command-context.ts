/**
 * Database connection helper for CLI commands
 */

import { initializeProfileDatabases, closeProfileDatabases } from '../core/sqlite/database.js';
import { initializeCoreDb } from '../core/sqlite/core-schema.js';
import { initializeChatDb } from '../core/sqlite/chat-schema.js';
import type { Database } from 'better-sqlite3';

export interface ProfileDatabases {
  coreDb: Database;
  chatDb: Database;
}

/**
 * Initialize and open databases for a profile
 */
export function openProfileDatabases(profileName: string): ProfileDatabases {
  const { coreDb, chatDb } = initializeProfileDatabases(profileName);
  
  // Run migrations
  initializeCoreDb(coreDb.db);
  initializeChatDb(chatDb.db);
  
  return {
    coreDb: coreDb.db,
    chatDb: chatDb.db,
  };
}

/**
 * Close database connections
 */
export function closeDatabases(coreDb: Database, chatDb: Database): void {
  closeProfileDatabases(coreDb, chatDb);
}
