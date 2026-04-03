import { describe, it, expect } from 'vitest';
import {
  getFluxraHome,
  getConfigPath,
  getProfilePath,
  getProfileMetaPath,
  getSecretsPath,
  getStateDir,
  getModuleDir,
  getEnvPath,
} from '../../src/core/filesystem/paths.js';
import os from 'node:os';
import path from 'node:path';

describe('Path Resolution Utilities', () => {
  it('should resolve fluxra home to ~/.fluxra', () => {
    const expected = path.join(os.homedir(), '.fluxra');
    expect(getFluxraHome()).toBe(expected);
  });

  it('should resolve config file path', () => {
    const expected = path.join(os.homedir(), '.fluxra', 'config.json');
    expect(getConfigPath()).toBe(expected);
  });

  it('should resolve profile directory path', () => {
    const profilePath = getProfilePath('test-profile');
    expect(profilePath).toContain('test-profile');
    expect(profilePath).toContain('.fluxra');
    expect(profilePath).toContain('profiles');
  });

  it('should resolve profile metadata path', () => {
    const metaPath = getProfileMetaPath('my-profile');
    expect(metaPath).toContain('my-profile');
    expect(metaPath).toContain('profile.json');
  });

  it('should resolve secrets path', () => {
    const secretsPath = getSecretsPath('secure-profile');
    expect(secretsPath).toContain('secure-profile');
    expect(secretsPath).toContain('secrets.enc.json');
  });

  it('should resolve state directory path', () => {
    const stateDir = getStateDir('stateful-profile');
    expect(stateDir).toContain('stateful-profile');
    expect(stateDir).toContain('state');
  });

  it('should resolve module directory path', () => {
    const moduleDir = getModuleDir('modular-profile', 'chat');
    expect(moduleDir).toContain('modular-profile');
    expect(moduleDir).toContain('modules');
    expect(moduleDir).toContain('chat');
  });

  it('should resolve environment directory path', () => {
    const envPath = getEnvPath('production');
    expect(envPath).toContain('production');
    expect(envPath).toContain('environments');
  });
});
