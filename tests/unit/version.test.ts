import { describe, it, expect } from 'vitest';
import { getVersion, VERSION } from '../../src/cli/version.js';

describe('Version', () => {
  it('should return correct version string', () => {
    const version = getVersion();
    expect(version).toContain('fluxra-cli');
    expect(version).toContain(VERSION);
  });

  it('should have valid semver format', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('should return version 0.1.0', () => {
    expect(VERSION).toBe('0.1.0');
  });

  it('should format version string with scoped package name', () => {
    expect(getVersion()).toBe('@fluxra-ai/fluxra-cli v0.1.0');
  });
});
