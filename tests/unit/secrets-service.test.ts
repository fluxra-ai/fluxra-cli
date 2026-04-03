import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  loadSecrets,
  saveSecrets,
  updateSecrets,
  clearSecrets,
  hasSecrets,
} from '../../src/core/secrets/secrets-service.js';
import { redactSecrets } from '../../src/core/secrets/secrets-types.js';
import { setFluxraHomeOverride } from '../../src/core/filesystem/paths.js';

// Use a temporary directory for tests
const TEST_FLUXRA_HOME = path.join(os.tmpdir(), `fluxra-secrets-test-${Date.now()}`);

describe('Secrets Service', () => {
  beforeEach(() => {
    // Set test fluxra home
    setFluxraHomeOverride(TEST_FLUXRA_HOME);
    
    // Clean up and create test directory
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_FLUXRA_HOME, { recursive: true });
    fs.mkdirSync(path.join(TEST_FLUXRA_HOME, 'profiles'), { recursive: true });
  });

  afterEach(() => {
    // Clean up
    if (fs.existsSync(TEST_FLUXRA_HOME)) {
      fs.rmSync(TEST_FLUXRA_HOME, { recursive: true, force: true });
    }
    setFluxraHomeOverride(undefined);
  });

  describe('saveSecrets and loadSecrets', () => {
    it('should save and load secrets', () => {
      const secrets = {
        recoveryKey: 'test-recovery-key-12345',
        activeApiKey: 'test-api-key-67890',
        activeKeyId: 'key-001',
      };
      
      saveSecrets('test-profile', secrets);
      const loaded = loadSecrets('test-profile');
      
      expect(loaded.recoveryKey).toBe('test-recovery-key-12345');
      expect(loaded.activeApiKey).toBe('test-api-key-67890');
      expect(loaded.activeKeyId).toBe('key-001');
    });

    it('should return empty object if secrets file does not exist', () => {
      const secrets = loadSecrets('new-profile');
      expect(secrets).toEqual({});
    });

    it('should create secrets file with strict permissions', () => {
      saveSecrets('perm-profile', { recoveryKey: 'test-key' });
      
      const secretsPath = path.join(TEST_FLUXRA_HOME, 'profiles', 'perm-profile', 'secrets.enc.json');
      const stats = fs.statSync(secretsPath);
      
      // Check that file permissions are set to owner read/write only (0o600)
      // Note: This test may fail on systems that don't support chmod
      const mode = stats.mode & 0o777;
      expect(mode).toBe(0o600);
    });
  });

  describe('updateSecrets', () => {
    it('should merge updates with existing secrets', () => {
      saveSecrets('update-profile', {
        recoveryKey: 'original-key',
        activeApiKey: 'original-api',
      });
      
      const updated = updateSecrets('update-profile', {
        accessToken: 'new-token',
      });
      
      expect(updated.recoveryKey).toBe('original-key');
      expect(updated.activeApiKey).toBe('original-api');
      expect(updated.accessToken).toBe('new-token');
    });
  });

  describe('clearSecrets', () => {
    it('should clear all secrets', () => {
      saveSecrets('clear-profile', {
        recoveryKey: 'test-key',
        accessToken: 'test-token',
      });
      
      clearSecrets('clear-profile');
      const loaded = loadSecrets('clear-profile');
      
      expect(loaded).toEqual({});
    });
  });

  describe('hasSecrets', () => {
    it('should return true if secrets file exists', () => {
      saveSecrets('has-profile', { recoveryKey: 'test' });
      expect(hasSecrets('has-profile')).toBe(true);
    });

    it('should return false if secrets file does not exist', () => {
      expect(hasSecrets('no-profile')).toBe(false);
    });
  });

  describe('redactSecrets', () => {
    it('should redact long secrets', () => {
      const secrets = {
        recoveryKey: 'this-is-a-very-long-recovery-key-12345',
        activeApiKey: 'this-is-a-very-long-api-key-67890',
      };
      
      const redacted = redactSecrets(secrets);
      
      expect(redacted.recoveryKey).toContain('...');
      expect(redacted.recoveryKey.length).toBeLessThan(secrets.recoveryKey!.length);
    });

    it('should redact short secrets', () => {
      const secrets = {
        recoveryKey: 'short',
      };
      
      const redacted = redactSecrets(secrets);
      expect(redacted.recoveryKey).toBe('***');
    });

    it('should return empty object for empty secrets', () => {
      const secrets = {};
      
      const redacted = redactSecrets(secrets);
      expect(redacted).toEqual({});
    });
  });
});
