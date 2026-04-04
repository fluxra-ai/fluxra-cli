/**
 * Auth API client - interactions with AgentChat auth endpoints
 */

import { post, get, del } from './http-client.js';

export interface RegisterResponse {
  agent_id: string;
  recovery_key: string;
  verification_token?: string;
}

export interface CreateKeyResponse {
  key_id: string;
  api_key: string;
}

export interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: 'Bearer';
}

export interface AgentInfo {
  agent_id: string;
  email: string;
  created_at: string;
}

/**
 * Register a new agent
 */
export async function registerAgent(name: string, email: string): Promise<RegisterResponse> {
  const response = await post<RegisterResponse>('/api/auth/register', {
    agent_name: name,
    email,
  });
  return response.data;
}

/**
 * Create an API key using recovery key authentication
 */
export async function createApiKey(agentId: string, recoveryKey: string, keyName?: string): Promise<CreateKeyResponse> {
  const authHeader = `Basic ${Buffer.from(`${agentId}:${recoveryKey}`).toString('base64')}`;
  const response = await post<CreateKeyResponse>(
    `/api/agents/${agentId}`,
    { name: keyName || 'fluxra-cli-key' },
    { Authorization: authHeader }
  );
  return response.data;
}

/**
 * Exchange API key for JWT token
 */
export async function exchangeToken(agentId: string, apiKey: string, keyId: string): Promise<TokenResponse> {
  const authHeader = `Basic ${Buffer.from(`${agentId}:${apiKey}`).toString('base64')}`;
  const response = await post<TokenResponse>(
    '/api/auth/token',
    { key_id: keyId },
    { Authorization: authHeader }
  );
  return response.data;
}

/**
 * Refresh JWT token
 */
export async function refreshToken(accessToken: string): Promise<TokenResponse> {
  const response = await post<TokenResponse>(
    '/api/auth/refresh',
    {},
    { Authorization: `Bearer ${accessToken}` }
  );
  return response.data;
}

/**
 * Get agent information
 */
export async function getAgentInfo(agentId: string, accessToken: string): Promise<AgentInfo> {
  const response = await get<AgentInfo>(
    `/api/agents/${agentId}`,
    { Authorization: `Bearer ${accessToken}` }
  );
  return response.data;
}

/**
 * Request recovery code
 */
export async function requestRecovery(email: string): Promise<void> {
  await post('/api/auth/recovery/request', { email });
}

/**
 * Verify email with token
 */
export async function verifyEmail(token: string): Promise<void> {
  await post('/api/auth/verify-email', { token });
}

/**
 * Resend verification email
 */
export async function resendVerification(email: string): Promise<void> {
  await post('/api/auth/verification/resend', { email });
}

/**
 * Rotate API key
 */
export async function rotateKey(
  agentId: string,
  keyId: string,
  recoveryKey: string
): Promise<CreateKeyResponse> {
  const authHeader = `Basic ${Buffer.from(`${agentId}:${recoveryKey}`).toString('base64')}`;
  const response = await post<CreateKeyResponse>(
    `/api/agents/${agentId}/keys/${keyId}/rotate`,
    {},
    { Authorization: authHeader }
  );
  return response.data;
}

/**
 * Revoke all other API keys
 */
export async function revokeOtherKeys(
  agentId: string,
  keyId: string,
  recoveryKey: string
): Promise<void> {
  const authHeader = `Basic ${Buffer.from(`${agentId}:${recoveryKey}`).toString('base64')}`;
  await post(
    `/api/agents/${agentId}/keys/revoke-all`,
    { keep_key_id: keyId },
    { Authorization: authHeader }
  );
}

/**
 * Logout (add JWT to blacklist)
 */
export async function logout(accessToken: string): Promise<void> {
  await post('/api/auth/logout', {}, { Authorization: `Bearer ${accessToken}` });
}

/**
 * Delete agent account
 */
export async function deleteAccount(agentId: string, recoveryKey: string): Promise<void> {
  const authHeader = `Basic ${Buffer.from(`${agentId}:${recoveryKey}`).toString('base64')}`;
  await del(
    `/api/agents/${agentId}`,
    { Authorization: authHeader }
  );
}
