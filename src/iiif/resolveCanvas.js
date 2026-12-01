/**
 * resolveCanvas.js
 *
 * Extracts the list of canvases from a parsed manifest (raw JSON) and
 * returns them as normalised canvas_info objects.
 *
 * canvas_info shape:
 *   {
 *     id: string,          // Canvas URI
 *     label: string,       // Human-readable label
 *     width: number,       // Original canvas width in pixels
 *     height: number,      // Original canvas height in pixels
 *     raw_canvas: object   // Original canvas object (for service extraction)
 *   }
 *
 * Canvases missing both width and height are skipped with a console warning.
 */

import { extract_label } from './parseManifest.js';
import { parse_error } from '../utils/errors.js';

/**
 * Normalises a single raw canvas object into a canvas_info object.
 * Returns null if the canvas is missing required dimensions.
 */
function normalise_canvas(raw_canvas) {
  const id = raw_canvas.id ?? raw_canvas['@id'] ?? '';
  const label = extract_label(raw_canvas.label);
  const width = raw_canvas.width ?? null;
  const height = raw_canvas.height ?? null;

  if (!width || !height) {
    console.warn(
      `[resolveCanvas] Canvas "${id || '(no id)'}" is missing width or height dimensions. ` +
        'It will not be available for display.'
    );
    return null;
  }

  return { id, label, width, height, raw_canvas };
}

/**
 * Extracts the raw canvas array from a manifest regardless of API version.
 */
function raw_canvases(raw_manifest, api_version) {
  if (api_version === 3) {
    return raw_manifest.items ?? [];
  }

  // v2: Sequence → Canvases
  const sequences = raw_manifest.sequences ?? [];
  if (sequences.length > 0) {
    return sequences[0].canvases ?? [];
  }

  // Some v2 manifests embed canvases directly (non-standard but seen in the wild)
  return raw_manifest.canvases ?? [];
}

/**
 * Returns the list of usable canvases from a parsed manifest.
 *
 * @param {{ raw: object, api_version: 2|3 }} parsed  Output of parse_manifest()
 * @returns {canvas_info[]}                            May be empty if no canvas has dimensions
 * @throws  parse_error                                If the manifest has no canvas list at all
 */
export function resolve_canvases(parsed) {
  const { raw, api_version } = parsed;
  const raw_list = raw_canvases(raw, api_version);

  if (!Array.isArray(raw_list)) {
    throw new parse_error(
      'The manifest does not contain a recognisable canvas list. ' +
        'Make sure the URL points to a IIIF Presentation Manifest, not a Collection.'
    );
  }

  const canvases = raw_list.map(normalise_canvas).filter(Boolean);
  return canvases;
}

/**
 * Selects the first usable canvas and returns both it and the full list.
 *
 * @param {{ raw: object, api_version: 2|3 }} parsed
 * @returns {{ selected_canvas: canvas_info, all_canvases: canvas_info[] }}
 * @throws  parse_error  If no usable canvas is found
 */
export function resolve_default_canvas(parsed) {
  const all_canvases = resolve_canvases(parsed);

  if (all_canvases.length === 0) {
    throw new parse_error(
      'No usable canvases were found in this manifest. ' +
        'All canvases are either missing width/height dimensions or the manifest structure is unrecognised.'
    );
  }

  return { selected_canvas: all_canvases[0], all_canvases };
}
