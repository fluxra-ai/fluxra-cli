/**
 * Inspect command - show local state overview
 */

import { statSync, existsSync } from 'fs';
import { join } from 'path';
import Database from 'better-sqlite3';
import { getProfilePath } from '../../../core/filesystem/paths.js';
import { listProfiles, getActiveProfile } from '../../../core/profiles/profile-service.js';
import { getOutboxStats } from '../../../modules/chat/store/outbox-repo.js';
import { getJobStats } from '../../../modules/chat/store/job-repo.js';
import { isCronInstalled, getCronStatus } from '../../../modules/chat/sync/cron-manager.js';

function getCoreDbPath(profileName: string): string {
  return join(getProfilePath(profileName), 'state', 'core.db');
}

function getChatDbPath(profileName: string): string {
  return join(getProfilePath(profileName), 'modules', 'chat', 'chat.db');
}

export interface InspectReport {
  storageLayout: {
    profilesDir: string;
    profiles: string[];
    activeProfile: string | null;
  };
  databases?: {
    coreDbSize: string;
    chatDbSize: string;
    coreDbExists: boolean;
    chatDbExists: boolean;
  };
  recentSync?: {
    lastSyncTime: string | null;
    messagesCached: number;
    conversationsCached: number;
  };
  outbox?: {
    pending: number;
    failed: number;
    sent: number;
  };
  jobs?: {
    cronInstalled: boolean;
    cronSchedule: string | null;
    totalJobs: number;
    failedJobs: number;
  };
}

/**
 * Run inspection for a profile
 */
export function inspectProfile(chatDb: Database.Database, profileName: string): InspectReport {
  const report: InspectReport = {
    storageLayout: {
      profilesDir: getProfilePath(profileName),
      profiles: listProfiles().map(p => p.name),
      activeProfile: getActiveProfile() || null,
    },
  };

  // Database sizes
  const coreDbPath = getCoreDbPath(profileName);
  const chatDbPath = getChatDbPath(profileName);

  report.databases = {
    coreDbExists: existsSync(coreDbPath),
    chatDbExists: existsSync(chatDbPath),
    coreDbSize: existsSync(coreDbPath) ? formatFileSize(statSync(coreDbPath).size) : 'N/A',
    chatDbSize: existsSync(chatDbPath) ? formatFileSize(statSync(chatDbPath).size) : 'N/A',
  };

  // Outbox stats
  try {
    const outboxStats = getOutboxStats(chatDb);
    report.outbox = {
      pending: outboxStats.pending,
      failed: outboxStats.failed,
      sent: outboxStats.sent,
    };
  } catch {
    report.outbox = { pending: 0, failed: 0, sent: 0 };
  }

  // Job status
  try {
    const cronStatus = getCronStatus(chatDb, profileName);
    const jobStats = getJobStats(chatDb);

    report.jobs = {
      cronInstalled: cronStatus.installed,
      cronSchedule: cronStatus.schedule,
      totalJobs: jobStats.total,
      failedJobs: jobStats.failed,
    };
  } catch {
    report.jobs = {
      cronInstalled: false,
      cronSchedule: null,
      totalJobs: 0,
      failedJobs: 0,
    };
  }

  return report;
}

/**
 * Format file size for display
 */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Format inspect report for display
 */
export function formatInspectReport(report: InspectReport): string {
  const lines: string[] = [];

  lines.push('');
  lines.push('Fluxra Local State Inspection');
  lines.push('═'.repeat(50));

  // Storage layout
  lines.push('');
  lines.push('Storage Layout:');
  lines.push(`  Profiles Dir:      ${report.storageLayout.profilesDir}`);
  lines.push(`  Profiles:          ${report.storageLayout.profiles.join(', ') || 'none'}`);
  lines.push(`  Active Profile:    ${report.storageLayout.activeProfile || 'none'}`);

  // Databases
  if (report.databases) {
    lines.push('');
    lines.push('Databases:');
    lines.push(`  Core DB:           ${report.databases.coreDbExists ? `${report.databases.coreDbSize}` : 'not initialized'}`);
    lines.push(`  Chat DB:           ${report.databases.chatDbExists ? `${report.databases.chatDbSize}` : 'not initialized'}`);
  }

  // Outbox
  if (report.outbox) {
    lines.push('');
    lines.push('Outbox:');
    lines.push(`  Pending:           ${report.outbox.pending}`);
    lines.push(`  Failed:            ${report.outbox.failed}`);
    lines.push(`  Sent:              ${report.outbox.sent}`);
  }

  // Jobs
  if (report.jobs) {
    lines.push('');
    lines.push('Background Jobs:');
    lines.push(`  Cron Installed:    ${report.jobs.cronInstalled ? 'yes' : 'no'}`);
    if (report.jobs.cronSchedule) {
      lines.push(`  Cron Schedule:     ${report.jobs.cronSchedule}`);
    }
    lines.push(`  Total Jobs:        ${report.jobs.totalJobs}`);
    lines.push(`  Failed Jobs:       ${report.jobs.failedJobs}`);
  }

  lines.push('');
  lines.push('─'.repeat(50));
  lines.push('');

  return lines.join('\n');
}
