/**
 * Unified error model - stable exit codes and error classification
 * 
 * Exit code classes:
 * - 0: Success
 * - 1: Generic failure
 * - 2: Auth failure (token expired, not logged in)
 * - 3: Network failure (connection timeout, DNS failure)
 * - 4: Local storage failure (DB locked, permission error)
 */

export enum ExitCode {
  Success = 0,
  GenericFailure = 1,
  AuthFailure = 2,
  NetworkFailure = 3,
  StorageFailure = 4,
}

export interface FluxraError {
  code: ExitCode;
  message: string;
  details?: Record<string, any>;
}

export class FluxraErrorClass extends Error {
  constructor(
    message: string,
    public readonly code: ExitCode,
    public readonly details?: Record<string, any>
  ) {
    super(message);
    this.name = 'FluxraError';
  }
}

/**
 * Classify an error into a stable exit code
 */
export function classifyError(error: unknown): FluxraError {
  if (error instanceof FluxraErrorClass) {
    return {
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    const name = error.name.toLowerCase();

    // Auth errors
    if (
      message.includes('auth') ||
      message.includes('unauthorized') ||
      message.includes('401') ||
      message.includes('403') ||
      message.includes('token') ||
      message.includes('not logged in') ||
      message.includes('no active profile')
    ) {
      return {
        code: ExitCode.AuthFailure,
        message: error.message,
        details: { originalError: name },
      };
    }

    // Network errors
    if (
      message.includes('network') ||
      message.includes('timeout') ||
      message.includes('econnrefused') ||
      message.includes('enotfound') ||
      message.includes('fetch failed') ||
      message.includes('socket') ||
      message.includes('429') ||
      message.includes('rate limit')
    ) {
      return {
        code: ExitCode.NetworkFailure,
        message: error.message,
        details: { originalError: name },
      };
    }

    // Storage errors
    if (
      message.includes('sqlite') ||
      message.includes('database') ||
      message.includes('locked') ||
      message.includes('permission') ||
      message.includes('enoent') ||
      message.includes('eacces') ||
      message.includes('disk')
    ) {
      return {
        code: ExitCode.StorageFailure,
        message: error.message,
        details: { originalError: name },
      };
    }

    // Generic
    return {
      code: ExitCode.GenericFailure,
      message: error.message,
      details: { originalError: name },
    };
  }

  // Unknown error
  return {
    code: ExitCode.GenericFailure,
    message: String(error),
  };
}

/**
 * Exit with proper code and message
 */
export function exitWithError(error: unknown, json: boolean = false): never {
  const classified = classifyError(error);

  if (json) {
    const output = {
      success: false,
      error: {
        code: classified.code,
        message: classified.message,
        ...(classified.details ? { details: classified.details } : {}),
      },
    };
    console.error(JSON.stringify(output, null, 2));
  } else {
    const codeLabel = ExitCode[classified.code] || 'UNKNOWN';
    console.error(`Error [${codeLabel}]: ${classified.message}`);
  }

  process.exit(classified.code);
}

/**
 * Format error as JSON string
 */
export function formatJsonError(
  code: ExitCode,
  message: string,
  details?: Record<string, any>
): string {
  return JSON.stringify({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  }, null, 2);
}

/**
 * Wrap an async function and classify errors
 */
export async function wrapApiError<T>(
  fn: () => Promise<T>,
  context: string = 'Operation'
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const classified = classifyError(error);
    throw new FluxraErrorClass(
      `${context} failed: ${classified.message}`,
      classified.code,
      classified.details
    );
  }
}

/**
 * Create a typed error with exit code
 */
export function createError(
  code: ExitCode,
  message: string,
  details?: Record<string, any>
): FluxraErrorClass {
  return new FluxraErrorClass(message, code, details);
}
