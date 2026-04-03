/**
 * Output helpers for the fluxra CLI
 * Support both plain-text and JSON output modes
 */

export function renderTable(headers: string[], rows: string[][]): string {
  if (rows.length === 0) {
    return 'No data found.';
  }

  const columnWidths = headers.map((header, i) =>
    Math.max(header.length, ...rows.map(row => row[i]?.length || 0))
  );

  const pad = (text: string, width: number) => text.padEnd(width, ' ');

  const headerRow = `  ${headers.map((h, i) => pad(h, columnWidths[i])).join('  ')}`;
  const separator = `  ${columnWidths.map(w => '─'.repeat(w)).join('  ')}`;
  const dataRows = rows.map(row =>
    `  ${row.map((cell, i) => pad(cell, columnWidths[i])).join('  ')}`
  );

  return [headerRow, separator, ...dataRows].join('\n');
}

export function renderJSON(data: unknown, statusCode = 0): string {
  if (statusCode !== 0) {
    return JSON.stringify({
      error: {
        code: 'COMMAND_ERROR',
        message: typeof data === 'string' ? data : 'Command failed',
        retryable: false,
      }
    }, null, 2);
  }
  return JSON.stringify(data, null, 2);
}

export function renderError(message: string, code = 'GENERAL_ERROR', retryable = false): string {
  return JSON.stringify({
    error: { code, message, retryable }
  }, null, 2);
}

export function output(data: unknown, options: { json?: boolean } = {}): void {
  if (options.json) {
    console.log(renderJSON(data));
  } else if (typeof data === 'string') {
    console.log(data);
  } else if (Array.isArray(data)) {
    console.log(renderJSON(data));
  } else {
    console.log(renderJSON(data));
  }
}

export function outputError(message: string, options: { json?: boolean } = {}): void {
  if (options.json) {
    console.error(renderError(message));
  } else {
    console.error(`Error: ${message}`);
  }
}
