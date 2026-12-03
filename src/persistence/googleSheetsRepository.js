/**
 * googleSheetsRepository.js
 *
 * Persistence adapter for Google Sheets.
 *
 * Sheet schema (3 columns):
 *   id          — manifest URL (the row key, one row per manifest)
 *   date_time   — ISO 8601 timestamp of the last save
 *   annotation  — JSON array of all annotation records for this manifest
 *
 * Write path  — POST to the Apps Script web app.
 * Read path   — Fetch the published CSV.
 */

import {
  ANNOTATION_API_URL,
  GOOGLE_SHEETS_CSV_URL,
  has_write_endpoint,
  has_read_endpoint,
} from '../config.js';

// ─── Write ────────────────────────────────────────────────────────────────────

/**
 * Save the complete annotations array for a manifest.
 * Replaces the entire row for this manifest URL.
 *
 * @param {string}   manifest_url   The manifest URL (row key)
 * @param {object[]} annotations    All annotation records for this manifest
 */
export async function save_annotations(manifest_url, annotations) {
  if (!has_write_endpoint()) {
    throw new Error(
      'No write endpoint configured. Set VITE_ANNOTATION_API_URL in .env.local.'
    );
  }

  const response = await fetch(ANNOTATION_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      id:             manifest_url,
      date_time:      new Date().toISOString(),
      annotationText: JSON.stringify(annotations),
    }),
  });

  if (!response.ok) {
    throw new Error(`Annotation save failed: HTTP ${response.status}`);
  }

  const result = await response.json();
  if (result.status !== 'success') {
    throw new Error(result.message ?? 'Unknown error from save endpoint');
  }
  return result;
}

/**
 * Delete the entire row for a manifest (removes all its annotations).
 *
 * @param {string} manifest_url
 */
export async function delete_manifest_row(manifest_url) {
  if (!has_write_endpoint()) {
    throw new Error('No write endpoint configured.');
  }

  const response = await fetch(ANNOTATION_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      id:        manifest_url,
      date_time: new Date().toISOString(),
      action:    'delete',
    }),
  });

  if (!response.ok) {
    throw new Error(`Delete failed: HTTP ${response.status}`);
  }

  const result = await response.json();
  if (result.status !== 'success') {
    throw new Error(result.message ?? 'Unknown error from delete endpoint');
  }
  return result;
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/**
 * Load annotation records for a specific manifest URL from the CSV.
 * Returns an empty array if the manifest has no row or the read
 * endpoint is not configured.
 *
 * @param {string} manifest_url
 * @returns {Promise<object[]>}
 */
export async function load_annotations_for_manifest(manifest_url) {
  if (!has_read_endpoint()) return [];

  const response = await fetch(GOOGLE_SHEETS_CSV_URL);
  if (!response.ok) {
    throw new Error(`Failed to load annotations CSV: HTTP ${response.status}`);
  }

  const text = await response.text();
  return parse_manifest_annotations(text, manifest_url);
}

// ─── CSV parsing ──────────────────────────────────────────────────────────────

/**
 * Parse the CSV and return the annotation array for a given manifest URL.
 * The annotation column contains a JSON array of records.
 *
 * @param {string} csv_text
 * @param {string} manifest_url
 * @returns {object[]}
 */
export function parse_manifest_annotations(csv_text, manifest_url) {
  const lines = csv_text.trim().split('\n');
  if (lines.length < 2) return [];

  const headers        = parse_csv_row(lines[0]).map((h) => h.trim().toLowerCase());
  const id_col         = headers.indexOf('id');
  const annotation_col = headers.indexOf('annotation');

  if (id_col === -1 || annotation_col === -1) {
    console.warn('[googleSheetsRepository] CSV missing expected columns (id, annotation).');
    return [];
  }

  for (let i = 1; i < lines.length; i++) {
    const row = parse_csv_row(lines[i]);
    if (!row[id_col]) continue;

    if (row[id_col].trim() !== manifest_url) continue;

    const raw = row[annotation_col] ?? '';
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.warn('[googleSheetsRepository] Could not parse annotation array:', err.message);
      return [];
    }
  }

  return []; // no row found for this manifest
}

// ─── CSV row parser ───────────────────────────────────────────────────────────

function parse_csv_row(line) {
  const result = [];
  let field = '';
  let in_quotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (in_quotes) {
      if (ch === '"' && line[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') { in_quotes = false; }
      else { field += ch; }
    } else {
      if (ch === '"') { in_quotes = true; }
      else if (ch === ',') { result.push(field); field = ''; }
      else { field += ch; }
    }
  }
  result.push(field);
  return result;
}
