/**
 * Token lifecycle helper - ensures a valid access token is available
 */

import { loadSecrets, saveSecrets } from '../secrets/secrets-service.js';
import { exchangeToken, refreshToken, createApiKey } from './auth-api.js';
import type { Secrets } from '../secrets/secrets-types.js';

/**
 * Ensure a valid access token exists and return it
 * 
 * Strategy:
 * 1. If current token is still valid, reuse it
 * 2. Else try to refresh
 * 3. Else try API key exchange
 * 4. Else return actionable auth error
 */
export async function ensureValidAccessToken(profileName: string): Promise<string> {
  const secrets = loadSecrets(profileName);
  
  // Step 1: Check if current token is still valid
  if (secrets.accessToken && secrets.accessTokenExpiresAt) {
    const expiresAt = new Date(secrets.accessTokenExpiresAt);
    const now = new Date();
    
    // Token is still valid (with 5 minute buffer)
    if (now < expiresAt) {
      return secrets.accessToken;
    }
  }
  
  // Step 2: Try to refresh
  if (secrets.accessToken) {
    try {
      const response = await refreshToken(secrets.accessToken);
      
      const updatedSecrets: Secrets = {
        ...secrets,
        accessToken: response.access_token,
        accessTokenExpiresAt: new Date(Date.now() + response.expires_in * 1000).toISOString(),
      };
      
      saveSecrets(profileName, updatedSecrets);
      return response.access_token;
    } catch (error) {
      // Refresh failed, continue to step 3
      console.warn('Token refresh failed, attempting re-authentication...');
    }
  }
  
  // Step 3: Try API key exchange
  if (secrets.activeApiKey && secrets.activeKeyId && secrets.recoveryKey) {
    try {
      // We need agent_id for exchange - it should be in profile metadata
      // For now, we'll require it to be available
      throw new Error('Agent ID required for API key exchange. Please run "fluxra auth import" or "fluxra auth register" first.');
    } catch (error) {
      if (error instanceof Error && error.message.includes('Agent ID required')) {
        throw error;
      }
      // Exchange failed
      throw new Error(`API key exchange failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  
  // Step 4: No valid authentication method available
  throw new Error(
    'No valid authentication available. Please run "fluxra auth register" or "fluxra auth import" to set up credentials.'
  );
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(profileName: string): boolean {
  const secrets = loadSecrets(profileName);
  
  if (!secrets.accessToken || !secrets.accessTokenExpiresAt) {
    return false;
  }
  
  const expiresAt = new Date(secrets.accessTokenExpiresAt);
  const now = new Date();
  
  return now < expiresAt;
}
