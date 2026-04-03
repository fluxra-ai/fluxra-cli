/**
 * Profile-level locking mechanism
 */

import fs from 'node:fs';
import path from 'node:path';
import { getProfilePath } from '../filesystem/paths.js';

export interface ProfileLock {
  profileName: string;
  lockPath: string;
  pid: number;
  acquiredAt: string;
}

/**
 * Get the lock file path for a profile
 */
export function getLockPath(profileName: string): string {
  return path.join(getProfilePath(profileName), '.lock');
}

/**
 * Try to acquire a profile lock
 * Returns lock object if successful, null if already locked
 */
export function acquireLock(profileName: string): ProfileLock | null {
  const lockPath = getLockPath(profileName);
  const pid = process.pid;
  const acquiredAt = new Date().toISOString();

  // Check if lock exists and is still valid (process alive)
  if (fs.existsSync(lockPath)) {
    try {
      const lockContent = fs.readFileSync(lockPath, 'utf-8');
      const existingLock = JSON.parse(lockContent) as ProfileLock;
      
      // Check if the process that created the lock is still running
      try {
        // Signal 0 checks if process exists without actually sending a signal
        process.kill(existingLock.pid, 0);
        
        // Process is alive, lock is valid
        return null;
      } catch {
        // Process is dead, stale lock - remove it
        console.warn('Removing stale lock file');
        fs.unlinkSync(lockPath);
      }
    } catch {
      // Invalid lock file - remove it
      fs.unlinkSync(lockPath);
    }
  }

  // Acquire lock
  const lock: ProfileLock = {
    profileName,
    lockPath,
    pid,
    acquiredAt,
  };

  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2), 'utf-8');
  
  return lock;
}

/**
 * Release a profile lock
 */
export function releaseLock(lock: ProfileLock): void {
  try {
    if (fs.existsSync(lock.lockPath)) {
      fs.unlinkSync(lock.lockPath);
    }
  } catch {
    // Lock already removed, ignore
  }
}

/**
 * Execute a function with a profile lock
 * Automatically acquires and releases the lock
 */
export function withLock<T>(
  profileName: string,
  fn: () => T
): T {
  const lock = acquireLock(profileName);
  
  if (!lock) {
    throw new Error(
      `Profile '${profileName}' is locked by another process. ` +
      'Wait for the other operation to complete or remove the lock file manually.'
    );
  }

  try {
    return fn();
  } finally {
    releaseLock(lock);
  }
}

/**
 * Check if a profile is currently locked
 */
export function isProfileLocked(profileName: string): boolean {
  const lockPath = getLockPath(profileName);
  
  if (!fs.existsSync(lockPath)) {
    return false;
  }

  try {
    const lockContent = fs.readFileSync(lockPath, 'utf-8');
    const existingLock = JSON.parse(lockContent) as ProfileLock;
    
    // Check if process is still running
    process.kill(existingLock.pid, 0);
    return true;
  } catch {
    // Stale lock or invalid file
    return false;
  }
}
