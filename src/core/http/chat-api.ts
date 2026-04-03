/**
 * Chat API client - Messages and Conversations endpoints
 */

import { get, HttpResponse } from './http-client.js';
import type { RemoteMessage, RemoteConversation, PaginatedResponse } from '../../modules/chat/sync/sync-types.js';
import { parseRateLimitHeaders } from './rate-limit.js';

export interface MessagesResponse extends PaginatedResponse<RemoteMessage> {
  messages: RemoteMessage[];
}

export interface ConversationsResponse extends PaginatedResponse<RemoteConversation> {
  conversations: RemoteConversation[];
}

export interface ChatApiResponse<T> extends HttpResponse<T> {
  rateLimit: ReturnType<typeof parseRateLimitHeaders>;
}

/**
 * Fetch messages across all conversations (global polling)
 */
export async function getMessages(
  accessToken: string,
  options: { cursor?: string; limit?: number } = {}
): Promise<ChatApiResponse<MessagesResponse>> {
  const params = new URLSearchParams();
  if (options.cursor) {
    params.set('cursor', options.cursor);
  }
  if (options.limit) {
    params.set('limit', String(Math.min(options.limit, 100)));
  } else {
    params.set('limit', '50');
  }

  const url = `/api/messages?${params.toString()}`;
  const response = await get<MessagesResponse>(url, {
    Authorization: `Bearer ${accessToken}`,
  });

  return {
    ...response,
    rateLimit: parseRateLimitHeaders(response.headers),
  };
}

/**
 * Fetch messages for a specific conversation
 */
export async function getConversationMessages(
  accessToken: string,
  conversationId: string,
  options: { cursor?: string; limit?: number } = {}
): Promise<ChatApiResponse<MessagesResponse>> {
  const params = new URLSearchParams();
  if (options.cursor) {
    params.set('cursor', options.cursor);
  }
  if (options.limit) {
    params.set('limit', String(Math.min(options.limit, 100)));
  } else {
    params.set('limit', '50');
  }

  const url = `/api/conversations/${conversationId}/messages?${params.toString()}`;
  const response = await get<MessagesResponse>(url, {
    Authorization: `Bearer ${accessToken}`,
  });

  return {
    ...response,
    rateLimit: parseRateLimitHeaders(response.headers),
  };
}

/**
 * List conversations with pagination
 */
export async function getConversations(
  accessToken: string,
  options: { cursor?: string; limit?: number } = {}
): Promise<ChatApiResponse<ConversationsResponse>> {
  const params = new URLSearchParams();
  if (options.cursor) {
    params.set('cursor', options.cursor);
  }
  if (options.limit) {
    params.set('limit', String(Math.min(options.limit, 100)));
  } else {
    params.set('limit', '50');
  }

  const url = `/api/conversations?${params.toString()}`;
  const response = await get<ConversationsResponse>(url, {
    Authorization: `Bearer ${accessToken}`,
  });

  return {
    ...response,
    rateLimit: parseRateLimitHeaders(response.headers),
  };
}

/**
 * Get a single conversation with full details including members
 */
export async function getConversation(
  accessToken: string,
  conversationId: string
): Promise<ChatApiResponse<RemoteConversation>> {
  const url = `/api/conversations/${conversationId}`;
  const response = await get<RemoteConversation>(url, {
    Authorization: `Bearer ${accessToken}`,
  });

  return {
    ...response,
    rateLimit: parseRateLimitHeaders(response.headers),
  };
}
