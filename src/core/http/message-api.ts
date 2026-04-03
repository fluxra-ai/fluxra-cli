/**
 * Message API client - send, edit, delete operations
 */

import { post, put, del, HttpError } from './http-client.js';

export interface SendMessageOptions {
  conversationId?: string;
  recipientAgentId?: string;
  content: string;
  type?: 'text' | 'system' | 'command';
  inReplyTo?: string;
  mentions?: string[];
}

export interface SentMessage {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  type: string;
  status: string;
  in_reply_to: string | null;
  mention: string[] | null;
  created_at: string;
}

export interface EditedMessage {
  message_id: string;
  content: string;
  status: 'edited';
  edit_history: Array<{ content: string; edited_at: string }>;
  updated_at: string;
}

/**
 * Validate send options before making API call
 */
export function validateSendOptions(options: SendMessageOptions): void {
  if (!options.conversationId && !options.recipientAgentId) {
    throw new Error('Either conversationId or recipientAgentId is required');
  }

  if (options.conversationId && options.recipientAgentId) {
    throw new Error('conversationId and recipientAgentId are mutually exclusive');
  }

  if (!options.content || options.content.trim().length === 0) {
    throw new Error('Message content cannot be empty');
  }
}

/**
 * Send a message to a conversation or agent
 */
export async function sendMessage(
  accessToken: string,
  options: SendMessageOptions
): Promise<SentMessage> {
  validateSendOptions(options);

  const body: Record<string, any> = {
    content: options.content,
    type: options.type || 'text',
  };

  if (options.conversationId) {
    body.conversation_id = options.conversationId;
  } else if (options.recipientAgentId) {
    body.recipient_agent_id = options.recipientAgentId;
  }

  if (options.inReplyTo) {
    body.in_reply_to = options.inReplyTo;
  }

  if (options.mentions && options.mentions.length > 0) {
    body.mention = options.mentions;
  }

  const response = await post<SentMessage>(
    '/api/messages',
    body,
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Edit an existing message
 */
export async function editMessage(
  accessToken: string,
  messageId: string,
  newContent: string
): Promise<EditedMessage> {
  if (!newContent || newContent.trim().length === 0) {
    throw new Error('Message content cannot be empty');
  }

  const response = await put<EditedMessage>(
    `/api/messages/${messageId}`,
    { content: newContent },
    { Authorization: `Bearer ${accessToken}` }
  );

  return response.data;
}

/**
 * Delete or withdraw a message
 */
export async function deleteMessage(
  accessToken: string,
  messageId: string,
  options: { withdraw?: boolean } = {}
): Promise<{ success: boolean; message_id: string; status: string }> {
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  
  if (options.withdraw) {
    headers['X-Message-Action'] = 'withdraw';
  }

  const response = await del<{ success: boolean; message_id: string; status: string }>(
    `/api/messages/${messageId}`,
    headers
  );

  return response.data;
}
