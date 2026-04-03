/**
 * Message rendering service - format messages for display
 */

import type { MessageRecord, MessageLocalState } from '../store/message-repo.js';

export interface RenderOptions {
  showTimestamps?: boolean;
  showReadStatus?: boolean;
  showMentions?: boolean;
  showStatus?: boolean;
}

const DEFAULT_OPTIONS: Required<RenderOptions> = {
  showTimestamps: true,
  showReadStatus: true,
  showMentions: true,
  showStatus: true,
};

/**
 * Render a single message for plain-text display
 */
export function renderMessage(
  msg: MessageRecord & Partial<MessageLocalState> & { conversation_name?: string | null },
  options: RenderOptions = {}
): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const lines: string[] = [];

  // Status badge
  if (opts.showStatus && msg.status !== 'sent') {
    const badge = msg.status === 'edited' ? '[edited] ' :
                  msg.status === 'withdrawn' ? '[withdrawn] ' :
                  msg.status === 'deleted' ? '[deleted] ' : '';
    lines.push(`  ${badge}`);
  }

  // Timestamp + sender
  const timestamp = opts.showTimestamps ? formatTime(msg.remote_created_at) : '';
  const mention = opts.showMentions && msg.is_mentioned ? ' @' : '';
  const sender = msg.sender_id;
  
  lines.push(`  ${timestamp}${mention}${sender}:`);

  // Content
  if (msg.content) {
    lines.push(`    ${msg.content}`);
  } else {
    lines.push(`    <no content>`);
  }

  // Read status
  if (opts.showReadStatus && msg.is_read !== undefined) {
    const status = msg.is_read ? '✓' : '●';
    lines.push(`    [${status}]`);
  }

  return lines.join('\n');
}

/**
 * Render a list of messages
 */
export function renderMessageList(
  messages: Array<MessageRecord & Partial<MessageLocalState> & { conversation_name?: string | null }>,
  options: RenderOptions & { groupByConversation?: boolean } = {}
): string {
  if (messages.length === 0) {
    return 'No messages found.';
  }

  const lines: string[] = [];
  let lastConvId: string | null = null;

  for (const msg of messages) {
    // Group separator
    if (options.groupByConversation && msg.conversation_id !== lastConvId) {
      if (lines.length > 0) {
        lines.push('');
      }
      const convName = msg.conversation_name || msg.conversation_id.substring(0, 12);
      lines.push(`Conversation: ${convName}`);
      lines.push('─'.repeat(40));
      lastConvId = msg.conversation_id;
    }

    lines.push(renderMessage(msg, options));
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Render a history block with optional unread marker
 */
export function renderHistoryBlock(
  messages: Array<MessageRecord & Partial<MessageLocalState>>,
  options: { unreadMarker?: string } = {}
): string {
  if (messages.length === 0) {
    return 'No messages in history.';
  }

  const lines: string[] = [];
  const unreadMarker = options.unreadMarker || '─── Unread messages below ───';

  let markerShown = false;

  // Sort by timestamp
  const sorted = [...messages].sort((a, b) =>
    new Date(a.remote_created_at).getTime() - new Date(b.remote_created_at).getTime()
  );

  for (const msg of sorted) {
    // Insert marker before first unread message
    if (!markerShown && msg.is_read === 0) {
      lines.push('');
      lines.push(unreadMarker);
      lines.push('');
      markerShown = true;
    }

    lines.push(renderMessage(msg, { showReadStatus: false }));
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Format a timestamp for display
 */
function formatTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  // Today: show time only
  if (diff < 24 * 60 * 60 * 1000) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ';
  }
  
  // This week: show day + time
  if (diff < 7 * 24 * 60 * 60 * 1000) {
    return date.toLocaleDateString([], { weekday: 'short' }) + ' ' +
           date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ';
  }
  
  // Older: show date
  return date.toLocaleDateString() + ' ';
}

/**
 * Render message to JSON format
 */
export function renderMessageJSON(
  msg: MessageRecord & Partial<MessageLocalState>
): object {
  return {
    messageId: msg.message_id,
    conversationId: msg.conversation_id,
    senderId: msg.sender_id,
    content: msg.content,
    type: msg.type,
    status: msg.status,
    inReplyTo: msg.in_reply_to,
    mentions: msg.mentions ? JSON.parse(msg.mentions) : null,
    createdAt: msg.remote_created_at,
    isRead: msg.is_read === 1,
    isMentioned: msg.is_mentioned === 1,
  };
}
