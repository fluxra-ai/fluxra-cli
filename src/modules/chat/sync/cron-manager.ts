/**
 * Cron manager - install/uninstall cron entries for background sync
 */

import { execSync } from 'child_process';
import Database from 'better-sqlite3';
import { upsertJob, deleteJob, getLatestJobByType } from '../store/job-repo.js';

const CRON_JOB_ID_PREFIX = 'fluxra-sync';

export interface CronInstallOptions {
  profileName: string;
  schedule?: string; // cron expression, default: '*/5 * * * *'
  command?: string;  // custom command, default: 'fluxra chat sync once --profile <name>'
}

export interface CronStatus {
  installed: boolean;
  schedule: string;
  profileName: string;
  lastRun: string | null;
  lastSuccess: string | null;
  lastError: string | null;
}

/**
 * Generate cron entry for a profile
 */
function generateCronEntry(options: CronInstallOptions): string {
  const schedule = options.schedule || '*/5 * * * *';
  const command = options.command || `cd ~ && fluxra chat sync once --profile ${options.profileName} >> ~/.fluxra/profiles/${options.profileName}/modules/chat/logs/cron-sync.log 2>&1`;
  return `${schedule} ${command} # fluxra-sync-${options.profileName}`;
}

/**
 * Extract profile name from cron comment
 */
function extractProfileFromComment(line: string): string | null {
  const match = line.match(/# fluxra-sync-(.+)$/);
  return match ? match[1] : null;
}

/**
 * Get current crontab
 */
function getCurrentCrontab(): string {
  try {
    return execSync('crontab -l', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (error) {
    // No crontab yet
    return '';
  }
}

/**
 * Set crontab
 */
function setCrontab(content: string): void {
  if (content.trim() === '') {
    // Remove empty crontab
    try {
      execSync('crontab -r', { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch {
      // Already empty
    }
  } else {
    execSync(`echo '${content.replace(/'/g, "'\\''")}' | crontab -`, { stdio: ['pipe', 'pipe', 'pipe'] });
  }
}

/**
 * Check if cron is installed for a profile
 */
export function isCronInstalled(db: Database.Database, profileName: string): boolean {
  const crontab = getCurrentCrontab();
  return crontab.includes(`fluxra-sync-${profileName}`);
}

/**
 * Install cron for a profile
 */
export function installCron(
  db: Database.Database,
  options: CronInstallOptions
): { success: boolean; schedule: string } {
  // Check for conflicts
  if (isCronInstalled(db, options.profileName)) {
    throw new Error(`Cron already installed for profile '${options.profileName}'`);
  }

  // Get current crontab
  const currentCrontab = getCurrentCrontab();
  const cronEntry = generateCronEntry(options);

  // Append new entry
  const newCrontab = currentCrontab.trim() + '\n' + cronEntry;

  // Install
  setCrontab(newCrontab);

  // Track in scheduler_jobs
  const jobId = `${CRON_JOB_ID_PREFIX}-${options.profileName}`;
  upsertJob(db, {
    id: jobId,
    jobType: 'cron-sync',
    payload: {
      profileName: options.profileName,
      schedule: options.schedule || '*/5 * * * *',
      installedAt: new Date().toISOString(),
    },
    scheduledAt: new Date().toISOString(),
  });

  return {
    success: true,
    schedule: options.schedule || '*/5 * * * *',
  };
}

/**
 * Uninstall cron for a profile
 */
export function uninstallCron(db: Database.Database, profileName: string): { success: boolean } {
  const currentCrontab = getCurrentCrontab();
  const lines = currentCrontab.split('\n');

  // Filter out entries for this profile
  const filteredLines = lines.filter(line => {
    if (line.trim() === '' || line.startsWith('#')) {
      return true;
    }
    const profile = extractProfileFromComment(line);
    return profile !== profileName;
  });

  const newCrontab = filteredLines.filter(l => l.trim() !== '').join('\n');
  setCrontab(newCrontab);

  // Remove from scheduler_jobs
  const jobId = `${CRON_JOB_ID_PREFIX}-${profileName}`;
  deleteJob(db, jobId);

  return { success: true };
}

/**
 * Get cron status for a profile
 */
export function getCronStatus(
  db: Database.Database,
  profileName: string
): CronStatus {
  const installed = isCronInstalled(db, profileName);
  const latestJob = getLatestJobByType(db, 'cron-sync');

  return {
    installed,
    schedule: latestJob?.payload ? JSON.parse(latestJob.payload).schedule : '*/5 * * * *',
    profileName,
    lastRun: latestJob?.executed_at || null,
    lastSuccess: latestJob?.status === 'completed' ? latestJob.executed_at : null,
    lastError: latestJob?.last_error || null,
  };
}

/**
 * Detect cron conflicts (duplicate entries)
 */
export function detectCronConflicts(db: Database.Database, profileName: string): string[] {
  const crontab = getCurrentCrontab();
  const lines = crontab.split('\n').filter(l => l.trim() !== '' && !l.startsWith('#'));
  
  const conflicts: string[] = [];
  let count = 0;

  for (const line of lines) {
    const profile = extractProfileFromComment(line);
    if (profile === profileName) {
      count++;
      if (count > 1) {
        conflicts.push(line.trim());
      }
    }
  }

  return conflicts;
}

/**
 * List all installed cron entries
 */
export function listInstalledCrons(): Array<{ profileName: string; schedule: string }> {
  const crontab = getCurrentCrontab();
  const lines = crontab.split('\n').filter(l => l.trim() !== '' && !l.startsWith('#'));

  const crons: Array<{ profileName: string; schedule: string }> = [];

  for (const line of lines) {
    const profile = extractProfileFromComment(line);
    if (profile) {
      const parts = line.trim().split(/\s+/);
      crons.push({
        profileName: profile,
        schedule: parts.slice(0, 5).join(' '),
      });
    }
  }

  return crons;
}
