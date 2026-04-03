/**
 * Export command - export local data to JSON/CSV
 */

import { writeFileSync } from 'fs';
import Database from 'better-sqlite3';
import { listConversations } from '../../../modules/chat/store/conversation-repo.js';
import { getAllOutboxEntries, getOutboxStats } from '../../../modules/chat/store/outbox-repo.js';
import { getJobStats, listJobs } from '../../../modules/chat/store/job-repo.js';

export interface ExportOptions {
  includeSecrets?: boolean;
  includeOutbox?: boolean;
  includeJobs?: boolean;
}

export interface ExportData {
  exportedAt: string;
  profileName: string;
  conversations: Array<{
    conversation_id: string;
    type: string;
    name: string | null;
    created_by: string;
    created_at: string;
  }>;
  outbox?: any[];
  outboxStats?: any;
  jobs?: any[];
  jobStats?: any;
}

/**
 * Export profile data
 */
export function exportProfileData(
  chatDb: Database.Database,
  profileName: string,
  options: ExportOptions = {}
): ExportData {
  const data: ExportData = {
    exportedAt: new Date().toISOString(),
    profileName,
    conversations: listConversations(chatDb).map(c => ({
      conversation_id: c.conversation_id,
      type: c.type,
      name: c.name,
      created_by: c.created_by,
      created_at: c.created_at,
    })),
  };

  // Include outbox if requested
  if (options.includeOutbox) {
    data.outbox = getAllOutboxEntries(chatDb);
    data.outboxStats = getOutboxStats(chatDb);
  }

  // Include jobs if requested
  if (options.includeJobs) {
    data.jobs = listJobs(chatDb);
    data.jobStats = getJobStats(chatDb);
  }

  return data;
}

/**
 * Redact secrets from export data
 */
export function redactSecrets(data: ExportData): ExportData {
  // Deep clone to avoid mutation
  const cleaned = JSON.parse(JSON.stringify(data)) as ExportData;

  // Redact any fields that might contain secrets
  if (cleaned.outbox) {
    cleaned.outbox = cleaned.outbox.map(entry => ({
      ...entry,
      // Don't include sensitive metadata
      last_error: entry.last_error ? '[REDACTED]' : null,
    }));
  }

  return cleaned;
}

/**
 * Convert data to CSV (for conversations)
 */
export function toCSV(data: ExportData): string {
  const lines: string[] = [];

  // Header
  lines.push('conversation_id,type,name,created_by,created_at');

  // Rows
  for (const conv of data.conversations) {
    const name = (conv.name || '').replace(/"/g, '""');
    lines.push(`"${conv.conversation_id}","${conv.type}","${name}","${conv.created_by}","${conv.created_at}"`);
  }

  return lines.join('\n');
}

/**
 * Export to file
 */
export function exportToFile(
  chatDb: Database.Database,
  profileName: string,
  outputPath: string,
  format: 'json' | 'csv' = 'json',
  options: ExportOptions = {}
): void {
  let data = exportProfileData(chatDb, profileName, options);

  // Redact secrets by default
  if (!options.includeSecrets) {
    data = redactSecrets(data);
  }

  let content: string;
  if (format === 'json') {
    content = JSON.stringify(data, null, 2);
  } else {
    content = toCSV(data);
  }

  writeFileSync(outputPath, content, 'utf-8');
}
