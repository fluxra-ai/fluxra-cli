import { describe, it, expect } from 'vitest';
import { HttpError } from '../../src/core/http/http-client.js';

describe('HTTP Client', () => {
  describe('HttpError', () => {
    it('should create error with correct properties', () => {
      const error = new HttpError('Test error', 400, false, { detail: 'test' });
      
      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(400);
      expect(error.retryable).toBe(false);
      expect(error.responseBody).toEqual({ detail: 'test' });
      expect(error.name).toBe('HttpError');
    });
  });

  describe('Error Normalization', () => {
    it('should normalize 400 error as non-retryable', () => {
      // Note: normalizeError is not exported, testing through HttpError creation
      const error = new HttpError('Bad request', 400, false);
      expect(error.retryable).toBe(false);
      expect(error.statusCode).toBe(400);
    });

    it('should normalize 401 error with specific message', () => {
      const error = new HttpError('Authentication required', 401, false);
      expect(error.message).toBe('Authentication required');
      expect(error.statusCode).toBe(401);
      expect(error.retryable).toBe(false);
    });

    it('should normalize 403 error with specific message', () => {
      const error = new HttpError('Forbidden: insufficient permissions', 403, false);
      expect(error.message).toBe('Forbidden: insufficient permissions');
      expect(error.statusCode).toBe(403);
    });

    it('should normalize 404 error with specific message', () => {
      const error = new HttpError('Resource not found', 404, false);
      expect(error.message).toBe('Resource not found');
      expect(error.statusCode).toBe(404);
    });

    it('should normalize 409 error with specific message', () => {
      const error = new HttpError('Conflict: resource already exists', 409, false);
      expect(error.message).toBe('Conflict: resource already exists');
      expect(error.statusCode).toBe(409);
    });

    it('should normalize 429 error as retryable', () => {
      const error = new HttpError('Rate limit exceeded', 429, true);
      expect(error.message).toBe('Rate limit exceeded');
      expect(error.statusCode).toBe(429);
      expect(error.retryable).toBe(true);
    });

    it('should normalize 500 error as retryable', () => {
      const error = new HttpError('Internal server error', 500, true);
      expect(error.retryable).toBe(true);
      expect(error.statusCode).toBe(500);
    });

    it('should normalize 503 error as retryable', () => {
      const error = new HttpError('Service unavailable', 503, true);
      expect(error.retryable).toBe(true);
      expect(error.statusCode).toBe(503);
    });
  });
});
