/**
 * config.js
 *
 * Single source of truth for all runtime configuration values.
 * Values are read from Vite environment variables, which must be prefixed
 * with VITE_ to be exposed to browser code.
 *
 * To configure locally:
 *   1. Copy .env.example to .env.local
 *   2. Fill in the values in .env.local
 *   .env.local is gitignored and will never be committed.
 *
 * To configure in production:
 *   Set the VITE_ variables in your hosting environment before building.
 */

// ─── Persistence ──────────────────────────────────────────────────────────────

/**
 * Google Apps Script web app URL.
 * Used to POST (create/update) and DELETE annotation records.
 * Must be a deployed Apps Script exec URL ending in /exec.
 */
export const ANNOTATION_API_URL =
  import.meta.env.VITE_ANNOTATION_API_URL ?? '';

/**
 * Published Google Sheets CSV URL (read-only).
 * Used to load existing annotations when a canvas is opened.
 * Must be a Sheets publish URL with output=csv.
 */
export const GOOGLE_SHEETS_CSV_URL =
  import.meta.env.VITE_GOOGLE_SHEETS_CSV_URL ?? '';

// ─── Annotation identity ──────────────────────────────────────────────────────

/**
 * Base URL used when minting stable annotation IDs.
 * Annotation IDs take the form: {ANNOTATION_ID_BASE_URL}/{uuid}
 */
export const ANNOTATION_ID_BASE_URL =
  import.meta.env.VITE_ANNOTATION_ID_BASE_URL ?? 'https://example.org/annotations';

// ─── Derived helpers ──────────────────────────────────────────────────────────

/**
 * Returns true if a write endpoint is configured.
 * When false the app runs in local/demo mode and warns the user.
 */
export function has_write_endpoint() {
  return Boolean(ANNOTATION_API_URL);
}

/**
 * Returns true if a CSV read endpoint is configured.
 */
export function has_read_endpoint() {
  return Boolean(GOOGLE_SHEETS_CSV_URL);
}
