/**
 * Secrets service - secure storage and retrieval
 */

import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { getSecretsPath, getProfilePath, ensureDir } from '../filesystem/paths.js';
import type { Secrets } from './secrets-types.js';
import { SecretsSchema } from './secrets-types.js';

/**
 * Load secrets for a profile
 */
export function loadSecrets(profileName: string): Secrets {
  const secretsPath = getSecretsPath(profileName);
  
  if (!fs.existsSync(secretsPath)) {
    return {};
  }

  try {
    const raw = fs.readFileSync(secretsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return SecretsSchema.parse(parsed);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Invalid secrets file for profile '${profileName}': ${error.errors.map(e => e.message).join(', ')}`);
    }
    throw new Error(`Failed to load secrets for profile '${profileName}': ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Save secrets for a profile with strict permissions
 */
export function saveSecrets(profileName: string, secrets: Secrets): void {
  const profileDir = getProfilePath(profileName);
  ensureDir(profileDir);
  
  const secretsPath = getSecretsPath(profileName);
  const validated = SecretsSchema.parse(secrets);
  
  // Write with strict permissions (owner read/write only)
  fs.writeFileSync(secretsPath, JSON.stringify(validated, null, 2), 'utf-8');
  
  try {
    fs.chmodSync(secretsPath, 0o600);
  } catch {
    console.warn('Warning: Could not set strict permissions on secrets file');
  }
}

/**
 * Update specific secret fields
 */
export function updateSecrets(profileName: string, updates: Partial<Secrets>): Secrets {
  const current = loadSecrets(profileName);
  const merged = { ...current, ...updates };
  saveSecrets(profileName, merged);
  return merged;
}

/**
 * Clear all secrets for a profile
 */
export function clearSecrets(profileName: string): void {
  saveSecrets(profileName, {});
}

/**
 * Check if secrets file exists
 */
export function hasSecrets(profileName: string): boolean {
  const secretsPath = getSecretsPath(profileName);
  return fs.existsSync(secretsPath);
}
