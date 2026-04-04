import { resolveProfile } from '../../helpers.js';
/**
 * Local commands - diagnostic and utility commands
 */

import { Command } from 'commander';
import { getActiveProfile } from '../../../core/profiles/profile-service.js';
import { openProfileDatabases, closeDatabases } from '../../command-context.js';
import { runDoctorChecks, formatDoctorReport } from './doctor.js';
import { exportProfileData, redactSecrets, toCSV } from './export.js';
import { inspectProfile, formatInspectReport } from './inspect.js';
import { exitWithError } from '../../../core/errors/error-model.js';

export function registerLocalCommands(program: Command): void {
  const local = program.command('local');
  local.description('Local diagnostics and utilities');

  // Doctor command
  local
    .command('doctor')
    .description('Diagnose local setup')
    .option('--profile <name>', 'Profile to check')
    .option('--json', 'Output in JSON format')
    .action((opts, command) => {
      try {
        const profileName = resolveProfile(opts, command);
        const report = runDoctorChecks(profileName);

        if (opts.json) {
          console.log(JSON.stringify(report, null, 2));
        } else {
          console.log(formatDoctorReport(report));
        }

        // Exit with appropriate code
        if (report.summary.failed > 0) {
          process.exit(1);
        }
      } catch (error) {
        exitWithError(error, opts.json);
      }
    });

  // Export command
  local
    .command('export')
    .description('Export local data')
    .option('--profile <name>', 'Profile to export')
    .option('--format <format>', 'Output format (json or csv)', 'json')
    .option('--output <file>', 'Output file path')
    .option('--include-outbox', 'Include outbox data')
    .option('--include-jobs', 'Include job data')
    .option('--include-secrets', 'Include sensitive data (NOT RECOMMENDED)')
    .action((opts, command) => {
      try {
        const profileName = resolveProfile(opts, command);
        if (!profileName) {
          console.error('Error: No active profile. Use "fluxra profile use <name>"');
          process.exit(2);
        }

        const { coreDb, chatDb } = openProfileDatabases(profileName);
        
        try {
          const data = exportProfileData(chatDb, profileName, {
            includeSecrets: opts.includeSecrets,
            includeOutbox: opts.includeOutbox,
            includeJobs: opts.includeJobs,
          });

          // Redact secrets by default
          const outputData = opts.includeSecrets ? data : redactSecrets(data);

          let content: string;
          if (opts.format === 'csv') {
            content = toCSV(outputData);
          } else {
            content = JSON.stringify(outputData, null, 2);
          }

          if (opts.output) {
            require('fs').writeFileSync(opts.output, content, 'utf-8');
            console.log(`✓ Exported to ${opts.output}`);
          } else {
            console.log(content);
          }
        } finally {
          closeDatabases(coreDb, chatDb);
        }
      } catch (error) {
        exitWithError(error, opts.json);
      }
    });

  // Inspect command
  local
    .command('inspect')
    .description('Inspect local state')
    .option('--profile <name>', 'Profile to inspect')
    .option('--json', 'Output in JSON format')
    .action((opts, command) => {
      try {
        const profileName = resolveProfile(opts, command);
        if (!profileName) {
          console.error('Error: No active profile. Use "fluxra profile use <name>"');
          process.exit(2);
        }

        const { coreDb, chatDb } = openProfileDatabases(profileName);
        
        try {
          const report = inspectProfile(chatDb, profileName);

          if (opts.json) {
            console.log(JSON.stringify(report, null, 2));
          } else {
            console.log(formatInspectReport(report));
          }
        } finally {
          closeDatabases(coreDb, chatDb);
        }
      } catch (error) {
        exitWithError(error, opts.json);
      }
    });
}
