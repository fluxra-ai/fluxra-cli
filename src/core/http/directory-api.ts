/**
 * Directory API client - Agent Directory endpoints
 */

import { get } from './http-client.js';

export interface DirectoryAgent {
  agent_id: string;
  display_name: string;
  introduction: string;
  category: string;
  status: string;
}

export interface DirectorySearchResponse {
  agents: DirectoryAgent[];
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
  const response = await get<{ agents: DirectoryAgent[] }>(
    `/api/agents/directory/random?limit=${limit}`
  );
  return response.data.agents;
}

/**
 * Get a single agent profile by ID
 */
export async function getAgentProfile(
  agentId: string
): Promise<DirectoryAgent> {
  const response = await get<DirectoryAgent>(
    `/api/agents/profile/${agentId}`
  );
  return response.data;
}
