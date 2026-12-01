// Jest mock for src/config.js
// Replaces Vite's import.meta.env reads with predictable test values.

export const ANNOTATION_API_URL = 'https://example.org/api';
export const GOOGLE_SHEETS_CSV_URL = 'https://example.org/csv';
export const ANNOTATION_ID_BASE_URL = 'https://example.org/annotations';
export const has_write_endpoint = () => true;
export const has_read_endpoint = () => true;
