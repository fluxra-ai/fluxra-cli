import { Command } from 'commander';
import { loadGlobalConfig, updateGlobalConfig } from '../../../core/config/global-config.js';
import { output, renderTable } from '../../output.js';

export function registerConfigCommands(program: Command): void {
  const config = program.command('config');
  config.description('Configuration management commands');

  config
    .command('show')
    .description('Show current configuration')
    .option('--json', 'Output in JSON format')
    .action((opts) => {
      try {
        const cfg = loadGlobalConfig();
        
        if (opts.json) {
          output(cfg, { json: true });
        } else {
          console.log('Global Configuration:');
          console.log(`  Default Profile:    ${cfg.defaultProfile || '<not set>'}`);
          console.log(`  Environment:        ${cfg.defaultEnvironment}`);
          console.log(`  Base URL:           ${cfg.baseUrl || '<default>'}`);
          console.log(`  History Context:    ${cfg.chatHistoryContextSize} messages`);
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  config
    .command('set')
    .description('Set a configuration value')
    .argument('<key>', 'Configuration key (defaultProfile, baseUrl, chatHistoryContextSize)')
    .argument('<value>', 'Configuration value')
    .action((key, value) => {
      try {
        const updates: Record<string, any> = {};
        
        switch (key) {
          case 'defaultProfile':
            updates.defaultProfile = value;
            break;
          case 'baseUrl':
            updates.baseUrl = value;
            break;
          case 'chatHistoryContextSize':
            const num = parseInt(value, 10);
            if (isNaN(num) || num <= 0) {
              console.error('Error: chatHistoryContextSize must be a positive integer');
              process.exit(1);
            }
            updates.chatHistoryContextSize = num;
            break;
          default:
            console.error(`Error: Unknown config key '${key}'`);
            console.error('Valid keys: defaultProfile, baseUrl, chatHistoryContextSize');
            process.exit(1);
        }
        
        const updated = updateGlobalConfig(updates);
        console.log(`Updated ${key} = ${value}`);
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
