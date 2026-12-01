/**
 * annotationStore.js
 *
 * In-memory store for the current session's annotations.
 * Phase 2 scope: holds geometry + minimal metadata in one place so
 * DrawingManager, AnnotationList, and (Phase 3) AnnotationEditor all
 * read from the same source of truth.
 *
 * Each annotation record:
 * {
 *   id:           string   — stable UUID URI
 *   leaflet_id:   number   — Leaflet layer id, used to map back to the shape
 *   type:         'point' | 'linestring' | 'polygon'
 *   pixels:       Array<{x,y}>   — in original Canvas pixel space
 *   svg_selector: string         — serialised SvgSelector value
 *   canvas_id:    string         — IIIF Canvas URI
 *   canvas_width: number
 *   canvas_height: number
 *   created:      string         — ISO 8601
 *   modified:     string         — ISO 8601
 *   // Phase 3 will add: transcription, description, tags, category, ref_url
 * }
 */

import { v4 as uuidv4 } from 'uuid';
import { ANNOTATION_ID_BASE_URL } from '../config.js';

export function new_annotation_id() {
  return `${ANNOTATION_ID_BASE_URL}/${uuidv4()}`;
}

export function now_iso() {
  return new Date().toISOString();
}

/**
 * Creates an annotation record from a completed Leaflet draw event.
 *
 * @param {{
 *   leaflet_id:    number,
 *   type:          'point'|'linestring'|'polygon',
 *   pixels:        Array<{x:number,y:number}>,
 *   svg_selector:  string,
 *   manifest_url:  string  — the manifest URL used as the lookup key
 *   canvas_id:     string  — IIIF Canvas URI (kept for W3C target.source)
 *   canvas_width:  number,
 *   canvas_height: number,
 * }} params
 * @returns {object} annotation record
 */
export function create_annotation_record(params) {
  const ts = now_iso();
  return {
    id: new_annotation_id(),
    leaflet_id: params.leaflet_id,
    type: params.type,
    pixels: params.pixels,
    svg_selector: params.svg_selector,
    manifest_url: params.manifest_url,
    canvas_id: params.canvas_id,
    canvas_width: params.canvas_width,
    canvas_height: params.canvas_height,
    created: ts,
    modified: ts,
  };
}

/**
 * Returns an updated copy of an annotation record with new pixel geometry.
 * The id and created timestamp are preserved; modified is updated.
 */
export function update_annotation_geometry(record, pixels, svg_selector, leaflet_id) {
  return {
    ...record,
    leaflet_id,
    pixels,
    svg_selector,
    modified: now_iso(),
  };
}
