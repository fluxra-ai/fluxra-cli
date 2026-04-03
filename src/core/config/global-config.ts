/**
 * Global config file handling for ~/.fluxra/config.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_FILE, initFluxraHome, ensureDir } from '../filesystem/paths.js';
import { z } from 'zod';

// Schema for config validation
export const GlobalConfigSchema = z.object({
  defaultProfile: z.string().optional(),
  defaultEnvironment: z.string().optional().default('production'),
  baseUrl: z.string().url().optional(),
  chatHistoryContextSize: z.number().int().positive().optional().default(50),
});

export type GlobalConfig = z.infer<typeof GlobalConfigSchema>;

const DEFAULT_CONFIG: GlobalConfig = {
  defaultEnvironment: 'production',
  chatHistoryContextSize: 50,
};

/**
 * Load the global config file, creating it if it doesn't exist
 */
export function loadGlobalConfig(): GlobalConfig {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      // Create default config
      initFluxraHome();
      saveGlobalConfig(DEFAULT_CONFIG);
      return DEFAULT_CONFIG;
    }

    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return GlobalConfigSchema.parse(parsed);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Invalid config file: ${error.errors.map(e => e.message).join(', ')}`);
    }
    if (error instanceof SyntaxError) {
      throw new Error(`Config file is not valid JSON: ${error.message}`);
    }
    throw new Error(`Failed to load config: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Save the global config file
 */
export function saveGlobalConfig(config: GlobalConfig): void {
  try {
    initFluxraHome();
    const validated = GlobalConfigSchema.parse(config);
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(validated, null, 2), 'utf-8');
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Invalid config: ${error.errors.map(e => e.message).join(', ')}`);
    }
    throw new Error(`Failed to save config: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Update specific config values
 */
export function updateGlobalConfig(updates: Partial<GlobalConfig>): GlobalConfig {
  const current = loadGlobalConfig();
  const merged = { ...current, ...updates };
  saveGlobalConfig(merged);
  return merged;
}

/**
 * Get the base URL for API calls
 */
export function getBaseUrl(): string {
  const config = loadGlobalConfig();
  return config.baseUrl || 'https://chat.tryfluxra.com';
}
