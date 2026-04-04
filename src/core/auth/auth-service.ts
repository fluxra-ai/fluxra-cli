/**
 * Auth service - high-level auth operations combining HTTP client, profiles, and secrets
 */

import { loadSecrets, saveSecrets, updateSecrets } from '../secrets/secrets-service.js';
import { showProfile, getActiveProfile } from '../profiles/profile-service.js';
import { registerAgent, createApiKey, exchangeToken, getAgentInfo } from '../http/auth-api.js';
import { ensureValidAccessToken } from '../http/token-lifecycle.js';
import type { Secrets } from '../secrets/secrets-types.js';
import type { ProfileMetadata } from '../profiles/profile-types.js';

export interface RegisterResult {
  agentId: string;
  recoveryKey: string;
  verificationToken?: string;
}

export interface ImportResult {
  agentId: string;
  authenticated: boolean;
}

/**
 * Register a new agent and set up local credentials
 */
export async function authRegister(
  profileName: string,
  name: string,
  email: string
): Promise<RegisterResult> {
  // Call register API
  const result = await registerAgent(name, email);

  // Store recovery key
  const secrets: Secrets = {
    recoveryKey: result.recovery_key,
  };

  // Try to create API key and exchange for JWT token automatically
  try {
    const keyResult = await createApiKey(result.agent_id, result.recovery_key, 'fluxra-cli-key');
    secrets.activeApiKey = keyResult.api_key;
    secrets.activeKeyId = keyResult.key_id;

    // Exchange API key for JWT token
    const tokenResult = await exchangeToken(result.agent_id, secrets.activeApiKey, secrets.activeKeyId);
    secrets.accessToken = tokenResult.access_token;
    secrets.accessTokenExpiresAt = new Date(Date.now() + tokenResult.expires_in * 1000).toISOString();
  } catch (error) {
    // If auto-setup fails, just continue with recovery key only
    // User can manually import later if needed
    console.error(`Warning: Could not automatically set up API key and token: ${error instanceof Error ? error.message : String(error)}`);
    console.error('You may need to run "fluxra auth import" manually with the recovery key.');
  }

  saveSecrets(profileName, secrets);

  return {
    agentId: result.agent_id,
    recoveryKey: result.recovery_key,
    verificationToken: result.verification_token,
  };
}

/**
 * Import existing credentials
 */
export async function authImport(
  profileName: string,
  options: {
    agentId: string;
    recoveryKey?: string;
    apiKey?: string;
    keyId?: string;
  }
): Promise<ImportResult> {
  const secrets: Secrets = {};
  
  if (options.recoveryKey) {
    secrets.recoveryKey = options.recoveryKey;
  }
  
  if (options.apiKey && options.keyId) {
    secrets.activeApiKey = options.apiKey;
    secrets.activeKeyId = options.keyId;
  }
  
  // If we have recovery key but no API key, create one
  if (options.recoveryKey && (!options.apiKey || !options.keyId)) {
    try {
      const keyResult = await createApiKey(options.agentId, options.recoveryKey, 'fluxra-cli-key-import');
      secrets.activeApiKey = keyResult.api_key;
      secrets.activeKeyId = keyResult.key_id;
    } catch (error) {
      throw new Error(`Failed to create API key: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  
  // If we have API key, try to exchange for JWT token
  if (secrets.activeApiKey && secrets.activeKeyId) {
    try {
      const tokenResult = await exchangeToken(options.agentId, secrets.activeApiKey, secrets.activeKeyId);
      secrets.accessToken = tokenResult.access_token;
      secrets.accessTokenExpiresAt = new Date(Date.now() + tokenResult.expires_in * 1000).toISOString();
    } catch (error) {
      throw new Error(`Failed to exchange API key for token: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  
  saveSecrets(profileName, secrets);
  
  return {
    agentId: options.agentId,
    authenticated: !!secrets.accessToken,
  };
}

/**
 * Get current agent identity
 */
export async function authWhoami(profileName?: string): Promise<{
  profile: ProfileMetadata;
  agentId?: string;
  authenticated: boolean;
}> {
  const activeProfile = profileName || getActiveProfile();
  
  if (!activeProfile) {
    throw new Error('No active profile. Use "fluxra profile use <name>" or create a new profile.');
  }
  
  const profileInfo = showProfile(activeProfile);
  const secrets = loadSecrets(activeProfile);
  
  // Try to get agent info from API if we have a token
  let agentInfo: { agent_id: string; email: string } | undefined;
  if (secrets.accessToken) {
    try {
      // We need agent_id to call getAgentInfo - this is a chicken-and-egg problem
      // In practice, agent_id should be stored in profile metadata during registration/import
      // For now, we'll just check if token is valid
      agentInfo = undefined;
    } catch {
      // Token might be expired, try to refresh
      try {
        await ensureValidAccessToken(activeProfile);
      } catch {
        // Still failed, not authenticated
      }
    }
  }
  
  return {
    profile: profileInfo.metadata,
    agentId: profileInfo.metadata.agentId,
    authenticated: !!secrets.accessToken,
  };
}
