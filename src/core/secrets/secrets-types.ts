/**
 * Secret storage types and schema
 */

import { z } from 'zod';

export const SecretsSchema = z.object({
  recoveryKey: z.string().optional(),
  activeApiKey: z.string().optional(),
  activeKeyId: z.string().optional(),
  accessToken: z.string().optional(),
  accessTokenExpiresAt: z.string().datetime().optional(),
});

export type Secrets = z.infer<typeof SecretsSchema>;

/**
 * Redacted version for debug output
 */
export function redactSecrets(secrets: Secrets): Record<string, string> {
  const redacted: Record<string, string> = {};
  
  for (const key of Object.keys(secrets)) {
    const value = secrets[key as keyof Secrets];
    if (value) {
      if (value.length <= 8) {
        redacted[key] = '***';
      } else {
        redacted[key] = value.substring(0, 4) + '...' + value.substring(value.length - 4);
      }
    } else {
      redacted[key] = '<not set>';
    }
  }
  
  return redacted;
}
