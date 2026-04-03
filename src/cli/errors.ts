/**
 * Standard exit codes for the fluxra CLI
 * These follow conventional UNIX exit code patterns
 */

export const ExitCode = {
  Success: 0,
  GeneralError: 1,
  InvalidUsage: 2,
  ConfigError: 3,
  AuthError: 4,
  NetworkError: 5,
  StorageError: 6,
  PermissionError: 7,
} as const;

export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];
