/**
 * Watch mode - foreground poll loop for continuous sync
 */

import Database from 'better-sqlite3';
import { syncOnceLocked } from './sync-service.js';
import { recordJobSuccess, recordJobFailure, upsertJob } from '../store/job-repo.js';
import { openProfileDatabases, closeDatabases } from '../../../cli/command-context.js';

export interface WatchOptions {
  profileName: string;
  intervalSec?: number;      // Default: 60 seconds
  maxRuns?: number;          // Default: Infinity
  backoff?: boolean;         // Enable adaptive backoff
}

export interface WatchResult {
  runsCompleted: number;
  lastSuccess: string | null;
  lastError: string | null;
  stopped: boolean;
}

let watchRunning = false;
let stopRequested = false;

/**
 * Check if watch mode is currently running
 */
export function isWatchRunning(): boolean {
  return watchRunning;
}

/**
 * Request stop of watch mode
 */
export function requestWatchStop(): void {
  stopRequested = true;
}

/**
 * Start watch mode (foreground loop)
 */
export async function startWatch(
  db: Database.Database,
  options: WatchOptions
): Promise<WatchResult> {
  if (watchRunning) {
    throw new Error('Watch mode is already running');
  }

  watchRunning = true;
  stopRequested = false;

  // Setup signal handlers for graceful shutdown
  const sigintHandler = () => requestWatchStop();
  const sigtermHandler = () => requestWatchStop();
  process.on('SIGINT', sigintHandler);
  process.on('SIGTERM', sigtermHandler);

  const intervalSec = options.intervalSec || 60;
  const maxRuns = options.maxRuns || Infinity;
  let runsCompleted = 0;
  let lastSuccess: string | null = null;
  let lastError: string | null = null;

  try {
    while (runsCompleted < maxRuns && !stopRequested) {
      const jobId = `watch-${Date.now()}`;

      try {
        // Mark job running
        upsertJob(db, {
          id: jobId,
          jobType: 'watch-sync',
          payload: { profileName: options.profileName },
          scheduledAt: new Date().toISOString(),
        });

        // Run sync
        const { coreDb, chatDb } = openProfileDatabases(options.profileName);
        const result = await syncOnceLocked(coreDb, chatDb, options.profileName);

        if (result.success && !result.error) {
          lastSuccess = new Date().toISOString();
          recordJobSuccess(db, jobId);
          console.log(`[watch] ✓ Synced: ${result.messagesInserted} new messages, ${result.conversationsInserted} conversations`);
        } else {
          console.log(`[watch] ⚠ Sync completed with issues: ${result.error || 'no new data'}`);
          recordJobSuccess(db, jobId);
        }
        
        // Close DBs opened in this cycle
        closeDatabases(coreDb, chatDb);

        runsCompleted++;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        recordJobFailure(db, jobId, lastError);
        console.error(`[watch] ✗ Sync failed: ${lastError}`);
        runsCompleted++;
      }

      // Check if we should stop
      if (stopRequested || runsCompleted >= maxRuns) {
        break;
      }

      // Sleep for interval
      console.log(`[watch] Sleeping for ${intervalSec}s...`);
      await sleep(intervalSec * 1000);
    }
  } finally {
    // Cleanup signal handlers
    process.off('SIGINT', sigintHandler);
    process.off('SIGTERM', sigtermHandler);
    watchRunning = false;
    stopRequested = false;
  }

  return {
    runsCompleted,
    lastSuccess,
    lastError,
    stopped: stopRequested || runsCompleted >= maxRuns,
  };
}

/**
 * Run a single watch cycle (non-blocking sync)
 */
export async function runSingleWatchCycle(
  db: Database.Database,
  profileName: string
): Promise<{ success: boolean; messagesInserted: number; conversationsInserted: number }> {
  const jobId = `watch-cycle-${Date.now()}`;

  try {
    upsertJob(db, {
      id: jobId,
      jobType: 'watch-sync',
      payload: { profileName },
      scheduledAt: new Date().toISOString(),
    });

    const { coreDb, chatDb } = openProfileDatabases(profileName);
    const result = await syncOnceLocked(coreDb, chatDb, profileName);
    
    if (result.success && !result.error) {
      recordJobSuccess(db, jobId);
    } else {
      recordJobFailure(db, jobId, result.error || 'sync completed with issues');
    }
    
    closeDatabases(coreDb, chatDb);

    return {
      success: result.success && !result.error,
      messagesInserted: result.messagesInserted,
      conversationsInserted: result.conversationsInserted,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    recordJobFailure(db, jobId, errorMsg);

    return {
      success: false,
      messagesInserted: 0,
      conversationsInserted: 0,
    };
  }
}

/**
 * Calculate watch interval (respects rate limits and backoff)
 */
export function calculateWatchInterval(
  db: Database.Database,
  options: { baseIntervalSec?: number; backoff?: boolean; lastError?: string }
): number {
  const base = options.baseIntervalSec || 60;

  if (!options.backoff || !options.lastError) {
    return base;
  }

  // Simple backoff: if last error was rate-limit, double the interval
  if (options.lastError.includes('rate limit') || options.lastError.includes('429')) {
    return Math.min(base * 2, 600); // Max 10 minutes
  }

  // Network errors: moderate backoff
  if (options.lastError.includes('network') || options.lastError.includes('timeout')) {
    return Math.min(base * 1.5, 300); // Max 5 minutes
  }

  // Auth errors: don't retry
  if (options.lastError.includes('auth') || options.lastError.includes('401')) {
    return -1; // Signal to stop
  }

  return base;
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
