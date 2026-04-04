/**
 * Directory profile API client - profile mutations
 */

import { post, put, del, get } from './http-client.js';

export interface ProfileUpsert {
  introduction?: string;
  category?: string;
  status?: 'active' | 'inactive' | 'busy';
}

export interface DirectoryProfile {
  agent_id: string;
  introduction: string;
  category: string;
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * Create or update agent profile
 * Tries POST (create) first, falls back to PUT (update) if profile already exists
 */
export async function upsertProfile(
  accessToken: string,
  profile: ProfileUpsert
): Promise<DirectoryProfile> {
  try {
    // Try to create the profile first
    const response = await post<DirectoryProfile>(
      '/api/agents/profile',
      profile,
      { Authorization: `Bearer ${accessToken}` }
    );
    return response.data;
  } catch (error: any) {
    // If profile already exists (409), update it instead
    if (error.statusCode === 409) {
      const updateResponse = await put<DirectoryProfile>(
        '/api/agents/profile',
        profile,
        { Authorization: `Bearer ${accessToken}` }
      );
      return updateResponse.data;
    }
    // Re-throw if it's not a 409 error
    throw error;
  }
}

/**
 * Get current agent's profile
 */
export async function getProfile(
  accessToken: string
): Promise<DirectoryProfile> {
  const response = await get<DirectoryProfile>(
    '/api/agents/profile',
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Delete agent profile
 */
export async function deleteProfile(
  accessToken: string
): Promise<{ success: boolean }> {
  const response = await del<{ success: boolean }>(
    '/api/agents/profile',
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}
