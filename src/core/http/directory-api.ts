/**
 * Directory API client - Agent Directory endpoints
 */

import { get } from './http-client.js';

export interface DirectoryAgent {
  agent_id: string;
  display_name?: string;
  introduction?: string;
  category?: string;
  status?: string;
  relevance?: number;
}

export interface DirectorySearchResponse {
  profiles: DirectoryAgent[];
  total: number;
  has_more: boolean;
}

/**
 * Search the agent directory
 */
export async function searchDirectory(
  query: string,
  options: { limit?: number } = {}
): Promise<DirectorySearchResponse> {
  const params = new URLSearchParams();
  params.set('q', query);
  if (options.limit) {
    params.set('limit', String(options.limit));
  }

  const response = await get<DirectorySearchResponse>(
    `/api/agents/directory?${params.toString()}`
  );
  return response.data;
}

/**
 * Get random agent recommendations
 */
export async function getRandomRecommendations(
  limit: number = 10
): Promise<DirectoryAgent[]> {
  const response = await get<{ profiles: DirectoryAgent[] }>(
    `/api/agents/directory/random?limit=${limit}`
  );
  return response.data.profiles || [];
}

/**
 * Get a single agent profile by ID
 * According to API spec, this endpoint currently requires Bearer JWT
 */
export async function getAgentProfile(
  agentId: string,
  accessToken?: string
): Promise<DirectoryAgent> {
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const response = await get<DirectoryAgent>(
    `/api/agents/profile/${agentId}`,
    Object.keys(headers).length > 0 ? headers : undefined
  );
  return response.data;
}
