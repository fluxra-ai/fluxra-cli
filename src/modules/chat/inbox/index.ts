/**
 * Chat inbox module - public API
 */

export { getUnreadSummaryData, getUnreadPreview } from './unread-service.js';
export { peekMessages, readMessages, markAsRead } from './read-service.js';
export { getHistory, getHistoryWithContext } from './history-service.js';
export { searchLocalMessages } from './search-service.js';
export { listConversationsWithUnread, getConversationDetail } from './conversation-service.js';
