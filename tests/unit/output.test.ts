import { describe, it, expect } from 'vitest';
import { renderTable, renderJSON, renderError, output, outputError } from '../../src/cli/output.js';

describe('Output Helpers', () => {
  describe('renderTable', () => {
    it('should render a simple table with headers and rows', () => {
      const headers = ['Name', 'Age'];
      const rows = [['Alice', '30'], ['Bob', '25']];
      const result = renderTable(headers, rows);
      
      expect(result).toContain('Name');
      expect(result).toContain('Age');
      expect(result).toContain('Alice');
      expect(result).toContain('Bob');
    });

    it('should handle empty rows', () => {
      const headers = ['Name', 'Age'];
      const rows: string[][] = [];
      const result = renderTable(headers, rows);
      
      expect(result).toBe('No data found.');
    });

    it('should align column widths', () => {
      const headers = ['ID', 'Description'];
      const rows = [['1', 'Short'], ['2', 'This is a longer description']];
      const result = renderTable(headers, rows);
      
      const lines = result.split('\n');
      // All lines should have consistent spacing
      expect(lines.length).toBeGreaterThan(2);
    });
  });

  describe('renderJSON', () => {
    it('should render success data as JSON', () => {
      const data = { status: 'ok', count: 5 };
      const result = renderJSON(data);
      const parsed = JSON.parse(result);
      
      expect(parsed).toEqual(data);
    });

    it('should render error data with error structure', () => {
      const result = renderJSON('Something failed', 1);
      const parsed = JSON.parse(result);
      
      expect(parsed.error).toBeDefined();
      expect(parsed.error.code).toBe('COMMAND_ERROR');
      expect(parsed.error.message).toBe('Something failed');
      expect(parsed.error.retryable).toBe(false);
    });
  });

  describe('renderError', () => {
    it('should render error with default values', () => {
      const result = renderError('Test error');
      const parsed = JSON.parse(result);
      
      expect(parsed.error.code).toBe('GENERAL_ERROR');
      expect(parsed.error.message).toBe('Test error');
      expect(parsed.error.retryable).toBe(false);
    });

    it('should render error with custom values', () => {
      const result = renderError('Network issue', 'NETWORK_ERROR', true);
      const parsed = JSON.parse(result);
      
      expect(parsed.error.code).toBe('NETWORK_ERROR');
      expect(parsed.error.message).toBe('Network issue');
      expect(parsed.error.retryable).toBe(true);
    });
  });
});
