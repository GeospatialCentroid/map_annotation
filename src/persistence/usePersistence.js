/**
 * usePersistence.js
 *
 * React hook that owns the full Phase 4 persistence lifecycle:
 *
 *   - Autosave: queues every create/update/delete and flushes to Google Sheets
 *   - Local resilience: writes to localStorage before the remote call so
 *     unsaved changes survive a reload
 *   - Retry: failed saves are retried up to MAX_RETRIES times with backoff
 *   - Load: reads saved annotations from the CSV when a canvas is opened
 *   - Save status: exposes 'idle' | 'saving' | 'saved' | 'error' to the UI
 *   - Local-only mode: when ANNOTATION_API_URL is not configured, all writes
 *     go to localStorage only and the status shows 'local'
 *
 * Usage
 * ─────
 *   const { save_status, enqueue_save, enqueue_delete, load_for_canvas } =
 *     usePersistence();
 *
 *   // Call after every annotation create/update:
 *   enqueue_save(annotation_record);
 *
 *   // Call after every annotation delete:
 *   enqueue_delete(annotation_id);
 *
 *   // Call when a new canvas is opened — returns the loaded records:
 *   const records = await load_for_canvas(canvas_id);
 */

import { useState, useRef, useCallback } from 'react';
import { save_annotation, delete_annotation, load_all_annotations }
  from './googleSheetsRepository.js';
import {
  upsert_draft, remove_draft,
  mark_saved, unmark_saved,
  get_drafts,
} from './localDraftRepository.js';
import { has_write_endpoint } from '../config.js';

const MAX_RETRIES   = 3;
const RETRY_DELAY   = 2000; // ms, doubles each attempt
const SAVED_TIMEOUT = 3000; // ms, how long 'saved' status shows

export function usePersistence() {
  const [save_status, set_save_status] = useState('idle');
  const saved_timer_ref  = useRef(null);
  const retry_counts_ref = useRef({}); // annotation_id → retry count

  // ── Status helpers ──────────────────────────────────────────────────────────

  function show_saving() {
    if (saved_timer_ref.current) clearTimeout(saved_timer_ref.current);
    set_save_status('saving');
  }

  function show_saved() {
    set_save_status('saved');
    saved_timer_ref.current = setTimeout(() => set_save_status('idle'), SAVED_TIMEOUT);
  }

  function show_error() {
    set_save_status('error');
  }

  // ── Core remote write ───────────────────────────────────────────────────────

  async function attempt_save(record, attempt = 1) {
    try {
      await save_annotation(record);
      mark_saved(record.id);
      remove_draft(record.id);
      delete retry_counts_ref.current[record.id];
      show_saved();
    } catch (err) {
      console.warn(`[usePersistence] Save attempt ${attempt} failed for ${record.id}:`, err.message);
      if (attempt < MAX_RETRIES) {
        setTimeout(
          () => attempt_save(record, attempt + 1),
          RETRY_DELAY * Math.pow(2, attempt - 1)
        );
      } else {
        console.error(`[usePersistence] Giving up on ${record.id} after ${MAX_RETRIES} attempts.`);
        retry_counts_ref.current[record.id] = attempt;
        show_error();
      }
    }
  }

  async function attempt_delete(annotation_id, manifest_url, attempt = 1) {
    try {
      await delete_annotation(annotation_id, manifest_url);
      unmark_saved(annotation_id);
      remove_draft(annotation_id);
      delete retry_counts_ref.current[annotation_id];
      show_saved();
    } catch (err) {
      console.warn(`[usePersistence] Delete attempt ${attempt} failed for ${annotation_id}:`, err.message);
      if (attempt < MAX_RETRIES) {
        setTimeout(
          () => attempt_delete(annotation_id, manifest_url, attempt + 1),
          RETRY_DELAY * Math.pow(2, attempt - 1)
        );
      } else {
        show_error();
      }
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Queue a create or update. Writes to localStorage immediately, then to
   * Google Sheets. No-ops silently if no write endpoint is configured.
   */
  const enqueue_save = useCallback((record) => {
    // Always write locally first so changes survive a reload
    upsert_draft(record);

    if (!has_write_endpoint()) {
      set_save_status('local');
      return;
    }

    show_saving();
    attempt_save(record);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Queue a deletion. Removes from localStorage immediately, then sends
   * tombstone to Google Sheets.
   */
  const enqueue_delete = useCallback((annotation_id, manifest_url) => {
    remove_draft(annotation_id);
    unmark_saved(annotation_id);

    if (!has_write_endpoint()) {
      set_save_status('local');
      return;
    }

    show_saving();
    attempt_delete(annotation_id, manifest_url);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Load all annotations for the given manifest_url from the remote CSV.
   * Falls back to localStorage drafts if the remote load fails.
   * Matches on manifest_url — the stable identifier shared across canvas
   * and image service URL variations.
   *
   * @param {string} manifest_url
   * @returns {Promise<object[]>}
   */
  const load_for_canvas = useCallback(async (manifest_url) => {
    let remote_records = [];

    try {
      const all = await load_all_annotations();
      remote_records = all.filter((r) => r.manifest_url === manifest_url);
    } catch (err) {
      console.warn('[usePersistence] Remote load failed, falling back to drafts:', err.message);
    }

    // Merge in any local drafts not yet confirmed by the server
    const remote_ids = new Set(remote_records.map((r) => r.id));
    const draft_records = get_drafts().filter(
      (d) => d.manifest_url === manifest_url && !remote_ids.has(d.id)
    );

    return [...remote_records, ...draft_records];
  }, []);

  /**
   * Retry all locally queued drafts that never reached the server.
   * Call this after a network reconnect.
   */
  const retry_pending = useCallback(() => {
    if (!has_write_endpoint()) return;
    const pending = get_drafts();
    if (pending.length === 0) return;
    show_saving();
    pending.forEach((record) => attempt_save(record));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { save_status, enqueue_save, enqueue_delete, load_for_canvas, retry_pending };
}
