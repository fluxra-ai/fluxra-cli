/**
 * Path resolution utilities for ~/.fluxra/ layout
 */

import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

// Allow override for testing
let fluxraHomeOverride: string | undefined;

export function getFluxraHome(): string {
  return fluxraHomeOverride || path.join(os.homedir(), '.fluxra');
}

export function setFluxraHomeOverride(home: string | undefined): void {
  fluxraHomeOverride = home;
}

export const CONFIG_FILE = path.join(os.homedir(), '.fluxra', 'config.json');
export const ENVIRONMENTS_DIR = path.join(os.homedir(), '.fluxra', 'environments');
export const PROFILES_DIR = path.join(os.homedir(), '.fluxra', 'profiles');

/**
 * Get the config file path
 */
export function getConfigPath(): string {
  return path.join(getFluxraHome(), 'config.json');
}

/**
 * Get a profile directory path
 */
export function getProfilePath(profileName: string): string {
  return path.join(getFluxraHome(), 'profiles', profileName);
}

/**
 * Get a profile's metadata file path
 */
export function getProfileMetaPath(profileName: string): string {
  return path.join(getProfilePath(profileName), 'profile.json');
}

/**
 * Get a profile's secrets file path
 */
export function getSecretsPath(profileName: string): string {
  return path.join(getProfilePath(profileName), 'secrets.enc.json');
}

/**
 * Get a profile's state directory
 */
export function getStateDir(profileName: string): string {
  return path.join(getProfilePath(profileName), 'state');
}

/**
 * Get a module directory for a profile (e.g., chat)
 */
export function getModuleDir(profileName: string, moduleName: string): string {
  return path.join(getProfilePath(profileName), 'modules', moduleName);
}

/**
 * Get an environment directory path
 */
export function getEnvPath(envName: string): string {
  return path.join(getFluxraHome(), 'environments', envName);
}

/**
 * Ensure a directory exists (create if needed)
 */
export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * Initialize the fluxra home directory structure
 */
export function initFluxraHome(): void {
  const home = getFluxraHome();
  ensureDir(home);
  ensureDir(path.join(home, 'environments'));
  ensureDir(path.join(home, 'profiles'));
}
