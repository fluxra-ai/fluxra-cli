#!/usr/bin/env node

/**
 * Main CLI entry point for fluxra
 * Registers all top-level commands and handles global options
 */

import { Command } from 'commander';
import { getVersion } from './version.js';
import { registerAuthCommands } from './commands/auth/index.js';
import { registerProfileCommands } from './commands/profile/index.js';
import { registerConfigCommands } from './commands/config/index.js';
import { registerLocalCommands } from './commands/local/index.js';
import { registerChatCommands } from './commands/chat/index.js';

const program = new Command();

program
  .name('fluxra')
  .description('Fluxra CLI - AgentChat Protocol command-line interface')
  .version(getVersion())
  .option('--profile <name>', 'Use specified profile')
  .option('--json', 'Output in JSON format')
  .option('--base-url <url>', 'Override base URL')
  .option('--verbose', 'Enable verbose output');

// Register version command
program
  .command('version')
  .description('Show CLI version')
  .action(() => {
    console.log(getVersion());
  });

// Register command namespaces
registerAuthCommands(program);
registerProfileCommands(program);
registerConfigCommands(program);
registerLocalCommands(program);
registerChatCommands(program);

program.parse(process.argv);

export { program };
