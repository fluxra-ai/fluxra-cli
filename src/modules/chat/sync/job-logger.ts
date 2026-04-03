/**
 * Job logger - persistent lightweight job logs
 */

import { appendFileSync, readFileSync, existsSync, mkdirSync, renameSync } from 'fs';
import { join } from 'path';
import { getProfilePath } from '../../../core/filesystem/paths.js';

export interface JobLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  jobType: string;
  jobId?: string;
  message: string;
  details?: Record<string, any>;
}

const LOG_DIR_NAME = 'modules/chat/logs';
const SYNC_LOG_FILE = 'sync.log';
const MAX_LOG_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * Initialize log directory for a profile
 */
export function initLogDir(profileName: string): string {
  const profilePath = getProfilePath(profileName);
  const logDir = join(profilePath, LOG_DIR_NAME);

  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  return logDir;
}

/**
 * Get log file path
 */
function getLogFilePath(profileName: string): string {
  const logDir = initLogDir(profileName);
  return join(logDir, SYNC_LOG_FILE);
}

/**
 * Append a log entry
 */
export function appendJobLog(
  profileName: string,
  entry: JobLogEntry
): void {
  const logFile = getLogFilePath(profileName);

  // Rotate if too large
  rotateLogs(logFile);

  // Format as JSON line
  const line = JSON.stringify({
    ...entry,
    timestamp: entry.timestamp || new Date().toISOString(),
  });

  appendFileSync(logFile, line + '\n', 'utf-8');
}

/**
 * Get recent log entries
 */
export function getRecentLogs(
  profileName: string,
  lines: number = 50
): JobLogEntry[] {
  const logFile = getLogFilePath(profileName);

  if (!existsSync(logFile)) {
    return [];
  }

  try {
    const content = readFileSync(logFile, 'utf-8');
    const allLines = content.trim().split('\n').filter(l => l.trim() !== '');
    const recentLines = allLines.slice(-lines);

    return recentLines.map(line => {
      try {
        return JSON.parse(line) as JobLogEntry;
      } catch {
        return null;
      }
    }).filter((entry): entry is JobLogEntry => entry !== null);
  } catch {
    return [];
  }
}

/**
 * Rotate log file if too large
 */
export function rotateLogs(logFile: string, maxSize?: number): void {
  const maxSizeBytes = maxSize || MAX_LOG_SIZE_BYTES;

  if (!existsSync(logFile)) {
    return;
  }

  try {
    const stats = require('fs').statSync(logFile);
    if (stats.size > maxSizeBytes) {
      // Rename to .old
      const oldFile = logFile + '.old';
      
      // Remove old backup if exists
      if (existsSync(oldFile)) {
        require('fs').unlinkSync(oldFile);
      }

      renameSync(logFile, oldFile);
    }
  } catch {
    // Ignore rotation errors
  }
}

/**
 * Format a log entry for display
 */
export function formatLogEntry(entry: JobLogEntry): string {
  const levelSymbol = entry.level === 'error' ? '✗' : entry.level === 'warn' ? '⚠' : '✓';
  const timestamp = new Date(entry.timestamp).toLocaleString();
  
  let output = `${timestamp} ${levelSymbol} [${entry.jobType}] ${entry.message}`;
  
  if (entry.details) {
    output += '\n  ' + JSON.stringify(entry.details, null, 2).split('\n').join('\n  ');
  }

  return output;
}

/**
 * Log a sync event
 */
export function logSyncEvent(
  profileName: string,
  level: 'info' | 'warn' | 'error',
  message: string,
  details?: Record<string, any>
): void {
  appendJobLog(profileName, {
    timestamp: new Date().toISOString(),
    level,
    jobType: 'sync',
    message,
    details,
  });
}

/**
 * Log a watch event
 */
export function logWatchEvent(
  profileName: string,
  level: 'info' | 'warn' | 'error',
  message: string,
  details?: Record<string, any>
): void {
  appendJobLog(profileName, {
    timestamp: new Date().toISOString(),
    level,
    jobType: 'watch',
    message,
    details,
  });
}

/**
 * Log a cron event
 */
export function logCronEvent(
  profileName: string,
  level: 'info' | 'warn' | 'error',
  message: string,
  details?: Record<string, any>
): void {
  appendJobLog(profileName, {
    timestamp: new Date().toISOString(),
    level,
    jobType: 'cron',
    message,
    details,
  });
}
