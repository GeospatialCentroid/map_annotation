/**
 * localDraftRepository.js
 *
 * Keeps an in-browser copy of unsaved annotation records in localStorage so
 * that a page reload or brief network outage does not discard edits.
 *
 * Keys
 * ────
 *   map_annotation_drafts   JSON array of annotation records not yet confirmed
 *                            by the remote endpoint
 *   map_annotation_saved    JSON array of annotation ids confirmed by the server
 *
 * The two arrays together let the UI distinguish "saved remotely" from
 * "saved locally only".
 */

const DRAFTS_KEY = 'map_annotation_drafts';
const SAVED_KEY  = 'map_annotation_saved';

function read_json(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write_json(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('[localDraftRepository] localStorage write failed:', err.message);
  }
}

// ─── Draft operations ─────────────────────────────────────────────────────────

/** Return all locally stored draft records. */
export function get_drafts() {
  return read_json(DRAFTS_KEY, []);
}

/** Upsert a record into the local draft store. */
export function upsert_draft(record) {
  const drafts = get_drafts();
  const idx = drafts.findIndex((d) => d.id === record.id);
  if (idx === -1) {
    drafts.push(record);
  } else {
    drafts[idx] = record;
  }
  write_json(DRAFTS_KEY, drafts);
}

/** Remove a record from the local draft store by id. */
export function remove_draft(annotation_id) {
  const drafts = get_drafts().filter((d) => d.id !== annotation_id);
  write_json(DRAFTS_KEY, drafts);
}

/** Clear all drafts (call after a successful canvas load from remote). */
export function clear_drafts() {
  localStorage.removeItem(DRAFTS_KEY);
}

// ─── Confirmed-remote id tracking ────────────────────────────────────────────

/** Return the set of annotation ids confirmed by the remote endpoint. */
export function get_saved_ids() {
  return new Set(read_json(SAVED_KEY, []));
}

/** Mark an annotation id as confirmed by the remote endpoint. */
export function mark_saved(annotation_id) {
  const ids = read_json(SAVED_KEY, []);
  if (!ids.includes(annotation_id)) {
    ids.push(annotation_id);
    write_json(SAVED_KEY, ids);
  }
}

/** Remove an id from the confirmed set (e.g. after deletion). */
export function unmark_saved(annotation_id) {
  const ids = read_json(SAVED_KEY, []).filter((id) => id !== annotation_id);
  write_json(SAVED_KEY, ids);
}

/** Clear all confirmed ids. */
export function clear_saved_ids() {
  localStorage.removeItem(SAVED_KEY);
}
