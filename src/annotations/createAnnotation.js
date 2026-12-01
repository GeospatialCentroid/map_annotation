/**
 * createAnnotation.js
 *
 * Converts an internal annotation record into a valid W3C Web Annotation
 * JSON-LD object ready for export or persistence.
 *
 * W3C Web Annotation Data Model: https://www.w3.org/TR/annotation-model/
 *
 * Output shape
 * ────────────
 * {
 *   "@context": "http://www.w3.org/ns/anno.jsonld",
 *   "id": "https://example.org/annotations/{uuid}",
 *   "type": "Annotation",
 *   "motivation": "supplementing",
 *   "created": "…",
 *   "modified": "…",
 *   "body": [ TextualBody … ],
 *   "target": {
 *     "type": "SpecificResource",
 *     "source": "{canvas_id}",
 *     "selector": {
 *       "type": "SvgSelector",
 *       "value": "<svg …>…</svg>"
 *     }
 *   }
 * }
 *
 * Body rules
 * ──────────
 * - transcription → purpose "transcribing",  format "text/plain"
 * - description   → purpose "describing",    format "text/html"
 * - category      → purpose "classifying",   format "text/plain"  (if set)
 * - tags          → one body per tag,         purpose "tagging"   (if set)
 * - ref_url       → purpose "linking"         format "text/plain" (if set)
 *
 * An annotation with no body fields is still valid — the body array will
 * be empty. The caller decides whether to allow geometry-only annotations.
 */

const W3C_CONTEXT = 'http://www.w3.org/ns/anno.jsonld';

/**
 * Build a TextualBody object.
 * @param {string} value
 * @param {string} purpose
 * @param {string} format   MIME type
 * @param {string} [language]
 */
function textual_body(value, purpose, format, language = 'en') {
  const body = {
    type: 'TextualBody',
    purpose,
    value,
    format,
  };
  if (language) body.language = language;
  return body;
}

/**
 * Convert an internal annotation record to a W3C Annotation object.
 *
 * @param {object} record   An annotation record from annotationStore / App state
 * @returns {object}        W3C Annotation JSON-LD object (plain JS, not stringified)
 */
export function record_to_annotation(record) {
  const bodies = [];

  // Transcription — plain text copied from the map
  if (record.transcription?.trim()) {
    bodies.push(
      textual_body(record.transcription.trim(), 'transcribing', 'text/plain')
    );
  }

  // Description — rich HTML from the editor, stripped to plain text for storage
  if (record.description?.trim() && record.description.trim() !== '<p></p>') {
    const raw = record.description.trim();
    // Strip all HTML tags to produce a clean plain-text value for the body
    const plain = raw
      .replace(/<\/p>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li>/gi, '• ')
      .replace(/<\/li>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (plain) {
      // Store both: plain text for readability, HTML for fidelity
      bodies.push(textual_body(plain, 'describing', 'text/plain'));
      bodies.push(textual_body(raw,   'describing', 'text/html'));
    }
  }

  // Category / purpose classification
  if (record.category?.trim()) {
    bodies.push(
      textual_body(record.category.trim(), 'classifying', 'text/plain')
    );
  }

  // Tags — split on comma, one body per tag
  if (record.tags?.trim()) {
    const tags = record.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    for (const tag of tags) {
      bodies.push(textual_body(tag, 'tagging', 'text/plain'));
    }
  }

  // Reference URL
  if (record.ref_url?.trim()) {
    bodies.push(
      textual_body(record.ref_url.trim(), 'linking', 'text/plain')
    );
  }

  return {
    '@context': W3C_CONTEXT,
    id: record.id,
    type: 'Annotation',
    motivation: 'supplementing',
    created: record.created,
    modified: record.modified,
    body: bodies,
    target: {
      type: 'SpecificResource',
      source: record.canvas_id,
      selector: {
        type: 'SvgSelector',
        value: record.svg_selector,
      },
    },
  };
}
