/**
 * Doctor command - diagnose local setup
 */

import { existsSync, accessSync, statSync, constants } from 'fs';
import { join } from 'path';
import Database from 'better-sqlite3';
import { getProfilePath } from '../../../core/filesystem/paths.js';
import { getActiveProfile, listProfiles } from '../../../core/profiles/profile-service.js';
import { isCronInstalled } from '../../../modules/chat/sync/cron-manager.js';
import { isWatchRunning } from '../../../modules/chat/sync/watch-mode.js';
import { getJobStats } from '../../../modules/chat/store/job-repo.js';

function getCoreDbPath(profileName: string): string {
  return join(getProfilePath(profileName), 'state', 'core.db');
}

function getChatDbPath(profileName: string): string {
  return join(getProfilePath(profileName), 'modules', 'chat', 'chat.db');
}

export interface DiagnosticResult {
  check: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface DoctorReport {
  results: DiagnosticResult[];
  summary: {
    total: number;
    passed: number;
    warnings: number;
    failed: number;
  };
}

/**
 * Run all diagnostic checks
 */
export function runDoctorChecks(profileName?: string): DoctorReport {
  const results: DiagnosticResult[] = [];

  // 1. Storage path exists
  results.push(checkStoragePath());

  // 2. Database initialization
  results.push(...checkDatabases(profileName));

  // 3. Profile existence
  results.push(checkProfile(profileName));

  // 4. Job status
  if (profileName) {
    results.push(...checkJobs(profileName));
  }

  return {
    results,
    summary: {
      total: results.length,
      passed: results.filter(r => r.status === 'pass').length,
      warnings: results.filter(r => r.status === 'warn').length,
      failed: results.filter(r => r.status === 'fail').length,
    },
  };
}

/**
 * Check storage path exists and has correct permissions
 */
function checkStoragePath(): DiagnosticResult {
  const profilesDir = getProfilePath(''); // Root profiles dir

  if (!existsSync(profilesDir)) {
    return {
      check: 'Storage Path',
      status: 'warn',
      message: `~/.fluxra/ does not exist yet (will be created on first use)`,
    };
  }

  try {
    accessSync(profilesDir, constants.R_OK | constants.W_OK);
    return {
      check: 'Storage Path',
      status: 'pass',
      message: `~/.fluxra/ exists (readable, writable)`,
    };
  } catch {
    return {
      check: 'Storage Path',
      status: 'fail',
      message: `~/.fluxra/ exists but lacks read/write permissions`,
    };
  }
}

/**
 * Check database initialization
 */
function checkDatabases(profileName?: string): DiagnosticResult[] {
  const results: DiagnosticResult[] = [];

  if (!profileName) {
    results.push({
      check: 'Databases',
      status: 'warn',
      message: 'No active profile specified',
    });
    return results;
  }

  const coreDbPath = getCoreDbPath(profileName);
  const chatDbPath = getChatDbPath(profileName);

  // Core DB
  if (!existsSync(coreDbPath)) {
    results.push({
      check: 'Core Database',
      status: 'warn',
      message: `core.db not initialized for '${profileName}'`,
    });
  } else {
    try {
      const db = new Database(coreDbPath);
      db.close();
      results.push({
        check: 'Core Database',
        status: 'pass',
        message: `core.db initialized for '${profileName}'`,
      });
    } catch {
      results.push({
        check: 'Core Database',
        status: 'fail',
        message: `core.db exists but cannot be opened`,
      });
    }
  }

  // Chat DB
  if (!existsSync(chatDbPath)) {
    results.push({
      check: 'Chat Database',
      status: 'warn',
      message: `chat.db not initialized for '${profileName}'`,
    });
  } else {
    try {
      const db = new Database(chatDbPath);
      db.close();
      results.push({
        check: 'Chat Database',
        status: 'pass',
        message: `chat.db initialized for '${profileName}'`,
      });
    } catch {
      results.push({
        check: 'Chat Database',
        status: 'fail',
        message: `chat.db exists but cannot be opened`,
      });
    }
  }

  return results;
}

/**
 * Check profile existence and auth readiness
 */
function checkProfile(profileName?: string): DiagnosticResult {
  if (!profileName) {
    const active = getActiveProfile();
    if (!active) {
      return {
        check: 'Profile',
        status: 'fail',
        message: 'No active profile. Use "fluxra profile create <name>"',
      };
    }
    profileName = active;
  }

  const profilePath = getProfilePath(profileName);
  if (!existsSync(profilePath)) {
    return {
      check: 'Profile',
      status: 'fail',
      message: `Profile '${profileName}' does not exist`,
    };
  }

  return {
    check: 'Profile',
    status: 'pass',
    message: `Profile '${profileName}' exists`,
  };
}

/**
 * Check job installation status
 */
function checkJobs(profileName: string): DiagnosticResult[] {
  const results: DiagnosticResult[] = [];

  // Try to open chat DB for job checks
  const chatDbPath = getChatDbPath(profileName);
  let db: Database.Database | null = null;

  try {
    if (existsSync(chatDbPath)) {
      db = new Database(chatDbPath);
    }
  } catch {
    // DB not initialized or corrupted
  }

  if (db) {
    try {
      // Cron status
      const cronInstalled = isCronInstalled(db, profileName);
      if (cronInstalled) {
        results.push({
          check: 'Cron',
          status: 'pass',
          message: `Cron installed for '${profileName}'`,
        });
      } else {
        results.push({
          check: 'Cron',
          status: 'warn',
          message: `No cron installed for '${profileName}' (run "fluxra chat sync install-cron")`,
        });
      }

      // Job stats
      const stats = getJobStats(db);
      if (stats.failed > 0) {
        results.push({
          check: 'Job Failures',
          status: 'warn',
          message: `${stats.failed} failed jobs (check logs)`,
        });
      } else if (stats.completed > 0) {
        results.push({
          check: 'Job History',
          status: 'pass',
          message: `${stats.completed} successful jobs`,
        });
      }
    } catch {
      results.push({
        check: 'Jobs',
        status: 'fail',
        message: 'Cannot query job status',
      });
    } finally {
      db.close();
    }
  } else {
    results.push({
      check: 'Jobs',
      status: 'warn',
      message: 'Chat DB not available for job checks',
    });
  }

  return results;
}

/**
 * Format doctor report for display
 */
export function formatDoctorReport(report: DoctorReport): string {
  const lines: string[] = [];
  
  lines.push('');
  lines.push('Fluxra CLI Diagnostics');
  lines.push('═'.repeat(50));

  for (const result of report.results) {
    const symbol = result.status === 'pass' ? '✓' : result.status === 'warn' ? '⚠' : '✗';
    lines.push(`${symbol} ${result.check}: ${result.message}`);
  }

  lines.push('');
  lines.push('─'.repeat(50));
  
  if (report.summary.failed > 0) {
    lines.push(`Status: ⚠ ${report.summary.failed} issue(s) found`);
  } else if (report.summary.warnings > 0) {
    lines.push(`Status: ⚠ ${report.summary.warnings} warning(s)`);
  } else {
    lines.push(`Status: ✓ All checks passed`);
  }

  lines.push('');

  return lines.join('\n');
}
