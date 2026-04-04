#!/usr/bin/env node

/**
 * Schema command - outputs tool-schema.json for machine-readable tool discovery
 */

import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function registerSchemaCommand(program: Command): void {
  program
    .command('schema')
    .description('Output machine-readable tool schema for agent discovery')
    .option('--json', 'Output in JSON format (default)', true)
    .action((opts) => {
      try {
        const schemaPath = path.join(__dirname, '../../..', 'tool-schema.json');
        if (!fs.existsSync(schemaPath)) {
          console.error('Error: tool-schema.json not found');
          process.exit(1);
        }

        const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));

        if (opts.json !== false) {
          console.log(JSON.stringify(schema, null, 2));
        }
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });
}
