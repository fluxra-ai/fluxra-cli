import { describe, it, expect } from 'vitest';
import { parseRateLimitHeaders, shouldBackoff, timeUntilNextPoll, formatRateLimitInfo } from '../../src/core/http/rate-limit.js';

describe('Rate Limit Parser', () => {
  describe('parseRateLimitHeaders', () => {
    it('should parse all rate limit headers', () => {
      const headers = {
        'x-min-poll-interval': '5',
        'x-next-poll-after': '10',
        'retry-after': '30',
      };

      const result = parseRateLimitHeaders(headers);

      expect(result.minPollInterval).toBe(5);
      expect(result.nextPollAfter).toBeDefined();
      expect(result.retryAfter).toBe(30);
    });

    it('should use defaults when headers are missing', () => {
      const headers = {};

      const result = parseRateLimitHeaders(headers);

      expect(result.minPollInterval).toBe(1);
      expect(result.nextPollAfter).toBeNull();
      expect(result.retryAfter).toBeNull();
    });

    it('should handle partial headers', () => {
      const headers = {
        'x-min-poll-interval': '2',
      };

      const result = parseRateLimitHeaders(headers);

      expect(result.minPollInterval).toBe(2);
      expect(result.nextPollAfter).toBeNull();
      expect(result.retryAfter).toBeNull();
    });

    it('should calculate nextPollAfter as future date', () => {
      const headers = {
        'x-next-poll-after': '5',
      };

      const result = parseRateLimitHeaders(headers);
      const now = new Date();
      
      expect(result.nextPollAfter).toBeDefined();
      expect(result.nextPollAfter!.getTime()).toBeGreaterThan(now.getTime() - 1000);
    });
  });

  describe('shouldBackoff', () => {
    it('should return false when nextPollAfter is null', () => {
      expect(shouldBackoff(new Date(), null)).toBe(false);
    });

    it('should return true when current time is before nextPollAfter', () => {
      const now = new Date();
      const future = new Date(now.getTime() + 5000);
      
      expect(shouldBackoff(now, future)).toBe(true);
    });

    it('should return false when current time is after nextPollAfter', () => {
      const now = new Date();
      const past = new Date(now.getTime() - 5000);
      
      expect(shouldBackoff(now, past)).toBe(false);
    });
  });

  describe('timeUntilNextPoll', () => {
    it('should return null when nextPollAfter is null', () => {
      expect(timeUntilNextPoll(null)).toBeNull();
    });

    it('should return seconds until next poll', () => {
      const now = new Date();
      const future = new Date(now.getTime() + 5500);
      
      const result = timeUntilNextPoll(future, now);
      expect(result).toBe(6); // ceil(5.5) = 6
    });

    it('should return 0 when poll is allowed now', () => {
      const now = new Date();
      const past = new Date(now.getTime() - 5000);
      
      const result = timeUntilNextPoll(past, now);
      expect(result).toBe(0);
    });
  });

  describe('formatRateLimitInfo', () => {
    it('should format complete rate limit info', () => {
      const info = {
        minPollInterval: 5,
        nextPollAfter: new Date(Date.now() + 10000),
        retryAfter: 30,
      };

      const result = formatRateLimitInfo(info);

      expect(result).toContain('Min interval: 5s');
      expect(result).toContain('Next poll: in');
      expect(result).toContain('Retry after: 30s');
    });

    it('should show "now" when poll is allowed', () => {
      const info = {
        minPollInterval: 1,
        nextPollAfter: new Date(Date.now() - 5000),
        retryAfter: null,
      };

      const result = formatRateLimitInfo(info);
      expect(result).toContain('Next poll: now');
    });
  });
});
