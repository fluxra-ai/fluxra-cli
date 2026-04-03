import { Command } from 'commander';
import { createProfile, listProfiles, useProfile, showProfile, getActiveProfile } from '../../../core/profiles/profile-service.js';
import { output, renderTable } from '../../output.js';

export function registerProfileCommands(program: Command): void {
  const profile = program.command('profile');
  profile.description('Profile management commands');

  profile
    .command('create')
    .description('Create a new profile')
    .argument('<name>', 'Profile name')
    .option('--set-default', 'Set as default profile')
    .option('--base-url <url>', 'Override base URL')
    .option('--environment <env>', 'Environment name')
    .action((name, opts) => {
      try {
        const meta = createProfile(name, {
          setDefault: opts.setDefault,
          baseUrl: opts.baseUrl,
          environment: opts.environment,
        });
        
        console.log(`✓ Profile '${name}' created successfully`);
        if (opts.setDefault) {
          console.log('  Set as default profile');
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  profile
    .command('list')
    .description('List all profiles')
    .option('--json', 'Output in JSON format')
    .action((opts) => {
      try {
        const profiles = listProfiles();
        const activeProfile = getActiveProfile();
        
        if (opts.json) {
          output({
            activeProfile,
            profiles: profiles.map(p => p.metadata),
          }, { json: true });
        } else {
          if (profiles.length === 0) {
            console.log('No profiles found. Create one with: fluxra profile create <name>');
            return;
          }
          
          const headers = ['Name', 'Agent ID', 'Environment', 'Created', 'Active'];
          const rows = profiles.map(p => [
            p.name,
            p.metadata.agentId || '<not set>',
            p.metadata.environment,
            new Date(p.metadata.createdAt).toLocaleDateString(),
            p.name === activeProfile ? '●' : '',
          ]);
          
          console.log(renderTable(headers, rows));
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  profile
    .command('use')
    .description('Switch to a profile')
    .argument('<name>', 'Profile name')
    .action((name) => {
      try {
        useProfile(name);
        console.log(`✓ Switched to profile '${name}'`);
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  profile
    .command('show')
    .description('Show current profile details')
    .option('--json', 'Output in JSON format')
    .action((opts) => {
      try {
        const activeProfile = getActiveProfile();
        if (!activeProfile) {
          console.error('Error: No active profile. Use "fluxra profile use <name>" or create a new profile.');
          process.exit(1);
        }
        
        const info = showProfile(activeProfile);
        
        if (opts.json) {
          output({
            activeProfile,
            metadata: info.metadata,
            hasSecrets: info.hasSecrets,
          }, { json: true });
        } else {
          console.log(`Profile: ${activeProfile}`);
          console.log(`  Agent ID:     ${info.metadata.agentId || '<not set>'}`);
          console.log(`  Environment:  ${info.metadata.environment}`);
          console.log(`  Base URL:     ${info.metadata.baseUrl || '<default>'}`);
          console.log(`  Created:      ${new Date(info.metadata.createdAt).toLocaleString()}`);
          console.log(`  Updated:      ${new Date(info.metadata.updatedAt).toLocaleString()}`);
          console.log(`  Has Secrets:  ${info.hasSecrets ? 'Yes' : 'No'}`);
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
