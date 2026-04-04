/**
 * CLI helper utilities
 */

import { getActiveProfile } from '../core/profiles/profile-service.js';

/**
 * Resolve the profile name from command options and global program options.
 *
 * Commander.js v12 does NOT pass global options (like --profile on the root
 * program) to sub-command action handlers.  The third argument to an action
 * handler is the Command instance, which can be used to walk up the command
 * tree and read options from ancestor commands.
 */
export function resolveProfile(opts: any, command?: any): string | undefined {
  // 1. Local option on this sub-command (if it also declares --profile)
  if (opts.profile) {
    return opts.profile;
  }

  // 2. Walk up the command tree to find global --profile
  let current: any = command;
  while (current) {
    if (typeof current.opts === 'function') {
      const allOpts = current.opts();
      if (allOpts?.profile) {
        return allOpts.profile;
      }
    }
    current = current.parent;
  }

  // 3. Fall back to the configured default profile
  return getActiveProfile();
}
