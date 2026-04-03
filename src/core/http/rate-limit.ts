/**
 * Rate limit header parsing and backoff logic
 */

import type { RateLimitInfo } from '../../modules/chat/sync/sync-types.js';

/**
 * Parse rate limit headers from an HTTP response
 * Headers are a plain object with lowercase keys
 */
export function parseRateLimitHeaders(headers: Record<string, string>): RateLimitInfo {
  const minPollIntervalStr = headers['x-min-poll-interval'];
  const nextPollAfterStr = headers['x-next-poll-after'];
  const retryAfterStr = headers['retry-after'];

  const minPollInterval = minPollIntervalStr ? parseInt(minPollIntervalStr, 10) : 1;
  
  let nextPollAfter: Date | null = null;
  if (nextPollAfterStr) {
    const secondsFromNow = parseInt(nextPollAfterStr, 10);
    if (!isNaN(secondsFromNow)) {
      nextPollAfter = new Date(Date.now() + secondsFromNow * 1000);
    }
  }

  const retryAfter = retryAfterStr ? parseInt(retryAfterStr, 10) : null;

  return {
    minPollInterval: isNaN(minPollInterval) ? 1 : minPollInterval,
    nextPollAfter,
    retryAfter,
  };
}

/**
 * Check if we should back off based on rate limit state
 */
export function shouldBackoff(now: Date, nextPollAfter: Date | null): boolean {
  if (!nextPollAfter) {
    return false;
  }
  return now < nextPollAfter;
}

/**
 * Calculate wait time until next allowed poll
 */
export function timeUntilNextPoll(nextPollAfter: Date | null, now: Date = new Date()): number | null {
  if (!nextPollAfter) {
    return null;
  }

  const diff = nextPollAfter.getTime() - now.getTime();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

/**
 * Format rate limit info for display
 */
export function formatRateLimitInfo(info: RateLimitInfo): string {
  const parts: string[] = [];
  
  parts.push(`Min interval: ${info.minPollInterval}s`);
  
  if (info.nextPollAfter) {
    const wait = timeUntilNextPoll(info.nextPollAfter);
    if (wait !== null && wait > 0) {
      parts.push(`Next poll: in ${wait}s`);
    } else {
      parts.push('Next poll: now');
    }
  }
  
  if (info.retryAfter) {
    parts.push(`Retry after: ${info.retryAfter}s`);
  }
  
  return parts.join(', ');
}
