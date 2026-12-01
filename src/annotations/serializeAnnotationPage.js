/**
 * serializeAnnotationPage.js
 *
 * Wraps a list of annotation records in a W3C AnnotationPage and
 * triggers a JSON-LD file download in the browser.
 *
 * AnnotationPage spec: https://www.w3.org/TR/annotation-model/#annotation-page
 */

import { record_to_annotation } from './createAnnotation.js';
import { ANNOTATION_ID_BASE_URL } from '../config.js';

const W3C_CONTEXT = 'http://www.w3.org/ns/anno.jsonld';

/**
 * Build a W3C AnnotationPage from an array of annotation records.
 *
 * @param {object[]} records       Annotation records (from App state)
 * @param {string}   canvas_id     IIIF Canvas URI — used as the page id base
 * @param {string}   [manifest_id] IIIF Manifest URI — stored as partOf
 * @returns {object}               AnnotationPage JSON-LD object
 */
export function build_annotation_page(records, canvas_id, manifest_id) {
  const items = records
    .filter((r) => !r.deleted)
    .map(record_to_annotation);

  // Derive a stable page id from the canvas id
  const page_id = `${ANNOTATION_ID_BASE_URL}/pages/${encode_id_segment(canvas_id)}`;

  const page = {
    '@context': W3C_CONTEXT,
    id: page_id,
    type: 'AnnotationPage',
    items,
  };

  if (manifest_id) {
    page.partOf = [{ id: manifest_id, type: 'Manifest' }];
  }

  return page;
}

/**
 * Trigger a browser download of an AnnotationPage JSON-LD file.
 *
 * @param {object[]} records
 * @param {string}   canvas_id
 * @param {string}   [manifest_id]
 * @param {string}   [filename_hint]  Used to derive the download filename
 */
export function download_annotation_page(records, canvas_id, manifest_id, filename_hint) {
  const page = build_annotation_page(records, canvas_id, manifest_id);
  const json = JSON.stringify(page, null, 2);
  const blob = new Blob([json], { type: 'application/ld+json;charset=utf-8' });
  const url  = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = safe_filename(filename_hint ?? canvas_id) + '-annotations.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Encode a URI as a short safe path segment for use in a generated page id.
 */
function encode_id_segment(uri) {
  // Take the last non-empty path segment, fall back to a full encode
  try {
    const path = new URL(uri).pathname;
    const segment = path.split('/').filter(Boolean).pop() ?? '';
    if (segment) return encodeURIComponent(segment);
  } catch {
    // not a URL — fall through
  }
  return encodeURIComponent(uri).slice(0, 64);
}

/**
 * Convert a label or URI into a safe, human-readable filename stem.
 * Strips unsafe characters and truncates to 80 chars.
 */
export function safe_filename(label) {
  return (label ?? 'annotations')
    .replace(/https?:\/\/[^/]+/i, '') // strip origin
    .replace(/[^a-z0-9]+/gi, '-')     // non-alphanumeric → dash
    .replace(/^-+|-+$/g, '')          // trim leading/trailing dashes
    .toLowerCase()
    .slice(0, 80) || 'annotations';
}
