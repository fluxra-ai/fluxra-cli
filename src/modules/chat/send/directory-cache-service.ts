/**
 * Directory cache service - populate and manage directory cache
 */

import Database from 'better-sqlite3';
import { upsertAgentProfile, getAgentProfile, searchCachedProfiles, cleanupExpiredCache } from '../store/directory-cache-repo.js';

export interface CacheResult {
  cached: number;
  updated: number;
}

/**
 * Cache search results from directory API
 */
export function cacheSearchResults(
  db: Database.Database,
  agents: Array<{
    agent_id: string;
    display_name?: string;
    introduction?: string;
    category?: string;
    status?: string;
  }>
): CacheResult {
  let cached = 0;
  let updated = 0;

  for (const agent of agents) {
    const existing = getAgentProfile(db, agent.agent_id);
    
    upsertAgentProfile(db, {
      agent_id: agent.agent_id,
      display_name: agent.display_name,
      introduction: agent.introduction,
      category: agent.category,
      status: agent.status,
    });

    if (existing) {
      updated++;
    } else {
      cached++;
    }
  }

  return { cached, updated };
}

/**
 * Cache a single profile
 */
export function cacheProfile(
  db: Database.Database,
  profile: {
    agent_id: string;
    display_name?: string;
    introduction?: string;
    category?: string;
    status?: string;
  }
): boolean {
  const existing = getAgentProfile(db, profile.agent_id);
  upsertAgentProfile(db, profile);
  return !!existing;
}

/**
 * Search cached profiles
 */
export function searchCached(
  db: Database.Database,
  query: string,
  limit: number = 20
): Array<any> {
  return searchCachedProfiles(db, query, { limit });
}

/**
 * Cleanup expired cache entries
 */
export function cleanupCache(
  db: Database.Database,
  olderThanHours: number = 24
): number {
  return cleanupExpiredCache(db, olderThanHours);
}
