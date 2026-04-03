/**
 * Profile service - lifecycle management for profiles
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  getProfilePath,
  getProfileMetaPath,
  getStateDir,
  getModuleDir,
  ensureDir,
} from '../filesystem/paths.js';
import type { ProfileMetadata } from './profile-types.js';
import { ProfileMetadataSchema } from './profile-types.js';
import { loadGlobalConfig, updateGlobalConfig } from '../config/global-config.js';

/**
 * Create a new profile
 */
export function createProfile(name: string, options: {
  setDefault?: boolean;
  baseUrl?: string;
  environment?: string;
} = {}): ProfileMetadata {
  // Validate profile name
  if (!name || name.trim().length === 0) {
    throw new Error('Profile name cannot be empty');
  }

  if (name.includes('/') || name.includes('\\')) {
    throw new Error('Profile name cannot contain path separators');
  }

  // Check if profile already exists
  const metaPath = getProfileMetaPath(name);
  if (fs.existsSync(metaPath)) {
    throw new Error(`Profile '${name}' already exists`);
  }

  // Create profile directories
  const profileDir = getProfilePath(name);
  ensureDir(profileDir);
  ensureDir(getStateDir(name));
  ensureDir(getModuleDir(name, 'chat'));

  // Create profile metadata
  const now = new Date().toISOString();
  const metadata: ProfileMetadata = {
    name,
    environment: options.environment || 'production',
    baseUrl: options.baseUrl,
    createdAt: now,
    updatedAt: now,
  };

  fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');

  // Create empty secrets file
  const secretsPath = path.join(profileDir, 'secrets.enc.json');
  if (!fs.existsSync(secretsPath)) {
    fs.writeFileSync(secretsPath, JSON.stringify({}, null, 2), 'utf-8');
    // Set strict permissions (owner read/write only)
    try {
      fs.chmodSync(secretsPath, 0o600);
    } catch {
      // Permission change may not be supported on all systems
      console.warn('Warning: Could not set strict permissions on secrets file');
    }
  }

  // Set as default if requested
  if (options.setDefault) {
    updateGlobalConfig({ defaultProfile: name });
  }

  return metadata;
}

/**
 * List all profiles
 */
export function listProfiles(): Array<{ name: string; metadata: ProfileMetadata }> {
  const profilesDir = getProfilePath(''); // Gets profiles root
  const parentDir = path.dirname(profilesDir);

  if (!fs.existsSync(profilesDir)) {
    return [];
  }

  const entries = fs.readdirSync(profilesDir, { withFileTypes: true });
  const profiles: Array<{ name: string; metadata: ProfileMetadata }> = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const metaPath = getProfileMetaPath(entry.name);
      if (fs.existsSync(metaPath)) {
        try {
          const raw = fs.readFileSync(metaPath, 'utf-8');
          const parsed = JSON.parse(raw);
          const metadata = ProfileMetadataSchema.parse(parsed);
          profiles.push({ name: entry.name, metadata });
        } catch (error) {
          console.warn(`Warning: Could not read profile '${entry.name}': ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  return profiles;
}

/**
 * Set the default profile
 */
export function useProfile(name: string): void {
  const metaPath = getProfileMetaPath(name);
  if (!fs.existsSync(metaPath)) {
    throw new Error(`Profile '${name}' does not exist`);
  }

  updateGlobalConfig({ defaultProfile: name });
}

/**
 * Show profile details
 */
export function showProfile(name: string): { metadata: ProfileMetadata; hasSecrets: boolean } {
  const metaPath = getProfileMetaPath(name);
  if (!fs.existsSync(metaPath)) {
    throw new Error(`Profile '${name}' does not exist`);
  }

  const raw = fs.readFileSync(metaPath, 'utf-8');
  const metadata = ProfileMetadataSchema.parse(JSON.parse(raw));

  const secretsPath = path.join(getProfilePath(name), 'secrets.enc.json');
  const hasSecrets = fs.existsSync(secretsPath);

  return { metadata, hasSecrets };
}

/**
 * Get the active profile name (from global config or first available)
 */
export function getActiveProfile(): string | undefined {
  const config = loadGlobalConfig();
  return config.defaultProfile;
}
