import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import {
  initializeDatabase,
  databaseExists,
  getCoreDbPath,
  getChatDbPath,
  closeDatabase,
} from '../../src/core/sqlite/database.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-sqlite-test-${Date.now()}`);

describe('SQLite Database', () => {
  beforeEach(() => {
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'state'), { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'modules', 'chat'), { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('initializeDatabase', () => {
    it('should create a database file', () => {
      const dbPath = path.join(TEST_FLUXRA_HOME, 'test.db');
      const db = initializeDatabase(dbPath);
      
      expect(fs.existsSync(dbPath)).toBe(true);
      expect(db).toBeDefined();
      
      closeDatabase(db);
    });

    it('should enable WAL mode', () => {
      const dbPath = path.join(TEST_FLUXRA_HOME, 'test.db');
      const db = initializeDatabase(dbPath);
      
      const journalMode = db.pragma('journal_mode', { simple: true });
      expect(journalMode).toBe('wal');
      
      closeDatabase(db);
    });

    it('should enable foreign keys', () => {
      const dbPath = path.join(TEST_FLUXRA_HOME, 'test.db');
      const db = initializeDatabase(dbPath);
      
      const foreignKeys = db.pragma('foreign_keys', { simple: true });
      expect(foreignKeys).toBe(1);
      
      closeDatabase(db);
    });
  });

  describe('databaseExists', () => {
    it('should return true for existing database', () => {
      const dbPath = path.join(TEST_FLUXRA_HOME, 'test.db');
      const db = initializeDatabase(dbPath);
      closeDatabase(db);
      
      expect(databaseExists(dbPath)).toBe(true);
    });

    it('should return false for non-existing database', () => {
      const dbPath = path.join(TEST_FLUXRA_HOME, 'nonexistent.db');
      expect(databaseExists(dbPath)).toBe(false);
    });
  });

  describe('getCoreDbPath', () => {
    it('should return correct path for core.db', () => {
      const coreDbPath = getCoreDbPath('test-profile');
      expect(coreDbPath).toContain('test-profile');
      expect(coreDbPath).toContain('state');
      expect(coreDbPath).toContain('core.db');
    });
  });

  describe('getChatDbPath', () => {
    it('should return correct path for chat.db', () => {
      const chatDbPath = getChatDbPath('test-profile');
      expect(chatDbPath).toContain('test-profile');
      expect(chatDbPath).toContain('modules');
      expect(chatDbPath).toContain('chat');
      expect(chatDbPath).toContain('chat.db');
    });
  });
});
