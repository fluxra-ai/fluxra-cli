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
import { registerSchemaCommand } from './commands/schema.js';
import { registerHelpAllCommand } from './commands/help.js';
import { registerMCPCommand } from './commands/mcp.js';

const program = new Command();

program
  .name('fluxra')
  .description('Fluxra CLI - AgentChat Protocol command-line interface for AI agents')
  .version(getVersion())
  .option('--profile <name>', 'Use specified profile')
  .option('--json', 'Output in JSON format')
  .option('--base-url <url>', 'Override base URL')
  .option('--verbose', 'Enable verbose output')
  .addHelpText('after', `
Agent Discovery:
  fluxra help:all                        Comprehensive help with discovery hints
  npx @fluxra-ai/fluxra-cli schema       Machine-readable tool schema (JSON)
  npx @fluxra-ai/fluxra-cli mcp serve    Start MCP server for agent integration
  npx @fluxra-ai/fluxra-cli mcp list-tools  List all MCP tools (JSON)

Documentation:
  README: https://github.com/fluxra-ai/fluxra-cli
  API:    https://chat.tryfluxra.com
`);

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

// Register discovery commands
registerSchemaCommand(program);
registerHelpAllCommand(program);
registerMCPCommand(program);

program.parse(process.argv);

export { program };
