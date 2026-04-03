import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  createProfile,
  listProfiles,
  useProfile,
  showProfile,
  getActiveProfile,
} from '../../src/core/profiles/profile-service.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

// Use a temporary directory for tests
const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-profile-test-${Date.now()}`);

describe('Profile Service', () => {
  beforeEach(() => {
    // Set test fluxra home
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    // Clean up and create test directory
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles'), { recursive: true });
    
    // Create default config
    const configPath = path.join(TEST_FLUXRA_HOME, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({
      defaultEnvironment: 'production',
      chatHistoryContextSize: 50,
    }), 'utf-8');
  });

  afterEach(() => {
    // Clean up
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('createProfile', () => {
    it('should create a new profile with metadata', () => {
      const meta = createProfile('test-profile');
      
      expect(meta.name).toBe('test-profile');
      expect(meta.environment).toBe('production');
      expect(meta.createdAt).toBeDefined();
      expect(meta.updatedAt).toBeDefined();
      
      // Verify files were created
      const metaPath = path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'profile.json');
      expect(fs.existsSync(metaPath)).toBe(true);
      
      const secretsPath = path.join(TEST_FLUXRA_HOME, 'profiles', 'test-profile', 'secrets.enc.json');
      expect(fs.existsSync(secretsPath)).toBe(true);
    });

    it('should create profile with custom base URL', () => {
      const meta = createProfile('custom-profile', {
        baseUrl: 'http://localhost:8080',
      });
      
      expect(meta.baseUrl).toBe('http://localhost:8080');
    });

    it('should set as default when requested', () => {
      createProfile('default-profile', { setDefault: true });
      
      const activeProfile = getActiveProfile();
      expect(activeProfile).toBe('default-profile');
    });

    it('should fail if profile already exists', () => {
      createProfile('duplicate-profile');
      
      expect(() => createProfile('duplicate-profile')).toThrow(/already exists/);
    });

    it('should fail if profile name is empty', () => {
      expect(() => createProfile('')).toThrow(/cannot be empty/);
    });

    it('should fail if profile name contains path separators', () => {
      expect(() => createProfile('invalid/profile')).toThrow(/path separators/);
      expect(() => createProfile('invalid\\profile')).toThrow(/path separators/);
    });

    it('should create required directories', () => {
      createProfile('structured-profile');
      
      const stateDir = path.join(TEST_FLUXRA_HOME, 'profiles', 'structured-profile', 'state');
      expect(fs.existsSync(stateDir)).toBe(true);
      
      const chatModule = path.join(TEST_FLUXRA_HOME, 'profiles', 'structured-profile', 'modules', 'chat');
      expect(fs.existsSync(chatModule)).toBe(true);
    });
  });

  describe('listProfiles', () => {
    it('should return empty list when no profiles exist', () => {
      const profiles = listProfiles();
      expect(profiles).toEqual([]);
    });

    it('should list all created profiles', () => {
      createProfile('profile-a');
      createProfile('profile-b');
      
      const profiles = listProfiles();
      expect(profiles).toHaveLength(2);
      expect(profiles.map(p => p.name)).toContain('profile-a');
      expect(profiles.map(p => p.name)).toContain('profile-b');
    });

    it('should skip invalid profiles', () => {
      createProfile('valid-profile');
      
      // Create an invalid profile directory without metadata
      const invalidDir = path.join(TEST_FLUXRA_HOME, 'profiles', 'invalid-profile');
      fs.mkdirSync(invalidDir, { recursive: true });
      
      const profiles = listProfiles();
      expect(profiles).toHaveLength(1);
      expect(profiles[0].name).toBe('valid-profile');
    });
  });

  describe('useProfile', () => {
    it('should set profile as active', () => {
      createProfile('active-profile');
      useProfile('active-profile');
      
      const active = getActiveProfile();
      expect(active).toBe('active-profile');
    });

    it('should fail if profile does not exist', () => {
      expect(() => useProfile('nonexistent')).toThrow(/does not exist/);
    });
  });

  describe('showProfile', () => {
    it('should return profile metadata', () => {
      createProfile('show-profile', { baseUrl: 'http://example.com' });
      
      const info = showProfile('show-profile');
      expect(info.metadata.name).toBe('show-profile');
      expect(info.metadata.baseUrl).toBe('http://example.com');
      expect(info.hasSecrets).toBe(true);
    });

    it('should fail if profile does not exist', () => {
      expect(() => showProfile('nonexistent')).toThrow(/does not exist/);
    });
  });
});
