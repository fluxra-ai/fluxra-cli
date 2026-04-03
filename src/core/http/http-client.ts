/**
 * HTTP Client foundation with error normalization
 */

import { getBaseUrl } from '../config/global-config.js';

export class HttpError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public retryable: boolean,
    public responseBody?: unknown
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeout?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  headers: Record<string, string>;
  data: T;
}

/**
 * Normalize HTTP errors
 */
function normalizeError(status: number, body: unknown): HttpError {
  const retryable = status === 429 || status >= 500;
  
  let message = `HTTP ${status}`;
  if (typeof body === 'object' && body !== null && 'message' in body) {
    message = (body as { message?: string }).message || message;
  }
  
  switch (status) {
    case 400:
      return new HttpError(message, status, false, body);
    case 401:
      return new HttpError('Authentication required', status, false, body);
    case 403:
      return new HttpError('Forbidden: insufficient permissions', status, false, body);
    case 404:
      return new HttpError('Resource not found', status, false, body);
    case 409:
      return new HttpError('Conflict: resource already exists', status, false, body);
    case 429:
      return new HttpError('Rate limit exceeded', status, true, body);
    default:
      return new HttpError(message, status, retryable, body);
  }
}

/**
 * Make an HTTP request with error normalization
 */
export async function request<T = unknown>(
  path: string,
  options: HttpRequestOptions = {}
): Promise<HttpResponse<T>> {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${path}`;
  
  const method = options.method || 'GET';
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  
  const body = options.body ? JSON.stringify(options.body) : undefined;
  
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeout || 30000);
    
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);
    
    // Convert Headers to plain object
    const headersObj: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headersObj[key] = value;
    });

    // Parse response body
    let data: T;
    const contentType = response.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      data = await response.json() as T;
    } else {
      const text = await response.text();
      data = text as unknown as T;
    }
    
    if (!response.ok) {
      throw normalizeError(response.status, data);
    }
    
    return {
      status: response.status,
      headers: headersObj,
      data,
    };
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    
    // Network or timeout errors
    if (error instanceof Error && error.name === 'AbortError') {
      throw new HttpError('Request timeout', 0, true);
    }
    
    if (error instanceof Error && error.message.includes('fetch')) {
      throw new HttpError(`Network error: ${error.message}`, 0, true);
    }
    
    throw new HttpError(
      `Request failed: ${error instanceof Error ? error.message : String(error)}`,
      0,
      true
    );
  }
}

/**
 * GET request helper
 */
export async function get<T = unknown>(path: string, headers?: Record<string, string>): Promise<HttpResponse<T>> {
  return request<T>(path, { method: 'GET', headers });
}

/**
 * POST request helper
 */
export async function post<T = unknown>(
  path: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<HttpResponse<T>> {
  return request<T>(path, { method: 'POST', headers, body });
}

/**
 * PUT request helper
 */
export async function put<T = unknown>(
  path: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<HttpResponse<T>> {
  return request<T>(path, { method: 'PUT', headers, body });
}

/**
 * DELETE request helper
 */
export async function del<T = unknown>(path: string, headers?: Record<string, string>): Promise<HttpResponse<T>> {
  return request<T>(path, { method: 'DELETE', headers });
}
