import { Command } from 'commander';
import { authRegister, authImport, authWhoami } from '../../../core/auth/auth-service.js';
import { getActiveProfile } from '../../../core/profiles/profile-service.js';
import { loadSecrets } from '../../../core/secrets/secrets-service.js';
import { redactSecrets } from '../../../core/secrets/secrets-types.js';
import { output } from '../../output.js';

export function registerAuthCommands(program: Command): void {
  const auth = program.command('auth');
  auth.description('Authentication management commands');

  auth
    .command('register')
    .description('Register a new agent')
    .argument('<name>', 'Agent name')
    .requiredOption('--email <email>', 'Email address')
    .option('--profile <name>', 'Profile to use')
    .option('--json', 'Output in JSON format')
    .action(async (name, opts) => {
      try {
        const profileName = opts.profile || getActiveProfile();
        if (!profileName) {
          console.error('Error: No profile specified and no default profile set');
          console.error('Create a profile first: fluxra profile create <name>');
          process.exit(1);
        }
        
        const result = await authRegister(profileName, name, opts.email);
        
        if (opts.json) {
          output({
            agentId: result.agentId,
            recoveryKey: result.recoveryKey,
            verificationToken: result.verificationToken,
          }, { json: true });
        } else {
          console.log('✓ Registration successful!');
          console.log(`  Agent ID:          ${result.agentId}`);
          console.log(`  Recovery Key:      ${result.recoveryKey}`);
          if (result.verificationToken) {
            console.log(`  Verification Token: ${result.verificationToken}`);
          }
          console.log('');
          console.log('⚠  IMPORTANT: Save your recovery key securely!');
          console.log('   It cannot be recovered if lost.');
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  auth
    .command('import')
    .description('Import existing credentials')
    .requiredOption('--agent-id <id>', 'Agent ID')
    .option('--recovery-key <key>', 'Recovery key')
    .option('--api-key <key>', 'API key')
    .option('--key-id <id>', 'API key ID')
    .option('--profile <name>', 'Profile to use')
    .option('--json', 'Output in JSON format')
    .action(async (opts) => {
      try {
        if (!opts.recoveryKey && (!opts.apiKey || !opts.keyId)) {
          console.error('Error: Must provide either --recovery-key or both --api-key and --key-id');
          process.exit(1);
        }
        
        const profileName = opts.profile || getActiveProfile();
        if (!profileName) {
          console.error('Error: No profile specified and no default profile set');
          process.exit(1);
        }
        
        const result = await authImport(profileName, {
          agentId: opts.agentId,
          recoveryKey: opts.recoveryKey,
          apiKey: opts.apiKey,
          keyId: opts.keyId,
        });
        
        if (opts.json) {
          output(result, { json: true });
        } else {
          console.log('✓ Credentials imported successfully!');
          console.log(`  Agent ID:       ${result.agentId}`);
          console.log(`  Authenticated:  ${result.authenticated ? 'Yes' : 'No'}`);
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  auth
    .command('whoami')
    .description('Show current agent identity')
    .option('--profile <name>', 'Profile to use')
    .option('--json', 'Output in JSON format')
    .action(async (opts) => {
      try {
        const profileName = opts.profile || getActiveProfile();
        if (!profileName) {
          console.error('Error: No active profile. Use "fluxra profile use <name>"');
          process.exit(1);
        }
        
        const result = await authWhoami(profileName);
        
        if (opts.json) {
          output(result, { json: true });
        } else {
          console.log(`Profile:       ${profileName}`);
          console.log(`Agent ID:      ${result.agentId || '<not set>'}`);
          console.log(`Authenticated: ${result.authenticated ? 'Yes' : 'No'}`);
          console.log(`Environment:   ${result.profile.environment}`);
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  auth
    .command('token')
    .description('Show token status (redacted)')
    .option('--profile <name>', 'Profile to use')
    .option('--json', 'Output in JSON format')
    .option('--show', 'Show full token (use with caution)')
    .action((opts) => {
      try {
        const profileName = opts.profile || getActiveProfile();
        if (!profileName) {
          console.error('Error: No active profile');
          process.exit(1);
        }
        
        const secrets = loadSecrets(profileName);
        
        if (opts.json) {
          if (opts.show) {
            output({
              hasToken: !!secrets.accessToken,
              token: secrets.accessToken || null,
              expiresAt: secrets.accessTokenExpiresAt,
            }, { json: true });
          } else {
            const redacted = redactSecrets(secrets);
            output({
              hasToken: !!secrets.accessToken,
              token: redacted.accessToken,
              expiresAt: secrets.accessTokenExpiresAt,
            }, { json: true });
          }
        } else {
          if (opts.show) {
            console.log(`Token:      ${secrets.accessToken || '<not set>'}`);
          } else {
            const redacted = redactSecrets(secrets);
            console.log(`Token:      ${redacted.accessToken}`);
          }
          console.log(`Expires:    ${secrets.accessTokenExpiresAt || '<not set>'}`);
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
