import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import {
  initializeDatabase,
  closeDatabase,
} from '../../src/core/sqlite/database.js';
import {
  runMigrations,
  getCurrentVersion,
  isUpToDate,
  Migration,
} from '../../src/core/sqlite/migrations.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-migrations-test-${Date.now()}`);

describe('Migration System', () => {
  let db: Database.Database;
  let dbPath: string;

  beforeEach(() => {
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    
    dbPath = path.join(TEST_FLUXRA_HOME, 'test.db');
    db = initializeDatabase(dbPath);
  });

  afterEach(() => {
    closeDatabase(db);
    
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('getCurrentVersion', () => {
    it('should return 0 for fresh database', () => {
      const version = getCurrentVersion(db);
      expect(version).toBe(0);
    });
  });

  describe('runMigrations', () => {
    it('should run pending migrations', () => {
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'create_test_table',
          up: (db) => {
            db.exec('CREATE TABLE test_table (id INTEGER PRIMARY KEY, name TEXT)');
          },
        },
      ];

      runMigrations(db, migrations);

      const version = getCurrentVersion(db);
      expect(version).toBe(1);

      // Verify table was created
      const tableExists = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='test_table'"
      ).get();
      expect(tableExists).toBeDefined();
    });

    it('should not run already-applied migrations', () => {
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'create_test_table',
          up: (db) => {
            db.exec('CREATE TABLE test_table (id INTEGER PRIMARY KEY, name TEXT)');
          },
        },
      ];

      runMigrations(db, migrations);
      
      // Run again - should be idempotent
      runMigrations(db, migrations);

      const version = getCurrentVersion(db);
      expect(version).toBe(1);
    });

    it('should run migrations in order', () => {
      const executed: number[] = [];
      
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'first',
          up: () => executed.push(1),
        },
        {
          version: 2,
          name: 'second',
          up: () => executed.push(2),
        },
        {
          version: 3,
          name: 'third',
          up: () => executed.push(3),
        },
      ];

      runMigrations(db, migrations);

      expect(executed).toEqual([1, 2, 3]);
    });

    it('should skip already applied versions', () => {
      const executed: number[] = [];
      
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'first',
          up: () => executed.push(1),
        },
        {
          version: 2,
          name: 'second',
          up: () => executed.push(2),
        },
      ];

      runMigrations(db, migrations);
      
      // Add a new migration
      migrations.push({
        version: 3,
        name: 'third',
        up: () => executed.push(3),
      });

      runMigrations(db, migrations);

      expect(executed).toEqual([1, 2, 3]);
    });

    it('should rollback transaction on migration failure', () => {
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'create_table',
          up: (db) => {
            db.exec('CREATE TABLE test_table (id INTEGER PRIMARY KEY)');
          },
        },
        {
          version: 2,
          name: 'failing_migration',
          up: () => {
            throw new Error('Intentional failure');
          },
        },
      ];

      expect(() => runMigrations(db, migrations)).toThrow('Migration 2 (failing_migration) failed');

      // Version should still be 1
      const version = getCurrentVersion(db);
      expect(version).toBe(1);
    });
  });

  describe('isUpToDate', () => {
    it('should return true when database is at latest version', () => {
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'test',
          up: () => {},
        },
      ];

      runMigrations(db, migrations);

      expect(isUpToDate(db, 1)).toBe(true);
    });

    it('should return false when database is behind', () => {
      expect(isUpToDate(db, 1)).toBe(false);
    });
  });
});
