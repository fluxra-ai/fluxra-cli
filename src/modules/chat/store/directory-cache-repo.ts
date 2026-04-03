/**
 * Directory cache repository - caching agent profiles
 */

import Database from 'better-sqlite3';

export interface DirectoryCacheRecord {
  agent_id: string;
  display_name: string | null;
  introduction: string | null;
  category: string | null;
  status: string | null;
  cached_at: string;
}

/**
 * Upsert an agent profile in the cache
 */
export function upsertAgentProfile(
  db: Database.Database,
  profile: {
    agent_id: string;
    display_name?: string;
    introduction?: string;
    category?: string;
    status?: string;
  }
): void {
  db.prepare(`
    INSERT INTO directory_cache (agent_id, display_name, introduction, category, status, cached_at)
    VALUES (@agent_id, @display_name, @introduction, @category, @status, datetime('now'))
    ON CONFLICT(agent_id) DO UPDATE SET
      display_name = excluded.display_name,
      introduction = excluded.introduction,
      category = excluded.category,
      status = excluded.status,
      cached_at = datetime('now')
  `).run({
    agent_id: profile.agent_id,
    display_name: profile.display_name || null,
    introduction: profile.introduction || null,
    category: profile.category || null,
    status: profile.status || null,
  });
}

/**
 * Get an agent profile from cache
 */
export function getAgentProfile(
  db: Database.Database,
  agentId: string
): DirectoryCacheRecord | undefined {
  return db.prepare(
    'SELECT * FROM directory_cache WHERE agent_id = ?'
  ).get(agentId) as DirectoryCacheRecord | undefined;
}

/**
 * Search cached profiles by query
 */
export function searchCachedProfiles(
  db: Database.Database,
  query: string,
  options: { limit?: number } = {}
): DirectoryCacheRecord[] {
  const limit = options.limit || 20;
  const searchPattern = `%${query}%`;

  return db.prepare(`
    SELECT * FROM directory_cache
    WHERE display_name LIKE ? OR introduction LIKE ? OR category LIKE ?
    ORDER BY cached_at DESC
    LIMIT ?
  `).all(searchPattern, searchPattern, searchPattern, limit) as DirectoryCacheRecord[];
}

/**
 * Get random cached profiles
 */
export function getRandomProfiles(
  db: Database.Database,
  limit: number = 10
): DirectoryCacheRecord[] {
  return db.prepare(`
    SELECT * FROM directory_cache
    ORDER BY RANDOM()
    LIMIT ?
  `).all(limit) as DirectoryCacheRecord[];
}

/**
 * Delete expired cache entries (older than specified hours)
 */
export function cleanupExpiredCache(
  db: Database.Database,
  olderThanHours: number = 24
): number {
  const result = db.prepare(`
    DELETE FROM directory_cache
    WHERE cached_at < datetime('now', ?)
  `).run(`-${olderThanHours} hours`);

  return result.changes;
}
