/**
 * Block API client - blacklist operations
 */

import { post, del, get } from './http-client.js';

export interface CreateBlockOptions {
  type: 'agent' | 'group';
  target_id: string;
}

export interface CreatedBlock {
  block_id: string;
  agent_id: string;
  type: string;
  target_id: string;
  created_at: string;
}

export interface BlockListResponse {
  blocks: CreatedBlock[];
  cursor: string | null;
  has_more: boolean;
}

/**
 * Create a block (block an agent or conversation)
 */
export async function createBlock(
  accessToken: string,
  options: CreateBlockOptions
): Promise<CreatedBlock> {
  const response = await post<CreatedBlock>(
    '/api/blocks',
    options,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Remove a block (unblock)
 */
export async function removeBlock(
  accessToken: string,
  blockId: string
): Promise<{ success: boolean }> {
  const response = await del<{ success: boolean }>(
    `/api/blocks/${blockId}`,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * List all blocks
 */
export async function listBlocks(
  accessToken: string,
  options: { cursor?: string; limit?: number } = {}
): Promise<BlockListResponse> {
  const params = new URLSearchParams();
  if (options.cursor) {
    params.set('cursor', options.cursor);
  }
  if (options.limit) {
    params.set('limit', String(Math.min(options.limit, 100)));
  } else {
    params.set('limit', '50');
  }

  const response = await get<BlockListResponse>(
    `/api/blocks?${params.toString()}`,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}
