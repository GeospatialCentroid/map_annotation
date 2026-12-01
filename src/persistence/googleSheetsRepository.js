/**
 * googleSheetsRepository.js
 *
 * Persistence adapter for Google Sheets.
 *
 * Sheet schema (3 columns):
 *   id             — manifest URL (human-readable grouping key)
 *   annotation_id  — stable annotation UUID URI (upsert key)
 *   annotation     — full annotation record JSON
 *
 * Write path  — POST JSON to the Apps Script web app (ANNOTATION_API_URL).
 * Read path   — Fetch the published CSV (GOOGLE_SHEETS_CSV_URL).
 *
 * POST body sent to Apps Script:
 *   {
 *     id:            string  — manifest URL
 *     annotation_id: string  — annotation UUID URI (upsert key)
 *     annotationText: string — full record JSON (stringified)
 *     action?:       'delete'
 *   }
 *
 * Apps Script response:
 *   { status: 'success', action: 'created'|'updated'|'deleted', id: string }
 *   { status: 'error',   message: string }
 */

import {
  ANNOTATION_API_URL,
  GOOGLE_SHEETS_CSV_URL,
  has_write_endpoint,
  has_read_endpoint,
} from '../config.js';

// ─── Write ────────────────────────────────────────────────────────────────────

/**
 * Save (create or update) one annotation record.
 * The Apps Script upserts on annotation_id, not id.
 *
 * @param {object} annotation  Full annotation record
 * @returns {Promise<{ status: string, action: string, id: string }>}
 */
export async function save_annotation(annotation) {
  if (!has_write_endpoint()) {
    throw new Error(
      'No write endpoint configured. Set VITE_ANNOTATION_API_URL in .env.local.'
    );
  }

  const response = await fetch(ANNOTATION_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      id:             annotation.manifest_url ?? annotation.canvas_id,
      annotation_id:  annotation.id,
      annotationText: JSON.stringify(annotation),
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
 * Delete (tombstone) one annotation.
 *
 * @param {string} annotation_id  The annotation UUID URI
 * @param {string} manifest_url   The manifest URL (goes in the id column)
 */
export async function delete_annotation(annotation_id, manifest_url) {
  if (!has_write_endpoint()) {
    throw new Error('No write endpoint configured.');
  }

  const response = await fetch(ANNOTATION_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      id:             manifest_url ?? '',
      annotation_id:  annotation_id,
      annotationText: '',
      action:         'delete',
    }),
  });

  if (!response.ok) {
    throw new Error(`Annotation delete failed: HTTP ${response.status}`);
  }

  const result = await response.json();
  if (result.status !== 'success') {
    throw new Error(result.message ?? 'Unknown error from delete endpoint');
  }
  return result;
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/**
 * Fetch all rows from the published CSV and parse them into annotation records.
 * @returns {Promise<object[]>}
 */
export async function load_all_annotations() {
  if (!has_read_endpoint()) {
    return [];
  }

  const response = await fetch(GOOGLE_SHEETS_CSV_URL);
  if (!response.ok) {
    throw new Error(`Failed to load annotations CSV: HTTP ${response.status}`);
  }

  const text = await response.text();
  return parse_csv_annotations(text);
}

// ─── CSV parsing ──────────────────────────────────────────────────────────────

/**
 * Parse a raw CSV string into annotation records.
 *
 * Expected columns: id, annotation_id, annotation
 * Also accepts legacy 2-column format: id, annotation (annotation_id absent).
 *
 * @param {string} csv_text
 * @returns {object[]}
 */
export function parse_csv_annotations(csv_text) {
  const lines = csv_text.trim().split('\n');
  if (lines.length < 2) return [];

  const headers        = parse_csv_row(lines[0]).map((h) => h.trim().toLowerCase());
  const id_col         = headers.indexOf('id');
  const annotation_col = headers.indexOf('annotation');
  const deleted_col    = headers.indexOf('deleted');

  if (id_col === -1 || annotation_col === -1) {
    console.warn('[googleSheetsRepository] CSV is missing expected columns (id, annotation).');
    return [];
  }

  const records = [];

  for (let i = 1; i < lines.length; i++) {
    const row = parse_csv_row(lines[i]);
    if (row.length === 0 || !row[id_col]) continue;

    // Skip tombstoned rows
    if (deleted_col !== -1 && row[deleted_col]?.toLowerCase() === 'true') continue;

    const raw_json = row[annotation_col] ?? '';
    if (!raw_json) continue;

    try {
      const record = JSON.parse(raw_json);
      records.push(record);
    } catch (err) {
      console.warn(`[googleSheetsRepository] Skipping row ${i + 1} — not valid JSON:`, err.message);
    }
  }

  return records;
}

// ─── CSV row parser ───────────────────────────────────────────────────────────

/**
 * Minimal RFC 4180 CSV row parser.
 * Handles quoted fields with embedded commas and escaped quotes ("").
 * @param {string} line
 * @returns {string[]}
 */
function parse_csv_row(line) {
  const result = [];
  let field = '';
  let in_quotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (in_quotes) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        in_quotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        in_quotes = true;
      } else if (ch === ',') {
        result.push(field);
        field = '';
      } else {
        field += ch;
      }
    }
  }
  result.push(field);
  return result;
}
