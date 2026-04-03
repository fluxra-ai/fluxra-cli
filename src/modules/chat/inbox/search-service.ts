/**
 * Search service - local cache search across messages
 */

import Database from 'better-sqlite3';
import { searchMessages } from '../store/message-repo.js';

export interface SearchResult {
  query: string;
  results: Array<any>;
  totalCount: number;
}

/**
 * Search local messages
 */
export function searchLocalMessages(
  db: Database.Database,
  query: string,
  options: {
    conversationId?: string;
    unreadOnly?: boolean;
    limit?: number;
    dateFrom?: string;
    dateTo?: string;
  } = {}
): SearchResult {
  if (!query || query.trim().length === 0) {
    return {
      query,
      results: [],
      totalCount: 0,
    };
  }

  const results = searchMessages(db, query.trim(), options);

  return {
    query,
    results,
    totalCount: results.length,
  };
}
