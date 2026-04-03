/**
 * Migration system for SQLite databases
 */

import Database from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

/**
 * Create the migrations tracking table if it doesn't exist
 */
function ensureMigrationTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/**
 * Get the current schema version
 */
export function getCurrentVersion(db: Database.Database): number {
  ensureMigrationTable(db);
  
  const row = db.prepare('SELECT MAX(version) as version FROM schema_migrations').get() as { version: number | null };
  return row.version || 0;
}

/**
 * Run pending migrations
 */
export function runMigrations(db: Database.Database, migrations: Migration[]): void {
  ensureMigrationTable(db);
  
  const currentVersion = getCurrentVersion(db);
  const pendingMigrations = migrations
    .filter(m => m.version > currentVersion)
    .sort((a, b) => a.version - b.version);
  
  if (pendingMigrations.length === 0) {
    return;
  }
  
  console.log(`Running ${pendingMigrations.length} migration(s)...`);
  
  for (const migration of pendingMigrations) {
    // Each migration runs in its own transaction
    const transaction = db.transaction(() => {
      try {
        migration.up(db);
        
        db.prepare(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, datetime(\'now\'))'
        ).run(migration.version, migration.name);
        
        console.log(`  ✓ Migration ${migration.version}: ${migration.name}`);
      } catch (error) {
        throw new Error(
          `Migration ${migration.version} (${migration.name}) failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    });
    
    try {
      transaction();
    } catch (error) {
      // Re-throw to stop migration process
      throw error;
    }
  }
}

/**
 * Check if database is up to date
 */
export function isUpToDate(db: Database.Database, latestVersion: number): boolean {
  return getCurrentVersion(db) >= latestVersion;
}
