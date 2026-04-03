/**
 * SQLite initialization and migration system
 */

import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { getModuleDir, getStateDir, ensureDir } from '../filesystem/paths.js';

export interface DatabaseHandle {
  db: Database.Database;
  path: string;
}

/**
 * Get the path to core.db for a profile
 */
export function getCoreDbPath(profileName: string): string {
  const stateDir = getStateDir(profileName);
  return path.join(stateDir, 'core.db');
}

/**
 * Get the path to chat.db for a profile
 */
export function getChatDbPath(profileName: string): string {
  const chatDir = getModuleDir(profileName, 'chat');
  return path.join(chatDir, 'chat.db');
}

/**
 * Initialize a SQLite database with WAL mode and foreign keys
 */
export function initializeDatabase(dbPath: string): Database.Database {
  ensureDir(path.dirname(dbPath));
  
  const db = new Database(dbPath);
  
  // Enable WAL mode for better concurrent access
  db.pragma('journal_mode = WAL');
  
  // Enable foreign keys
  db.pragma('foreign_keys = ON');
  
  // Set busy timeout
  db.pragma('busy_timeout = 5000');
  
  return db;
}

/**
 * Check if a database file exists
 */
export function databaseExists(dbPath: string): boolean {
  return fs.existsSync(dbPath);
}

/**
 * Initialize databases for a profile
 */
export function initializeProfileDatabases(profileName: string): {
  coreDb: DatabaseHandle;
  chatDb: DatabaseHandle;
} {
  const coreDbPath = getCoreDbPath(profileName);
  const chatDbPath = getChatDbPath(profileName);
  
  const coreDb = initializeDatabase(coreDbPath);
  const chatDb = initializeDatabase(chatDbPath);
  
  return {
    coreDb: { db: coreDb, path: coreDbPath },
    chatDb: { db: chatDb, path: chatDbPath },
  };
}

/**
 * Close a database connection
 */
export function closeDatabase(db: Database.Database): void {
  db.close();
}

/**
 * Close all database connections for a profile
 */
export function closeProfileDatabases(coreDb: Database.Database, chatDb: Database.Database): void {
  closeDatabase(coreDb);
  closeDatabase(chatDb);
}
