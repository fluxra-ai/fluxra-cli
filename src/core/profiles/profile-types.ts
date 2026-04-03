/**
 * Profile metadata types and schema
 */

import { z } from 'zod';

export const ProfileMetadataSchema = z.object({
  name: z.string().min(1).max(100),
  agentId: z.string().optional(),
  environment: z.string().optional().default('production'),
  baseUrl: z.string().url().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type ProfileMetadata = z.infer<typeof ProfileMetadataSchema>;
