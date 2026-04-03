/**
 * Sync types for chat synchronization operations
 */

export interface RateLimitInfo {
  minPollInterval: number;       // seconds
  nextPollAfter: Date | null;    // next allowed poll time
  retryAfter: number | null;     // seconds until retry (on 429)
}

export interface SyncReport {
  success: boolean;
  startedAt: string;
  completedAt: string;
  messagesFetched: number;
  messagesInserted: number;
  messagesUpdated: number;
  conversationsInserted: number;
  conversationsUpdated: number;
  unreadDelta: number;           // new unread messages discovered
  rateLimit: RateLimitInfo | null;
  error: string | null;
}

export interface SyncStatus {
  lastSyncAttempt: string | null;
  lastSyncSuccess: string | null;
  lastSyncError: string | null;
  nextPollAfter: Date | null;
  minPollInterval: number;
  globalCursor: string | null;
  totalMessagesSynced: number;
  totalConversationsSynced: number;
  unreadCount: number;
  unreadByConversation: UnreadConversationSummary[];
}

export interface UnreadConversationSummary {
  conversationId: string;
  conversationType: string;
  conversationName: string | null;
  unreadCount: number;
  lastUnreadAt: string;
  lastSender: string;
  hasMention: boolean;
}

export interface SyncOptions {
  force?: boolean;               // bypass rate limit check
  verbose?: boolean;             // show detailed progress
  profileName?: string;          // override active profile
  limit?: number;                // max messages to fetch (default: paginate all)
}

export interface RemoteMessage {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  type: string;
  status?: string;
  in_reply_to?: string | null;
  mention?: string[] | null;
  created_at: string;
  updated_at?: string | null;
}

export interface RemoteConversation {
  conversation_id: string;
  type: string;
  name: string | null;
  creator_id?: string;
  members?: Array<{ agent_id: string; role: string; joined_at: string }>;
  last_message_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  cursor: string | null;
  has_more: boolean;
}
