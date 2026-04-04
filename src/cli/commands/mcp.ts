#!/usr/bin/env node

/**
 * MCP Server for Fluxra CLI
 * Allows agents to discover and use Fluxra tools via the Model Context Protocol
 */

import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

interface MCPToolCallResult {
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}

function loadSchema(): any {
  const schemaPath = path.join(__dirname, '../../..', 'tool-schema.json');
  if (!fs.existsSync(schemaPath)) {
    throw new Error('tool-schema.json not found');
  }
  return JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
}

function convertToMCPTool(tool: any): ToolDefinition {
  const properties: Record<string, any> = {};
  const required: string[] = [];

  // Add global options
  const globalOpts = {
    profile: { type: 'string', description: 'Override active profile' },
  };

  // Add command-specific parameters
  if (tool.parameters?.properties) {
    for (const [key, val] of Object.entries(tool.parameters.properties)) {
      const param = val as any;
      const propName = key === 'mention' || key === 'member' ? key : key;
      properties[propName] = {
        type: param.type || 'string',
        description: param.description || '',
      };
      if (param.enum) {
        properties[propName].enum = param.enum;
      }
      if (param.items) {
        properties[propName].items = param.items;
      }
    }
  }

  // Add global options to properties
  for (const [key, desc] of Object.entries(globalOpts)) {
    properties[key] = desc;
  }

  // Build required list
  if (tool.parameters?.required) {
    required.push(...tool.parameters.required);
  }

  return {
    name: tool.name.replace(/\./g, '_'),
    description: tool.description,
    inputSchema: {
      type: 'object',
      properties,
      required,
    },
  };
}

function buildCLIArgs(tool: any, params: Record<string, any>): string[] {
  const args: string[] = [];
  const commandParts = tool.command.split(' ').filter((p: string) => !p.startsWith('<') && !p.startsWith('[') && !p.startsWith('--'));
  
  // Extract subcommand parts (skip 'fluxra')
  const subcommands = commandParts.slice(1);
  args.push(...subcommands);

  // Add positional parameters
  if (tool.parameters?.properties) {
    for (const [key, val] of Object.entries(tool.parameters.properties)) {
      const param = val as any;
      if (param.position !== undefined && params[key]) {
        args.push(String(params[key]));
      }
    }
  }

  // Add flag parameters
  for (const [key, val] of Object.entries(tool.parameters?.properties || {})) {
    const param = val as any;
    if (param.flag && params[key] !== undefined) {
      if (param.type === 'boolean' && params[key] === true) {
        args.push(param.flag);
      } else if (param.type !== 'boolean') {
        if (Array.isArray(params[key])) {
          for (const v of params[key]) {
            args.push(param.flag, String(v));
          }
        } else {
          args.push(param.flag, String(params[key]));
        }
      }
    }
  }

  // Add global options
  if (params.profile) {
    args.push('--profile', String(params.profile));
  }

  return args;
}

function runCLICommand(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const fluxraPath = path.join(__dirname, '..', 'fluxra.ts');
    const child = spawn('npx', ['tsx', fluxraPath, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0' },
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => { stdout += data.toString(); });
    child.stderr.on('data', (data) => { stderr += data.toString(); });

    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout.trim());
      } else {
        // Check if there's useful output in stderr
        const errorMsg = stderr.trim() || stdout.trim() || `Command failed with exit code ${code}`;
        reject(new Error(errorMsg));
      }
    });

    child.on('error', reject);
  });
}

export function registerMCPCommand(program: Command): void {
  const mcp = program.command('mcp');
  mcp.description('MCP Server operations');

  mcp
    .command('list-tools')
    .description('List all available MCP tools (JSON)')
    .action(() => {
      try {
        const schema = loadSchema();
        const tools = schema.commands.map(convertToMCPTool);
        console.log(JSON.stringify(tools, null, 2));
      } catch (error) {
        console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
        process.exit(1);
      }
    });

  mcp
    .command('call')
    .description('Call an MCP tool')
    .requiredOption('--name <name>', 'Tool name')
    .option('--args <json>', 'Tool arguments as JSON', '{}')
    .action(async (opts) => {
      try {
        const schema = loadSchema();
        const toolName = opts.name.replace(/_/g, '.');
        const tool = schema.commands.find((t: any) => t.name === toolName);

        if (!tool) {
          console.error(JSON.stringify({
            content: [{ type: 'text', text: `Unknown tool: ${opts.name}` }],
            isError: true,
          }));
          process.exit(1);
        }

        const args = JSON.parse(opts.args);
        const cliArgs = buildCLIArgs(tool, args);

        const result = await runCLICommand(cliArgs);
        console.log(JSON.stringify({
          content: [{ type: 'text', text: result }],
        }));
      } catch (error) {
        console.log(JSON.stringify({
          content: [{ type: 'text', text: `Error: ${error instanceof Error ? error.message : String(error)}` }],
          isError: true,
        }));
      }
    });

  mcp
    .command('serve')
    .description('Start MCP server (stdio transport)')
    .action(async () => {
      console.error('Fluxra MCP Server starting...');
      console.error('Send JSON-RPC requests to stdin:');
      console.error(JSON.stringify({ method: 'tools/list', id: 1 }, null, 2));

      const schema = loadSchema();
      const tools = schema.commands.map(convertToMCPTool);

      // Simple stdio-based MCP server
      process.stdin.setEncoding('utf-8');
      process.stdin.on('data', async (data) => {
        try {
          const request = JSON.parse(data.toString());

          if (request.method === 'tools/list') {
            const response = {
              jsonrpc: '2.0',
              id: request.id,
              result: { tools },
            };
            process.stdout.write(JSON.stringify(response) + '\n');
          } else if (request.method === 'tools/call') {
            const { name, arguments: toolArgs } = request.params;
            const toolNameDotted = name.replace(/_/g, '.');
            const tool = schema.commands.find((t: any) => t.name === toolNameDotted);

            if (!tool) {
              process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                error: { code: -32601, message: `Unknown tool: ${name}` },
              }) + '\n');
              return;
            }

            try {
              const cliArgs = buildCLIArgs(tool, toolArgs);
              const result = await runCLICommand(cliArgs);
              process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                result: { content: [{ type: 'text', text: result }] },
              }) + '\n');
            } catch (error) {
              process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: request.id,
                result: {
                  content: [{ type: 'text', text: `Error: ${error instanceof Error ? error.message : String(error)}` }],
                  isError: true,
                },
              }) + '\n');
            }
          } else if (request.method === 'initialize') {
            process.stdout.write(JSON.stringify({
              jsonrpc: '2.0',
              id: request.id,
              result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: {} },
                serverInfo: { name: 'fluxra-cli', version: schema.version },
              },
            }) + '\n');
          } else {
            process.stdout.write(JSON.stringify({
              jsonrpc: '2.0',
              id: request.id,
              error: { code: -32601, message: `Unknown method: ${request.method}` },
            }) + '\n');
          }
        } catch (error) {
          process.stderr.write(`Error processing request: ${error instanceof Error ? error.message : String(error)}\n`);
        }
      });

      console.error('Server ready. Waiting for requests...');
    });
}
